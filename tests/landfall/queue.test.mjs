import assert from 'node:assert/strict';
import { test } from 'node:test';
import { act, costFor, day, fresh, plot, settle } from '../../supabase/functions/landfall/engine.mjs';
import { runOrders, scheduleOrder } from '../../supabase/functions/landfall/queue.mjs';
import { marketRegion, marketStats } from '../../supabase/functions/landfall/market.mjs';

const site = 20173, other = 22097, alternate = 21427;
const plan = (extra = {}) => ({ k: 'queue', i: site, n: 2, price: 10000, fill: 0, floor: 0, ...extra });
function world(...names) {
  const s = fresh(0, 2);
  for (const u of names) act(s, u, { k: 'join' }, u);
  return s;
}

test('three missed closes execute like three manual projects, including upgrades and restart', () => {
  const daily = world('a'), away = structuredClone(daily);
  const primary = plan({ price: 6300 });
  act(away, 'a', primary);
  for (let n = 0; n < 2; n++) act(away, 'a', plan({ price: costFor(away, 2) }));
  assert.equal(away.p.a.cash, 18000);
  assert.deepEqual(away.p.a.queue.map(q => q.day), [1, 2, 3]);
  assert.throws(() => act(away, 'a', plan()), /Three closes/);
  assert.equal(away.lots[site], undefined);
  for (let n = 1; n <= 3; n++) {
    settle(daily, n * day);
    act(daily, 'a', { k: 'project', i: site, n: 2, price: n === 1 ? plot(site).price : 0 });
  }
  const reopened = JSON.parse(JSON.stringify(away));
  settle(reopened, 3 * day);
  const p = reopened.p.a;
  assert.deepEqual(p.queue, []);
  assert.deepEqual(p.queueLog.map(r => [r.day, r.spent, r.ok]), [[3, 4500, true], [2, 4500, true], [1, 6300, true]]);
  assert.deepEqual(reopened.lots, daily.lots);
  for (const key of ['cash', 'permits', 'crews', 'history']) assert.deepEqual(p[key], daily.p.a[key], key);
  const before = structuredClone(reopened);
  settle(reopened, 3 * day);
  runOrders(reopened);
  assert.deepEqual(reopened, before);
});

test('only valid market instructions persist and a cancellation pulls later builds forward', () => {
  const s = world('a', 'b');
  const before = structuredClone(s);
  for (const bad of [
    { i: 0 }, { i: '20173' }, { i: s.p.b.home }, { n: 0 }, { n: 7 }, { n: 1.5 },
    { price: 0 }, { price: 4500.1 }, { price: 2 ** 54 }, { floor: -1 }, { floor: NaN },
    { fill: 101 }, { fill: -1 }, { fill: 0.5 }, { fallback: site }, { fallback: 0 }, { fallback: s.p.b.home },
  ]) assert.throws(() => scheduleOrder(s, 'a', plan(bad)));
  const legacy = fresh(0);
  act(legacy, 'a', { k: 'join' }, 'Ana');
  assert.throws(() => scheduleOrder(legacy, 'a', plan()));
  assert.throws(() => act(legacy, 'a', plan()));
  assert.equal(legacy.p.a.queue, undefined);
  assert.throws(() => scheduleOrder(s, 'stranger', plan()));
  assert.deepEqual(s, before);
  act(s, 'a', plan({ n: 6 }));
  act(s, 'a', plan({ i: other }));
  assert.throws(() => act(s, 'b', { k: 'unqueue', i: 0 }));
  assert.throws(() => act(s, 'a', { k: 'unqueue', i: -1 }));
  act(s, 'a', { k: 'unqueue', i: 0 });
  assert.deepEqual(s.p.a.queue.map(q => [q.i, q.day]), [[other, 1]]);
  settle(s, day);
  assert.equal(s.lots[other].b, 2);
  assert.equal(s.lots[site], undefined);
});

test('the price, reserve, cash, crew and permit checks cannot partially buy a deed', () => {
  for (const [limit, change, reason] of [
    [{ price: 6299 }, {}, /spending/], [{ floor: 11701 }, {}, /reserve/], [{}, { cash: 6299 }, /cash/],
    [{}, { crews: 1 }, /crew/], [{}, { permits: 0 }, /permits/],
  ]) {
    const s = world('a');
    act(s, 'a', plan(limit));
    const p = Object.assign(s.p.a, change);
    s.d++;
    const before = structuredClone(s);
    runOrders(s);
    assert.match(p.queueLog[0].reason, reason);
    assert.equal(p.queueLog[0].spent, 0);
    assert.equal(p.queueLog[0].ok, false);
    assert.deepEqual(s.lots, before.lots);
    for (const key of ['cash', 'crews', 'permits']) assert.equal(p[key], before.p.a[key]);
  }
});

test('minimum fill includes the proposed tier and the fallback has its own budget check', () => {
  const s = world('a', 'b');
  act(s, 'a', plan({ fill: 34, fallback: alternate, price: 6300 }));
  // Occupy the region between signing and execution. A different, empty
  // region would still be too expensive at the approved spending limit.
  for (const i of [20163, 20164, 20165]) {
    s.lots[i] = { o: 'b', b: 2, lv: 3, hp: 100, debt: 0, care: true, ask: 0 };
  }
  s.d++;
  const target = { o: 'a', b: 2, lv: 1, hp: 100, debt: 0, care: true, ask: 0 };
  assert.ok(marketRegion(s, plot(site).r, 2).fill > .34);
  assert.ok(marketStats(s, site, target).fill < .34);
  const cash = s.p.a.cash;
  runOrders(s);
  assert.match(s.p.a.queueLog[0].reason, /minimum local fill.*Fallback.*spending/);
  assert.equal(s.p.a.cash, cash);
  assert.ok(!s.lots[site] && !s.lots[alternate]);
});

test('a competing project can take the last available demand without taking the same site', () => {
  const s = world('a', 'b');
  s.lots[20163] = { o: 'b', b: 2, lv: 3, hp: 100, debt: 0, care: true, ask: 0 };
  act(s, 'a', plan({ fill: 70 }));
  act(s, 'b', plan({ i: 20164, fill: 70 }));
  s.d++;
  runOrders(s);
  assert.equal(s.lots[site].o, 'a');
  assert.equal(s.lots[20164], undefined);
  assert.match(s.p.b.queueLog[0].reason, /minimum local fill/);
  assert.equal(s.p.b.queueLog[0].spent, 0);
});

test('a manual change at the signed site blocks stale instructions without stalling settlement', () => {
  for (const listed of [true, false]) {
    const s = world('a');
    act(s, 'a', plan());
    act(s, 'a', { k: 'project', n: listed ? 2 : 1, i: site, price: plot(site).price });
    if (listed) act(s, 'a', { k: 'list', i: site, n: 4800 });
    settle(s, day);
    assert.equal(s.lots[site].lv, 1);
    assert.equal(s.p.a.queueLog[0].spent, 0);
    assert.match(s.p.a.queueLog[0].reason, listed ? /listed/ : /Different business/);
  }
});

test('simultaneous claims rotate by close, survive object reordering and settle once', () => {
  const s = world('z', 'a');
  for (const u of ['a', 'z']) {
    act(s, u, plan());
    act(s, u, plan({ i: other }));
  }
  const reordered = structuredClone(s);
  reordered.p = { a: reordered.p.a, z: reordered.p.z };
  for (const game of [s, reordered]) {
    settle(game, 2 * day);
    assert.equal(game.lots[site].o, 'z');
    assert.equal(game.lots[other].o, 'a');
    for (const u of ['a', 'z']) {
      const log = game.p[u].queueLog;
      assert.equal(log.length, 2);
      assert.equal(log.reduce((n, r) => n + r.spent, 0), 6300);
      assert.match(log.find(r => !r.ok).reason, /taken/);
    }
  }
});

test('fallback can cross districts, but never jumps another company’s primary claim', () => {
  for (const contested of [true, false]) {
    const s = world('a', 'b');
    act(s, 'a', plan({ fallback: alternate }));
    act(s, 'b', { k: 'buy', i: site, price: plot(site).price });
    if (contested) act(s, 'b', plan({ i: alternate }));
    settle(s, day);
    const receipt = s.p.a.queueLog[0];
    assert.match(receipt.reason, /Fallback/);
    assert.equal(receipt.ok, !contested);
    assert.equal(receipt.spent, contested ? 0 : 7000);
    assert.equal(s.lots[alternate].o, contested ? 'b' : 'a');
    assert.equal(s.lots[site].b, 0);
  }
});

test('skip history is bounded and no instruction can build after scoring closes', () => {
  const s = world('a');
  for (let d = 1; d <= 13; d++) {
    act(s, 'a', plan({ price: 1 }));
    settle(s, d * day);
  }
  assert.equal(s.p.a.queueLog.length, 12);
  assert.equal(s.p.a.queueLog.at(-1).day, 2);
  settle(s, 88 * day);
  act(s, 'a', plan());
  assert.throws(() => act(s, 'a', plan()), /last close/);
  settle(s, 120 * day);
  assert.equal(s.p.a.queueLog[0].day, 89);
  assert.equal(s.lots[site].lv, 1);
  assert.throws(() => act(s, 'a', plan()));
});
