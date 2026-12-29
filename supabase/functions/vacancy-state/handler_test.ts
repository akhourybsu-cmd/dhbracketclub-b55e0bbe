import '../_shared/vacancy-calendar.js';
import '../_shared/vacancy-spare-data.js';
import '../_shared/vacancy-county.js';
import '../_shared/vacancy-world.js';
import '../_shared/vacancy-pace.js';
import '../_shared/vacancy-loot.js';
import '../_shared/vacancy-shop.js';
import '../_shared/vacancy-raid-puzzles.js';
import '../_shared/vacancy-raids.js';
import '../_shared/vacancy-calls.js';
import '../_shared/vacancy-line.js';
import '../_shared/vacancy-requests.js';
import '../_shared/vacancy-patch.js';
import '../_shared/vacancy-desk-puzzles.js';
import '../_shared/vacancy-desk.js';
import '../_shared/vacancy-spare-stays.js';
import '../_shared/vacancy-spare-market.js';
import '../_shared/vacancy-north-road.js';
import '../_shared/vacancy-spare-staff.js';
import '../_shared/vacancy-homes.js';
import '../_shared/vacancy-fronts.js';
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
      create: ({ now }) => ({ minute: 0, syncedAt: now, participants: 0, rng: 12345, shopSeed: 123, lootSeed: 456 }),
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
  check(replay.state.shopSeed, undefined);
  check(replay.state.lootSeed, undefined);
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
    { type: 'raid', verb: 'launch', target: 'bandit-0', loot: 999 },
    { type: 'raid', verb: 'launch', target: 'regime-0', freightCap: 0 },
    { ...pledge, raidWins: [] }, { ...pledge, supplies: 99 }, { ...pledge, crates: 0 },
  ]) check((await f.send(invalid)).status, 400);
  check(f.current().revision, 0);
});

Deno.test('raid paths accept only the owner’s route, branch and bounded digit answer', async () => {
  const f = fixture();
  const explore = { type: 'raid', verb: 'explore', target: 'watch-9', route: '0' };
  const solve = { ...explore, verb: 'solve', choice: '1', answer: '001' };
  for (const action of [explore, solve]) {
    check((await f.send({ ...action, playerId: clubId })).status, 403);
    for (const extra of [
      { type: 'raid ' }, { verb: action.verb + ' ' }, { target: undefined }, { target: ' watch-9' },
      { seed: 0 }, { variant: 1 }, { points: 3 }, { reward: 'favor' }, { gear: 'kit' }, { stat: 'Strength' },
      ...[undefined, 0, null, ['0'], '', '0 ', '-1', '3', '01'].map(route => ({ route })),
    ]) check((await f.send({ ...action, ...extra })).status, 400);
  }
  for (const invalid of [
    { ...explore, choice: '1' }, { ...explore, answer: '001' },
    { ...explore, verb: 'withdraw' }, { ...explore, verb: 'pledge', stat: 'Strength' },
    ...[undefined, 1, ['0'], '', '01', '2', '-1', '1 '].map(choice => ({ ...solve, choice })),
    ...[undefined, 1, ['1'], '', ' 1', '1\n', '2.0', '1e3', '0/1', '９', '9'.repeat(49)].map(answer => ({ ...solve, answer })),
  ]) check((await f.send(invalid)).status, 400);
  check(f.current().revision, 0);
  for (const route of ['0', '1', '2']) {
    for (const action of [
      { ...explore, route }, { ...solve, route }, { ...solve, route, choice: '0', answer: '1' },
      { ...solve, route, answer: '0'.repeat(48) },
    ]) {
      const valid = fixture();
      check((await valid.send(action)).status, 200);
      check(valid.current().priorAction?.playerId, playerId);
      for (const [key, value] of Object.entries(action)) check(valid.current().priorAction?.[key], value);
    }
  }
});

Deno.test('raid requests preserve the authenticated pledge and repair uses the shared town service', async () => {
  const f = fixture();
  const preflight = await handleVacancy(new Request('https://test/vacancy-state', { method: 'OPTIONS' }), f.services);
  check(preflight.status, 204);
  check(preflight.headers.get('X-Vacancy-Register'), '1');
  check(preflight.headers.get('X-Vacancy-Quotes'), '2');
  check(preflight.headers.get('X-Vacancy-Raids'), '2');
  check(preflight.headers.get('X-Vacancy-Progression'), '2');
  check(preflight.headers.get('X-Vacancy-Night-Line'), '1');
  check(preflight.headers.get('X-Vacancy-Paths'), '1');
  check(preflight.headers.get('Access-Control-Expose-Headers')?.split(', ').includes('X-Vacancy-Paths'), true);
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
    for (const gear of ['kit', 'Pocket lamp', 'Storm lantern', 'sling', 'lantern']) {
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

Deno.test('concurrent route choices freeze one encounter per pledged survivor across devices', async () => {
  const { send, request, second, revision, current } = await sharedFixture();
  const saved = current();
  if (!saved) throw Error('Missing persisted state');
  saved.syncedAt = Date.now();
  const launch = await send(playerId, { type: 'raid', verb: 'launch', target: 'bandit-0' });
  const target = launch.colony.town.raid.id;
  const explore = { type: 'raid', verb: 'explore', target, route: '0' };
  check((await request(second, explore)).status, 409);
  check((await request(second, { ...explore, playerId })).status, 403);
  const version = revision();
  const attempts = [explore, { ...explore, route: '1' }];
  const ids = [requestId, crypto.randomUUID()];
  const responses = await Promise.all(attempts.map((action, i) => request(playerId, action, ids[i])));
  check(responses.map(r => r.status).sort().join(), '200,409');
  const accepted = responses.findIndex(r => r.ok);
  const { state } = await responses[accepted].json();
  const [trip] = state.colony.town.raid.trails;
  check(trip.playerId, playerId);
  check(trip.route, accepted);
  check((await request(playerId, attempts[accepted], ids[accepted])).status, 200);
  check((await request(playerId, attempts[1 - accepted], ids[accepted])).status, 409);
  check((await request(playerId, attempts[accepted])).status, 409);
  check(revision(), version + 1);

  // Members can use the same request ID without sharing a path or rerolling a teammate’s encounter.
  await send(second, { type: 'raid', verb: 'pledge', target, stat: 'Charisma' });
  check((await request(second, { ...explore, route: '2' }, ids[accepted])).status, 200);
  const { trails } = (await send(playerId)).colony.town.raid;
  check(trails.length, 2);
  check(JSON.stringify(trails.find((t: RaidTrip) => t.playerId === playerId)), JSON.stringify(trip));
  check(trails.find((t: RaidTrip) => t.playerId === second).route, 2);
  check(revision(), version + 3);
});

type RaidTrip = { playerId: string; route: number; variant: number; seed: number };
function pathAnswer(trip: RaidTrip, choice: number) {
  const { VacancyRaids, VacancyRaidPuzzles: puzzles } = globalThis as unknown as {
    VacancyRaids: { challenge(trip: RaidTrip, choice: number): { kind: string; seed: number } };
    VacancyRaidPuzzles: {
      valid(kind: string, seed: number, answer: string): boolean;
      hint(kind: string, seed: number, picks: string): number;
    };
  };
  const { kind, seed } = VacancyRaids.challenge(trip, choice);
  let picks = kind === 'signal' ? '' : '0'.repeat(kind === 'cargo' ? 8 : 9);
  for (let i = 0; i < 10; i++) {
    if (puzzles.valid(kind, seed, picks)) return picks;
    const turn = puzzles.hint(kind, seed, picks);
    picks = kind === 'signal' ? picks + turn : picks.slice(0, turn) + '1' + picks.slice(turn + 1);
  }
  throw Error('Could not solve the raid puzzle using its hints');
}

Deno.test('only one valid path solution survives races, withdrawal and offline settlement', async () => {
  const { send, request, second, revision, current } = await sharedFixture();
  const saved = current();
  if (!saved) throw Error('Missing persisted state');
  saved.syncedAt = Date.now();
  const { colony } = await send(playerId, { type: 'raid', verb: 'launch', target: 'bandit-2' });
  const target = colony.town.raid.id;
  const explore = { type: 'raid', verb: 'explore', target, route: '0' };
  const { trails: [trip] } = (await send(playerId, explore)).colony.town.raid;
  const solves = [0, 1].map(i => ({ ...explore, verb: 'solve', choice: String(i), answer: pathAnswer(trip, i) }));
  const version = revision();
  check((await request(second, { ...solves[0], playerId })).status, 403);
  check((await request(second, solves[0])).status, 409);
  check((await request(playerId, { ...solves[0], route: '2' })).status, 409);
  check((await request(playerId, { ...solves[0], answer: '99' })).status, 409);
  check((await request(playerId, { ...solves[0], answer: solves[1].answer })).status, 409);
  check(revision(), version);
  const ids = [requestId, crypto.randomUUID()];
  const attempts = await Promise.all(solves.map((action, i) => request(playerId, action, ids[i])));
  check(attempts.map(r => r.status).sort().join(), '200,409');
  const winner = attempts.findIndex(r => r.ok);
  check((await request(playerId, solves[winner], ids[winner])).status, 200);
  check((await request(playerId, solves[winner])).status, 409);
  check((await request(playerId, solves[1 - winner], ids[winner])).status, 409);
  check(revision(), version + 1);
  await send(playerId, { type: 'raid', verb: 'withdraw', target });
  await send(playerId, { type: 'raid', verb: 'pledge', target, stat: 'Strength' });
  check((await request(playerId, explore)).status, 409);
  check((await request(playerId, solves[1 - winner])).status, 409);
  const raid = (await send(second)).colony.town.raid;
  check(raid.trails.length, 1);
  check(raid.trails[0].choice, winner);
  check(winner === 0 ? raid.trails[0].points === 2 : [1, 3].includes(raid.trails[0].points), true);
  const active = current();
  if (!active) throw Error('Missing active raid');
  active.syncedAt -= (raid.endsAt - active.minute) * 60000;
  const finished = await Promise.all([send(second), send(playerId)]);
  for (const result of finished) {
    check(result.colony.town.raid, undefined);
    check(result.reports.filter((r: { eventId: string }) => r.eventId === target).length, 2);
    const { raidResult } = result.reports.find((r: { eventId: string }) => r.eventId === target);
    check(raidResult.points, raid.crew[0].points + raid.trails[0].points);
    check(raidResult.trails.length, 1);
    check(raidResult.trails[0].choice, winner);
    check(raidResult.trails[0].seed, undefined);
    check(raidResult.trails[0].answer, undefined);
  }
  check((await request(playerId, solves[1 - winner])).status, 409);
  check((await request(playerId, solves[winner], ids[winner])).status, 200);
  check(revision(), version + 4);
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

Deno.test('only the owner can choose a level, spend an item or buy a listed item at the server price', async () => {
  const f = fixture();
  const upgrade = { type: 'upgrade', stat: 'Energy' };
  const item = { type: 'item', target: 'mint' };
  const buy = { type: 'hub', verb: 'buy', target: 'mint/9' };
  for (const action of [upgrade, item, buy]) {
    check((await f.send({ ...action, playerId: clubId })).status, 403);
    check((await f.send({ ...action, amount: 4 })).status, 400);
    check((await f.send({ ...action, type: action.type + ' ' })).status, 400);
  }
  for (const invalid of [
    { ...upgrade, stat: 'Luck' }, { ...upgrade, stat: ' Energy' }, { ...upgrade, stat: ['Energy'] },
    { ...upgrade, points: 4 }, { ...upgrade, stat: 'constructor' },
    { ...item, target: 'lantern' }, { ...item, target: 'sling' }, { ...item, target: 'mint ' },
    { ...item, energy: 4 }, { ...item, target: '__proto__' },
    { ...buy, price: 0 }, { ...buy, stock: ['lantern'] }, { ...buy, verb: ' buy' },
    ...['', 'mint', 'mint/-2', 'mint/09', 'mint/0/1', 'mint/0.0', 'mint/1e2',
      'mint/9007199254740992', 'mint/3\u0000', 'winch/9', 'constructor/1'].map(target => ({ ...buy, target })),
  ]) check((await f.send(invalid)).status, 400);
  check(f.current().revision, 0);
  for (const action of [
    ...['Energy', 'Strength', 'Dexterity', 'Intelligence', 'Composure', 'Charisma'].map(stat => ({ ...upgrade, stat })),
    ...['mint', 'coffee', 'meal', 'tonic', 'bandage', 'map', 'padding', 'winch', 'bell'].map(target => ({ ...item, target })),
    ...['mint', 'coffee', 'meal', 'tonic', 'bandage', 'map', 'padding', 'lantern'].map(id => ({ ...buy, target: id + '/9' })),
  ]) {
    const example = fixture();
    check((await example.send(action)).status, 200);
    check(example.current().priorAction?.playerId, playerId);
    for (const [key, value] of Object.entries(action)) check(example.current().priorAction?.[key], value);
  }
});

type Survivor = {
  id: string; points: number; maxEnergy: number; energy: number; salvage: number; pack: Record<string, number>;
};
type TradingTown = {
  levels: { trade: number };
  shop?: { rotation: number; stock: string[]; buyer?: string };
};
Deno.test('a new depot initializes once even on two simultaneous same-minute reads and hides its future rolls', async () => {
  const { send, second, revision, current } = await sharedFixture();
  const saved = current();
  if (!saved) throw Error('Missing persisted state');
  saved.syncedAt = Date.now();
  const { town } = saved.colony as { town: TradingTown };
  town.levels.trade = 2;
  delete town.shop;
  delete saved.shopSeed;
  const version = revision();
  const views = await Promise.all([send(playerId), send(second), send(playerId)]);
  const persisted = current();
  if (!persisted) throw Error('Missing new stock');
  const shop = (persisted.colony as { town: TradingTown }).town.shop;
  check(shop?.rotation, Math.floor(saved.minute / 60));
  check(typeof persisted.shopSeed, 'number');
  for (const view of views) {
    check(JSON.stringify(view.colony.town.shop), JSON.stringify(shop));
    check(view.shopSeed, undefined);
    check(view.lootSeed, undefined);
    check(view.rng, undefined);
  }
  check(revision(), version + 1);
});

Deno.test('only one member pays for the shared legendary and a replay cannot charge the winner again', async () => {
  const { send, request, second, current, revision } = await sharedFixture();
  const saved = current();
  if (!saved) throw Error('Missing persisted state');
  saved.syncedAt = Date.now();
  const { town } = saved.colony as { town: TradingTown };
  town.levels.trade = 2;
  const rotation = Math.floor(saved.minute / 60);
  town.shop = { rotation, stock: ['mint', 'coffee', 'bandage', 'lantern'] };
  saved.shopSeed = 10;
  for (const p of saved.survivors as Survivor[]) p.salvage = 99;
  const purchase = { type: 'hub', verb: 'buy', target: 'lantern/' + rotation };
  check((await request(playerId, { ...purchase, target: 'lantern/' + (rotation + 1) })).status, 409);
  const version = revision();
  const players = [playerId, second];
  const responses = await Promise.all(players.map(id => request(id, purchase, requestId)));
  check(responses.map(r => r.status).sort().join(), '200,409');
  const winner = players[responses.findIndex(r => r.ok)];
  const loser = players.find(id => id !== winner)!;
  check((await request(winner, purchase, requestId)).status, 200);
  check((await request(loser, purchase)).status, 409);
  check((await request(winner, { ...purchase, target: 'mint/' + rotation }, requestId)).status, 409);
  const after = await send(loser);
  check(revision(), version + 1);
  check(after.colony.town.shop.buyer, winner);
  const { items } = (globalThis as unknown as { VacancyLoot: { items: { lantern: { price: number } } } }).VacancyLoot;
  for (const p of after.survivors as Survivor[]) {
    check(p.salvage, p.id === winner ? 99 - items.lantern.price : 99);
    check(p.pack.lantern ?? 0, Number(p.id === winner));
  }
});

Deno.test('multiple tabs spend a single level choice and a single energy item at most once', async () => {
  const { send, request, second, current, revision } = await sharedFixture();
  const saved = current();
  if (!saved) throw Error('Missing persisted state');
  saved.syncedAt = Date.now();
  const p = (saved.survivors as Survivor[]).find(v => v.id === playerId)!;
  p.points = 1;
  p.energy = 1;
  p.pack.mint = 1;
  const version = revision();
  const use = { type: 'item', target: 'mint' };
  const level = { type: 'upgrade', stat: 'Energy' };
  const attempts = await Promise.all([request(playerId, use, requestId), request(playerId, use, requestId)]);
  for (const response of attempts) check(response.status, 200);
  check((await request(playerId, use)).status, 409);
  check((await request(second, use)).status, 409);
  const used = await send(playerId);
  const consumed = (used.survivors as Survivor[]).find(v => v.id === playerId)!;
  check(consumed.pack.mint ?? 0, 0);
  check(consumed.energy, 2);
  const choices = await Promise.all([request(playerId, level), request(playerId, level)]);
  check(choices.map(r => r.status).sort().join(), '200,409');
  const after = await send(second);
  const upgraded = (after.survivors as Survivor[]).find(v => v.id === playerId)!;
  check(upgraded.maxEnergy, 4.25);
  check(upgraded.points, 0);
  check(revision(), version + 2);
});

Deno.test('loading an old survivor preserves unspent levels, balances and the converted pack across devices', async () => {
  const { send, second, current, revision } = await sharedFixture();
  const saved = current();
  if (!saved) throw Error('Missing persisted state');
  saved.syncedAt = Date.now();
  const legacy = (saved.survivors as Partial<Survivor>[]).find(v => v.id === playerId)!;
  legacy.points = 2;
  legacy.salvage = 11;
  delete legacy.maxEnergy;
  delete legacy.pack;
  delete saved.lootSeed;
  const version = revision();
  for (const view of [await send(second), await send(playerId)]) {
    const p = (view.survivors as Survivor[]).find(v => v.id === playerId)!;
    check(p.maxEnergy, 4);
    check(p.points, 8);
    check(p.salvage, 11);
    check(Object.keys(p.pack).length, 0);
    check(view.lootSeed, undefined);
  }
  check(typeof current()?.lootSeed, 'number');
  check(revision(), version + 1);
});

Deno.test('returning members initialize shared calls and motel requests once without changing their survivors', async () => {
  const { send, second, current, revision } = await sharedFixture();
  const saved = current();
  if (!saved) throw Error('Missing persisted state');
  saved.syncedAt = Date.now();
  const colony = saved.colony as Record<string, unknown>;
  delete colony.line;
  delete colony.requests;
  const version = revision();
  const readers = [playerId, second, playerId];
  const views = await Promise.all(readers.map(id=>send(id)));
  check(revision(), version + 1);
  const persisted = current()?.colony as Record<string, unknown>;
  check(JSON.stringify(current()?.survivors),JSON.stringify(saved.survivors));
  for (const key of ['line', 'requests']) {
    check(!!persisted[key], true);
    for (const [i,view] of views.entries()) {
      check(JSON.stringify(view.colony[key]), JSON.stringify(persisted[key]));
      const visible=structuredClone(saved.survivors) as Record<string,unknown>[];
      for(const survivor of visible)if(survivor.id!==readers[i]){
        delete survivor.reportRead;
        delete survivor.firstKeyAt;
        delete survivor.lastVisit;
        delete survivor.staff;
        delete survivor.north;
        const home = survivor.home as Record<string, unknown>;
        delete home.owned;
        delete home.restDay;
      }
      check(JSON.stringify(view.survivors), JSON.stringify(visible));
    }
  }
});

type SharedState = NonNullable<Awaited<ReturnType<VacancyServices['snapshot']>>['state']>;
type LineJob = { id: string; line: string; difficulty: number; stage: number; channel: number };
const { ColonyEngine, VacancyWorld } = globalThis as unknown as {
  ColonyEngine: {
    MISSIONS: LineJob[];
    availableSupplies(state: SharedState): number;
    booking(state: SharedState, playerId: string, missionId: string): string;
    night(state: SharedState): { short: number; due: number };
    budgetKey(forecast: { short: number; due: number }): string;
  };
  VacancyWorld: {
    visible(state: SharedState, job: LineJob): boolean;
    projectKey(state: SharedState, buildingId: string): string;
    act(state: SharedState, action: Record<string, string>, free: number, record: () => void): void;
  };
};
function lineJobs(state: SharedState) {
  return ColonyEngine.MISSIONS.filter(m => m.line && VacancyWorld.visible(state, m));
}

Deno.test('Night Line serializes opposing choices, retries and offline resolution across club members', async () => {
  const { send, request, second, current, revision } = await sharedFixture();
  const saved = current();
  if (!saved) throw Error('Missing persisted state');
  saved.syncedAt = Date.now();
  saved.rng = 1550; // Two sixes, so the crew can see and settle a branch with starter skills.
  const opening = lineJobs(saved).sort((a, b) => a.difficulty - b.difficulty)[0];
  const sameCall = (m: LineJob) => m.line === opening.line;
  const routes = ColonyEngine.MISSIONS.filter(m => sameCall(m) && m.stage);
  const choices = routes.map(m => m.id);
  check(choices.length, 2);
  const join = (missionId: string) => ({ type: 'join', missionId });
  const start = revision();
  for (const id of choices) check((await request(second, join(id))).status, 409);
  check(revision(), start);
  const response = await request(playerId, join(opening.id), requestId);
  check(response.status, 200);
  check(response.headers.get('X-Vacancy-Night-Line'), '1');
  check((await request(playerId, join(opening.id), requestId)).status, 200);
  check(revision(), start + 1);

  async function returnOffline(id: string, reader=second) {
    const active = current();
    if (!active) throw Error('Missing persisted state');
    const runs = active.runs as Record<string, { endsAt: number }>;
    active.syncedAt -= (runs[id].endsAt - active.minute) * 60000;
    const before = revision();
    const views = await Promise.all([send(second), send(playerId)]);
    check(revision(), before + 1);
    for (const view of views) {
      check(view.runs[id], undefined);
      check(view.reports.filter((r: { missionId: string }) => r.missionId === id).length, 1);
    }
    check(JSON.stringify(views[0].colony), JSON.stringify(views[1].colony));
    return views[reader===second?0:1];
  }

  const first = await returnOffline(opening.id);
  check(lineJobs(first).filter(sameCall).map(m => m.id).join(), choices.join());
  check((await request(second, join(opening.id))).status, 409);
  const members = [playerId, second];
  const ids = [crypto.randomUUID(), crypto.randomUUID()];
  const before = revision();
  const attempts = await Promise.all(members.map((p, i) => request(p, join(choices[i]), ids[i])));
  check(attempts.map(r => r.status).sort().join(), '200,409');
  check(revision(), before + 1);
  const accepted = attempts.findIndex(r => r.ok);
  const selected = choices[accepted];
  const committed = await send(second);
  check(committed.runs[choices[1 - accepted]], undefined);
  check(committed.runs[selected].crew[0].playerId, members[accepted]);
  const end = await returnOffline(selected,members[accepted]);
  check(lineJobs(end).some(sameCall), false);
  const { album, channels } = end.colony.line;
  check(channels[opening.channel].cleared, 1);
  check(album[opening.line].ends[routes[accepted].stage - 1], 1);
  check(album[opening.line].ends[routes[1 - accepted].stage - 1], 0);
  const replay = await request(members[accepted], join(selected), ids[accepted]);
  check(replay.status, 200);
  check((await request(members[1 - accepted], join(choices[1 - accepted]))).status, 409);
  check(revision(), before + 2);
  check(JSON.stringify((await replay.json()).state), JSON.stringify(end));
});

Deno.test('switchboard only accepts canonical board serials and quarter-turn layouts from the owner', async () => {
  const f = fixture();
  const patch = { type: 'patch', target: '0/132203112' };
  check((await f.send({ ...patch, playerId: clubId })).status, 403);
  for (const invalid of [
    { type: 'patch' }, { ...patch, type: 'patch ' }, { ...patch, solved: 5 },
    { ...patch, paid: 0 }, { ...patch, reward: 99 }, { ...patch, target: [patch.target] },
    ...['', '0/', '/132203112', '-1/132203112', '01/132203112', '00/132203112', '0.1/132203112',
      '1000000000/132203112', '0/432203112', '0/132203112/', '0/132203112 ', '0/132203112\n',
      ...[8, 10, 15, 17, 24, 26].map(n => '0/' + '2'.repeat(n)),
    ].map(target => ({ ...patch, target })),
  ]) check((await f.send(invalid)).status, 400);
  check(f.current().revision, 0);
  for (const target of [patch.target, '1/' + '1'.repeat(16), '999999999/' + '3'.repeat(25)]) {
    const valid = fixture();
    check((await valid.send({ type: 'patch', target })).status, 200);
    check(valid.current().priorAction?.playerId, playerId);
    check(valid.current().priorAction?.target, target);
  }
});

Deno.test('switchboard checks the current puzzle and awards one personal payout across races and retries', async () => {
  const { request, send, second, current, revision } = await sharedFixture();
  const saved = current();
  if (!saved) throw Error('Missing persisted state');
  saved.syncedAt = Date.now();
  const before = revision();
  const patch = { type: 'patch', target: '0/132203112' };
  for (const target of ['0/000000000', '0/' + '1'.repeat(16), '1/132203112']) {
    check((await request(playerId, { type: 'patch', target })).status, 409);
  }
  check(revision(), before);
  const ids = [requestId, crypto.randomUUID()];
  const attempts = await Promise.all(ids.map(id => request(playerId, patch, id)));
  check(attempts.map(r => r.status).sort().join(), '200,409');
  const accepted = ids[attempts.findIndex(r => r.ok)];
  check((await request(playerId, patch, accepted)).status, 200);
  check((await request(playerId, patch)).status, 409);
  check((await request(playerId, { ...patch, target: '1/132203112' }, accepted)).status, 409);
  check(revision(), before + 1);
  const reload = await send(second);
  const owner = reload.survivors.find((p: Survivor) => p.id === playerId);
  const neighbor = reload.survivors.find((p: Survivor) => p.id === second);
  check(owner.patch.solved, 1);
  check(owner.salvage, 1);
  check(neighbor.patch, undefined);
  check(neighbor.salvage, 0);
  // Receipts are scoped to the signed-in player, even for the same first board.
  check((await request(second, patch, accepted)).status, 200);
  const results = await send(playerId);
  for (const p of results.survivors) {
    check(p.patch.solved, 1);
    check(p.salvage, 1);
  }
  check(revision(), before + 2);
});

Deno.test('desk accepts only the authenticated member’s bounded button tape', async () => {
  const f = fixture();
  const job = {type:'desk', kind:'keys', ticket:'0', moves:'0A3F', shift:'-'};
  check((await f.send({...job, playerId:clubId})).status,403);
  for (const invalid of [
    {...job,minutes:5}, {...job,reward:'scrap'}, {...job,endsAt:0}, {...job,supplied:true},
    {...job,type:'desk '}, {...job,kind:'map'}, {...job,kind:'constructor'},
    {...job,ticket:'01'}, {...job,ticket:1}, {...job,shift:'ferry@never'}, {...job,shift:undefined},
    ...['','0ax','0F\n','A'.repeat(65), '012 '].map(moves => ({...job,moves})),
  ]) check((await f.send(invalid)).status,400);
  check(f.current().revision,0);
  const result = await f.send(job);
  check(result.headers.get('X-Vacancy-Desk'),'1');
  check(result.status,200);
  check(f.current().priorAction?.playerId,playerId);
});

Deno.test('a racing desk solution cuts a shared shift once and a receipt retry cannot pay again', async () => {
  const { send, request, current, revision, second } = await sharedFixture();
  const { VacancyDesk: D, VacancyDeskPuzzles: P } = globalThis as unknown as {
    VacancyDesk: {
      quote(s: unknown, p: unknown): {shift:string};
      board(s: unknown, p: unknown, kind: string): unknown;
    };
    VacancyDeskPuzzles: { solve(b:unknown):string };
  };
  await send(playerId,{type:'join',missionId:'depot',role:'repair'});
  await send(second,{type:'join',missionId:'depot',role:'route'});
  const saved = current();
  if (!saved) throw Error('No shared crew');
  saved.syncedAt = Date.now() - 31 * 60_000;
  const state = await send(playerId);
  const player = state.survivors.find((p: Survivor) => p.id === playerId);
  const shift = D.quote(state,player).shift;
  const job = (kind:string) => ({type:'desk',kind,ticket:'0',shift,moves:P.solve(D.board(state,player,kind))});
  const initial = revision();
  check((await request(playerId,{...job('route'),moves:'0'})).status,409);
  const ids = [crypto.randomUUID(),crypto.randomUUID()];
  const results = await Promise.all(ids.map(id => request(playerId,job('route'),id)));
  check(results.map(r=>r.status).sort().join(),'200,409');
  const receipt = ids[results.findIndex(r=>r.ok)];
  check((await request(playerId,job('route'),receipt)).status,200);
  check((await request(playerId,job('water'),receipt)).status,409);
  check(revision(),initial+1);
  await Promise.all([send(playerId,job('water')),send(playerId,job('keys'))]);
  const reload = await send(second);
  check(reload.runs.depot.endsAt,state.runs.depot.endsAt-12);
  check(reload.runs.depot.departsAt,state.runs.depot.departsAt);
  check(reload.colony.supplies,state.colony.supplies+1);
  const owner = reload.survivors.find((p: Survivor) => p.id === playerId);
  check(owner.desk.cards,1);
  // Only the key holder can place personal pages on the film timeline.
  check(owner.desk.pageTimes,undefined);
  check(owner.firstKeyAt,undefined);
  const ownView = await send(playerId);
  const self = ownView.survivors.find((p: Survivor) => p.id === playerId);
  check(Number.isFinite(self.firstKeyAt),true);
  check(self.desk.pageTimes[1],reload.minute);
  check(owner.salvage,player.salvage+1);
  check(owner.energy,player.energy);
  check(reload.survivors.find((p: Survivor) => p.id === second).desk,undefined);
  check(reload.rng,undefined);
});

Deno.test('journal read positions are private, cannot skip future reports and survive retries', async () => {
  const { request, send, second, current, revision } = await sharedFixture();
  await send(playerId, { type:'join', missionId:'cistern' });
  const s=current();
  if(!s)throw Error('Missing shift');
  s.syncedAt-=60*60_000;
  const reportId=(await send(playerId)).reports[0].id;
  const item={type:'readReceipt',reportId};
  const all={type:'readReports',reportId};
  check((await request(second,{ ...item, playerId })).status,403);
  check((await request(playerId,{ ...item, reportId:'r0007' })).status,400);
  check((await request(playerId,{ ...all, reportId:'r90001' })).status,409);
  check((await request(playerId,{ ...all, through:'100' })).status,400);
  const before=revision();
  type Member = {id:string};
  for(const response of await Promise.all([request(playerId,item,requestId),request(playerId,item,requestId)]))
    check(response.status,200);
  check(revision(),before+1);
  const owner=await send(playerId);
  check(owner.survivors.find((p:Member)=>p.id===playerId).reportRead.seen[0],reportId);
  const peer=await send(second);
  check(peer.survivors.find((p:Member)=>p.id===playerId).reportRead,undefined);
  check(peer.survivors.find((p:Member)=>p.id===second).reportRead.seen.length,0);
  const after=await send(playerId,all);
  check(after.survivors.find((p:Member)=>p.id===playerId).reportRead.through,Number(reportId.slice(1)));
  check(after.colony.supplies,owner.colony.supplies);
  check(after.reports.length,owner.reports.length);
});

Deno.test('promotion dismissal only accepts a canonical report ID for the signed-in survivor', async () => {
  const f = fixture();
  const close = { type: 'dismissPromotion', reportId: 'r10' };
  check((await f.send({ ...close, playerId: clubId })).status, 403);
  for (const invalid of [
    { ...close, type: 'dismissPromotion ' }, { ...close, level: 7 }, { ...close, points: 8 },
    { ...close, promotion: null }, { ...close, missionId: 'ferry' },
    ...[undefined, 1, ['r1'], '', 'r', 'r0', 'r02', '1', 'r-1', ' r1', 'r1\n', 'r9007199254740992']
      .map(reportId => ({ ...close, reportId })),
  ]) check((await f.send(invalid)).status, 400);
  check(f.current().revision, 0);
  const accepted = await f.send(close);
  check(accepted.status, 200);
  check(accepted.headers.get('X-Vacancy-Moments'), '1');
  check(f.current().priorAction?.reportId, close.reportId);
  check(f.current().priorAction?.playerId, playerId);
});

Deno.test('offline promotions are private and persist until their owner dismisses them once across devices', async () => {
  const { request, send, current, second, revision } = await sharedFixture();
  await send(playerId, { type: 'join', missionId: 'depot', role: 'repair' });
  await send(second, { type: 'join', missionId: 'depot', role: 'route' });
  const saved = current();
  if (!saved) throw Error('Missing expedition');
  for (const p of saved.survivors as { xp: number }[]) p.xp = 5;
  saved.syncedAt = Date.now() - 150 * 60_000;
  const members = [playerId, second];
  const views = await Promise.all(members.map(who => send(who)));
  const reportId = views[0].reports[0].id;
  for (const [index, view] of views.entries()) {
    const owner = view.survivors.find((p: Survivor) => p.id === members[index]);
    const peer = view.survivors.find((p: Survivor) => p.id !== members[index]);
    check(owner.promotion.reportId, reportId);
    check(owner.promotion.level, 2);
    check(owner.promotion.from, 1);
    check(owner.points, 1);
    check(peer.level, 2);
    check('promotion' in peer, false);
  }
  const close = { type: 'dismissPromotion', playerId, reportId };
  const before = revision();
  check((await request(second, close)).status, 403);
  const results = await Promise.all([request(playerId, close, requestId), request(playerId, close, requestId)]);
  for (const result of results) check(result.status, 200);
  check(revision(), before + 1);
  check((await request(playerId, close, requestId)).status, 200);
  check((await request(playerId, { ...close, reportId: 'r999' }, requestId)).status, 409);
  check(revision(), before + 1);
  const reload = await send(playerId);
  for (const survivor of reload.survivors) {
    check(survivor.promotion, undefined);
    check(survivor.points, 1);
  }
  const peer = (await send(second)).survivors.find((p: Survivor) => p.id === second);
  check(peer.promotion.reportId, reportId);
  check((await send(second, { type: 'upgrade', stat: 'Energy' })).survivors
    .find((p: Survivor) => p.id === second).promotion, undefined);
});

type KeyOwner = { id: string; level: number; goods: {food: number}; salvage: number };
function registerFixture(state: SharedState) {
  // 09:00 club time. Leave the real clock and receipt protocol running.
  state.minute = 540;
  state.syncedAt = Date.now();
  delete state.calendar;
  const { ColonyCalendar } = globalThis as unknown as {
    ColonyCalendar: { attach(s: SharedState, zone: string, now: number, legacy: boolean): void }
  };
  ColonyCalendar.attach(state, 'UTC', state.syncedAt, true);
  const town = (state.colony as { town: { levels: { trade: number } } }).town;
  town.levels.trade = 2;
  for (const person of state.survivors as KeyOwner[]) {
    person.level = 2;
    person.goods.food = 2;
    person.salvage = 10;
  }
}

Deno.test('recheck the quoted haul and odds before charging a launch or reserving a favor', async () => {
  const { send, request, second, current, revision } = await sharedFixture();
  const third = '00000000-0000-4000-8000-000000000005';
  await send(third, { type: 'createSurvivor', name: 'Lee', background: 'guide', strength: 'Charisma' });
  const saved = current()!;
  registerFixture(saved);
  const c = saved.colony as { supplies: number; town: { favors: number } };
  c.supplies = 57;
  c.town.favors = 1;
  for (const p of saved.survivors as {id: string; raidWins?: number[]}[]) {
    if (p.id !== third) p.raidWins = [saved.minute - 150, saved.minute - 60];
  }
  type Site = {id: string; crew?: unknown[]};
  const { VacancyRaids: R } = globalThis as unknown as {
    VacancyRaids: {
      bases: Site[];
      best(person: unknown, site: Site): string;
      contribution(s: SharedState, site: Site, person: unknown, fields: Record<string,string>): unknown;
      booking(s: SharedState, site: Site, person: unknown, plan: unknown): string;
    };
  };
  function quote(s: SharedState, who: string, site: Site, fields?: Record<string,string>) {
    const p = (s.survivors as { id: string }[]).find(v => v.id === who);
    const plan = R.contribution(s, { crew: [], ...site }, p, fields ?? { stat: R.best(p, site) });
    return R.booking(s, site, p, plan);
  }
  const site = R.bases[2];
  const launch = { type: 'raid', verb: 'launch', target: site.id };
  const held = await send(third, { type: 'join', missionId: 'depot', role: 'repair' });
  const old = quote(held, playerId, site);
  const released = await send(third, { type: 'leave', missionId: 'depot' });
  const before = revision();
  check((await request(playerId, { ...launch, booking: 'x'.repeat(385) })).status, 400);
  check((await request(playerId, { ...launch, booking: old })).status, 409);
  check(revision(), before);
  const updated = { ...launch, booking: quote(released, playerId, site) };
  const ok = await request(playerId, updated, requestId);
  check(ok.status, 200);
  const open = (await ok.json()).state;
  check(open.colony.supplies, 56);
  const target = open.colony.town.raid.id;
  const pledge = { type: 'raid', verb: 'pledge', target, stat: 'Strength', favor: 'yes' };
  const guest = await send(third, { type: 'raid', verb: 'pledge', target, stat: 'Charisma' });
  const first = quote(guest, second, guest.colony.town.raid, pledge);
  const leave = { type: 'raid', verb: 'withdraw', target };
  check((await request(third, { ...leave, booking: first })).status, 400);
  const fresh = await send(third, leave);
  const version = revision();
  const stale = await request(second, { ...pledge, booking: first });
  check(stale.status, 409);
  check((await stale.json()).code, 'action_unavailable');
  check(revision(), version);
  const freshTerms = quote(fresh, second, fresh.colony.town.raid, pledge);
  const confirm = { ...pledge, booking: freshTerms };
  const pair = await Promise.all([request(second, confirm, requestId), request(second, confirm, requestId)]);
  for (const response of pair) {
    check(response.status, 200);
    const view = (await response.json()).state;
    check(view.colony.town.favors, 0);
    check(view.colony.town.raid.crew.length, 2);
  }
  check((await request(playerId, updated, requestId)).status, 200);
  check(revision(), version + 1);
});

// Win two real raids before checking a third site. The same history must reach
// both clients, even after a reload, with no client-provided payout fields.
for (const finish of ['pair', 'solo', 'newcomer']) {
  Deno.test('raid freight settles once across two loads and a retried pledge (' + finish + ')', async () => {
    const { send, request, second, current, revision } = await sharedFixture();
    const { VacancyRaids } = globalThis as unknown as {
      VacancyRaids: { haul(s: SharedState, event: unknown, id?: string): { supplies: number; crates: number } };
    };
    const saved = current()!;
    registerFixture(saved);
    const colony = saved.colony as { supplies: number; freight: { sent: number } };
    colony.supplies = 100;
    colony.freight.sent = 11;
    for (const p of saved.survivors as { stats: Record<string, number> }[]) {
      Object.assign(p.stats, { Strength: 4, Dexterity: 4, Intelligence: 4 });
    }
    const newcomer = '00000000-0000-4000-8000-000000000005';
    for (const site of ['regime-0', 'bandit-2', 'bandit-0']) {
      const last = site === 'bandit-0';
      const launch = await send(playerId, { type: 'raid', verb: 'launch', target: site });
      const raid = launch.colony.town.raid;
      const pledge = { type: 'raid', verb: 'pledge', target: raid.id, stat: raid.stat };
      const id = crypto.randomUUID();
      check((await request(second, pledge, id)).status, 200);
      if (last && finish === 'solo') await send(second, { type: 'raid', verb: 'withdraw', target: raid.id });
      if (last && finish === 'newcomer') {
        await send(newcomer, { type: 'createSurvivor', name: 'Lee', background: 'guide', strength: 'Charisma' });
        await send(newcomer, pledge);
      }
      const view = await send(second);
      const quote = VacancyRaids.haul(view, view.colony.town.raid);
      const split = last && finish === 'pair';
      check(quote.crates > 0, split);
      check(quote.supplies + quote.crates, raid.loot);
      const active = current()!;
      active.rng = 1550; // Roll a six for the solo finish and the hardest site.
      active.syncedAt -= (raid.endsAt - active.minute) * 60_000;
      const before = revision();
      // Simulate a lost pledge response arriving again as two phones reopen.
      const [first, peer, retry] = await Promise.all([send(playerId), send(second), request(second, pledge, id)]);
      check(retry.status, 200);
      for (const result of [first, peer, (await retry.json()).state]) {
        check(result.colony.town.raid, undefined);
        check(result.colony.supplies, launch.colony.supplies + quote.supplies);
        check(result.colony.freight.sent, 11 + quote.crates);
        check(result.colony.town.favors, Number(split));
        const wins = result.reports.filter((r: { eventId: string; outcome: string }) =>
          r.eventId === raid.id && r.outcome === 'Raid won');
        check(wins.length, 1);
        check(wins[0].freight?.amount ?? 0, quote.crates);
        if (split) check(wins[0].freight.supplies, quote.supplies);
        else check(wins[0].freight, undefined);
      }
      check(revision(), before + 1);
    }
  });
}

Deno.test('Spare Keys authenticates the owner, serializes the last kitchen slot, and never repeats a paid duty', async () => {
  const { request, send, current, second, revision } = await sharedFixture();
  registerFixture(current()!);
  const order = (op: string, target: string) => ({ type: 'staff', op, target });
  const key = order('key', '1');
  const original = revision();
  check((await request(playerId, { ...key, playerId: second })).status, 403);
  check((await request(playerId, { ...key, price: '0' })).status, 400);
  check((await request(playerId, order('key', 'a'.repeat(513)))).status, 400);
  check((await request(playerId, order('dispatch','[]'))).status, 409);
  check(revision(), original);
  for (const id of [playerId, second]) {
    await send(id, key);
    await send(id, order('hire', 'w3'));
  }
  const batch = order('dispatch', JSON.stringify([{id:'w3',post:'supper',pay:'food'}]));
  const members = [playerId, second];
  const results = await Promise.all(members.map(id => request(id,batch,requestId)));
  check(results.map(r => r.status).sort().join(), '200,409');
  const first = members[results.findIndex(r => r.ok)];
  const other = members.find(id => id !== first)!;
  const replay = await request(first,batch,requestId);
  check(replay.status, 200);
  const snap = (await replay.json()).state;
  const owner = snap.survivors.find((p: KeyOwner) => p.id === first);
  check(owner.goods.food, 1);
  check(owner.staff.jobs.length, 1);
  check(snap.survivors.find((p: KeyOwner) => p.id === other).staff, undefined);
  check((await request(first,key,requestId)).status, 409);
  const stored = current()!;
  stored.staffDraws = { privateRoll: 3 };
  stored.staffSeed = 123;
  stored.syncedAt -= 61 * 60000;
  const [a,b] = await Promise.all([send(first),send(other)]);
  for (const state of [a,b]) {
    check(state.staffDraws,undefined);
    check(state.staffSeed,undefined);
    check(state.staff.kitchen.ready,true);
  }
  check(a.survivors.find((p: KeyOwner) => p.id === first).staff.duties,1);
  check(b.survivors.find((p: KeyOwner) => p.id === other).goods.food,2);
  check(b.survivors.find((p: KeyOwner) => p.id === first).staff,undefined);
  check(current()!.staffSeed,123);
});

Deno.test('North Road hides each ballot, closes once and refunds unclaimed aid during offline catch-up', async () => {
  const { request, send, current, second } = await sharedFixture();
  registerFixture(current()!);
  const decision = (op: string, target: string) => ({type:'north',op,target});
  check((await request(playerId,{ ...decision('vote','shelter'), winner:'allied' })).status,400);
  check((await request(second,decision('vote','shelter'))).status,409);
  for (const id of [playerId,second]) {
    await send(id,decision('route','9'));
    await send(id,decision('inspect','marigold'));
    await send(id,decision('answer','listen'));
    await send(id,decision('vote','shelter'));
  }
  const view = await send(playerId,decision('pledge','food'));
  check(view.survivors.find((p: KeyOwner) => p.id === second).north,undefined);
  check(view.north.counts,undefined);
  check(view.survivors.find((p: KeyOwner) => p.id === playerId).goods.food,1);
  const saved = current()!;
  saved.syncedAt -= (view.north.deadline - view.minute) * 60000;
  const [a,b] = await Promise.all([send(playerId),send(second)]);
  for(const state of [a,b]) {
    check(state.north.ending,'allied');
    check(state.north.counts.shelter,2);
    check(state.survivors.find((p: KeyOwner) => p.id === playerId).goods.food,2);
    check(state.reports.filter((r: {outcome:string}) => r.outcome === 'Voting closed').length,1);
  }
  check((await request(playerId,decision('vote','close'))).status,409);
});

Deno.test('Trading post retries transfer one reserved tool and a single payment between the named members', async () => {
  const { send, request, current, second } = await sharedFixture();
  registerFixture(current()!);
  const act = (op: string, target: string) => ({type:'market',op,target});
  const purchase = await send(playerId,act('buy','pencil/0'));
  const item = purchase.survivors.find((p: KeyOwner) => p.id === playerId).market.locker[0];
  const offer = await send(playerId,act('offer',item.serial+'-2/2/'+second));
  const accept = act('accept',offer.market.offers[0].id);
  check((await request(playerId,accept)).status,409);
  const attempts = await Promise.all([request(second,accept,requestId),request(second,accept,requestId)]);
  check(attempts.every(r=>r.ok),true);
  const snap = await send(second);
  check(snap.market.offers.length,0);
  const buyer = snap.survivors.find((p: KeyOwner) => p.id === second);
  check(buyer.market.locker.length,1);
  check(buyer.market.locker[0].id,'pencil');
  check(buyer.salvage,8);
  const seller = snap.survivors.find((p: KeyOwner) => p.id === playerId);
  check(seller.salvage,9);
  check(seller.market,undefined);
  check((await request(second,accept)).status,409);
});

Deno.test('parking a key is private and idempotent and only its holder can recover it', async () => {
  const { send, second, request } = await sharedFixture();
  const original = await send(playerId);
  const no = original.survivors.find((p:{id:string}) => p.id === playerId).keyNo;
  const action = {type:'roomKey',op:'leave',key:String(no)};
  check((await request(second, {...action, playerId})).status,403);
  check((await request(second, action)).status,409);
  for(let i=0;i<2;i++)check((await request(playerId, action, requestId)).status,200);
  const view = await send(second);
  check(view.resting,undefined);
  check(view.roomOffer.saved,null);
  check(view.survivors.length,1);
  const own = await send(playerId);
  check(own.roomOffer.saved.keyNo,no);
  check(own.resting,undefined);
  check((await request(second,{...action,op:'return'})).status,409);
  const back = await send(playerId,{...action,op:'return'});
  check(back.survivors.length,2);
  check(back.survivors.at(-1).keyNo,no);
});

Deno.test('two new members racing for the last room cannot overfill it', async () => {
  const { send, request } = await sharedFixture();
  const action = {type:'createSurvivor',name:'Lin',background:'guide',strength:'Strength'};
  for(let i=0;i<21;i++)await send(crypto.randomUUID(),action);
  const arrivals=await Promise.all([request(crypto.randomUUID(),action),request(crypto.randomUUID(),action)]);
  check(arrivals.map(r=>r.status).sort().join(), '200,409');
  check((await send(playerId)).survivors.length,24);
});

Deno.test('observation batches are private, server-generated and replaced when a revision changes', async () => {
  const f = fixture();
  const batches: number[][] = [];
  const commit = f.services.commit;
  let attempts = 0;
  f.services.rules.apply = (state, action, _now, events) => {
    check(action.playerId, playerId);
    check(action.verb, 'roadSign');
    events?.push({ kind: 'project', minute: ++attempts, supplies: 22, spent: 5 });
    return { ...state, colony: { roadSign: { daily: [playerId, 'other'] } } };
  };
  f.services.commit = (...args) => {
    batches.push(args[6].map(e => Number(e.minute)));
    return commit(...args);
  };
  const a = { type: 'hub', verb: 'roadSign', target: '1/3/27/6' };
  check((await f.send({ ...a, events: [{ kind: 'project', spent: 0 }] })).status, 400);
  check((await f.send({ ...a, target: '1/6/27/6' })).status, 400);
  const response = await f.send(a);
  check(response.headers.get('X-Vacancy-Observations'), '1');
  const body = await response.json();
  check(body.state.colony.roadSign.daily.join(), playerId);
  check(body.state.events, undefined);
  check(body.observations, undefined);
  check(JSON.stringify(f.current().state?.colony).includes('other'), true);
  check((await f.send(a)).status, 200);
  check(JSON.stringify(batches), '[[1],[2]]');
});

Deno.test('one depot truck per motel even across simultaneous members and a lost reply', async () => {
  const { request, send, current, second } = await sharedFixture();
  const saved = current();
  if (!saved) throw Error('Missing persisted state');
  saved.syncedAt = Date.now();
  const colony = saved.colony as {supplies:number;freight:{sent:number}};
  colony.supplies = 46;
  colony.freight.sent = 10;
  const W = (globalThis as unknown as {
    VacancyWorld: {freightPlan(s: unknown, free: number): {target:string}};
  }).VacancyWorld;
  const action = {type:'hub',verb:'freight',target:W.freightPlan(saved,46).target};
  check((await request(playerId,{...action,amount:'1'})).status,400);
  check((await request(second,{...action,target:'free'})).status,400);
  check((await request(playerId,{...action,target:action.target+'0'})).status,409);
  const buyers = [playerId,second].map(who=>({who,id:crypto.randomUUID()}));
  const responses = await Promise.all(buyers.map(({who,id})=>request(who,action,id)));
  check(responses.map(r=>r.status).sort().join(),'200,409');
  const winner = buyers[responses.findIndex(r=>r.ok)];
  check((await request(winner.who,action,winner.id)).status,200);
  for(const who of [playerId,second]){
    const result = await send(who);
    check(result.colony.supplies,41);
    check(result.colony.freight.sent,15);
    check(result.colony.town.favors,1);
    check(result.reports.filter((r:{title:string})=>r.title==='County freight').length,1);
  }
});

Deno.test('a stale budget or freight quote cannot charge or sign up a member', async () => {
  const {request,send,current,revision} = await sharedFixture();
  const state = current();
  if (!state) throw Error('Missing persisted state');
  state.syncedAt = Date.now();
  const version = revision();
  const pledge = {type:'hub',verb:'pledge',target:'water/shared'};
  check((await request(playerId,{...pledge,budget:'free'})).status,400);
  check((await request(playerId,{...pledge,budget:'1/0/2/3/1/1/0/4'})).status,409);
  const booking = {type:'join',missionId:'ferry'};
  check((await request(playerId,{...booking,split:'99'})).status,400);
  check((await request(playerId,{...booking,split:'1'})).status,409);
  check(revision(),version);
  const booked = await send(playerId,{...booking,split:'0'});
  check(booked.runs.ferry.freightCap,0);
  check(booked.colony.supplies,7);
});

// Project the payment from the same redacted view that reaches Bob’s depot.
function depotPayment(view: SharedState, who: string, verb: 'repair' | 'pledge') {
  const projection = structuredClone(view);
  const building = verb === 'repair' ? 'depot' : 'water';
  const action = { type: 'hub', verb, target: building + '/shared', playerId: who,
    project: VacancyWorld.projectKey(view, building) };
  VacancyWorld.act(projection, action, ColonyEngine.availableSupplies(projection), () => {});
  const budget = ColonyEngine.budgetKey(ColonyEngine.night(projection));
  return { ...action, budget };
}

Deno.test('concurrent water payments preserve the last safe supply and bind retries to the approved bill', async () => {
  const { send, request, second, current, revision } = await sharedFixture();
  const saved = current();
  if (!saved) throw Error('Missing persisted state');
  saved.syncedAt = Date.now();
  (saved.colony as { supplies: number }).supplies = 4;
  const actions = await Promise.all([playerId, second].map(async who =>
    depotPayment(await send(who), who, 'pledge')));
  check(actions[0].budget, actions[1].budget);
  const before = revision();
  const attempts = await Promise.all(actions.map(a => request(a.playerId, a, requestId)));
  check(attempts.map(r => r.status).sort().join(), '200,409');
  check(revision(), before + 1);
  const winner = actions[attempts.findIndex(r => r.ok)];
  const other = actions[attempts.findIndex(r => !r.ok)];
  const view = await send(other.playerId);
  check(ColonyEngine.night(view).short, 0);
  check(view.colony.supplies, 3);
  check(view.colony.town.work.water, 1);

  // Reviewing a new shortage can authorize a second payment. The old receipt
  // still answers a lost response without spending again, even on another tab.
  const changed = depotPayment(view, other.playerId, 'pledge');
  check((await request(other.playerId, { ...changed, project: other.project })).status, 409);
  check((await request(other.playerId, changed, requestId)).status, 200);
  const mismatch = await request(winner.playerId, { ...winner, budget: changed.budget }, requestId);
  check(mismatch.status, 409);
  check((await mismatch.json()).code, 'request_reused');
  const replay = await request(winner.playerId, winner, requestId);
  check(replay.status, 200);
  const latest = (await replay.json()).state;
  check(ColonyEngine.night(latest).short, 1);
  check(latest.colony.town.work.water, 2);
  check(latest.colony.supplies, 2);
  check(revision(), before + 2);
});

Deno.test('a quoted final repair opens the depot once and accounts for reserved expedition supplies', async () => {
  const { send, request, second, current, revision } = await sharedFixture();
  const saved = current();
  if (!saved) throw Error('Missing persisted state');
  saved.syncedAt = Date.now();
  const colony = saved.colony as {
    supplies: number;
    town: { damage: Record<string, { cost: number; paid: number }>; overflow: { parts: number }; stock: { materials: number } };
  };
  colony.supplies = 3;
  colony.town.damage.depot = { cost: 8, paid: 7 };
  colony.town.overflow.parts = 1;
  colony.town.stock.materials = 1;
  const action = depotPayment(await send(playerId), playerId, 'repair');
  const booked = await send(second, { type: 'join', missionId: 'depot', role: 'repair' });
  check(ColonyEngine.availableSupplies(booked), 2);
  const before = revision();
  check((await request(playerId, action)).status, 409);
  check(revision(), before);
  const unchanged = await send(playerId);
  check(unchanged.colony.town.damage.depot.paid, 7);
  check(unchanged.colony.town.overflow.parts, 1);
  check(unchanged.colony.supplies, 3);
  const updated = depotPayment(unchanged, playerId, 'repair');
  const responses = await Promise.all([request(playerId, updated, requestId), request(playerId, updated, requestId)]);
  for (const response of responses) {
    check(response.status, 200);
    const view = (await response.json()).state;
    check(view.colony.supplies, 2);
    check(ColonyEngine.availableSupplies(view), 1);
    check(view.colony.town.damage.depot, undefined);
    check(view.colony.town.overflow.parts, 0);
    check(view.colony.town.stock.parts, 1);
    check(ColonyEngine.night(view).short, 0);
  }
  check(revision(), before + 1);
});

Deno.test('a supply trade changing a full ferry order to a light load invalidates the quoted seat even with an unchanged split', async () => {
  const { send, request, current, second, revision } = await sharedFixture();
  const saved = current();
  if (!saved) throw Error('Missing persisted state');
  saved.syncedAt = Date.now();
  Object.assign(saved.colony as object, { supplies: 5, ferryFilled: true });
  for (const p of saved.survivors as { salvage: number }[]) p.salvage = 10;
  const ferry = { type: 'join', missionId: 'ferry', role: 'talk', split: '0' };
  const booking = ColonyEngine.booking(await send(playerId), playerId, 'ferry');
  const traded = await send(second, { type: 'hub', verb: 'trade' });
  check(traded.colony.supplies, 6);
  const before = revision();
  check((await request(playerId, { ...ferry, booking })).status, 409);
  check(revision(), before);
  const fresh = await send(playerId);
  check(fresh.runs.ferry, undefined);
  const updated = await send(playerId, { ...ferry, booking: ColonyEngine.booking(fresh, playerId, 'ferry') });
  check(updated.runs.ferry.freightCap, 0);
  check(updated.runs.ferry.lightLoad, true);
});

Deno.test('racing for the same ferry seat and replaying the original booking preserves both roles and one dispatch', async () => {
  const { send, request, current, second, revision } = await sharedFixture();
  const saved = current();
  if (!saved) throw Error('Missing persisted state');
  saved.syncedAt = Date.now();
  Object.assign(saved.colony as object, { supplies: 30, ferryFilled: true });
  const actions = await Promise.all([playerId, second].map(async who => ({
    type: 'join', missionId: 'ferry', playerId: who, role: 'talk', split: '1',
    booking: ColonyEngine.booking(await send(who), who, 'ferry'),
  })));
  const before = revision();
  const attempts = await Promise.all(actions.map(a => request(a.playerId, a, requestId)));
  check(attempts.map(r => r.status).sort().join(), '200,409');
  const leader = actions[attempts.findIndex(r => r.ok)];
  const partner = actions[attempts.findIndex(r => !r.ok)].playerId;
  const first = await send(partner);
  const join = { type: 'join', missionId: 'ferry', role: 'load', split: '1',
    booking: ColonyEngine.booking(first, partner, 'ferry') };
  await send(partner, join);
  const replay = await request(leader.playerId, leader, requestId);
  check(replay.status, 200);
  const { ferry } = (await replay.json()).state.runs;
  check(ferry.dispatchId, first.runs.ferry.dispatchId);
  check(ferry.freightCap, 1);
  check(ferry.crew.length, 2);
  check(ferry.crew[0].playerId, leader.playerId);
  check(ferry.crew[0].role, 'talk');
  check(ferry.crew[1].playerId, partner);
  check(ferry.crew[1].role, 'load');
  check(revision(), before + 2);
});

Deno.test('a stale invite cannot create a solo run or withdraw from or assist its replacement', async () => {
  const { send, request, second, current, revision } = await sharedFixture();
  const saved = current();
  if (!saved) throw Error('Missing persisted state');
  saved.syncedAt = Date.now();
  const depart = { type: 'join', missionId: 'depot', role: 'repair' };
  const first = await send(playerId, depart);
  const leave = { type: 'leave', missionId: 'depot', booking: ColonyEngine.booking(first, playerId, 'depot') };
  const invite = { missionId: 'depot', booking: ColonyEngine.booking(await send(second), second, 'depot') };
  const join = { ...invite, type: 'join', role: 'route' };
  await send(playerId, leave);
  const closed = revision();
  check((await request(second, join)).status, 409);
  check(revision(), closed);
  check((await send(second)).runs.depot, undefined);

  // Same volunteers and timing, different dispatch. The two old tabs may
  // still have a withdrawal or a support offer pinned to the previous trip.
  const next = await send(playerId, depart);
  check(next.runs.depot.dispatchId === first.runs.depot.dispatchId, false);
  check((await request(second, { ...invite, type: 'assist' })).status, 409);
  check((await request(playerId, leave)).status, 409);
  check((await request(second, join)).status, 409);
  check(revision(), closed + 1);
  const fresh = await send(second);
  const crew = await send(second, { type: 'assist', missionId: 'depot',
    booking: ColonyEngine.booking(fresh, second, 'depot') });
  check(crew.runs.depot.assistants.join(), second);
  check(crew.runs.depot.crew[0].playerId, playerId);
  check(ColonyEngine.availableSupplies(crew), crew.colony.supplies - 1);
});

Deno.test('a payment held across noon cannot start the next building level, even if the midnight bill is unchanged', async () => {
  const { send, request, second, current, revision } = await sharedFixture();
  const saved = current();
  if (!saved) throw Error('Missing persisted state');
  registerFixture(saved);
  saved.minute = 719;
  (saved.colony as { town: { work: { water: number } } }).town.work.water = 3;
  const first = await send(playerId);
  const shared = depotPayment(first, playerId, 'pledge');
  const cash = { type: 'hub', verb: 'pledge', target: 'water/personal', project: shared.project };
  check((await request(second, cash, requestId)).status, 200);
  const funded = current();
  if (!funded) throw Error('Missing project');
  funded.syncedAt -= 60_000;
  const fresh = await send(playerId);
  const before = revision();
  const next = depotPayment(fresh, playerId, 'pledge');
  check(fresh.colony.town.levels.water, 2);
  check(next.budget, shared.budget);
  check(next.project === shared.project, false);
  check((await request(playerId, shared)).status, 409);
  check((await request(playerId, cash)).status, 409);
  // Retry the winner's original request after the upgrade was installed.
  check((await request(second, cash, requestId)).status, 200);
  check(revision(), before);
  const unchanged = await send(playerId);
  check(unchanged.colony.supplies, first.colony.supplies);
  check(unchanged.colony.town.work.water, undefined);
  check(unchanged.survivors.find((p: KeyOwner) => p.id === second).salvage, 9);
  check(unchanged.survivors.find((p: KeyOwner) => p.id === playerId).salvage, 10);
  check((await send(playerId, next)).colony.town.work.water, 1);
});

Deno.test('only one member spends scrap at the same quoted depot repair step', async () => {
  const { send, request, second, current, revision } = await sharedFixture();
  const saved = current();
  if (!saved) throw Error('Missing persisted state');
  registerFixture(saved);
  const town = (saved.colony as { town: { damage: Record<string, { cost: number; paid: number }> } }).town;
  town.damage.depot = { cost: 8, paid: 6 };
  const view = await send(playerId);
  const cash = { type: 'hub', verb: 'repair', target: 'depot/personal',
    project: VacancyWorld.projectKey(view, 'depot') };
  const before = revision();
  const attempts = await Promise.all([playerId, second].map(who => request(who, cash, requestId)));
  check(attempts.map(r => r.status).sort().join(), '200,409');
  check(revision(), before + 1);
  const after = await send(second);
  check(after.colony.town.damage.depot.paid, 7);
  check(after.colony.supplies, view.colony.supplies);
  check(after.survivors.map((p: KeyOwner) => p.salvage).sort((a: number, b: number) => a - b).join(), '9,10');
});

const homes = (globalThis as unknown as {
  VacancyHomes: {
    defaults: Record<string, string>;
    quote(state: SharedState, owner: unknown, op: string, arg?: Record<string, string> | number):
      { error: string; action: Record<string, string> };
  };
}).VacancyHomes;
type RowMember = { id: string; salvage: number; energy: number; home: {
  lot: number; built: boolean; owned: string[]; restDay: number | null; stars: number[]; starCount: number;
  design: Record<string, string>;
} };
function rowMember(state: SharedState, id: string) {
  const p = (state.survivors as RowMember[]).find(p => p.id === id);
  if (!p) throw Error('Missing member on Lamp Row.');
  return p;
}
function homeAction(state: SharedState, id: string, op: string, arg?: Record<string, string> | number) {
  const quote = homes.quote(state, rowMember(state,id), op, arg);
  check(quote.error, '');
  return quote.action;
}

Deno.test('Lamp Row binds each cabin to its member and rejects arbitrary designs or prices', async () => {
  const { send, request, second, current, revision } = await sharedFixture();
  const saved = current();
  if (!saved) throw Error('Missing saved state');
  saved.syncedAt = Date.now();
  delete saved.lampRow;
  for (const p of saved.survivors as Record<string, unknown>[]) delete p.home;
  const before = revision();
  const [first, other] = await Promise.all([send(playerId), send(second)]);
  check(revision(), before + 1);
  check(first.lampRow, 1);
  check(rowMember(first,playerId).home.lot, rowMember(other,playerId).home.lot);
  const build = homeAction(first,playerId,'build',homes.defaults);
  check((await request(second,build)).status,403);
  check((await request(second,{...build,playerId:second})).status,409);
  for (const extra of [
    { op:'gift' }, { target:'<img>' }, { type:'home ' }, { lot:'1' },
    { cost:'0' }, { target:'1'.repeat(201) }, { owner:second }, { stars:'999' },
  ] as Record<string,string>[]) check((await request(playerId,{...build,...extra})).status,400);
  for (const target of [
    build.target.replace('pine','television'),build.target.replace('steps','swing'),build.target+'/free'
  ]) check((await request(playerId,{...build,target})).status,409);
  check(revision(),before + 1);
  const response = await request(playerId,build,requestId);
  check(response.status,200);
  check(response.headers.get('X-Vacancy-Lamp-Row'),'1');
  check(response.headers.get('Access-Control-Expose-Headers')?.includes('X-Vacancy-Lamp-Row'),true);
  const result = await send(second);
  check(rowMember(result,playerId).home.built,true);
  check(rowMember(result,second).home.built,false);
  check(rowMember(result,playerId).home.owned,undefined);
  check(rowMember(result,playerId).home.restDay,undefined);
  check((await request(playerId,{...build,target:build.target.replace('pine','brick')},requestId)).status,409);
});

Deno.test('Lamp Row visits survive concurrent purchases, private stars, stale tabs and receipt replay', async () => {
  const { send, request, second, current } = await sharedFixture();
  const saved = current();
  if (!saved) throw Error('Missing saved state');
  saved.syncedAt = Date.now();
  const owner = rowMember(saved,playerId);
  owner.salvage = 9;
  owner.energy = 1;
  await send(playerId,homeAction(saved,playerId,'build',homes.defaults));
  const first = await send(playerId);
  const purchase = homeAction(first,playerId,'save',{...homes.defaults,yard:'swing'});
  const obsolete = homeAction(first,playerId,'save',{...homes.defaults,table:'books'});
  const star = homeAction(await send(second),second,'star',owner.home.lot);
  const forged = purchase.target.split('/');
  forged[2]='0';
  check((await request(playerId,{...purchase,target:forged.join('/')})).status,409);
  const race = await Promise.all([
    request(playerId,purchase,requestId), request(second,star,requestId), request(playerId,purchase,requestId),
  ]);
  for (const response of race) check(response.status,200);
  check((await request(playerId,obsolete)).status,409);
  check((await request(second,star)).status,409);
  const after = await send(playerId);
  const me = rowMember(after,playerId);
  check(me.salvage,6);
  check(me.home.design.yard,'swing');
  check(me.home.owned.join(','),'yard:swing');
  check(me.home.starCount,1);
  check(me.home.stars.length,0);
  const visitor = await send(second);
  check(rowMember(visitor,playerId).home.stars.join(','),String(rowMember(visitor,second).home.lot));
  const third = await send('00000000-0000-4000-8000-000000000005');
  check(rowMember(third,playerId).home.starCount,1);
  check(rowMember(third,playerId).home.stars.length,0);
  const hearth = homeAction(after,playerId,'hearth');
  const buy = await Promise.all([request(playerId,hearth),request(playerId,hearth)]);
  check(buy.map(x => x.status).sort().join(','),'200,409');
  const fire = await send(playerId);
  check(rowMember(fire,playerId).salvage,0);
  const rest = homeAction(fire,playerId,'rest');
  const id = crypto.randomUUID();
  const rests = await Promise.all([request(playerId,rest,id),request(playerId,rest,id)]);
  for (const response of rests) check(response.status,200);
  check((await request(playerId,rest)).status,409);
  check(rowMember(await send(playerId),playerId).energy,2);
});

type Yard = {
  serial: number;
  stock: {wood:number;steel:number;food:number};
  plots: string[];
  attack: null | {crew:{key:number;post:number}[];wave:number};
  last?: {won:boolean;lines:unknown[]};
  wins:number;
};
const yardOf=(s:SharedState)=>s.fronts as Yard;
const campaign=(globalThis as unknown as {
  VacancyFronts:{quote(s:SharedState,member:RowMember,op:string,arg:string):Record<string,string>};
}).VacancyFronts;
function order(s:SharedState,id:string,op:string,arg=''){
  return campaign.quote(s,rowMember(s,id),op,arg);
}

Deno.test('Six Fronts requires the signed-in key, validates orders and only spends once across tabs', async()=>{
  const {send,request,current,second,revision}=await sharedFixture();
  registerFixture(current()!);
  const baseline=await send(playerId);
  check(baseline.fronts,undefined);
  const start=order(baseline,playerId,'start');
  check((await request(second,start)).status,403);
  check((await request(second,{...start,playerId:second})).status,409);
  for(const bad of [{op:'lab'},{op:'skip'},{op:'reset'},{target:'1/0/1/0/../../private'},
      {clock:'5000'},{price:'1'},{wins:'9'},{stock:'99'},{type:'fronts '}] as Record<string,string>[]){
    check((await request(playerId,{...start,...bad})).status,400);
  }
  const first=await request(playerId,start,requestId);
  check(first.status,200);
  check(first.headers.get('X-Vacancy-Six-Fronts'),'1');
  const before=revision();
  check((await request(playerId,start,requestId)).status,200);
  check(revision(),before);
  const view=await send(second);
  const build=order(view,second,'lot','1-bastion');
  const conflict=order(current()!,playerId,'build','garage');
  const id=crypto.randomUUID();
  const results=await Promise.all([request(second,build,id),request(second,build,id)]);
  for(const result of results)check(result.status,200);
  check(revision(),before+1);
  check((await request(playerId,conflict)).status,409);
  check((await request(second,build)).status,409);
  const after=await send(playerId);
  check(yardOf(after).plots[1],'bastion');
  check(yardOf(after).stock.wood,5);
  check(yardOf(after).stock.steel,3);
  check(rowMember(after,second).energy,0);
  check(rowMember(after,playerId).energy,4);
  const crate=order(after,playerId,'give','food');
  const key=crypto.randomUUID();
  check((await request(playerId,crate,key)).status,200);
  check((await request(playerId,crate,key)).status,200);
  check(yardOf(current()!).stock.food,11);
  check((await request(playerId,order(current()!,playerId,'give','wood'))).status,409);
});

Deno.test('Six Fronts shares positions, keeps both posts offline and settles the final wave once', async()=>{
  const {send,request,current,second,revision}=await sharedFixture();
  registerFixture(current()!);
  const act=async (id:string,op:string,arg='')=>send(id,order(current()!,id,op,arg));
  await act(playerId,'start');
  const first=await act(second,'move','roads-452-288');
  check(yardOf(first).serial,1);
  const visitor=await send(playerId);
  const other=rowMember(visitor,second) as RowMember & {frontStop:{x:number};lastVisit?:number};
  check(other.frontStop.x,452);
  check(other.lastVisit,undefined);
  check((await request(second,order(visitor,second,'move','roads-200-999'))).status,409);
  await act(second,'scout','0');
  await act(playerId,'take','0');
  await act(second,'take','0');
  check((await request(playerId,order(current()!,playerId,'take','0'))).status,409);
  await act(playerId,'force','0');
  await act(second,'station','0');
  await act(playerId,'station','1');
  check(yardOf(await send(second)).attack?.crew.length,2);
  check((await request(second,{type:'join',missionId:'cistern'})).status,409);
  const old=order(current()!,second,'leave');
  current()!.syncedAt=Date.now()-380*60_000;
  const before=revision();
  const [left,right]=await Promise.all([send(playerId),send(second)]);
  check(revision(),before+1);
  for(const view of [left,right]){
    check(yardOf(view).attack,null);
    check(yardOf(view).last?.won,true);
    check(yardOf(view).last?.lines.length,3);
    check(yardOf(view).wins,1);
    check(yardOf(view).stock.wood,15);
  }
  check((await request(second,old)).status,409);
  check(yardOf(current()!).wins,1);
});
