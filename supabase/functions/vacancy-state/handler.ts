import '../_shared/vacancy-calendar.js';
type Action = Record<string, string>;
type ClubState = {
  minute: number;
  syncedAt: number;
  [key: string]: unknown;
};
type Snapshot = { revision: number; state: ClubState | null; priorAction: Action | null };
// Kept outside of ClubState and discarded alongside any stale compare-and-swap.
type Observations = Record<string, string | number | boolean | number[] | null>[];
interface Rules {
  create(options: { now: number; seed: number }): ClubState;
  sync(state: ClubState, now: number, events?: Observations): ClubState;
  apply(state: ClubState, action: Action, now: number, events?: Observations): ClubState;
}
export interface VacancyServices {
  rules: Rules;
  authenticate(token: string, clubId: string): Promise<{ playerId: string; timezone: string }>;
  snapshot(clubId: string, playerId: string, requestId: string | null): Promise<Snapshot>;
  commit(clubId: string, playerId: string, revision: number, state: ClubState, requestId: string | null, action: Action | null, events: Observations): Promise<string>;
}

export class VacancyError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Expose-Headers': 'X-Vacancy-Raids, X-Vacancy-Progression, X-Vacancy-Night-Line, X-Vacancy-Paths, X-Vacancy-Desk, X-Vacancy-Moments, X-Vacancy-Spare-Keys, X-Vacancy-Motel, X-Vacancy-Register, X-Vacancy-Observations, X-Vacancy-Quotes, X-Vacancy-Lamp-Row, X-Vacancy-Six-Fronts, X-Vacancy-Story-Reel',
  'X-Vacancy-Story-Reel': '1',
  'X-Vacancy-Six-Fronts': '1',
  'X-Vacancy-Lamp-Row': '1',
  'X-Vacancy-Observations': '1',
  'X-Vacancy-Register': '1',
  'X-Vacancy-Quotes': '2',
  'X-Vacancy-Motel': '1',
  'X-Vacancy-Spare-Keys': '1',
  'X-Vacancy-Moments': '1',
  'X-Vacancy-Desk': '1',
  'X-Vacancy-Paths': '1',
  'X-Vacancy-Night-Line': '1',
  'X-Vacancy-Progression': '2',
  'X-Vacancy-Raids': '2',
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
const skills = ['Charisma', 'Intelligence', 'Strength', 'Dexterity', 'Composure'];
const consumables = ['mint', 'coffee', 'meal', 'tonic', 'bandage', 'map', 'padding'];
const usable = [...consumables, 'winch', 'bell'];
const stock = [...consumables, 'lantern'];
const patchTarget = /^(?:0|[1-9][0-9]{0,8})\/(?:[0-3]{9}|[0-3]{16}|[0-3]{25})$/;
function exactField(value: Record<string, unknown>, key: string, length: number, choices?: string[]): string {
  const text = field(value, key, length);
  if (text !== value[key] || /\p{Cc}/u.test(text) || (choices && !choices.includes(text))) {
    return inputError('Invalid ' + key + '.');
  }
  return text;
}
function raidAction(value: Record<string, unknown>, playerId: string): Action {
  const { verb } = value;
  if (value.type !== 'raid' || typeof verb !== 'string' || !['launch', 'pledge', 'withdraw', 'explore', 'solve'].includes(verb)) {
    return inputError('Unknown raid action.');
  }
  const keys = ['type', 'playerId', 'verb', 'target'];
  if (verb === 'launch' || verb === 'pledge') keys.push('booking');
  if (verb === 'pledge') keys.push('stat', 'gear', 'support', 'favor');
  if (verb === 'explore' || verb === 'solve') keys.push('route');
  if (verb === 'solve') keys.push('choice', 'answer');
  if (Object.keys(value).some(key => !keys.includes(key))) return inputError('Unexpected raid field.');
  const action: Action = { type: 'raid', playerId, verb, target: exactField(value, 'target', 80) };
  if ('booking' in value) action.booking = exactField(value, 'booking', 384);
  if (verb === 'explore' || verb === 'solve') {
    action.route = exactField(value, 'route', 1, ['0', '1', '2']);
  }
  if (verb === 'solve') {
    action.choice = exactField(value, 'choice', 1, ['0', '1']);
    action.answer = exactField(value, 'answer', 48);
    if (!/^[0-9]+$/.test(action.answer)) return inputError('Invalid puzzle answer.');
  }
  if (verb === 'pledge') {
    action.stat = exactField(value, 'stat', 20, skills);
    if ('gear' in value) action.gear = exactField(value, 'gear', 20, ['kit', 'Pocket lamp', 'Storm lantern', 'sling', 'lantern', 'signalstaff', 'nightwatch']);
    if ('support' in value) action.support = exactField(value, 'support', 40);
    if ('favor' in value) action.favor = exactField(value, 'favor', 3, ['yes']);
  }
  return action;
}
function ownedAction(value: unknown, playerId: string): Action {
  if (!record(value)) return inputError('Missing survivor action.');
  if (value.playerId !== undefined && value.playerId !== playerId) {
    throw new VacancyError(403, 'wrong_survivor', 'Choose your own survivor to perform that action.');
  }
  const type = field(value, 'type', 24);
  switch (type) {
    case 'roomKey': {
      const op = exactField(value, 'op', 6, ['leave','return']);
      const key = exactField(value, 'key', 16);
      if (!/^[1-9]\d*$/.test(key)) return inputError('Invalid room key.');
      return {type, playerId, op, key};
    }
    case 'createSurvivor':
      if (value.residentId) return { type, playerId, residentId: field(value,'residentId',40) };
      return { type, playerId, name: field(value, 'name', 40), background: field(value, 'background', 40), strength: field(value, 'strength', 40) };
    case 'join': {
      const missionId = field(value, 'missionId', 80);
      if (missionId === 'pump' || missionId === 'spillway') {
        if (!value.crossing) return inputError('Reopen Vacancy to review the crossing risk before signing up.');
        return { type, playerId, missionId, role: exactField(value, 'role', 12, ['intake', 'brace', 'lookout']),
          crossing: exactField(value, 'crossing', 768),
          ...('exposed' in value ? { exposed: exactField(value, 'exposed', 3, ['yes']) } : {}) };
      }
      return { type, playerId, missionId,
        ...('booking' in value ? { booking: exactField(value, 'booking', 768) } : {}),
        ...(value.role ? { role: field(value, 'role', 60) } : {}),
        ...('split' in value ? { split: exactField(value, 'split', 1, ['0', '1', '2']) } : {}) };
    }
    case 'leave':
    case 'assist':
      return { type, playerId, missionId: field(value, 'missionId', 80),
        ...('booking' in value ? { booking: exactField(value, 'booking', 768) } : {}) };
    case 'raid':
      return raidAction(value, playerId);
    case 'home': {
      if (value.type !== type || Object.keys(value).some(key =>
        !['type', 'playerId', 'op', 'target'].includes(key))) return inputError('Unexpected Lamp Row field.');
      const op = exactField(value, 'op', 6, ['build','save','hearth','rest','star']);
      const target = exactField(value, 'target', 200);
      if (!/^[1-9][0-9]*\/[0-9]+\/[0-9]+(?:\/[a-z0-9]+)*$/.test(target)) return inputError('Invalid cabin details.');
      return { type, playerId, op, target };
    }
    case 'fronts': {
      if (value.type !== type || Object.keys(value).some(key =>
        !['type', 'playerId', 'op', 'target'].includes(key))) return inputError('Unexpected settlement field.');
      const op = exactField(value, 'op', 10, [
        'start', 'lot', 'post', 'build', 'move', 'job', 'hire', 'work', 'give', 'meal',
        'rumor', 'trade', 'scout', 'ease', 'take', 'force', 'station', 'leave', 'boost',
      ]);
      // Settlement, order version, survivor key and refill period. Only the
      // rules know whether the quoted order is still legal at commit time.
      const target = exactField(value, 'target', 120);
      if (!/^\d+\/\d+\/\d+\/\d+\/[A-Za-z0-9_-]{0,64}$/.test(target)) return inputError('Invalid settlement order.');
      return { type, playerId, op, target };
    }
    case 'staff':
    case 'north':
    case 'market':
    case 'stays': {
      // Keep receipts flat and comparable. The rules resolve the target using
      // live inventory, player identity and server time on every CAS retry.
      if (value.type !== type || Object.keys(value).some(key =>
        !['type', 'playerId', 'op', 'target'].includes(key))) return inputError('Unexpected register field.');
      const op = exactField(value, 'op', 32);
      if (!/^[a-z][a-zA-Z0-9_-]*$/.test(op)) return inputError('Invalid register action.');
      const target = value.target === '' ? '' : exactField(value, 'target', 512);
      return { type, playerId, op, target };
    }
    case 'desk': {
      if (value.type !== type || Object.keys(value).some(key =>
        !['type', 'playerId', 'kind', 'ticket', 'moves', 'shift'].includes(key))) {
        return inputError('Unexpected front desk field.');
      }
      const kind = exactField(value, 'kind', 5, ['route', 'water', 'keys']);
      const ticket = exactField(value, 'ticket', 10);
      const moves = exactField(value, 'moves', 64);
      const shift = exactField(value, 'shift', 100);
      if (!/^(0|[1-9][0-9]*)$/.test(ticket) || !/^[0-9A-F]+$/.test(moves)
        || !/^(?:-|[a-z0-9_-]+@[0-9]+@[0-9]+)$/.test(shift)) {
        return inputError('Invalid front desk job.');
      }
      return { type, playerId, kind, ticket, moves, shift };
    }
    case 'patch': {
      if (value.type !== type || Object.keys(value).some(key => !['type', 'playerId', 'target'].includes(key))) {
        return inputError('Invalid switchboard submission.');
      }
      const target = exactField(value, 'target', 35);
      if (!patchTarget.test(target)) return inputError('Invalid switchboard layout.');
      return { type, playerId, target };
    }
    case 'hub': {
      const verb = field(value, 'verb', 20);
      if (verb === 'freight') {
        if (value.type !== type || value.verb !== verb ||
            Object.keys(value).some(key => !['type', 'playerId', 'verb', 'target'].includes(key))) {
          return inputError('Invalid freight order.');
        }
        const target = exactField(value, 'target', 60);
        if (!/^\d+\/\d+\/\d+\/\d+$/.test(target)) return inputError('Review the current freight order.');
        return { type, playerId, verb, target };
      }
      if (verb === 'roadSign') {
        if (value.type !== type || value.verb !== verb ||
            Object.keys(value).some(key => !['type', 'playerId', 'verb', 'target'].includes(key))) {
          return inputError('Invalid sign contribution.');
        }
        const target = exactField(value, 'target', 60);
        if (!/^\d+\/[0-5]\/\d+\/\d+$/.test(target)) return inputError('Review the current sign estimate.');
        return { type, playerId, verb, target };
      }
      if (verb === 'buy') {
        if (value.type !== type || value.verb !== verb ||
          Object.keys(value).some(key => !['type', 'playerId', 'verb', 'target'].includes(key))) {
          return inputError('Invalid depot purchase.');
        }
        const target = exactField(value, 'target', 60);
        const [item, rotation] = target.split('/');
        const period = Number(rotation);
        if (!stock.includes(item) || !Number.isSafeInteger(period) || period < 0 || target !== item + '/' + period) {
          return inputError('Invalid shop listing.');
        }
        return { type, playerId, verb, target };
      }
      const project = 'project' in value ? exactField(value, 'project', 160) : undefined;
      if (project && !['repair','pledge'].includes(verb)) return inputError('Invalid building project.');
      let budget: string | undefined;
      if ('budget' in value) {
        budget = exactField(value, 'budget', 100);
        if (!['repair','pledge'].includes(verb) || !String(value.target).endsWith('/shared') ||
          !/^\d+(?:\/\d+){7}$/.test(budget)) return inputError('Invalid payment forecast.');
      }
      if (verb === 'repair') {
        if (value.type !== type || value.verb !== verb ||
          Object.keys(value).some(key => !['type', 'playerId', 'verb', 'target', 'budget', 'project'].includes(key)) ||
          (value.target !== 'depot/personal' && value.target !== 'depot/shared')) {
          return inputError('Invalid depot repair.');
        }
        return { type, playerId, verb, target: value.target, ...(project ? {project} : {}), ...(budget ? {budget} : {}) };
      }
      if (!['listen','decision','passbook','give','pledge','trade','kit','store','claim','invite','hire','release'].includes(verb)) {
        return inputError('Unknown town service.');
      }
      return {type, playerId, verb, ...(project ? {project} : {}), ...(budget ? {budget} : {}), ...(value.target ? {target:field(value,'target',80)} : {})};
    }
    case 'item':
      if (value.type !== type || Object.keys(value).some(key => !['type', 'playerId', 'target'].includes(key))) {
        return inputError('Invalid pack item.');
      }
      return { type, playerId, target: exactField(value, 'target', 20, usable) };
    case 'readReceipt':
    case 'readReports':
    case 'dismissPromotion': {
      if (value.type !== type || Object.keys(value).some(key => !['type', 'playerId', 'reportId'].includes(key))) {
        return inputError('Unexpected report field.');
      }
      const reportId = exactField(value, 'reportId', 17);
      if (!/^r[1-9][0-9]*$/.test(reportId) || !Number.isSafeInteger(Number(reportId.slice(1)))) {
        return inputError('Invalid report number.');
      }
      return { type, playerId, reportId };
    }
    case 'upgrade':
      if (value.type !== type || Object.keys(value).some(key => !['type', 'playerId', 'stat'].includes(key))) {
        return inputError('Invalid level choice.');
      }
      return { type, playerId, stat: exactField(value, 'stat', 20, [...skills, 'Energy']) };
    default:
      return inputError('This action is unavailable in a shared club.');
  }
}
function sameAction(left: Action, right: Action) {
  return Object.keys(left).length === Object.keys(right).length
    && Object.entries(left).every(([key, value]) => right[key] === value);
}
function publicState(state: ClubState, playerId: string) {
  // Expose the current stock and finds, never the next shop, loot or dice rolls.
  const view = structuredClone(state);
  const engine = (globalThis as unknown as { ColonyEngine?: { roomOffer(s: ClubState, id: string): unknown } }).ColonyEngine;
  if (state.register && engine?.roomOffer) view.roomOffer = engine.roomOffer(state, playerId);
  delete view.resting;
  if (record(view.colony) && record(view.colony.roadSign) && Array.isArray(view.colony.roadSign.daily)) {
    view.colony.roadSign.daily = view.colony.roadSign.daily.filter(id => id === playerId);
  }
  const keys = globalThis as unknown as Record<string, { view?: (s: ClubState, id: string) => void }>;
  if (view.spareKeys === 1) {
    for (const name of ['VacancyMarket', 'VacancyNorth']) keys[name].view?.(view, playerId);
  }
  delete view.staffSeed;
  delete view.staffDraws;
  delete view.seed;
  delete view.rng;
  delete view.shopSeed;
  delete view.lootSeed;
  // Dismissal is a personal preference. Never remove other members' notices from the save.
  if (Array.isArray(view.survivors)) {
    const viewer = view.survivors.find(p => record(p) && p.id === playerId);
    const lot = record(viewer) && record(viewer.home) ? viewer.home.lot : null;
    view.survivors = view.survivors.map(person => {
      // A star is a public count, not a list of who visited whose house.
      if (record(person) && record(person.home)) {
        if (Array.isArray(person.home.stars)) person.home.stars = person.home.stars.filter(id => id === lot);
        if (person.id !== playerId) {
          delete person.home.owned;
          delete person.home.restDay;
        }
      }
      if (!record(person) || person.id === playerId) return person;
      const visible = { ...person };
      delete visible.promotion;
      delete visible.reportRead;
      delete visible.firstKeyAt;
      if (record(visible.desk)) delete visible.desk.pageTimes;
      delete visible.lastVisit;
      delete visible.staff;
      delete visible.north;
      return visible;
    });
  }
  return view;
}

const calendar = (globalThis as unknown as {
  ColonyCalendar: { attach(state: ClubState, zone: string, now: number, legacy: boolean): void }
}).ColonyCalendar;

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
    if (body.memberId !== undefined && body.memberId !== playerId) {
      throw new VacancyError(403, 'wrong_survivor', 'Your account changed. Reopen the game.');
    }
    const action = op === 'act' ? ownedAction(body.action, playerId) : null;
    const requestId = action ? field(body, 'id', 36) : null;
    if (requestId && !uuid.test(requestId)) return inputError('Use a valid request ID.');

    for (let attempt = 0; attempt < 5; attempt++) {
      const previous = await services.snapshot(clubId, playerId, requestId);
      if (action && previous.priorAction && !sameAction(previous.priorAction, action)) {
        throw new VacancyError(409, 'request_reused', 'That request ID was used for a different action.');
      }
      const now = Date.now();
      const base = previous.state ?? services.rules.create({
        now: Math.floor(now / 60000) * 60000, seed: crypto.getRandomValues(new Uint32Array(1))[0],
      });
      const migrated = !base.calendar;
      if (migrated) calendar.attach(base,timezone,now,!!previous.state);
      const events: Observations = [];
      let next: ClubState;
      const pending = previous.priorAction ? null : action;
      if (pending) {
        try { next = services.rules.apply(base, pending, now, events); }
        catch (error) { throw new VacancyError(409, 'action_unavailable', error instanceof Error ? error.message : 'This assignment changed.'); }
      } else {
        next = services.rules.sync(base, now, events);
        // First loads can initialize packs, roll shared stock or open a watch
        // without advancing time. Persist those changes through the same CAS.
        if (!migrated && previous.state && next.minute === previous.state.minute &&
          JSON.stringify(next) === JSON.stringify(previous.state)) {
          return json({ playerId, revision: previous.revision, state: publicState(next, playerId) });
        }
      }
      const outcome = await services.commit(clubId, playerId, previous.revision, next, pending ? requestId : null, pending, events);
      if (outcome === 'saved') return json({ playerId, revision: previous.revision + 1, state: publicState(next, playerId) });
      if (outcome !== 'conflict' && outcome !== 'replayed') throw new Error('Unknown commit response');
    }
    return json({ error: 'The crew made several changes at once. Please try again.', code: 'busy' }, 409);
  } catch (error) {
    if (error instanceof VacancyError) return json({ error: error.message, code: error.code }, error.status);
    console.error('vacancy-state failed', error instanceof Error ? error.name : 'service');
    return json({ error: 'The shared colony is temporarily unavailable.', code: 'unavailable' }, 503);
  }
}
