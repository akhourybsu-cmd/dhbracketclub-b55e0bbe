import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  act, book, costFor, crewCost, day, fresh, homeChoices, outlookClose, marketCredit,
  plot, quote, rank, settle, stats, terms, value,
} from '../../supabase/functions/landfall/engine.mjs';

const house = 20173, store = 20181, road = 20670, shore = 23049;
const join = (s, id) => act(s, id, { k: 'join' }, id);
function world(...players) {
  const s = fresh(0, 2);
  for (const id of players) join(s, id);
  return s;
}
function reject(s, order, id = 'a') {
  const before = structuredClone(s);
  assert.throws(() => act(s, id, order));
  assert.deepEqual(s, before);
}
function project(s, i, n) {
  act(s, 'a', { k: 'project', i, n, price: s.lots[i] ? 0 : plot(i).price });
}
function close(s, count = 1) {
  settle(s, s.start + (s.d + count) * day);
}

test('opening offers three equal-value sites and a stale choice cannot enroll a second owner', () => {
  const s = world();
  const options = homeChoices(s);
  assert.equal(new Set(options).size, 3);
  for (const i of options) {
    const t = plot(i);
    assert.equal(t.price, 2300);
    assert.equal(t.z, 1);
    assert.ok(t.near.every(j => plot(j)?.r === t.r));
  }
  const i = options[1];
  reject(s, { k: 'join', i: house });
  act(s, 'a', { k: 'join', i }, 'Prospect');
  assert.equal(s.p.a.home, i);
  assert.equal(s.p.a.cash, 18000);
  assert.equal(s.p.a.crews, 4);
  assert.equal(s.p.a.permits, 6);
  assert.equal(s.lots[i].starter, true);
  assert.equal(book(s, 'a').worth, 23420);
  reject(s, { k: 'join', i }, 'b');
  reject(s, { k: 'join' });
  close(s, 30);
  join(s, 'b');
  assert.equal(s.p.b.cash, 18000);
  assert.equal(s.p.b.surplus ?? 0, 0);
  assert.equal(s.lots[s.p.b.home].o, 'b');
});

test('all six openings spend one crew bank and quotes include the actual resulting company', () => {
  for (const [id, b, cash] of [[null, 1, 10200], [house, 2, 7200], [store, 3, 6400], [road, 4, 4900],
    [shore, 5, 3600], [road, 6, 6100]]) {
    const s = world('a');
    const p = s.p.a, i = id ?? p.home;
    for (let n = 0; n < 2; n++) {
      const before = structuredClone(s), old = book(s, 'a');
      const plan = quote(s, 'a', i, b);
      assert.deepEqual(s, before);
      project(s, i, b);
      const after = book(s, 'a');
      assert.equal(p.cash, plan.left);
      assert.equal(after.net, plan.net);
      assert.equal(after.net - old.net, plan.change);
      assert.equal(before.p.a.cash - p.cash, plan.spend);
    }
    assert.equal(p.cash, cash);
    assert.equal(p.permits, b === 1 ? 6 : 5);
    assert.equal(p.crews, 0);
    assert.deepEqual(p.industries, [b]);
    assert.equal(book(s, 'a').tiers, 3);
    assert.equal(book(s, 'a').specialization, 3);
    close(s, 3);
    assert.equal(p.permits, 12);
    assert.equal(p.crews, 6);
  }
});

test('project validates land quote, sector, funds, permits and setup crew before buying', () => {
  const s = world('a', 'b');
  const order = { k: 'project', i: house, n: 2, price: plot(house).price };
  for (const extra of [{ price: 0 }, { n: 7 }, { n: 2.5 }, { i: s.p.b.home, n: 1, price: 0 }])
    reject(s, { ...order, ...extra });
  const poor = structuredClone(s);
  poor.p.a.cash = order.price + costFor(s, 2) - 1;
  reject(poor, order);
  const exhausted = structuredClone(s);
  exhausted.p.a.permits = 0;
  reject(exhausted, order);
  project(s, house, 2);
  const shops = { k: 'project', i: store, n: 3, price: plot(store).price };
  assert.equal(crewCost(s, 'a', 3), 4);
  reject(s, shops);
  close(s);
  act(s, 'a', shops);
  assert.equal(s.p.a.crews, 0);
  assert.equal(crewCost(s, 'a', 3), 2);
  assert.equal(crewCost(s, 'a', 2), 2);
  assert.equal(crewCost(s, 'a', 4), 4);
  assert.equal(book(s, 'a').pairings, 133);
});

test('five closes of public orders exclude local volume and end with no repeat award', () => {
  const s = world('a', 'b');
  const i = s.p.a.home, order = { k: 'reserve', i, n: 1 };
  reject(s, order);
  project(s, house, 2);
  project(s, house, 2);
  reject(s, order, 'b');
  reject(s, { ...order, n: 0 });
  reject(s, { ...order, n: 1.5 });
  reject(s, { k: 'mandate', i, n: 2 });
  act(s, 'a', order);
  reject(s, { ...order, i: house });
  reject(s, { k: 'sell', i });
  reject(s, { k: 'sell', i: house });
  reject(s, { k: 'list', i: house, n: value(house, s.lots[house]) });
  for (let d = 1; d <= 5; d++) {
    const st = stats(s, i, s.lots[i]);
    assert.equal(st.offered, 0);
    assert.equal(st.local + st.premium + st.clearance, 0);
    assert.equal(st.net, 236);
    const expected = book(s, 'a');
    const cash = s.p.a.cash;
    close(s);
    assert.equal(s.p.a.cash, cash + expected.net);
    assert.equal(s.p.a.history.at(-1).orders, 1);
    assert.equal(s.p.a.misses, 0);
    if (d < 5) reject(s, order);
  }
  assert.equal(book(s, 'a').reserved, 0);
  assert.equal(stats(s, i, s.lots[i]).offered, 1);
  act(s, 'a', order);
  assert.equal(book(s, 'a').reserved, 1);
});

test('damaged reservations lose only missing service, charge the shortfall and recover after repair', () => {
  const s = world('a');
  const i = s.p.a.home;
  project(s, house, 2);
  project(s, house, 2);
  act(s, 'a', { k: 'reserve', i, n: 1 });
  act(s, 'a', { k: 'care', i });
  close(s);
  assert.equal(s.lots[i].hp, 95);
  const st = stats(s, i, s.lots[i]);
  assert.equal(st.income, Math.floor(.95 * 489 * .82));
  assert.equal(st.penalty, 5);
  close(s);
  assert.equal(s.p.a.history.at(-1).penalty, 5);
  assert.equal(s.p.a.misses, 1);
  const worth = book(s, 'a').worth, cash = s.p.a.cash;
  act(s, 'a', { k: 'repair', i });
  assert.equal(s.p.a.cash, cash - 120);
  assert.equal(book(s, 'a').worth, worth);
  act(s, 'a', { k: 'care', i });
  close(s, 3);
  assert.equal(s.p.a.misses, 1);
  assert.equal(book(s, 'a').reserved, 0);
  assert.equal(s.lots[i].hp, 100);
});

test('builder work accrues once, matures in cash on fifth close and reconciles after absence', () => {
  const s = world('a');
  project(s, road, 6);
  project(s, road, 6);
  const absent = structuredClone(s);
  let accrued = 0;
  for (let d = 1; d <= 10; d++) {
    const before = book(s, 'a'), cash = s.p.a.cash;
    assert.equal(before.due, Math.floor(stats(s, road, s.lots[road]).income * 2 / 5));
    assert.ok(before.due > 0);
    const forecast = outlookClose(s, 'a');
    accrued += before.due;
    const release = d % 5 === 0 ? accrued : 0;
    accrued -= release;
    close(s);
    assert.equal(s.p.a.cash, forecast.balance);
    assert.equal(s.p.a.cash, cash + before.net - before.due + release);
    assert.equal(s.p.a.history.at(-1).release, release);
    assert.equal(s.p.a.invoices, accrued);
    assert.equal(book(s, 'a').worth, before.worth + before.net);
  }
  close(absent, 10);
  settle(absent, absent.start + 10 * day);
  assert.deepEqual(absent, s);
});

test('the invoice belongs to the contractor even after selling the yard', () => {
  const s = world('a', 'b');
  project(s, road, 6);
  close(s);
  const earned = s.p.a.invoices;
  assert.ok(earned > 0);
  const price = value(road, s.lots[road]);
  act(s, 'a', { k: 'list', i: road, n: price });
  act(s, 'b', { k: 'buy', i: road, price });
  assert.equal(s.p.b.invoices, 0);
  close(s, 4);
  assert.equal(s.p.a.history.at(-1).release, earned);
  assert.equal(s.p.a.invoices, 0);
  assert.equal(s.p.b.history.at(-1).release, s.p.b.history.reduce((n, row) => n + row.due, 0));
});

test('credit is limited by appraisal and a revenue shock, with no wealth created on draw or repayment', () => {
  const s = world('a');
  const p = s.p.a, i = p.home;
  const cap = Math.floor(value(i, s.lots[i]) * 35 / 100);
  const credit = marketCredit(s, 'a', i);
  assert.equal(credit.cap, cap);
  assert.equal(credit.amount, cap);
  const before = book(s, 'a');
  reject(s, { k: 'loan', i, n: cap + 1 });
  act(s, 'a', { k: 'loan', i, n: cap });
  assert.equal(p.cash, 18000 + cap);
  assert.equal(book(s, 'a').worth, before.worth);
  assert.equal(book(s, 'a').net, before.net - Math.ceil(cap / 40));
  assert.equal(book(s, 'a').interest, credit.interest);
  reject(s, { k: 'loan', i, n: cap });
  act(s, 'a', { k: 'repay', i });
  assert.deepEqual(book(s, 'a'), before);
  for (const j of [house, store, road, 22096]) act(s, 'a', { k: 'buy', i: j, price: plot(j).price });
  const smaller = marketCredit(s, 'a', i);
  assert.ok(smaller.amount > 0 && smaller.amount < cap);
  assert.equal(smaller.amount, smaller.stressed * 40);
  act(s, 'a', { k: 'buy', i: 22097, price: plot(22097).price });
  assert.equal(marketCredit(s, 'a', i).amount, 0);
  reject(s, { k: 'loan', i, n: smaller.amount });
});

test('private transfers retire principal before paying proceeds and never alter combined worth', () => {
  const s = world('a', 'b');
  const i = s.p.a.home, price = value(i, s.lots[i]) - 200;
  const loan = marketCredit(s, 'a', i);
  act(s, 'a', { k: 'loan', i, n: loan.amount });
  const before = book(s, 'a').worth + book(s, 'b').worth;
  const cash = s.p.a.cash;
  reject(s, { k: 'list', i, n: price + 201 });
  act(s, 'a', { k: 'list', i, n: price });
  reject(s, { k: 'buy', i, price: price - 1 }, 'b');
  act(s, 'b', { k: 'buy', i, price });
  assert.equal(s.p.a.cash, cash + price - loan.amount);
  assert.equal(s.lots[i].o, 'b');
  assert.equal(s.lots[i].ask, 0);
  assert.equal(s.lots[i].debt, 0);
  assert.equal(book(s, 'a').worth + book(s, 'b').worth, before);
  assert.equal(value(i, s.lots[i]), price + 200);
});

test('liquidation advertises one close, with bank payment net of debt if no member buys', () => {
  const s = world('a', 'b');
  const p = s.p.a, i = p.home;
  const loan = marketCredit(s, 'a', i);
  act(s, 'a', { k: 'loan', i, n: loan.amount });
  reject(s, { k: 'liquidate', i });
  p.cash = -2000; // hardship fixture
  close(s);
  assert.equal(p.late, 1);
  act(s, 'a', { k: 'liquidate', i });
  assert.ok(s.lots[i].ask > 0);
  reject(s, { k: 'list', i, n: 0 });
  const cash = p.cash, ledger = book(s, 'a');
  const proceeds = Math.floor(value(i, s.lots[i]) * 60 / 100) - loan.amount;
  close(s);
  assert.equal(s.lots[i], undefined);
  assert.equal(p.cash, cash + ledger.net + proceeds);
});

test('a member can take over a liquidation listing without inheriting its forced sale', () => {
  const s = world('a', 'b');
  const i = s.p.a.home;
  s.p.a.cash = -2000;
  close(s);
  act(s, 'a', { k: 'liquidate', i });
  const price = s.lots[i].ask;
  act(s, 'b', { k: 'buy', i, price });
  const seller = s.p.a.cash;
  assert.equal(s.lots[i].liquidate, undefined);
  close(s);
  assert.equal(s.lots[i].o, 'b');
  assert.equal(s.p.a.cash, seller);
});

test('a pending bank sale cannot be used to support new five-close reservations', () => {
  const s = world('a');
  project(s, house, 2);
  project(s, house, 2);
  close(s, 4);
  s.p.a.cash = -2000;
  close(s);
  assert.equal(s.d, 5);
  act(s, 'a', { k: 'liquidate', i: house });
  reject(s, { k: 'reserve', i: s.p.a.home, n: 1 });
});

test('liquidation and a separate sale cannot consume the same order collateral twice', () => {
  const s = world('a', 'b');
  const extra = 22097;
  project(s, house, 2);
  project(s, house, 2);
  close(s);
  project(s, extra, 2);
  close(s, 3);
  project(s, extra, 2);
  s.p.a.cash = -10000;
  close(s);
  assert.equal(s.d, 5);
  assert.equal(book(s, 'a').tiers, 5);
  const price = value(extra, s.lots[extra]);
  const listed = structuredClone(s);
  act(listed, 'a', { k: 'list', i: extra, n: price });
  for (const state of [s, listed]) {
    act(state, 'a', { k: 'liquidate', i: house });
    act(state, 'a', { k: 'reserve', i: state.p.a.home, n: 1 });
  }
  reject(s, { k: 'sell', i: extra });
  reject(s, { k: 'list', i: extra, n: price });
  reject(listed, { k: 'buy', i: extra, price }, 'b');
  close(s);
  assert.equal(book(s, 'a').tiers, 3);
  assert.equal(book(s, 'a').reserved, 1);
});

test('three negative closes trigger one foreclosure and a one-use, nontransferable recovery', () => {
  const s = world('a');
  const p = s.p.a, i = p.home;
  const loan = marketCredit(s, 'a', i);
  act(s, 'a', { k: 'loan', i, n: loan.amount });
  p.cash = -10000;
  close(s, 2);
  assert.equal(p.late, 2);
  assert.equal(s.lots[i].o, 'a');
  const cash = p.cash, ledger = book(s, 'a');
  close(s);
  assert.equal(p.cash, cash + ledger.net + s.lots[i].ask - loan.amount);
  assert.equal(s.lots[i].o, null);
  assert.equal(s.lots[i].debt, 0);
  assert.equal(p.late, 0);
  assert.equal(book(s, 'a').ids.length, 0);
  act(s, 'a', { k: 'recover', i });
  assert.equal(s.lots[p.home].relief, true);
  assert.equal(p.cash, 1200);
  reject(s, { k: 'sell', i: p.home });
  reject(s, { k: 'list', i: p.home, n: value(p.home, s.lots[p.home]) });
  reject(s, { k: 'loan', i: p.home, n: 1 });
  close(s, 7);
  assert.equal(s.lots[i], undefined);
  p.cash = -10000;
  close(s, 3);
  assert.equal(book(s, 'a').ids.length, 0);
  reject(s, { k: 'recover', i: p.home });
});

test('only staffed offices earn overhead savings and closing an office stops its daily charge', () => {
  const s = world('a');
  const order = { k: 'office', i: house };
  reject(s, order);
  for (const i of [house, store, road]) {
    project(s, i, 2);
    close(s, 2);
  }
  close(s, 8);
  const p = s.p.a, cash = p.cash;
  act(s, 'a', order);
  assert.equal(p.cash, cash - 4800);
  reject(s, order);
  assert.equal(book(s, 'a').officeFees, 60);
  assert.equal(book(s, 'a').officeSavings, 0);
  for (const i of [house, store, road]) {
    project(s, i, 2);
    close(s, 3);
  }
  const b = book(s, 'a');
  assert.ok(b.officeSavings > 0);
  act(s, 'a', { k: 'closeOffice', i: house });
  const after = book(s, 'a');
  assert.equal(after.officeFees, 0);
  assert.equal(after.officeSavings, 0);
  assert.equal(after.net, b.net + b.officeFees - b.officeSavings);
});

test('final close applies deferred repairs, pays invoices, awards no free cup cash and cannot replay', () => {
  const s = world('a');
  project(s, road, 6);
  project(s, road, 6);
  close(s, terms - 1);
  const p = s.p.a, i = p.home;
  assert.equal(p.award, 0);
  act(s, 'a', { k: 'care', i });
  const before = book(s, 'a');
  close(s);
  assert.equal(p.invoices, 0);
  assert.equal(s.lots[i].hp, 95);
  assert.equal(rank(s)[0].worth, before.worth + before.net - 60);
  assert.equal(p.cash, 6100 + p.surplus);
  assert.equal(p.history.length, 14);
  assert.equal(outlookClose(s, 'a'), null);
  reject(s, { k: 'repair', i });
  const done = structuredClone(s);
  close(s, 100);
  assert.deepEqual(s, done);
});

test('tie resolution uses operating surplus then missed obligations and allows shared places', () => {
  const s = world('a', 'b', 'c', 'd', 'e');
  s.d = terms;
  Object.assign(s.p.a, { surplus: 12, misses: 1 });
  Object.assign(s.p.b, { surplus: 12, misses: 0 });
  Object.assign(s.p.c, { surplus: 12, misses: 0 });
  Object.assign(s.p.d, { surplus: 11, misses: 0 });
  Object.assign(s.p.e, { surplus: 99, misses: 0, cash: 17999 });
  const rows = rank(s);
  assert.deepEqual(rows.map(p => p.place), [1, 1, 3, 4, 5]);
  assert.deepEqual(rows.map(p => p.id), ['b', 'c', 'a', 'd', 'e']);
});
