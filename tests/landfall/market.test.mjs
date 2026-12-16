import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fresh, plot } from '../../supabase/functions/landfall/engine.mjs';
import {
  marketAdministration, marketBase, marketBook, marketClear, marketCost, marketDemand, marketFee,
  marketMemory, marketRegion, marketReset, marketStats, marketValue,
} from '../../supabase/functions/landfall/market.mjs';

const grove = 21617, house = 20173, store = 20181, road = 20670, beach = 23049, redcliff = 12;
const business = (b, lv = 1, extra = {}) => ({ o: 'a', b, lv, hp: 100, debt: 0, care: true, ...extra });
function snapshot(lots = {}, owners = 7) {
  const s = fresh(0, 2);
  for (const id of 'abcdefghijklmnop'.slice(0, owners)) s.p[id] = { cash: 18000 };
  s.lots = lots;
  return s;
}
function closeTo(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-7, actual + ' != ' + expected);
}

test('Redcliff starter alternatives match all six opening examples and the calibrated prices', () => {
  const baseline = marketClear(1, 1, 0, 5, 489);
  const costs = [7800, 10800, 11600, 13100, 14400, 11900];
  const examplePrices = [489, 588, 626, 679, 731, 633];
  const exampleGains = [783, 888, 897, 929, 942, 938];
  const gains = [783, 888, 887, 955, 946, 922];
  [grove, house, store, road, beach, road].forEach((id, k) => {
    const b = k + 1, levels = b === 1 ? 3 : 2;
    const s = snapshot({ [grove]: business(1, 1, { starter: true }), [id]: business(b, levels, { starter: b === 1 }) });
    const st = marketStats(s, id, s.lots[id]);
    assert.equal(st.terrain, 0);
    assert.equal(marketCost[b] * 2 + (b === 1 ? 0 : plot(id).price), costs[k]);
    const result = marketClear(b, levels, 0, marketDemand[b], marketBase[b]);
    const savings = marketBook(s, 'a').savings;
    assert.equal(savings, 3);
    const before = b === 1 ? baseline.income - baseline.fees : 0;
    assert.equal(result.income - result.fees + savings - before, gains[k]);
    const example = marketClear(b, levels, 0, marketDemand[b], examplePrices[k]);
    assert.equal(example.income - example.fees + savings - before, exampleGains[k]);
  });
});

test('orchard example rounds once and crosses the public order at 60 percent', () => {
  const half = marketClear(1, 1, 9, 5, 489);
  assert.equal(half.local, 244.5);
  closeTo(half.clearance, 68.46);
  assert.equal(half.premium, 44);
  assert.equal(half.income, 356);
  assert.equal(half.fees, 164);
  assert.equal(half.income - half.fees, 192);
  const order = marketClear(1, 1, 9, 5, 489, 1);
  assert.equal(order.income, 400);
  assert.equal(order.local + order.premium + order.clearance, 0);
  assert.equal((order.income - order.fees) * 5, 1180);
  for (const [demand, expected] of [[5, 960], [6, 1180], [10, 2065]]) {
    const st = marketClear(1, 1, 9, demand, 489);
    assert.equal((st.income - st.fees) * 5, expected);
  }
});

test('every sector matches Market Lab with and without rivals and partial orders', () => {
  const premiums = [0, 88, 96, 103, 114, 133, 136];
  for (let b = 1; b <= 6; b++) {
    for (let tiers = 1; tiers <= 3; tiers++) {
      for (let reserve = 0; reserve <= tiers; reserve++) {
        for (const rivals of [0, 1.5, 4, 18]) {
          const price = marketBase[b] * 1.13;
          const units = tiers - reserve, volume = rivals + units;
          const share = volume ? Math.min(1, marketDemand[b] / volume) : 0;
          const sold = units ? share : 0;
          const gross = (3 - tiers) / 2 * premiums[b] * sold * (units / tiers)
            + units * price * (.28 + .72 * sold) + reserve * marketBase[b] * .82;
          const result = marketClear(b, tiers, rivals, marketDemand[b], price, reserve);
          assert.equal(result.income, Math.floor(gross + 1e-9));
          assert.equal(result.fees, 109 + marketFee[b] * tiers);
          assert.equal(result.due, b === 6 ? Math.floor(result.income * .4) : 0);
          closeTo(result.offered + result.reservedUnits, tiers);
        }
      }
    }
  }
});

test('all owners share one regional fill, paid demand is bounded and all reservations leave supply', () => {
  const s = snapshot({
    [grove]: business(1, 3), [house]: business(1, 3, { o: 'b', reserved: 1 }),
    [store]: business(1, 3, { o: 'c', hp: 80 }), [road]: business(1, 3, { o: null }),
  });
  const board = marketRegion(s, redcliff, 1);
  assert.equal(board.supply, 7.4);
  assert.equal(board.reserved, 1);
  assert.ok(board.fill > 0 && board.fill < 1);
  let served = 0;
  for (const id of [grove, house, store]) {
    const st = marketStats(s, id, s.lots[id]);
    assert.equal(st.fill, board.fill);
    assert.equal(st.supply, board.supply);
    closeTo(st.local / st.price + st.clearance / (st.price * .28) + st.reservedUnits, 3 * s.lots[id].hp / 100);
    served += st.localUnits;
  }
  closeTo(served, board.demand);
  assert.equal(marketStats(s, house, s.lots[house]).terrain, -10);
  const previous = marketBook(s, 'a');
  const copy = JSON.parse(JSON.stringify(s));
  assert.deepEqual(marketBook(copy, 'a'), previous);
  delete s.lots[house];
  marketReset(s);
  assert.ok(marketBook(s, 'a').income > previous.income);
});

test('forecast substitutes the proposed lot exactly, including the first and last venue', () => {
  const s = snapshot({ [house]: business(2, 3), [store]: business(2, 2, { o: 'b' }) });
  for (const [id, proposal] of [
    [house, business(2, 3, { reserved: 1, hp: 80 })],
    [beach, business(5)], [beach, business(5, 2)], [beach, business(5, 2, { hp: 75 })],
    [grove, business(3, 1)], [store, business(2, 3, { o: 'b' })],
  ]) {
    const before = structuredClone(s);
    const preview = marketStats(s, id, proposal);
    assert.deepEqual(s, before);
    s.lots[id] = proposal;
    marketReset(s);
    assert.deepEqual(marketStats(s, id, proposal), preview);
  }
});

test('missed orders pay only delivered capacity, with no premium on unavailable units', () => {
  const s = snapshot({ [grove]: business(1, 2, { hp: 70, reserved: 1, care: false }) });
  const st = marketStats(s, grove, s.lots[grove]);
  assert.equal(st.offered, .7);
  assert.equal(st.reservedUnits, .7);
  assert.equal(st.missed, .3);
  assert.equal(st.penalty, 30);
  closeTo(st.order, .7 * 489 * .82);
  closeTo(st.premium, 44 * .7 / 2);
  assert.equal(st.charge, 85 + 2 * 55 + 30);
  const b = marketBook(s, 'a');
  assert.equal(b.penalty, 30);
  assert.equal(b.missed, 1);
  assert.equal(b.net, st.net);
  assert.equal(b.savings, 0);
});

test('retail takes first claim on served households, freight gets the remainder only', () => {
  const s = snapshot({ [house]: business(2, 2), [store]: business(3, 1), [road]: business(4, 2) });
  assert.equal(marketBook(s, 'a').pairings, 133 + 80);
  s.lots[house].reserved = 1;
  marketReset(s);
  assert.equal(marketBook(s, 'a').pairings, 133);
  s.lots[store].hp = 50;
  marketReset(s);
  assert.equal(marketBook(s, 'a').pairings, Math.floor(.5 * 133 + .5 * 80));
  s.lots[store].o = 'b';
  marketReset(s);
  assert.equal(marketBook(s, 'a').pairings, 80);
  assert.equal(marketBook(s, 'b').pairings, 0);
});

test('a loan or listing cannot add value, receivables and deferred repairs count once', () => {
  const lot = business(6, 2);
  const s = snapshot({ [road]: lot });
  const original = marketBook(s, 'a');
  assert.equal(original.worth, 18000 + plot(road).price + 4600 * 2 * .8);
  s.p.a.cash += 2001;
  Object.assign(lot, { ask: 99000, debt: 2001 });
  marketReset(s);
  const financed = marketBook(s, 'a');
  assert.equal(financed.interest, 51);
  assert.equal(financed.worth, original.worth);
  assert.equal(financed.net, original.net - 51);
  const due = Math.floor(original.income * .4);
  assert.equal(financed.due, due);
  s.p.a.cash += financed.net - due;
  s.p.a.invoices = due;
  assert.equal(marketBook(s, 'a').worth, financed.worth + financed.net);
  const full = marketValue(road, lot);
  lot.hp -= 5;
  assert.equal(marketValue(road, lot), full - 5 * 12);
  assert.equal(marketValue(road, business(0, 0, { hp: 20 })), plot(road).price);
});

test('progressive overhead caps and offices can reduce it without paying out a surplus', () => {
  assert.equal(marketAdministration(6), 0);
  assert.equal(marketAdministration(7), 1);
  assert.equal(marketAdministration(16), 110);
  assert.equal(marketAdministration(106), 7500);
  const s = snapshot({
    [grove]: business(1, 3, { starter: true }), [store]: business(1, 3),
    [house]: business(1, 3), [road]: business(1, 3, { hp: 75 }),
  });
  const b = marketBook(s, 'a');
  assert.equal(b.specialization, Math.floor(8 * .85 * 8));
  assert.ok(b.savings <= b.fees);
  assert.equal(b.admin, 40);
  s.p.a.offices = [redcliff];
  const withOffice = marketBook(s, 'a');
  assert.equal(withOffice.officeSavings, 40);
  assert.equal(withOffice.admin, 60);
});

test('regional demand uses last close’s actual leases and jobs, with bounded effects', () => {
  const s = snapshot({ [house]: business(2, 3, { reserved: 1 }), [store]: business(2, 3) });
  assert.equal(marketRegion(s, redcliff, 3).lag, 0);
  const history = marketMemory(s);
  const a = history[redcliff];
  assert.equal(a.jobs, 80);
  closeTo(a.occupied, Math.min(5, marketRegion(s, redcliff, 2).demand) + 1);
  s.memory = history;
  s.d++;
  assert.equal(marketRegion(s, redcliff, 3).lag, Math.min(18, Math.round(a.occupied * 4)));
  assert.equal(marketRegion(s, redcliff, 2).lag, 0);
  s.memory[redcliff] = { jobs: 2000, occupied: 50, served: [0, 100, 50, 80, 0, 0, 0] };
  s.d++;
  assert.equal(marketRegion(s, redcliff, 2).lag, 18);
  assert.equal(marketRegion(s, redcliff, 4).traffic, 12);
});

test('demand is public on day one, scales with the club, and council votes redistribute it', () => {
  const levels = [1, 7, 14].map(n => marketRegion(snapshot({}, n), redcliff, 1).demand);
  assert.ok(levels[0] > 0 && levels[0] < levels[1]);
  assert.ok(Math.abs(levels[2] - levels[1] * 2) <= .011);
  const s = snapshot();
  const appetite = () => marketDemand.reduce((sum, _, b) => sum + (b ? marketRegion(s, redcliff, b).demand : 0), 0);
  const neutral = appetite();
  s.councils = { [redcliff]: { winner: 0 } };
  marketReset(s);
  assert.ok(Math.abs(appetite() - neutral) < .06);
  assert.ok(marketRegion(s, redcliff, 1).civic > 0 && marketRegion(s, redcliff, 4).civic < 0);
  s.fund[redcliff] = 12000;
  marketReset(s);
  assert.equal(marketRegion(s, redcliff, 4).transit, .8);
  assert.equal(marketRegion(s, redcliff, 1).transit, 0);
});

test('show venues and shields change only their intended exposures', () => {
  const s = snapshot();
  assert.equal(marketRegion(s, redcliff, 5).festival, 0);
  s.lots[store] = business(3);
  marketReset(s);
  assert.equal(marketRegion(s, redcliff, 5).festival, 12);
  assert.equal(marketRegion(s, redcliff, 5).weather, 30 * 1.25);
  s.d = 10;
  const storm = marketRegion(s, redcliff, 5);
  assert.equal(storm.festival, 0);
  assert.equal(storm.weather, -35 * 1.25);
  s.shields = { [redcliff]: 6000 };
  marketReset(s);
  const protectedPrice = marketRegion(s, redcliff, 5);
  assert.equal(protectedPrice.weather, -10.94);
  assert.ok(protectedPrice.price > storm.price);
  s.d = 0;
  assert.equal(marketRegion(s, redcliff, 5).weather, 30 * 1.25);
});
