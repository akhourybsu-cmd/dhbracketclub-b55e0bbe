// Landfall shared markets. Index zero is undeveloped land. The forecast and
// the server both use this module, including the final whole-dollar rounding.
import { plot, names, outlook, council, culture } from './engine.mjs';

export const marketCost = [0, 3900, 4500, 4900, 5200, 5400, 4600];
// Calibrated with the seven-company race in scripts/audit-landfall-market.mjs.
export const marketBase = [0, 489, 588, 621, 692, 733, 625];
export const marketPairing = { retail: 133, freight: 80 };
export const marketFee = [0, 55, 115, 150, 190, 240, 145];
export const marketDemand = [0, 4.7, 4.45, 5.5, 4.2, 4.6, 4.5];
export const marketPremium = [0, 88, 96, 103, 114, 133, 136];
export const marketRisk = [0, .90, .38, .80, .85, 1.25, .72];
export const marketOffices = { opening: 4800, daily: 60, perTier: 28 };
export const marketMissFee = 100;

const marketRound = x => Math.round(x * 100) / 100;
const marketFloor = x => Math.floor(x + 1e-9); // Correct sub-cent floating point drift at a dollar boundary.
const marketVector = () => marketBase.map(() => 0);

export function marketValue(i, l) {
  const repairs = l.b ? (100 - l.hp) * 12 : 0;
  return plot(+i).price + Math.max(0, Math.floor(marketCost[l.b] * l.lv * .8) - repairs);
}

export function marketAdministration(tiers) {
  const excess = Math.max(0, tiers - 6);
  return Math.round(excess * Math.min(150, 2.2 * excess) / 2);
}

// A reserved tier has its own service obligation. Its undelivered fraction
// cannot return to local supply. The order and clearance prices never stack.
export function marketClear(b, lv, rivals, demand, price, reserved = 0, hp = 100) {
  const offered = (lv - reserved) * hp / 100;
  const reservedUnits = reserved * hp / 100;
  const supply = marketRound(Math.max(0, rivals) + offered);
  const fill = supply ? Math.min(1, demand / supply) : 0;
  const localUnits = offered * fill;
  const local = localUnits * price;
  const clearance = (offered - localUnits) * price * .28;
  const premium = lv ? marketPremium[b] * (3 - lv) / 2 * localUnits / lv : 0;
  const order = reservedUnits * marketBase[b] * .82;
  const income = marketFloor(local + clearance + premium + order);
  const due = b === 6 ? Math.floor(income * 2 / 5) : 0;
  const missed = reserved * (100 - hp) / 100;
  const penalty = Math.round(missed * marketMissFee);
  const fees = (b ? 109 : 85) + marketFee[b] * lv;
  return { demand, supply, fill, price, offered, localUnits, reservedUnits, local,
    clearance, premium, order, income, due, missed, penalty, fees };
}

// Build one supply index per snapshot. Whole hundredths of a tier are used
// in the accumulator so order of insertion and JSON round trips are harmless.
const marketIndices = new WeakMap();
export function marketReset(s) {
  marketIndices.delete(s);
}

function marketVenue(l) {
  return !!l?.o && l.hp >= 80 && (l.b === 3 || l.b === 5);
}

function marketIndex(s) {
  const cached = marketIndices.get(s);
  if (cached && cached.day === s.d) return cached;
  const regions = names.map(() => ({ local: marketVector(), reserved: marketVector(), venues: 0, quotes: [] }));
  const owners = new Map();
  for (const [i, lot] of Object.entries(s.lots)) {
    if (!lot.o) continue;
    if (!owners.has(lot.o)) owners.set(lot.o, []);
    owners.get(lot.o).push(i);
    if (!lot.b) continue;
    const area = regions[plot(+i).r], n = lot.reserved || 0;
    area.local[lot.b] += (lot.lv - n) * lot.hp;
    area.reserved[lot.b] += n * lot.hp;
    if (marketVenue(lot)) area.venues++;
  }
  // Keep a public customer base in small clubs. Beyond seven companies
  // increase demand at the same rate as crews entering the world.
  const count = Object.keys(s.p).length;
  const index = { day: s.d, regions, owners, scale: count <= 7 ? .65 + .05 * count : count / 7 };
  marketIndices.set(s, index);
  return index;
}

// Stable sector trends and regional shifts. Only public world data enters the
// mix, so evaluating a quote cannot consume a random draw from settlement.
function marketWave(s, r, b, period, span) {
  let x = Math.imul((s.start / 86400000) | 0, 0x9e3779b1)
    ^ Math.imul(1 + r * 7 + b, 0x85ebca6b) ^ Math.imul(1 + Math.floor(s.d / period), 0xc2b2ae35);
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
  return ((x ^ (x >>> 16)) >>> 0) % (2 * span + 1) - span;
}

function marketBoard(s, r, b, area, scale, venue) {
  const last = s.memory?.[r], jobs = last?.jobs ?? 80, occupied = last?.occupied ?? 0;
  const served = last?.served ?? marketVector();
  const [, crops, , shops, freight, nights] = served;
  // Only actual occupancy supports stores. Empty homes never supply
  // themselves with jobs. The cap prevents a runaway demand feedback loop.
  const lag = Math.min(18, Math.round([0, 3 * shops, (jobs - 80) / 12, 4 * occupied,
    2 * (crops + shops), 2 * shops + occupied, 2 * occupied + nights][b]));
  const connected = (s.fund?.[r] ?? 0) >= 12000;
  const transit = connected && b === 4 ? .8 : 0;
  const traffic = Math.min(12, Math.max(0,
    Math.ceil(served.reduce((a, n) => a + n, 0) - 7 - 3 * freight - (connected ? 14 : 0))));
  const policy = council(s, r);
  // Redistribute the council budget by subtracting the weighted mean change.
  const civic = policy ? marketRound((policy.rates[b] || 0) -
    marketDemand.reduce((sum, base, k) => sum + base * (policy.rates[k] || 0), 0) /
    marketDemand.reduce((sum, base) => sum + base, 0)) : 0;
  const festival = venue && s.d % 7 < 3 ? (culture(s.d, r).rates[b] || 0) : 0;
  const shift = marketWave(s, r, b, 21, 16);
  const demand = marketRound(marketDemand[b] * scale *
    (1 + (shift + lag + civic + festival - traffic) / 100) + transit);
  const event = outlook(s.d, r);
  const exposure = b === 6 ? (event[4] + event[6]) / 2 : event[b + 2];
  const protectedArea = (s.shields?.[r] ?? 0) >= 6000;
  const weather = marketRound(exposure * marketRisk[b] * (protectedArea && exposure < 0 ? .25 : 1));
  const trend = marketRound(marketWave(s, r, b, 7, 9) * marketRisk[b]);
  const price = marketRound(marketBase[b] * (1 + (weather + trend) / 100));
  const supply = area.local[b] / 100;
  return { demand, supply, reserved: area.reserved[b] / 100, fill: supply ? Math.min(1, demand / supply) : 0,
    price, weather, trend, civic, festival, traffic, shift, lag, transit, jobs, occupied };
}

export function marketRegion(s, r, b) {
  const index = marketIndex(s), area = index.regions[r];
  return area.quotes[b] ??= marketBoard(s, r, b, area, index.scale, area.venues > 0);
}

export function marketMemory(s) {
  return names.map((_, r) => {
    const served = marketBase.map((_, b) => {
      if (!b) return 0;
      const a = marketRegion(s, r, b);
      return marketRound(Math.min(a.demand, a.supply) + a.reserved);
    });
    const [, crops, occupied, shops, freight, nights, jobsites] = served;
    const jobs = Math.round(80 + crops * 9 + shops * 22 + freight * 32 + nights * 40 + jobsites * 18);
    return { jobs, occupied, served };
  });
}

export function marketStats(s, i, l) {
  const t = plot(+i), old = s.lots[i], b = l.b;
  const index = marketIndex(s), area = index.regions[t.r];
  let board = marketRegion(s, t.r, b);
  // For a quote subtract the old parcel's supply, then add its proposed
  // replacement. Opening or closing the last venue can also change demand.
  if (l !== old && marketVenue(l) !== marketVenue(old)) {
    const venues = area.venues + (marketVenue(l) ? 1 : -1);
    if (!venues || !area.venues) board = marketBoard(s, t.r, b, area, index.scale, venues > 0);
  }
  const previous = old?.o && old.b === b ? old : null;
  const priorReserved = previous ? (previous.reserved || 0) * previous.hp / 100 : 0;
  const priorOffered = previous ? previous.lv * previous.hp / 100 - priorReserved : 0;
  const terrain = !b || t.z === b || (b === 6 && t.road) ? 0 : -10;
  const price = marketRound(board.price * (1 + terrain / 100));
  const result = marketClear(b, l.lv, board.supply - priorOffered, board.demand, price, l.reserved, l.hp);
  const reserved = marketRound(board.reserved - priorReserved + result.reservedUnits);
  const fees = 85 + (l.care ? 24 : 0) + marketFee[b] * l.lv;
  const interest = Math.ceil((l.debt || 0) / 40);
  const charge = fees + interest + result.penalty;
  const bonus = b ? marketRound((price / marketBase[b] - 1) * 100) : 0;
  return { ...board, ...result, reserved, terrain, fees, interest, charge, net: result.income - charge, bonus,
    market: board.shift + board.lag, congestion: board.traffic, hot: 0 };
}

export function marketBook(s, u) {
  const player = s.p[u], offices = player.offices || [];
  const ids = marketIndex(s).owners.get(u) ?? [];
  const active = marketVector(), districts = new Map();
  let worth = player.cash + (player.invoices || 0), debt = 0, tiers = 0, staffed = 0;
  let income = 0, charge = 0, interest = 0, fees = 0, reserved = 0, due = 0, missed = 0, penalty = 0;
  for (const i of ids) {
    const lot = s.lots[i], region = plot(+i).r, st = marketStats(s, i, lot);
    worth += marketValue(i, lot) - (lot.debt || 0);
    debt += lot.debt || 0;
    tiers += lot.lv;
    reserved += lot.reserved || 0;
    income += st.income;
    charge += st.charge;
    interest += st.interest;
    fees += st.fees;
    due += st.due;
    if (st.missed > 0) missed++;
    penalty += st.penalty;
    if (!lot.b) continue;
    if (lot.hp >= 80) {
      active[lot.b] += lot.lv - (lot.starter ? 1 : 0);
      if (offices.includes(region)) staffed += lot.lv;
    }
    if (lot.b >= 2 && lot.b <= 4) {
      if (!districts.has(region)) districts.set(region, marketVector());
      districts.get(region)[lot.b] += st.localUnits;
    }
  }
  const specialization = Math.min(fees, active.reduce((sum, n) =>
    sum + Math.floor(n * Math.min(4200, 85 * n) / 100), 0));
  let matched = 0;
  for (const [, , homes, shops, freight] of districts.values()) {
    const retail = Math.min(homes, shops);
    matched += retail * marketPairing.retail + Math.min(homes - retail, freight) * marketPairing.freight;
  }
  const pairings = Math.min(marketFloor(matched), fees - specialization);
  const savings = specialization + pairings;
  const overhead = marketAdministration(tiers);
  const officeFees = offices.length * marketOffices.daily;
  const officeSavings = Math.min(overhead, staffed * marketOffices.perTier);
  const admin = overhead - officeSavings + officeFees;
  const net = income - charge - admin + savings;
  return { ids: [...ids], worth, debt, tiers, reserved, income, charge, interest, fees, due, missed, penalty,
    savings, specialization, pairings, officeSavings, officeFees, admin, net };
}
