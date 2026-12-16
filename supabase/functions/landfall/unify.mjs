// Server-only, one-time save upgrade. Never include the recovery snapshot in
// projections, network responses, or the embedded client engine.
import { fresh, plot, settle, terms, W, H } from './engine.mjs';
import { marketValue } from './market.mjs';

const populated = world => !!world?.p && Object.keys(world.p).length > 0;
const startingCash = 18000;

// An untouched second set of grants must never earn passive income while
// waiting for the club's first sync. A pending order counts as real activity.
function onlyDuplicateGrants(world, incoming) {
  const founders = Object.entries(incoming.p);
  return incoming.d === 0 && Object.keys(incoming.lots).length === founders.length
    && founders.every(([id, player]) => {
      const lot = incoming.lots[player.home];
      return world.p[id] && player.cash === startingCash && !player.queue.length
        && !player.industries.length && !player.recovered && !player.invoices
        && lot?.o === id && lot.starter && lot.lv === 1
        && !lot.debt && !lot.reserved && !lot.ask;
    });
}

function upgradeDeeds(world) {
  world.economy = 2;
  for (const p of Object.values(world.p)) {
    p.industries = [];
    p.queue = [];
    p.invoices = 0;
    p.crews ??= 4;
    p.permits ??= 6;
    p.surplus = (p.history || []).reduce((sum, entry) => sum + entry.profit, 0);
  }
  for (const [key, lot] of Object.entries(world.lots)) {
    const p = world.p[lot.o];
    lot.economy = 2;
    lot.starter = p?.home === +key && lot.b === 1 && !lot.builder;
    // Keep the agreed debt. Withdraw an out-of-band listing rather than
    // silently lowering a member's asking price.
    const value = marketValue(key, lot);
    if (p && lot.ask && (lot.ask > value || lot.ask < Math.ceil(value * .6))) lot.ask = 0;
    if (p && lot.b && (!lot.starter || lot.lv > 1) && !p.industries.includes(lot.b))
      p.industries.push(lot.b);
  }
}

// An existing deed always keeps its address. Reserve non-conflicting incoming
// parcels first. Move only a conflicting imported site, preferring the same
// district, use, frontage and appraisal.
function replacement(i, occupied) {
  const old = plot(i);
  let best, score = Infinity;
  for (let j = 0; j < W * H; j++) {
    if (occupied.has(j)) continue;
    const t = plot(j);
    if (!t) continue;
    const cost = (t.r !== old.r ? 1e7 : 0) + (t.z !== old.z ? 1e6 : 0)
      + (t.road !== old.road ? 1e5 : 0) + (t.shore !== old.shore ? 1e4 : 0)
      + Math.abs(t.price - old.price) + Math.hypot(t.x-old.x, t.y-old.y);
    if (cost < score) { best = j; score = cost; }
  }
  if (best === undefined) throw Error('No replacement parcel available');
  return best;
}

function combine(world, incoming) {
  const offset = world.d - incoming.d;
  const occupied = new Set([...Object.keys(world.lots), ...Object.keys(incoming.lots)].map(Number));
  const moved = new Map();
  const original = new Set(Object.keys(world.p));
  for (const [key, lot] of Object.entries(incoming.lots)) {
    const i = +key;
    if (original.has(lot.o) && lot.starter && lot.lv === 1 && !lot.debt && !lot.reserved && !lot.ask) {
      moved.set(i, world.p[lot.o].home);
      continue;
    }
    const site = world.lots[i] ? replacement(i, occupied) : i;
    if (site !== i) {
      moved.set(i, site);
      occupied.add(site);
      world.log.unshift('D'+world.d+' · Deed #'+i+' moved to #'+site);
    }
    if (lot.liquidate != null) lot.liquidate += offset;
    if (lot.until != null) lot.until += offset;
    if (lot.builtDay != null) {
      lot.builtDay += offset;
      lot.improved = Math.floor(lot.builtDay / 7);
    }
    world.lots[site] = lot;
  }
  for (const [id, player] of Object.entries(incoming.p).sort((a,b) => a[1].index - b[1].index)) {
    const p = world.p[id];
    if (!p) {
      player.index = Object.keys(world.p).length;
      player.home = moved.get(player.home) ?? player.home;
      world.p[id] = player;
    } else {
      // One initial grant per member. The free second orchard and untouched
      // second bankroll are not earned assets.
      p.cash += player.cash - startingCash;
      p.invoices += player.invoices;
      p.industries = [...new Set([...p.industries, ...player.industries])];
      p.offices = [...new Set([...(p.offices || []), ...(player.offices || [])])];
      p.queueLog = player.queueLog || [];
      if (player.recovered) p.recovered = true;
    }
    const owner = world.p[id];
    owner.queue = player.queue.map(item => {
      const next = { ...item, day: item.day + offset, i: moved.get(item.i) ?? item.i };
      if (item.fallback !== undefined) next.fallback = moved.get(item.fallback) ?? item.fallback;
      return next;
    }).filter(item => item.day < terms);
  }
  for (const [field, cap] of [['fund',12000],['shields',6000]]) {
    for (const [r, paid] of Object.entries(incoming[field] || {})) {
      world[field] ??= {};
      world[field][r] = Math.min(cap, (world[field][r] || 0) + paid);
    }
  }
  world.log.length = Math.min(60, world.log.length);
}

export function openWorld(root, now) {
  if (!root) return { state: fresh(now, 2), changed: false };
  const { beforeUnification, marketRace, ...saved } = root;
  if (saved.economy === 2 && !marketRace)
    return { state: saved, beforeUnification, changed: false };
  if (!populated(saved)) {
    return { state: populated(marketRace) ? marketRace : fresh(now, 2), changed: !!marketRace };
  }
  // Honor all already elapsed closes at the rates the members were quoted.
  // The original season owns the club clock, ballots and cup standings.
  const state = structuredClone(saved);
  settle(state, now);
  if (state.economy !== 2) upgradeDeeds(state);
  if (populated(marketRace) && !onlyDuplicateGrants(state, marketRace)) {
    const incoming = structuredClone(marketRace);
    settle(incoming, now);
    combine(state, incoming);
  }
  const snapshot = beforeUnification || root;
  return { state, beforeUnification: snapshot, changed: true };
}
