// node scripts/audit-landfall-market.mjs --seeds=2
// node scripts/audit-landfall-market.mjs --seeds=280 --race-only
// Add --from=280 for a second set of seasons after calibration.
// All actions go through the production engine, with no network or live club access.
import assert from 'node:assert/strict';
import {
  W, H, day, terms, names, plot, fresh, settle, act, book, rank, costFor, crewCost, stats,
} from '../supabase/functions/landfall/engine.mjs';

const seeds = Number(process.argv.find(x => x.startsWith('--seeds='))?.slice(8) ?? 2);
const from = Number(process.argv.find(x => x.startsWith('--from='))?.slice(7) ?? 0);
const raceOnly = process.argv.includes('--race-only');
assert.ok(Number.isSafeInteger(seeds) && seeds > 0, 'Expected --seeds=positiveInteger');
assert.ok(Number.isSafeInteger(from) && from >= 0 && Number.isSafeInteger(from + seeds), 'Expected --from=nonnegativeInteger');
const roles = ['Grower', 'Landlord', 'Retailer', 'Hauler', 'Hotelier', 'Builder', 'District'];
const standard = roles.map((_, i) => i + 1);
const sites = standard.map(() => names.map(() => []));
for (let i = 0; i < W * H; i++) {
  const t = plot(i);
  if (!t) continue;
  sites[t.z][t.r].push(t);
  if (t.road) sites[6][t.r].push(t);
}
for (const region of sites.flat()) region.sort((a, b) => a.price - b.price || a.i - b.i);

const stop = terms - 4;
const median = list => {
  const a = [...list].sort((x, y) => x - y);
  return (a[Math.floor((a.length - 1) / 2)] + a[Math.floor(a.length / 2)]) / 2;
};
const percent = n => +(100 * n).toFixed(2);
let worlds = 0;

// Expand to tier three before moving on. Rotate starting districts and seats
// between worlds. A district planner pairs homes with a shop or depot locally.
function invest(s, agent, queued) {
  const { id, role, offset } = agent;
  const p = s.p[id];
  const holdings = Object.entries(s.lots).filter(([, l]) => l.o === id).map(([i, l]) => ({ i: +i, ...l }));
  let built = holdings.reduce((n, l) => n + l.lv, 0) - 1;
  for (let step = 0; step < 3; step++) {
    if (queued && s.d + step + 1 >= stop) return;
    const block = Math.floor(built / agent.tierCap);
    const n = role === 7 ? [2, 3, 2, 4][block % 4] : role;
    let lot = holdings.find(l => l.b === n && l.lv < agent.tierCap);
    if (!lot) {
      const regions = sites[n].filter(r => r.length);
      const index = role === 7 ? Math.floor(block / 2) : block;
      for (let j = 0; j < regions.length; j++) {
        const t = regions[(offset + index + j) % regions.length].find(t =>
          !s.lots[t.i] && !holdings.some(l => l.i === t.i));
        if (t) {
          lot = { i: t.i, b: n, lv: 0 };
          holdings.push(lot);
          break;
        }
      }
    }
    assert.ok(lot, 'No available matched terrain');
    const { i } = lot;
    const price = s.lots[i] ? 0 : plot(i).price;
    const spend = price + costFor(s, n);
    if (queued) {
      // Named sites only. If the first build fails a later instruction may
      // still buy this plot within the same budget. No assumed future income.
      act(s, id, { k: 'queue', i, n, price: spend, floor: 0, fill: 0 });
    } else {
      const crew = crewCost(s, id, n, s.lots[i]);
      if (p.crews < crew || p.cash < spend || (price && !p.permits)) return;
      const cash = p.cash, crews = p.crews;
      act(s, id, { k: 'project', i, n, price });
      assert.equal(s.p[id].cash, cash - spend);
      assert.equal(s.p[id].crews, crews - crew);
      assert.equal(s.lots[i].lv, lot.lv + 1);
    }
    lot.lv++;
    built++;
  }
}

function reserve(s, id) {
  const { ids, tiers } = book(s, id);
  let limit = Math.floor(tiers / 3);
  const lowest = ids.map(i => ({ i: +i, fill: stats(s, i, s.lots[i]).fill })).sort((a, b) => a.fill - b.fill);
  for (const { i } of lowest) {
    if (!limit) break;
    const l = s.lots[i];
    if (stats(s, i, { ...l, reserved: 1 }).net <= stats(s, i, l).net) continue;
    act(s, id, { k: 'reserve', i, n: 1 });
    limit--;
  }
}

function race(seed, lineup, { queue = -1, network = -1, late = false, orders = false, pivot = 0 } = {}) {
  worlds++;
  const s = fresh(Date.UTC(2026, 0, 5) + 17 * seed * day, 2);
  assert.equal(s.economy, 2);
  const agents = lineup.map((role, i) => ({
    role, id: 'firm' + i, offset: 17 * seed + 7 * i, queued: i === queue, tierCap: i === network ? 1 : 3,
    start: late ? [0, 0, 7, 30][i] : 0, ran: 0, skipped: 0,
  }));
  const seats = agents.slice(seed % agents.length).concat(agents.slice(0, seed % agents.length));
  for (let d = 0; d < terms; d++) {
    if (pivot && d === 7) agents[0].role = pivot;
    for (const a of seats) if (d === a.start) act(s, a.id, { k: 'join' }, roles[a.role - 1]);
    for (const a of seats) {
      if (d < a.start || (a.queued && d % 3)) continue;
      if (d < stop) invest(s, a, false);
      if (a.queued && d + 1 < stop) invest(s, a, true);
      if (orders && d % 5 === 0) reserve(s, a.id);
    }
    settle(s, s.start + (d + 1) * day);
    assert.equal(s.d, d + 1);
    for (const a of agents) {
      const p = s.p[a.id];
      if (!p) continue;
      if (s.d === 30) a.day30 = book(s, a.id).worth;
      if (p.queueLog?.[0]?.day === s.d) a[p.queueLog[0].ok ? 'ran' : 'skipped']++;
    }
  }
  const table = rank(s), winners = table.filter(x => x.place === 1);
  assert.equal(table.length, agents.length);
  assert.ok(winners.length);
  return agents.map(a => {
    const result = table.find(x => x.id === a.id);
    assert.ok(Number.isSafeInteger(result.worth));
    assert.equal(result.invoices ?? 0, 0);
    if (a.queued) assert.equal(a.ran + a.skipped, stop - 1);
    return { ...a, worth: result.worth, wins: result.place === 1 ? 1 / winners.length : 0 };
  });
}

const comparison = roles.map(() => ({ daily: [], queued: [], network: [] }));
const pressure = [], access = [], lateEntry = [];
for (let seed = from; seed < from + seeds; seed++) {
  const main = race(seed, standard);
  for (const [queue, daily] of main.entries()) {
    comparison[queue].daily.push(daily);
    if (raceOnly) continue;
    comparison[queue].queued.push(race(seed, standard, { queue })[queue]);
    if (daily.role <= 6) comparison[queue].network.push(race(seed, standard, { network: queue })[queue]);
  }
  if (raceOnly) continue;
  for (const count of [2, 4, 8, 12]) {
    const lineup = Array.from({ length: count }, (_, i) => standard[(seed + i) % standard.length]);
    const rows = race(seed, lineup);
    access.push({ seed, count, champion: roles[rows.find(r => r.wins).role - 1], median: median(rows.map(r => r.worth)) });
  }
  const late = race(seed, [1, 1, 1, 1], { late: true });
  lateEntry.push({ seed, growersByEntryClose: late.map(r => [r.start, r.worth]) });
  const field = 1 + seed % 6, pivot = [1, 2, 6].includes(field) ? 5 : 6;
  const crowd = [field, field, field, field, ...standard.filter(n => n !== field && n !== pivot).slice(0, 3)];
  const stay = opts => median(race(seed, crowd, opts).slice(0, 4).map(r => r.worth));
  pressure.push({
    seed, field: roles[field - 1], local: stay({}), orders: stay({ orders: true }),
    switchTo: roles[pivot - 1], switched: race(seed, crowd, { orders: true, pivot })[0].worth,
  });
}

const share = rows => rows.reduce((n, r) => n + r.wins, 0) / rows.length;
const finish = rows => median(rows.map(r => r.worth));
const results = comparison.map(({ daily, queued, network }, i) => ({
  role: roles[i], day30: median(daily.map(r => r.day30)), day90: finish(daily), winsPct: percent(share(daily)),
  ...(!raceOnly && {
    queuedVsDailyPct: percent(finish(queued) / finish(daily)), queuedWinsPct: percent(share(queued)),
    skipped: queued.reduce((n, r) => n + r.skipped, 0),
  }),
  ...(network.length > 0 && {
    tierOneVsDailyPct: percent(finish(network) / finish(daily)), tierOneWinsPct: percent(share(network)),
  }),
}));
const values = results.map(r => r.day90);
const spread = Math.max(...values) / Math.min(...values) - 1;
const flags = [];
if (spread > 0.1) flags.push('Median spread above 10%');
for (const [i, { daily, queued }] of comparison.entries()) {
  if (share(daily) < 0.07 || share(daily) > 0.22) flags.push(roles[i] + ' outside 7–22% win share');
  if (!raceOnly && finish(queued) <= 0.95 * finish(daily)) flags.push(roles[i] + ' queue at or below 95%');
}
console.log(JSON.stringify({
  from, seeds, worlds, rules: 2, closes: terms, spreadPct: percent(spread), flags, results,
  ...(!raceOnly && { pressure, access, lateEntry }),
  scope: 'Deterministic matched-terrain scripts. Each variant faces six daily rivals. No elective loans, trades, votes or office purchases. Small samples cannot establish competitive balance.',
}, null, 2));
