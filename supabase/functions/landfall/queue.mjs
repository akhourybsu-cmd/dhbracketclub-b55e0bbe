import { act, costFor, crewCost, plot, terms } from './engine.mjs';
import { marketStats } from './market.mjs';

// Each instruction authorizes one tier at a named site. Signing reserves
// neither a deed nor cash, so a normal player purchase can still take priority.
function queueSiteIssue(s, u, i, n) {
  if (!Number.isSafeInteger(i) || !plot(i)) return 'Choose a parcel on land.';
  const lot = s.lots[i];
  if (!lot) return '';
  if (lot.o !== u) return 'Site taken.';
  if (lot.ask) return 'Site listed for sale.';
  if (lot.b && lot.b !== n) return 'Different business on site.';
  if (lot.lv >= 3) return 'Already tier 3.';
  return '';
}

export function scheduleOrder(s, u, a) {
  const p = s.p[u];
  if (s.economy !== 2 || !p || s.d >= terms) throw Error('Planning unavailable.');
  const items = p.queue ?? [];
  const { i, n, price, floor, fill, fallback } = a;
  if (a.k === 'unqueue') {
    if (!Number.isSafeInteger(i) || i < 0 || i >= items.length) throw Error('Check the queue again.');
    items.splice(i, 1);
    items.forEach((item, index) => { item.day = s.d + 1 + index; });
    return;
  }
  if (a.k !== 'queue' || !Number.isInteger(n) || n < 1 || n > 6) throw Error('Choose a business.');
  if (items.length >= 3) throw Error('Three closes already planned.');
  const day = s.d + 1 + items.length;
  if (day >= terms) throw Error('No building after the last close.');
  if (!Number.isSafeInteger(price) || price < 1 || !Number.isSafeInteger(floor) || floor < 0)
    throw Error('Set a spending limit and cash reserve in whole dollars.');
  if (!Number.isInteger(fill) || fill < 0 || fill > 100) throw Error('Choose a minimum fill from 0 to 100%.');
  if (i === fallback) throw Error('Choose a different fallback site.');
  const issue = queueSiteIssue(s, u, i, n) || (fallback !== undefined && queueSiteIssue(s, u, fallback, n));
  if (issue) throw Error(issue);
  items.push({ i, n, price, floor, fill, day, ...(fallback === undefined ? {} : { fallback }) });
  p.queue = items;
}

function runQueueSite(s, u, item, i) {
  const { n, price, floor, fill } = item;
  const issue = queueSiteIssue(s, u, i, n);
  if (issue) return issue;
  const lot = s.lots[i], company = s.p[u];
  const landPrice = lot ? 0 : plot(i).price;
  const total = landPrice + costFor(s, n);
  if (total > price) return 'Above spending limit.';
  if (company.cash < total) return 'Short on cash.';
  if (company.cash - total < floor) return 'Would dip into cash reserve.';
  if (!lot && !company.permits) return 'No permits left.';
  if (company.crews < crewCost(s, u, n, lot)) return 'Not enough crew points.';

  // Quote after adding this tier and any earlier winning orders. A tier
  // that would crowd its own market can fail even at 100% current fill.
  if (fill > 0) {
    const target = { hp: 100, debt: 0, ...lot, o: u, b: n, lv: (lot?.lv ?? 0) + 1, care: true };
    if (marketStats(s, i, target).fill * 100 + 1e-9 < fill) return 'Below minimum local fill.';
  }
  act(s, u, { k: 'project', i, n, price: landPrice });
  return '';
}

export function runOrders(s) {
  if (s.economy !== 2 || s.d >= terms) return;
  const due = Object.keys(s.p)
    .filter(u => s.p[u].queue?.[0]?.day === s.d)
    .sort((a, b) => s.p[a].index - s.p[b].index);
  if (!due.length) return;

  // Rotate first claim each close, independent of database object key order.
  // Finish all primary bids before letting any fallback claim a deed.
  const first = (s.d - 1) % due.length;
  const retry = [];
  function attempt(u, item, prior) {
    const p = s.p[u], cash = p.cash;
    const i = prior ? item.fallback : item.i;
    const reason = runQueueSite(s, u, item, i);
    if (reason && !prior && item.fallback !== undefined) {
      retry.push({ u, item, reason });
      return;
    }
    const log = p.queueLog ??= [];
    const result = reason || 'Built tier ' + s.lots[i].lv + '.';
    log.unshift({
      day: s.d, i: reason ? item.i : i, n: item.n, ok: !reason, spent: cash - p.cash,
      reason: prior ? prior + ' Fallback #' + item.fallback + ' · ' + result : result,
    });
    if (log.length > 12) log.length = 12;
  }
  for (let j = 0; j < due.length; j++) {
    const u = due[(first + j) % due.length];
    attempt(u, s.p[u].queue.shift());
  }
  for (const { u, item, reason } of retry) attempt(u, item, reason);
}
