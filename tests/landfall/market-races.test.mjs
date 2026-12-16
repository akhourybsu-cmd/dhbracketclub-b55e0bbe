import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { act, day, fresh, homeChoices, plot, settle } from '../../supabase/functions/landfall/engine.mjs';
import { handle } from '../../supabase/functions/landfall/handler.mjs';
import { a, b, c, club, other, time, db, q, sync, allowed } from './fixture_db.mjs';

after(() => db.close());

// Use the migrated service-role RPC for every read, receipt and commit. A
// Classic client deliberately omits the economy key, as older builds do.
function session(id, member, venue = club) {
  const store = {
    allowed: (target) => allowed(target, id),
    displayName: async () => 'Member',
    sync,
  };
  const clock = { now: time };
  function call(body = {}, overrides = {}) {
    return handle({ club: venue, member, ...body }, { id }, { ...store, ...overrides }, () => clock.now);
  }
  function play(economy, order, rev = 0, requestId = crypto.randomUUID()) {
    return call({ economy, ...(order ? { order, rev, requestId } : {}) });
  }
  return { clock, call, play };
}

const world = (venue) => q('select state,rev::int from landfall_worlds where club_id=$1', venue);
const receipts = (venue) => q('select count(*)::int as n from landfall_receipts where club_id=$1', venue);
const site = 20173;
const buy = { k: 'buy', i: site, price: plot(site).price };
const order = { k: 'queue', i: site, n: 2, price: 6300, floor: 0, fill: 70 };

test('Market uses club membership and installation checks on reads, retries and writes', async () => {
  const { call, play } = session(a, a);
  assert.equal((await session(a, b).play(2)).blocked, true);
  assert.equal((await session(c, c).play(2)).blocked, true);
  assert.equal((await session(c, c).call({ economy: 2 }, { allowed: async () => true })).blocked, true);
  for (const economy of [0, 3, '2', null]) assert.match((await play(economy)).error, /Invalid order/);
  assert.match((await play(2, { k: 'join' })).error, /Invalid order/);
  assert.match((await play(1, order)).error, /Invalid order/);
  assert.match((await play(2, { k: 'mandate', i: site })).error, /Invalid order/);
  assert.match((await play(2, { ...order, floor: 1.5 })).error, /Invalid order/);
  assert.match((await play(2, { ...order, day: 1 })).error, /Invalid order/);
  assert.match((await play(2, { ...buy, economy: 1 })).error, /Invalid order/);
  const preview = await play(2);
  const join = { k: 'join', i: homeChoices(preview.state)[0] };
  const revoked = await call({ economy: 2, order: join, rev: 0, requestId: crypto.randomUUID() }, {
    async sync(args) {
      if (args.p_next) await q('update club_installed_assets set enabled=false where club_id=$1', club);
      return sync(args);
    },
  });
  assert.equal(revoked.blocked, true);
  assert.equal((await play(2, join)).blocked, true);
  assert.equal(await world(club), undefined);
  await q('update club_installed_assets set enabled=true where club_id=$1', club);
});

test('opening Market preserves an existing Classic save, its deadline and old receipts', async () => {
  const { play, clock } = session(a, a);
  const old = fresh(clock.now);
  const id = crypto.randomUUID();
  const join = { k: 'join' };
  act(old, a, join, 'Classic');
  // Seed the original, unwrapped SQL shape before the new handler first runs.
  await sync({ p_club: club, p_member: a, p_request: id, p_order: join, p_expected: 0, p_next: old });
  clock.now += 5 * day;
  const market = await play(2);
  assert.equal(market.state.start, clock.now);
  assert.deepEqual(market.state.p, {});
  assert.deepEqual(await world(club), { state: old, rev: 1 });
  const first = { k: 'join', i: homeChoices(market.state)[0] };
  const joined = await play(2, first, market.rev);
  assert.equal(joined.rev, 2);
  assert.deepEqual((await world(club)).state, { ...old, marketRace: joined.state });
  const replay = await play(undefined, join, 0, id);
  assert.equal(replay.replay, true);
  assert.equal(replay.rev, 3);
  settle(old, clock.now);
  assert.deepEqual(replay.state, old);
  assert.equal(replay.state.marketRace, undefined);
  assert.deepEqual((await play(2)).state, joined.state);

  // Same site in both races with a shared revision. The loser must get
  // their own snapshot, then both can own their respective copy.
  const ids = [crypto.randomUUID(), crypto.randomUUID()];
  const races = [undefined, 2];
  const calls = await Promise.all(races.map((economy, i) => play(economy, buy, replay.rev, ids[i])));
  const retry = calls.findIndex(response => response.error);
  assert.equal(calls.filter(response => response.error).length, 1);
  assert.match(calls[retry].error, /market changed/);
  assert.equal(calls[retry].state.economy, races[retry]);
  assert.equal(calls[retry].state.marketRace, undefined);
  assert.equal(calls[retry].state.lots[site], undefined);
  const saved = await play(races[retry], buy, calls[retry].rev, ids[retry]);
  assert.equal(saved.rev, 5);
  assert.equal(saved.state.lots[site].o, a);
  assert.deepEqual(await receipts(club), { n: 4 });
  for (const [i, race] of races.entries()) {
    const result = await play(race, buy, replay.rev, ids[i]);
    assert.equal(result.replay, true);
    assert.equal(result.state.economy, race);
    assert.equal(result.state.marketRace, undefined);
    assert.equal(result.state.d, i ? 0 : 5);
    assert.equal(result.state.p[a].cash, (i ? joined : replay).state.p[a].cash - buy.price);
    // A receipt from the other race must never validate this identical purchase.
    await assert.rejects(play(race, buy, saved.rev, ids[1 - i]), /Receipt mismatch/);
  }
  assert.equal((await world(club)).rev, 5);
});

test('Market-first club runs a queue through three missed closes and restores both races once', async () => {
  await q("insert into club_installed_assets select $1,id,true,true from platform_assets where slug='landfall'", other);
  const { play, clock } = session(c, c, other);
  const preview = await play(2);
  const starter = { k: 'join', i: homeChoices(preview.state)[0] };
  let market = await play(2, starter);
  assert.equal(market.rev, 1);
  const request = crypto.randomUUID();
  const twice = () => play(2, order, 1, request);
  const [one, two] = await Promise.all([twice(), twice()]);
  assert.equal([one, two].filter(response => response.replay).length, 1);
  for (const delivery of [one, two]) {
    assert.equal(delivery.rev, 2);
    assert.equal(delivery.state.p[c].queue.length, 1);
  }
  for (const rev of [2, 3]) market = await play(2, { ...order, price: 4500 }, rev);
  assert.equal(market.rev, 4);
  assert.deepEqual(market.state.p[c].queue.map(item => item.day), [1, 2, 3]);
  clock.now += 2 * day;
  const classic = await play(undefined, { k: 'join' }, market.rev);
  assert.equal(classic.state.start, clock.now);
  assert.equal(classic.state.d, 0);
  assert.equal(classic.state.p[c].queue, undefined);
  assert.deepEqual((await world(other)).state.marketRace, market.state);

  clock.now += day;
  const [replay, view, classicView] = await Promise.all([twice(), play(2), play()]);
  assert.equal(replay.replay, true);
  assert.deepEqual(replay.state, view.state);
  assert.equal(view.state.d, 3);
  assert.equal(view.state.lots[site].lv, 3);
  assert.deepEqual(view.state.p[c].queue, []);
  assert.deepEqual(view.state.p[c].queueLog.map(item => item.spent), [4500, 4500, 6300]);
  assert.equal(classicView.state.d, 1);
  assert.equal(classicView.state.lots[site], undefined);
  assert.equal(classicView.state.marketRace, undefined);
  assert.deepEqual(await world(other), { state: { ...classicView.state, marketRace: view.state }, rev: 7 });
  assert.deepEqual(await receipts(other), { n: 5 });
  assert.deepEqual((await play()).state, classicView.state);
  assert.deepEqual((await play(2)).state, view.state);
  assert.equal((await world(other)).rev, 7);
});
