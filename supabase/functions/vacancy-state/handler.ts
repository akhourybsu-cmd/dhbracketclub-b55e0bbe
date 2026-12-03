type Action = Record<string, string>;
type ClubState = {
  minute: number;
  syncedAt: number;
  [key: string]: unknown;
};
type Snapshot = { revision: number; state: ClubState | null; priorAction: Action | null };
interface Rules {
  create(options: { now: number; seed: number }): ClubState;
  sync(state: ClubState, now: number): ClubState;
  apply(state: ClubState, action: Action, now: number): ClubState;
}
export interface VacancyServices {
  rules: Rules;
  authenticate(token: string, clubId: string): Promise<{ playerId: string; timezone: string }>;
  snapshot(clubId: string, playerId: string, requestId: string | null): Promise<Snapshot>;
  commit(clubId: string, playerId: string, revision: number, state: ClubState, requestId: string | null, action: Action | null): Promise<string>;
}

export class VacancyError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
  'Cache-Control': 'no-store',
};
function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
}
function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
function inputError(message: string): never {
  throw new VacancyError(400, 'invalid_request', message);
}
function field(object: Record<string, unknown>, key: string, maxLength: number): string {
  const value = object[key];
  if (typeof value !== 'string' || !value.trim() || value.length > maxLength) {
    return inputError('Invalid ' + key + '.');
  }
  return value.trim();
}
function ownedAction(value: unknown, playerId: string): Action {
  if (!record(value)) return inputError('Missing survivor action.');
  if (value.playerId !== undefined && value.playerId !== playerId) {
    throw new VacancyError(403, 'wrong_survivor', 'Choose your own survivor to perform that action.');
  }
  const type = field(value, 'type', 24);
  switch (type) {
    case 'createSurvivor':
      return { type, playerId, name: field(value, 'name', 40), background: field(value, 'background', 40), strength: field(value, 'strength', 40) };
    case 'join':
      return { type, playerId, missionId: field(value, 'missionId', 80), ...(value.role ? { role: field(value, 'role', 60) } : {}) };
    case 'leave':
    case 'assist':
      return { type, playerId, missionId: field(value, 'missionId', 80) };
    case 'upgrade':
      return { type, playerId, stat: field(value, 'stat', 40) };
    default:
      return inputError('This action is unavailable in a shared club.');
  }
}
function sameAction(left: Action, right: Action) {
  return Object.keys(left).length === Object.keys(right).length
    && Object.entries(left).every(([key, value]) => right[key] === value);
}
function publicState(state: ClubState) {
  // Dice state belongs to the host. Forecasts use public crew stats and difficulty.
  const view = { ...state };
  delete view.seed;
  delete view.rng;
  return view;
}

// The engine advances one minute of colony time per minute of the club's calendar.
// A repeated hour does not replay a refill; midnight remains local across DST changes.
function calendarTime(zone: string): number {
  const date = new Date();
  const calendar = new Intl.DateTimeFormat('en-CA', {
    timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric',
    hour: 'numeric', minute: 'numeric', second: 'numeric',
  });
  const parts = Object.fromEntries(calendar.formatToParts(date).map(p => [p.type, Number(p.value)]));
  return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second, date.getUTCMilliseconds());
}

export async function handleVacancy(request: Request, services: VacancyServices): Promise<Response> {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (request.method !== 'POST') return json({ error: 'Use POST.', code: 'method' }, 405);
  try {
    const token = request.headers.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1];
    if (!token) throw new VacancyError(401, 'sign_in', 'Sign in to your DH club.');
    const text = await request.text();
    if (text.length > 8192) return inputError('Request is too large.');
    let body: unknown;
    try { body = JSON.parse(text); } catch { return inputError('Expected a JSON request.'); }
    if (!record(body) || typeof body.clubId !== 'string' || !uuid.test(body.clubId)) return inputError('Invalid club.');
    const { clubId, op } = body;
    if (op !== 'load' && op !== 'act') return inputError('Unknown operation.');
    const { playerId, timezone } = await services.authenticate(token, clubId);
    const action = op === 'act' ? ownedAction(body.action, playerId) : null;
    const requestId = action ? field(body, 'id', 36) : null;
    if (requestId && !uuid.test(requestId)) return inputError('Use a valid request ID.');

    for (let attempt = 0; attempt < 5; attempt++) {
      const previous = await services.snapshot(clubId, playerId, requestId);
      if (action && previous.priorAction && !sameAction(previous.priorAction, action)) {
        throw new VacancyError(409, 'request_reused', 'That request ID was used for a different action.');
      }
      const now = calendarTime(timezone);
      const base = previous.state ?? services.rules.create({
        now: Math.floor(now / 60000) * 60000, seed: crypto.getRandomValues(new Uint32Array(1))[0],
      });
      if (!previous.state) base.minute = Math.floor(now / 60000) % 1440;
      let next: ClubState;
      const pending = previous.priorAction ? null : action;
      if (pending) {
        try { next = services.rules.apply(base, pending, now); }
        catch (error) { throw new VacancyError(409, 'action_unavailable', error instanceof Error ? error.message : 'This assignment changed.'); }
      } else {
        next = services.rules.sync(base, now);
        if (previous.state && next.minute === previous.state.minute) {
          return json({ playerId, revision: previous.revision, state: publicState(next) });
        }
      }
      const outcome = await services.commit(clubId, playerId, previous.revision, next, pending ? requestId : null, pending);
      if (outcome === 'saved') return json({ playerId, revision: previous.revision + 1, state: publicState(next) });
      if (outcome !== 'conflict' && outcome !== 'replayed') throw new Error('Unknown commit response');
    }
    return json({ error: 'The crew made several changes at once. Please try again.', code: 'busy' }, 409);
  } catch (error) {
    if (error instanceof VacancyError) return json({ error: error.message, code: error.code }, error.status);
    console.error('vacancy-state failed', error instanceof Error ? error.name : 'service');
    return json({ error: 'The shared colony is temporarily unavailable.', code: 'unavailable' }, 503);
  }
}
