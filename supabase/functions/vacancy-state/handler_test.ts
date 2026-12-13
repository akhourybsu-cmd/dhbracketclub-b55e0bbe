import '../_shared/vacancy-calendar.js';
import '../_shared/vacancy-county.js';
import '../_shared/vacancy-world.js';
import '../_shared/vacancy-raids.js';
import '../_shared/vacancy-engine.js';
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

Deno.test('raid actions reject forged survivors, unrecognized fields and invalid pledges before committing', async () => {
  const f = fixture();
  const raid = { type: 'raid', target: 'raid-1' };
  const pledge = { ...raid, verb: 'pledge', stat: 'Strength' };
  check((await f.send({ ...pledge, playerId: clubId })).status, 403);
  for (const invalid of [
    { ...raid, verb: 'resolve' }, { ...raid, verb: 'pledge' },
    { ...pledge, type: ' raid' }, { ...pledge, verb: 'launch' }, { ...pledge, verb: 'withdraw' },
    { ...pledge, target: undefined }, { ...pledge, target: '' }, { ...pledge, target: 'a'.repeat(81) },
    { ...pledge, target: 'id\u0000' }, { ...pledge, stat: 'Luck' }, { ...pledge, stat: 'Strength ' },
    { ...pledge, gear: 'Storm lamp' }, { ...pledge, gear: ['kit'] }, { ...pledge, gear: null },
    { ...pledge, support: ' ' }, { ...pledge, support: 'b'.repeat(41) }, { ...pledge, support: { stat: 99 } },
    { ...pledge, favor: true }, { ...pledge, favor: 'no' }, { ...pledge, points: 999 },
    { ...raid, verb: 'launch', favor: 'yes' }, { ...raid, verb: 'withdraw', gear: 'kit' },
  ]) check((await f.send(invalid)).status, 400);
  check(f.current().revision, 0);
});

Deno.test('raid requests preserve the authenticated pledge and repair uses the shared town service', async () => {
  const f = fixture();
  const preflight = await handleVacancy(new Request('https://test/vacancy-state', { method: 'OPTIONS' }), f.services);
  check(preflight.status, 204);
  check(preflight.headers.get('X-Vacancy-Raids'), '1');
  const repair = { type: 'hub', verb: 'repair' };
  check((await f.send({ ...repair, target: 'depot/shared', playerId: clubId })).status, 403);
  check((await f.send({ ...repair, target: 'depot/shared', amount: -1 })).status, 400);
  check((await f.send({ ...repair, target: 'depot' })).status, 400);
  check((await f.send(repair)).status, 400);
  for (const target of ['depot/personal', 'depot/shared']) {
    const run = fixture();
    check((await run.send({ ...repair, target })).status, 200);
    check(run.current().priorAction?.verb, 'repair');
    check(run.current().priorAction?.target, target);
  }
  const { STATS } = (globalThis as unknown as { ColonyEngine: { STATS: string[] } }).ColonyEngine;
  for (const stat of STATS) {
    for (const gear of ['kit', 'Pocket lamp', 'Storm lantern']) {
      const run = fixture();
      const pledge = { type: 'raid', verb: 'pledge', target: 'raid-1', stat, gear, support: 'guest-1', favor: 'yes' };
      check((await run.send(pledge)).status, 200);
      const saved = run.current().priorAction;
      check(saved?.playerId, playerId);
      for (const [key, value] of Object.entries(pledge)) check(saved?.[key], value);
      check((await run.send({ ...pledge, playerId })).status, 200);
      check(run.current().revision, 1);
      check((await run.send({ ...pledge, target: 'raid-2' })).status, 409);
    }
  }
});

async function sharedFixture() {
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
      if (id && receipts.has(who + id)) return 'replayed';
      if (expected !== revision) return 'conflict';
      revision++;
      state = structuredClone(next);
      if (id) receipts.set(who + id, action);
      return 'saved';
    },
  };
  function request(who: string, action?: Record<string, string>, id: string = crypto.randomUUID()) {
    return handleVacancy(new Request('https://test/vacancy-state', {
      method: 'POST', headers: { authorization: 'Bearer ' + who },
      body: JSON.stringify({ clubId, op: action ? 'act' : 'load', id, action }),
    }), services);
  }
  async function send(who: string, action?: Record<string, string>) {
    const response = await request(who, action);
    check(response.status, 200);
    return (await response.json()).state;
  }
  await Promise.all([
    send(playerId, { type: 'createSurvivor', name: 'EJ', background: 'mechanic', strength: 'Strength' }),
    send(second, { type: 'createSurvivor', name: 'Jo', background: 'guide', strength: 'Charisma' }),
  ]);
  return { send, request, second, current: () => state, revision: () => revision };
}

Deno.test('two DH members share the same running depot expedition and receive one report', async () => {
  const { send, second, current } = await sharedFixture();
  await Promise.all([
    send(playerId, { type: 'join', missionId: 'depot', role: 'repair' }),
    send(second, { type: 'join', missionId: 'depot', role: 'route' }),
  ]);
  const roster = await send(second);
  check(roster.survivors.length, 2);
  check(roster.runs.depot.crew.length, 2);
  // Move only the persisted host clock in this test to simulate both members being offline.
  const saved = current();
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

Deno.test('a retried launch spends one supply and concurrent pledges keep each member’s contribution', async () => {
  const { send, request, second, revision, current } = await sharedFixture();
  const saved = current();
  if (!saved) throw Error('Missing persisted state');
  saved.syncedAt = Date.now(); // Keep the revision assertions within one host minute.
  const start = await send(playerId);
  const launch = { type: 'raid', verb: 'launch', target: 'bandit-0' };
  const version = revision();
  const results = await Promise.all([
    request(playerId, launch, requestId),
    request(playerId, launch, requestId),
  ]);
  for (const response of results) check(response.status, 200);
  check(revision(), version + 1);
  const shared = await send(second);
  check(shared.colony.supplies, start.colony.supplies - 1);
  const target = shared.colony.town.raid.id;
  const pledge = { type: 'raid', verb: 'pledge', target, stat: 'Composure' };
  check((await request(second, { ...pledge, target: 'expired' })).status, 409);
  check((await request(second, { ...pledge, support: 'guest-1' })).status, 409);
  check((await request(second, { ...pledge, playerId })).status, 403);
  check(revision(), version + 1);
  const pledgeId = crypto.randomUUID();
  const contributions = await Promise.all([
    request(playerId, pledge, pledgeId),
    request(second, { ...pledge, stat: 'Charisma' }, pledgeId),
    request(playerId, pledge, pledgeId),
  ]);
  for (const response of contributions) check(response.status, 200);
  check(revision(), version + 3);
  const { crew } = (await send(second)).colony.town.raid;
  check(crew.length, 2);
  check(crew.find((row: { playerId: string }) => row.playerId === playerId)?.stat, 'Composure');
  check(crew.find((row: { playerId: string }) => row.playerId === second)?.stat, 'Charisma');
  const after = await send(second, { type: 'raid', verb: 'withdraw', target });
  check(after.colony.town.raid.crew.length, 1);
  check(after.colony.town.raid.crew[0].playerId, playerId);
});

Deno.test('a same-minute legacy load persists one defense, one favor and one offline result', async () => {
  const { send, request, second, revision, current } = await sharedFixture();
  const legacy = current();
  if (!legacy) throw Error('Missing persisted state');
  legacy.syncedAt = Date.now();
  const colony = legacy.colony as { awareness: number; town: { favors: number } };
  colony.awareness = 4;
  colony.town.favors = 1;
  const version = revision();
  const views = await Promise.all([send(playerId), send(second)]);
  check(revision(), version + 1);
  const watch = views[0].colony.town.defense;
  check(views[1].colony.town.defense.id, watch.id);
  const pledge = { type: 'raid', verb: 'pledge', target: watch.id, stat: 'Composure', favor: 'yes' };
  const attempts = await Promise.all([request(playerId, pledge), request(second, pledge)]);
  check(attempts.map(response => response.status).sort().join(), '200,409');
  const active = await send(second);
  check(active.colony.town.favors, 0);
  check(active.colony.town.defense.crew.length, 1);
  const saved = current();
  if (!saved) throw Error('Missing persisted state');
  saved.syncedAt -= (watch.endsAt - saved.minute) * 60000;
  const finished = await Promise.all([send(playerId), send(second)]);
  check(revision(), version + 3);
  for (const view of finished) {
    check(view.colony.town.defense, undefined);
    check(view.reports.filter((report: { eventId: string }) => report.eventId === watch.id).length, 2);
  }
  check((await request(second, pledge)).status, 409);
});

Deno.test('the last depot repair cannot spend shared supplies twice in a race', async () => {
  const { send, request, second, current } = await sharedFixture();
  const start = await send(playerId);
  const saved = current();
  if (!saved) throw Error('Missing persisted state');
  const colony = saved.colony as { town: { damage: Record<string, {cost: number; paid: number}> } };
  colony.town.damage.depot = { cost: 8, paid: 7 };
  const repair = { type: 'hub', verb: 'repair', target: 'depot/shared' };
  const attempts = await Promise.all([request(playerId, repair), request(second, repair)]);
  check(attempts.map(response => response.status).sort().join(), '200,409');
  const repaired = await send(second);
  check(repaired.colony.town.damage.depot, undefined);
  check(repaired.colony.supplies, start.colony.supplies - 1);
});
