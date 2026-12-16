// Run from the DH checkout with node tests/landfall/multiplayer.test.mjs.
import assert from 'node:assert/strict';
import { handle } from '../../supabase/functions/landfall/handler.mjs';
import { day, homeChoices, marketCredit, plot } from '../../supabase/functions/landfall/engine.mjs';
import { db, club, a, b, c, other, q, allowed, sync, asMember } from './fixture_db.mjs';
let time = 1234567;
assert(await allowed(club, a));
assert(!(await allowed(club, c)));
assert(!(await allowed(other, a)));

// Deliberately let invalid members reach the service RPC to test its own
// recheck independently of the Edge Function's JWT gate.
const call = (member, order, rev = 0, requestId = order ? crypto.randomUUID() : null, override = {}) =>
  handle(
    { club, member, rev, order, requestId },
    { id: member },
    { allowed: async () => true, displayName: async (id) => (id === a ? 'A' : 'B'), sync, ...override },
    () => time,
  );
assert((await call(c)).blocked);
assert((await call(a, null, 0, null, { allowed: async () => false })).blocked);
const snapshot = await call(a);
assert.equal(snapshot.rev, 0);
assert.equal(snapshot.serverNow, time);
assert.equal(snapshot.state.economy, 2);
assert.deepEqual(snapshot.state.p, {});
assert.equal((await q('select count(*)::int as n from landfall_worlds')).n, 0);
const joined = await call(a, { k: 'join' });
assert.equal(joined.rev, 1);
assert.equal(joined.state.p[a].home, homeChoices(snapshot.state)[0]);
assert.equal(joined.state.marketRace, undefined);
const second = await call(b, { k: 'join' }, 1);
assert.equal(second.rev, 2);
assert.notEqual(second.state.p[b].home, second.state.p[a].home);
const i = second.state.p[a].home + 1;
const bid = { k: 'buy', i, price: plot(i).price };
const ids = [crypto.randomUUID(), crypto.randomUUID()];
const both = await Promise.all([call(a, bid, 2, ids[0]), call(b, bid, 2, ids[1])]);
assert.equal(both.filter((x) => x.error).length, 1);
const idx = both.findIndex((x) => !x.error),
  winner = [a, b][idx],
  loser = [b, a][idx];
const replay = await call(winner, bid, 2, ids[idx]);
assert(replay.replay);
assert.equal(replay.rev, 3);
assert.equal(replay.state.p[winner].cash, 18000 - bid.price);
assert.equal(replay.state.p[loser].cash, 18000);
assert.equal(replay.state.lots[i].o, winner);
assert.equal((await q('select count(*)::int as n from landfall_receipts')).n, 3);
assert.deepEqual((await q('select action from landfall_receipts where request_id=$1', ids[idx])).action,
  { ...bid, economy: 2 });
await assert.rejects(
  sync({ p_club: club, p_member: winner, p_order: { ...bid, economy: 2, price: 0 }, p_request: ids[idx] }),
  /Receipt mismatch/,
);
assert.deepEqual(
  await sync({ p_club: club, p_member: winner, p_order: null, p_request: null, p_expected: 2, p_next: {} }),
  { conflict: true },
);
assert.deepEqual(await sync({ p_club: other, p_member: winner, p_order: null, p_request: null }), {
  denied: true,
});
await assert.rejects(asMember(a, 'select state from landfall_worlds'), /permission denied/);
await assert.rejects(asMember(a, 'select action from landfall_receipts'), /permission denied/);
assert((await call(loser, { k: 'build', i, n: 1 }, 3)).error);
assert((await call(winner, { k: 'build', i, n: 1, cash: 200 }, 3)).error);
time += day;
const shifted = await call(winner, { k: 'build', i, n: 1 }, 3);
assert(shifted.error);
assert.equal(shifted.serverNow, time);
assert.equal(shifted.rev, 4);
const built = await call(winner, { k: 'build', i, n: 1 }, 4);
assert.equal(built.rev, 5);
assert.equal(built.state.lots[i].b, 1);
assert.equal(built.state.p[winner].cash, shifted.state.p[winner].cash - 3900);
assert.equal(built.state.p[winner].crews, shifted.state.p[winner].crews - 2);
const listed = await call(winner, { k: 'list', i, n: 4300 }, 5);
assert.equal(listed.rev, 6);
const transfer = await call(loser, { k: 'buy', i, price: 4300 }, 6);
assert.equal(transfer.state.lots[i].o, loser);
assert.equal(transfer.state.p[winner].cash, listed.state.p[winner].cash + 4300);
async function visibleSignals(id) {
  return asMember(id, 'select count(*)::int as count,max(rev)::int as revision from landfall_signals');
}
assert.deepEqual(await visibleSignals(a), { count: 1, revision: 7 });
assert.deepEqual(await visibleSignals(c), { count: 0, revision: null });
assert.deepEqual(
  await q(
    "select has_table_privilege('authenticated','landfall_signals','update') as write, has_table_privilege('anon','landfall_signals','select') as read",
  ),
  { write: false, read: false },
);
// Both clubs can have active games. The same request identifier is local
// to one club and player, even if two sessions submit their first order.
await q(
  "insert into club_installed_assets select $1,id,true,true from platform_assets where slug='landfall'",
  other,
);
assert.equal(await allowed(other, c), true);
assert.equal(await allowed(other, b), false);
assert.equal(await allowed(club, c), false);
let otherTime = time;
const joinOther = () =>
  handle(
    { club: other, member: c, order: { k: 'join' }, requestId: ids[idx], rev: 0 },
    { id: c },
    { allowed: (id) => allowed(id, c), displayName: async () => 'C', sync },
    () => otherTime,
  );
const deliveries = await Promise.all([joinOther(), joinOther()]);
assert.equal(deliveries.filter((x) => x.replay).length, 1);
for (const delivery of deliveries) {
  assert.equal(delivery.rev, 1);
  assert.deepEqual(Object.keys(delivery.state.p), [c]);
}
assert.deepEqual(await visibleSignals(a), { count: 1, revision: 7 });
assert.deepEqual(await visibleSignals(c), { count: 1, revision: 1 });
assert.deepEqual(await sync({ p_club: other, p_member: a, p_order: null, p_request: null }), {
  denied: true,
});
// A delayed relaunch can replay a successful order while multiple devices
// reconcile overdue closes. Only one settlement and no new charge may commit.
const otherPlayer = (order, rev = 0) =>
  handle(
    { club: other, member: c, order, rev, requestId: order ? crypto.randomUUID() : null },
    { id: c },
    { allowed: (id) => allowed(id, c), sync },
    () => otherTime,
  );
const home = deliveries[0].state.p[c].home;
otherTime += day;
const future = await otherPlayer({ k: 'care', i: home }, 2);
assert.match(future.error, /market changed/);
assert.equal(future.rev, 2);
assert.equal(future.state.d, 1);
assert.equal(future.state.lots[home].care, true);
otherTime += day * 6;
const [recovered, concurrentRead, stale] = await Promise.all([
  joinOther(),
  otherPlayer(),
  otherPlayer({ k: 'care', i: home }, 2),
]);
assert.equal(recovered.replay, true);
assert.match(stale.error, /market changed/);
for (const snapshot of [recovered, concurrentRead, stale]) {
  assert.equal(snapshot.rev, 3);
  assert.equal(snapshot.serverNow, otherTime);
  assert.equal(snapshot.state.d, 7);
  assert.equal(snapshot.state.p[c].history.length, 7);
  assert.equal(snapshot.state.p[c].cash, recovered.state.p[c].cash);
  assert.equal(snapshot.state.lots[home].care, true);
}
assert.deepEqual(await visibleSignals(c), { count: 1, revision: 3 });
otherTime += day * 104;
const final = await otherPlayer();
assert.equal(final.state.d, 90);
assert.equal(final.rev, 4);
assert.match((await otherPlayer({ k: 'care', i: home }, final.rev)).error, /Season complete/);
otherTime += day * 30;
const frozen = await otherPlayer();
assert.equal(frozen.rev, final.rev);
assert.deepEqual(frozen.state, final.state);
assert.equal((await q('select count(*)::int as n from landfall_receipts where club_id=$1', other)).n, 1);
await q('delete from club_installed_assets where club_id=$1', other);
assert.equal(await allowed(other, c), false);
assert.deepEqual(await visibleSignals(c), { count: 0, revision: null });

// The operator can also disable a live game without losing the season.
await db.exec("update platform_assets set is_active=false where slug='landfall'");
assert.equal(await allowed(club, b), false);
assert.deepEqual(await visibleSignals(a), { count: 0, revision: null });
assert((await call(a)).blocked);
await db.exec("update platform_assets set is_active=true where slug='landfall'");
assert.equal((await call(a)).rev, 7);
const advance = marketCredit(transfer.state, loser, i).amount;
assert.ok(advance > 0);
const revoked = await call(loser, { k: 'loan', i, n: advance }, 7, crypto.randomUUID(), {
  sync: async (args) => {
    if (args.p_next) await db.exec('update club_installed_assets set enabled=false');
    return sync(args);
  },
});
assert(revoked.blocked);
assert.equal((await visibleSignals(b)).count, 0);
assert.equal((await q('select rev::int as v from landfall_worlds where club_id=$1', club)).v, 7);
await db.exec('update club_installed_assets set enabled=true,visible_to_members=false');
assert(!(await allowed(club, a)));
assert((await call(a)).blocked);
await db.exec("update club_installed_assets set visible_to_members=true;update clubs set status='closed'");
assert(!(await allowed(club, a)));
await db.exec(`update clubs set status='active';insert into dh_private_accounts values('${a}',null)`);
assert(!(await allowed(club, a)));
assert((await call(a)).blocked);
await db.exec(`update dh_private_accounts set workspace_id='${club}'`);
assert(!(await allowed(club, b)));
assert((await call(b)).blocked);
await db.exec(`delete from dh_private_accounts;delete from club_members where user_id='${a}'`);
assert((await call(a)).blocked);
await db.close();
console.log(
  'PASS PostgreSQL fixtures, real migrations, access gates, stale revisions, same-lot race, duplicate delivery, transfer, revoked access',
);
