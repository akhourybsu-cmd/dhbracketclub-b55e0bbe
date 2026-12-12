import '../_shared/vacancy-calendar.js';
import '../_shared/vacancy-county.js';
import '../_shared/vacancy-world.js';
import { handleVacancy, type VacancyServices } from './handler.ts';

const playerId = '00000000-0000-4000-8000-000000000001';
const clubId = '00000000-0000-4000-8000-000000000002';
const requestId = '00000000-0000-4000-8000-000000000003';
function check(actual: unknown, expected: unknown) {
  if (actual !== expected) throw new Error('Expected ' + JSON.stringify(expected) + ', got ' + JSON.stringify(actual));
}

function fixture() {
  type Snapshot = Awaited<ReturnType<VacancyServices['snapshot']>>;
  let snapshot: Snapshot = { revision: 0, state: null, priorAction: null };
  let firstWrite = true;
  const services: VacancyServices = {
    rules: {
      create: ({ now }) => ({ minute: 0, syncedAt: now, participants: 0, rng: 12345 }),
      sync: state => ({ ...state }),
      apply: (state, action) => {
        if (action.playerId !== playerId) throw new Error('Wrong survivor');
        return { ...state, participants: Number(state.participants) + 1 };
      },
    },
    authenticate: async () => ({ playerId, timezone: 'America/New_York' }),
    snapshot: async () => structuredClone(snapshot),
    commit: async (_club, _user, revision, state, _id, action) => {
      if (firstWrite) { firstWrite = false; return 'conflict'; }
      check(snapshot.revision, revision);
      snapshot = { revision: revision + 1, state, priorAction: action };
      return 'saved';
    },
  };
  const send = (action: unknown, token = 'test') => handleVacancy(new Request('https://test/vacancy-state', {
    method: 'POST', headers: token ? { Authorization: 'Bearer ' + token } : {},
    body: JSON.stringify({ clubId, op: action ? 'act' : 'load', id: requestId, action }),
  }), services);
  return { send, services, current: () => snapshot };
}

Deno.test('shared actions retry revisions and replay a request without applying it twice', async () => {
  const f = fixture();
  const action = { type: 'join', missionId: 'depot' };
  check((await f.send(action)).status, 200);
  const replay = await (await f.send(action)).json();
  check(replay.state.participants, 1);
  check(replay.playerId, playerId);
  check(replay.state.rng, undefined);
  check(f.current().revision, 1);
  check((await f.send({ type: 'leave', missionId: 'depot' })).status, 409);
});

Deno.test('club users act as their own survivor and use the shared clock', async () => {
  const f = fixture();
  check((await f.send({ type: 'join', missionId: 'depot', playerId: clubId })).status, 403);
  check((await f.send({ type: 'advance', minutes: 60 })).status, 400);
  check((await f.send({ type: 'reset' })).status, 400);
  check((await f.send(null, '')).status, 401);
  check(f.current().revision, 0);
});

Deno.test('two DH members share the same running depot expedition and receive one report', async () => {
  await import('../_shared/vacancy-engine.js');
  type Snapshot = Awaited<ReturnType<VacancyServices['snapshot']>>;
  const rules = (globalThis as unknown as { ColonyEngine: VacancyServices['rules'] }).ColonyEngine;
  let revision = 0;
  let state: Snapshot['state'] = null;
  const receipts = new Map<string, Snapshot['priorAction']>();
  const second = '00000000-0000-4000-8000-000000000004';
  const services: VacancyServices = {
    rules,
    authenticate: async token => ({ playerId: token, timezone: 'America/New_York' }),
    snapshot: async (_club, who, id) => structuredClone({
      revision, state, priorAction: receipts.get(who + id) ?? null,
    }),
    commit: async (_club, who, expected, next, id, action) => {
      if (expected !== revision) return 'conflict';
      revision++;
      state = structuredClone(next);
      if (id) receipts.set(who + id, action);
      return 'saved';
    },
  };
  async function send(who: string, action?: Record<string, string>) {
    const response = await handleVacancy(new Request('https://test/vacancy-state', {
      method: 'POST', headers: { authorization: 'Bearer ' + who },
      body: JSON.stringify({ clubId, op: action ? 'act' : 'load', id: crypto.randomUUID(), action }),
    }), services);
    check(response.status, 200);
    return (await response.json()).state;
  }
  await Promise.all([
    send(playerId, { type: 'createSurvivor', name: 'EJ', background: 'mechanic', strength: 'Strength' }),
    send(second, { type: 'createSurvivor', name: 'Jo', background: 'guide', strength: 'Charisma' }),
  ]);
  await Promise.all([
    send(playerId, { type: 'join', missionId: 'depot', role: 'repair' }),
    send(second, { type: 'join', missionId: 'depot', role: 'route' }),
  ]);
  const roster = await send(second);
  check(roster.survivors.length, 2);
  check(roster.runs.depot.crew.length, 2);
  // Move only the persisted host clock in this test to simulate both members being offline.
  const saved = state as Snapshot['state'];
  if (!saved) throw Error('Missing persisted state');
  saved.syncedAt -= 150 * 60000;
  const views = await Promise.all([send(playerId), send(second)]);
  for (const view of views) {
    check(view.runs.depot, undefined);
    check(view.reports.filter((r: {missionId: string}) => r.missionId === 'depot').length, 1);
    check(view.rng, undefined);
  }
  check(views[0].reports[0].id, views[1].reports[0].id);
});
