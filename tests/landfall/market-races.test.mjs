import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { act, day, fresh, homeChoices, plot, rank, settle } from '../../supabase/functions/landfall/engine.mjs';
import { handle } from '../../supabase/functions/landfall/handler.mjs';
import { a, b, c, club, other, time, db, q, sync, allowed } from './fixture_db.mjs';

after(() => db.close());

// Exercise the deployed RPC and its revision/receipt locks with both generations
// of requests. An old client's economy parameter must never select another world.
function session(id, member = id, venue = club) {
  const store = { allowed: (target) => allowed(target, id), displayName: async () => 'Member', sync };
  const clock = { now: time };
  function call(body = {}, overrides = {}) {
    return handle({ club: venue, member, ...body }, { id }, { ...store, ...overrides }, () => clock.now);
  }
  function play(economy, order, rev = 0, requestId = crypto.randomUUID()) {
    return call({ ...(economy === undefined ? {} : { economy }), ...(order ? { order, rev, requestId } : {}) });
  }
  return { clock, call, play };
}

const world = (venue) => q('select state,rev::int from landfall_worlds where club_id=$1', venue);
const receipts = (venue) => q('select count(*)::int as n from landfall_receipts where club_id=$1', venue);
const site = 20173;
const buy = { k: 'buy', i: site, price: plot(site).price };
const order = { k: 'queue', i: site, n: 2, price: 6300, floor: 0, fill: 70 };
const join = { k: 'join' };

async function venueWithMembers() {
  const venue = crypto.randomUUID();
  const people = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()];
  await q("insert into clubs values($1,'active')", venue);
  await q("insert into club_installed_assets select $1,id,true,true from platform_assets where slug='landfall'", venue);
  for (const id of people) await q('insert into club_members values($1,$2)', id, venue);
  return { venue, people };
}

function assertUnified(snapshot) {
  assert.equal(snapshot.state.economy, 2);
  assert.equal(snapshot.state.marketRace, undefined);
  assert.equal(snapshot.state.beforeUnification, undefined);
  assert.equal(snapshot.state.archive, undefined);
}

test('all request versions enforce member, installation and payload checks before opening a club', async () => {
  const { call, play } = session(a);
  for (const version of [undefined, 1, 2]) {
    assert.equal((await session(a, b).play(version)).blocked, true);
    assert.equal((await session(c).play(version)).blocked, true);
    assert.equal((await session(c).call({ economy: version }, { allowed: async () => true })).blocked, true);
    assert.match((await play(version, { k: 'mandate', i: site })).error, /Invalid order/);
    assert.match((await play(version, { ...order, floor: 1.5 })).error, /Invalid order/);
    assert.match((await play(version, { ...order, day: 1 })).error, /Invalid order/);
    assert.match((await play(version, { ...buy, economy: 1 })).error, /Invalid order/);
    assertUnified(await play(version));
  }
  for (const economy of [0, 3, '2', null]) assert.match((await play(economy)).error, /Invalid order/);
  const starter = { k: 'join', i: homeChoices((await play()).state)[0] };
  const revoked = await call({ order: starter, rev: 0, requestId: crypto.randomUUID() }, {
    async sync(args) {
      if (args.p_next) await q('update club_installed_assets set enabled=false where club_id=$1', club);
      return sync(args);
    },
  });
  assert.equal(revoked.blocked, true);
  assert.equal((await play(2, starter)).blocked, true);
  assert.equal(await world(club), undefined);
  await q('update club_installed_assets set enabled=true where club_id=$1', club);
});

test('a stale order upgrades Classic once without spending and old receipts cannot create a second company', async () => {
  const { play, clock } = session(a);
  const old = fresh(time, 1);
  const id = crypto.randomUUID();
  act(old, a, join, 'Classic');
  const home = old.p[a].home;
  await sync({ p_club: club, p_member: a, p_request: id, p_order: join, p_expected: 0, p_next: old });
  clock.now += 2 * day;
  const stale = await play(undefined, buy, 1);
  assert.match(stale.error, /market changed/i);
  assertUnified(stale);
  assert.equal(stale.rev, 2);
  assert.equal(stale.state.start, time);
  assert.equal(stale.state.d, 2);
  assert.equal(stale.state.p[a].history.length, 2);
  assert.equal(stale.state.p[a].home, home);
  assert.equal(stale.state.lots[home].o, a);
  assert.equal(stale.state.lots[site], undefined);
  const replay = await play(1, join, 0, id);
  assert.equal(replay.replay, true);
  assert.deepEqual(replay.state, stale.state);
  assert.match((await play(2, join, 2)).error, /enrolled/i);
  assert.deepEqual(await receipts(club), { n: 1 });

  // Two clients racing for the same deed see a single winning purchase.
  const second = session(b);
  second.clock.now = clock.now;
  const added = await second.play(1, join, 2);
  assert.equal(added.rev, 3);
  assert.equal(added.state.p[b].home, homeChoices(stale.state)[0]);
  const ids = [crypto.randomUUID(), crypto.randomUUID()];
  const calls = [
    () => play(1, buy, 3, ids[0]),
    () => second.play(2, buy, 3, ids[1]),
  ];
  const replies = await Promise.all(calls.map(call => call()));
  const win = replies.findIndex(reply => !reply.error);
  assert.equal(replies.filter(reply => reply.error).length, 1);
  assert.match(replies[1 - win].error, /market changed/i);
  assert.deepEqual(replies[0].state, replies[1].state);
  assert.equal(replies[0].state.lots[site].o, [a, b][win]);
  const duplicate = await calls[win]();
  assertUnified(duplicate);
  assert.equal(duplicate.replay, true);
  assert.equal(duplicate.rev, 4);
  assert.deepEqual(duplicate.state, (await play()).state);
  const saved = await world(club);
  assert.equal(saved.rev, 4);
  assert.equal(saved.state.marketRace, undefined);
  assert.deepEqual(saved.state.beforeUnification, old);
  assert.deepEqual(await receipts(club), { n: 3 });
});

test('promoting a Market-only club preserves the start, revision history, queued work and its receipts', async () => {
  await q("insert into club_installed_assets select $1,id,true,true from platform_assets where slug='landfall'", other);
  const { play, clock } = session(c, c, other);
  const market = fresh(time, 2);
  act(market, c, join, 'Builder');
  act(market, c, order);
  const request = crypto.randomUUID();
  const legacy = { ...fresh(time - 4 * day, 1), marketRace: market };
  await sync({
    p_club: other, p_member: c, p_order: { ...order, economy: 2 }, p_request: request,
    p_expected: 0, p_next: legacy,
  });
  const [current, old, replay] = await Promise.all([play(), play(1), play(2, order, 0, request)]);
  assert.equal(replay.replay, true);
  for (const result of [current, old, replay]) {
    assertUnified(result);
    assert.equal(result.rev, 2);
    assert.equal(result.state.start, time);
    assert.equal(result.state.d, 0);
    assert.deepEqual(result.state.p[c], market.p[c]);
    assert.deepEqual(result.state.lots, market.lots);
  }
  const second = { ...order, price: 4500 };
  const key = crypto.randomUUID();
  const deliveries = await Promise.all([play(2, second, 2, key), play(undefined, second, 2, key)]);
  assert.equal(deliveries.filter(response => response.replay).length, 1);
  for (const delivery of deliveries) {
    assert.equal(delivery.rev, 3);
    assert.equal(delivery.state.p[c].queue.length, 2);
  }
  const queued = await play(undefined, second, 3);
  assert.deepEqual(queued.state.p[c].queue.map(item => item.day), [1, 2, 3]);
  clock.now += 3 * day;
  const [view, previous, retried] = await Promise.all([play(2), play(1), play(undefined, order, 0, request)]);
  assert.equal(retried.replay, true);
  assert.deepEqual(view.state, previous.state);
  assert.deepEqual(view.state, retried.state);
  assert.equal(view.state.d, 3);
  assert.equal(view.state.lots[site].lv, 3);
  assert.deepEqual(view.state.p[c].queue, []);
  assert.deepEqual(view.state.p[c].queueLog.map(item => item.spent), [4500, 4500, 6300]);
  assert.deepEqual(await world(other), { state: view.state, rev: 5 });
  assert.deepEqual(await receipts(other), { n: 3 });
  assert.equal((await play()).rev, 5);
});

test('a duplicate opening deed merges into the original club with no extra capital or lost contract', async () => {
  const { venue, people: [owner, rival] } = await venueWithMembers();
  const { play, clock } = session(owner, owner, venue);
  const original = fresh(time, 1);
  act(original, owner, join, 'Founder');
  act(original, rival, join, 'Neighbour');
  const home = original.p[owner].home, depot = home + 1;
  act(original, owner, { k: 'buy', i: depot, price: plot(depot).price });
  act(original, owner, { k: 'build', i: depot, n: 4 });
  act(original, owner, { k: 'mandate', i: home, n: 1 });
  act(original, owner, { k: 'loan', i: depot });
  settle(original, time + 2 * day);
  const parallel = fresh(time + 2 * day, 2);
  act(parallel, owner, join, 'Founder');
  const root = { ...original, marketRace: parallel };
  await sync({ p_club: venue, p_member: owner, p_expected: 0, p_next: root });
  clock.now = parallel.start;
  const [one, two] = await Promise.all([play(2), play(1)]);
  assertUnified(one);
  assert.equal(one.rev, 2);
  assert.deepEqual(one.state, two.state);
  assert.equal(one.state.d, 2);
  assert.equal(one.state.start, original.start);
  assert.deepEqual(Object.keys(one.state.lots).sort(), Object.keys(original.lots).sort());
  assert.equal(one.state.lots[depot].debt, original.lots[depot].debt);
  assert.equal(one.state.p[owner].home, home);
  assert.equal(one.state.p[owner].cash, original.p[owner].cash);
  assert.deepEqual(one.state.p[owner].contract, original.p[owner].contract);
  assert.deepEqual(rank(one.state).map(row => row.id).sort(), [owner, rival].sort());
  assert.deepEqual((await world(venue)).state.beforeUnification, root);
  clock.now = time + 5 * day;
  const deadline = await play();
  assert.equal(deadline.state.d, 5);
  assert.ok(!deadline.state.p[owner].contract);
  assert.match(deadline.state.p[owner].lastContract, /2,100|2100/);
  const payments = deadline.state.p[owner].history.filter(row => row.contract);
  assert.equal(payments.length, 1);
  assert.equal(payments[0].contract, 2100);
  assert.equal(payments[0].day, 5);
  assert.deepEqual((await play(1)).state, deadline.state);
  assert.equal((await world(venue)).rev, 3);
});

test('a delayed first sync never credits a second idle orchard, even after multiple closes', async () => {
  const { venue, people: [id] } = await venueWithMembers();
  const { play, clock } = session(id, id, venue);
  const original = fresh(time, 1);
  act(original, id, join, 'Founder');
  settle(original, time + 2 * day);
  const duplicate = fresh(time + 2 * day, 2);
  act(duplicate, id, join, 'Founder');
  const saved = { ...original, marketRace: duplicate };
  await sync({ p_club: venue, p_member: id, p_expected: 0, p_next: saved });
  clock.now = time + 6 * day;
  const expected = structuredClone(original);
  settle(expected, clock.now);
  const merged = await play();
  assertUnified(merged);
  assert.equal(merged.state.p[id].cash, expected.p[id].cash);
  assert.deepEqual(merged.state.p[id].history, expected.p[id].history);
  assert.deepEqual(Object.keys(merged.state.lots), Object.keys(original.lots));
  assert.deepEqual((await world(venue)).state.beforeUnification, saved);
  assert.equal((await play(1)).rev, merged.rev);
});

test('different founders in the two saves retain their portfolios, one clock and distinct company slots', async () => {
  const { venue, people: [oldId, newId] } = await venueWithMembers();
  const { play, clock } = session(newId, newId, venue);
  const original = fresh(time, 1);
  act(original, oldId, join, 'Older');
  clock.now += day;
  settle(original, clock.now);
  const parallel = fresh(clock.now, 2);
  act(parallel, newId, join, 'Newer');
  act(parallel, newId, { k: 'project', i: site, n: 2, price: plot(site).price });
  await sync({ p_club: venue, p_member: oldId, p_expected: 0, p_next: { ...original, marketRace: parallel } });
  const merged = await play();
  assertUnified(merged);
  assert.equal(merged.state.start, original.start);
  assert.equal(merged.state.d, 1);
  assert.equal(Object.keys(merged.state.p).length, 2);
  assert.equal(Object.keys(merged.state.lots).length, 3);
  assert.notEqual(merged.state.p[oldId].index, merged.state.p[newId].index);
  for (const [source, id] of [[original, oldId], [parallel, newId]]) {
    assert.equal(merged.state.p[id].cash, source.p[id].cash);
    assert.equal(merged.state.lots[source.p[id].home].o, id);
  }
  assert.equal(merged.state.lots[site].o, newId);
  assert.equal(merged.state.lots[site].b, 2);
  assert.deepEqual((await play(2)).state, merged.state);
  assert.deepEqual(await receipts(venue), { n: 0 });
});

test('a conflicting incoming deed and its queued upgrade move together without taking another owner’s site', async () => {
  const { venue, people: [first, second] } = await venueWithMembers();
  const { play, clock } = session(second, second, venue);
  const original = fresh(time, 1);
  act(original, first, join, 'Original');
  act(original, first, buy);
  act(original, first, { k: 'build', i: site, n: 3 });
  clock.now = time + 2 * day;
  settle(original, clock.now);
  const incoming = fresh(clock.now, 2);
  act(incoming, second, join, 'Incoming');
  act(incoming, second, { ...buy, k: 'project', n: 2 });
  act(incoming, second, { ...order, price: 4500 });
  await sync({ p_club: venue, p_member: first, p_expected: 0, p_next: { ...original, marketRace: incoming } });

  const merged = await play();
  assertUnified(merged);
  const pending = merged.state.p[second].queue[0];
  assert.equal(pending.day, 3);
  assert.notEqual(pending.i, site);
  assert.equal(plot(pending.i).r, plot(site).r);
  assert.equal(plot(pending.i).z, plot(site).z);
  assert.equal(merged.state.lots[pending.i].o, second);
  assert.equal(merged.state.lots[pending.i].lv, 1);
  assert.equal(Object.keys(merged.state.lots).length, 4);
  clock.now += day;
  const after = await play(1);
  assert.equal(after.state.lots[site].o, first);
  assert.equal(after.state.lots[site].b, 3);
  assert.equal(after.state.lots[site].lv, 1);
  assert.equal(after.state.lots[pending.i].b, 2);
  assert.equal(after.state.lots[pending.i].lv, 2);
  assert.equal(after.state.p[second].queueLog[0].spent, 4500);
  assert.deepEqual((await play(2)).state, after.state);
});
