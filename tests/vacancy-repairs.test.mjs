import assert from 'node:assert/strict';
import { launch } from './vacancy-host.mjs';
import test from 'node:test';
import '../public/vacancy/calendar.js';
import '../public/vacancy/county.js';
import '../public/vacancy/world.js';
import '../public/vacancy/pace.js';
import '../public/vacancy/loot.js';
import '../public/vacancy/shop.js';
import '../public/vacancy/raids.js';
import '../public/vacancy/calls.js';
import '../public/vacancy/line.js';
import '../public/vacancy/requests.js';
import '../public/vacancy/patch.js';
import '../public/vacancy/engine.js';

const { ColonyEngine: E, VacancyWorld: W } = globalThis;
const now = Date.UTC(2026, 11, 12, 14);
const act = (s, type, fields) => E.apply(s, { type, ...fields }, now);
const hub = (s, verb, target, playerId = 'ada') => act(s, 'hub', { playerId, verb, target });
const repair = (s, playerId) => hub(s, 'repair', 'depot/personal', playerId);
const refill = s => act(s, 'advance', { minutes: E.nextRefill(s.minute, s) - s.minute });

function camp() {
  let s = E.create({ now, seed: 937 });
  for (const name of ['Ada', 'Ray']) {
    s = act(s, 'createSurvivor', { playerId: name.toLowerCase(), name, background: 'mechanic', strength: 'Charisma' });
  }
  return s;
}

test('a saved repair offer cannot fund a second breakdown at the same price', () => {
  let s = camp();
  s.survivors[0].salvage = 9;
  W.damage(s, 'depot');
  const offer = { playerId: 'ada', verb: 'repair', target: 'depot/personal', project: W.projectKey(s, 'depot') };
  for (let i = 0; i < 8; i++) s = repair(s);
  assert.equal(W.broken(s, 'depot'), false);
  W.damage(s, 'depot');
  assert.throws(() => act(s, 'hub', offer), /project changed/);
  assert.equal(s.colony.town.damage.depot.paid, 0);
  assert.equal(s.survivors[0].salvage, 1);
  const fresh = act(s, 'hub', { ...offer, project: W.projectKey(s, 'depot') });
  assert.equal(fresh.colony.town.damage.depot.paid, 1);
  assert.equal(fresh.survivors[0].salvage, 0);
});

test('legacy colonies retain their upgrades and pay twice the built stage, even at the cap', () => {
  for (const [level, buildCost] of [4, 4, 7, 10, 13].entries()) {
    let s = camp();
    delete s.colony.town.damage;
    s.colony.town.levels.depot = level + 1;
    s.survivors[0].salvage = 2 * buildCost;
    s = E.sync(s, now);
    assert.equal(W.open(s, 'depot'), true);
    assert.equal(W.repairCost(s, 'depot'), 2 * buildCost);
    assert.equal(W.damage(s, 'depot'), true);
    for (let paid = 1; paid < 2 * buildCost; paid++) {
      s = repair(s);
      assert.equal(W.open(s, 'depot'), false);
      assert.equal(W.damage(s, 'depot'), false, 'further raids must not erase repairs');
      assert.deepEqual(s.colony.town.damage.depot, { paid, cost: 2 * buildCost });
    }
    s = repair(s);
    assert.equal(W.open(s, 'depot'), true);
    assert.equal(W.level(s, 'depot'), level + 1);
    assert.equal(s.survivors[0].salvage, 0);
    assert.throws(() => hub(s, 'repair', 'depot/shared'), /no repairs/);
    assert.equal(s.reports.filter(r => r.outcome === 'Repaired').length, 1);
  }
});

test('repairs reject invalid requests, missing salvage, busy survivors and reserved supplies', () => {
  let s = camp();
  W.damage(s, 'depot');
  for (const target of ['depot', 'bar/shared', 'depot/personal/extra', 'depot/anything', 'constructor/shared', null]) {
    assert.throws(() => hub(s, 'repair', target), /repair contribution/);
  }
  assert.throws(() => act(s, 'hub', { playerId: 'ada', verb: 'repair', target: 'depot/shared', paid: 50 }), /repair contribution/);
  assert.throws(() => repair(s), /scrap/);
  s.colony.supplies = 3;
  s = act(s, 'join', E.station(s,'ada','pump','intake').action);
  assert.throws(() => hub(s, 'repair', 'depot/shared'), /assignment/);
  s = hub(s, 'repair', 'depot/shared', 'ray');
  assert.equal(E.availableSupplies(s), 0);
  assert.throws(() => hub(s, 'repair', 'depot/shared', 'ray'), /unpledged/);
  assert.equal(s.colony.supplies, 2);
  assert.equal(s.colony.town.damage.depot.paid, 1);
  s.colony.displaced = true;
  assert.throws(() => repair(s, 'ray'), /standing camp/);
});

test('a closed depot pauses all projects, including fully funded work, until the next refill after repair', () => {
  let s = camp();
  s.survivors[0].salvage = 50;
  s.colony.town.levels.depot = 3;
  for (let i = 0; i < W.projectCost(s, 'depot'); i++) s = hub(s, 'pledge', 'depot/personal');
  s = hub(s, 'pledge', 'bar/personal');
  W.damage(s, 'depot');
  assert.throws(() => hub(s, 'pledge', 'bar/shared'), /Repair/);
  s = refill(s);
  assert.equal(s.colony.town.levels.depot, 3);
  assert.deepEqual(s.colony.town.work, { depot: 10, bar: 1 });
  s = hub(s, 'repair', 'depot/shared', 'ray');
  s = E.sync(JSON.parse(JSON.stringify(s)), now);
  for (let i = 0; i < 13; i++) s = repair(s);
  assert.equal(s.colony.town.pending.depot, E.nextRefill(s.minute, s));
  s = refill(s);
  assert.equal(s.colony.town.levels.depot, 4);
  assert.deepEqual(s.colony.town.work, { bar: 1 });
  assert.equal(hub(s, 'pledge', 'bar/shared').colony.town.work.bar, 2);
});

test('parts, materials and overflow are inaccessible, but local food and water keep working', () => {
  let s = camp();
  const t = s.colony.town;
  t.stock.parts = 2;
  t.stock.materials = 1;
  t.overflow.water = 1;
  s.survivors[0].goods = { parts: 1, materials: 1, water: 1, food: 1 };
  s.survivors[0].salvage = 8;
  W.damage(s, 'depot');
  for (const key of ['parts', 'materials']) assert.throws(() => hub(s, 'give', key), /Repair/);
  for (const key of ['water', 'food']) s = hub(s, 'give', key);
  assert.deepEqual(E.upkeep(s).crates, ['food', 'water']);
  s = refill(refill(s));
  assert.deepEqual(s.colony.town.stock, { food: 0, water: 0, parts: 2, materials: 1 });
  assert.equal(s.colony.town.overflow.water, 1);
  for (let i = 0; i < 8; i++) s = repair(s);
  assert.equal(s.colony.town.overflow.water, 0);
  assert.deepEqual(E.upkeep(s).crates, ['water', 'parts', 'materials']);
});

test('restoring a delivery cannot undo damage, and repairing a depot cannot clear a shortage', () => {
  let s = camp();
  W.damage(s, 'depot');
  s.colony.town.short = ['materials'];
  s.colony.supplies = 0;
  let run = act(s, 'join', { playerId: 'ada', missionId: 'service-materials' });
  run = act(run, 'advance', { minutes: run.runs['service-materials'].endsAt - run.minute });
  assert.deepEqual(run.colony.town.short, []);
  assert.equal(W.open(run, 'depot'), false);
  assert.throws(() => hub(run, 'pledge', 'depot/personal'), /Repair/);
  run = act(run, 'join', { playerId: 'ada', missionId: 'cistern' });
  run = act(run, 'advance', { minutes: run.runs.cistern.endsAt - run.minute });
  assert.equal(hub(run, 'repair', 'depot/shared').colony.town.damage.depot.paid, 1);
  s.survivors[0].salvage = 8;
  for (let i = 0; i < 8; i++) s = repair(s);
  assert.equal(W.broken(s, 'depot'), false);
  assert.equal(W.open(s, 'depot'), false);
  s.survivors[0].goods.materials = 1;
  assert.equal(W.open(hub(s, 'give', 'materials'), 'depot'), true);
});

test('bar decisions and returning the passbook each grant one shared favor, kept across relocation', () => {
  let s = camp();
  s.colony.town.decisions['enclave-0'] = 'open';
  s.colony.town.passbook = 'held';
  assert.equal(hub(s, 'decision', 'enclave-0/stock').colony.town.favors, 0);
  assert.equal(hub(s, 'passbook', 'keep').colony.town.favors, 0);
  s = hub(s, 'decision', 'enclave-0/favor');
  assert.ok(s.reports[0].tokens.includes('+1 favor'));
  assert.throws(() => hub(s, 'decision', 'enclave-0/favor', 'ray'), /settled/);
  s = hub(s, 'passbook', 'return', 'ray');
  assert.ok(s.reports[0].tokens.includes('+1 favor'));
  assert.throws(() => hub(s, 'passbook', 'return'), /settled/);
  W.damage(s, 'depot');
  W.relocate(s);
  assert.equal(s.colony.town.favors, 2);
  assert.equal(W.broken(s, 'depot'), false);
});

test('raid commitments block town actions and double booking, including across a refill', () => {
  let s = camp();
  s.colony.awareness = globalThis.VacancyRaids.threshold;
  s.colony.town.guests.push({ id: 'guest-0', name: 'June', strength: 'Composure' });
  s.survivors[1].support = { id: 'hire-0', name: 'Art', stat: 'Strength', fee: 4, until: W.period(s) + 1 };
  W.damage(s, 'depot');
  s = E.sync(s, now);
  const target = s.colony.town.defense.id;
  s = act(s, 'raid', { playerId: 'ada', verb: 'pledge', target, stat: 'Composure', support: 'guest-0' });
  assert.throws(() => hub(s, 'repair', 'depot/shared'), /raid/);
  assert.throws(() => hub(s, 'invite', 'guest-0', 'ray'), /available/);
  assert.throws(() => W.claim(s, 'guest-0'), /away/);
  s = act(s, 'raid', { playerId: 'ray', verb: 'pledge', target, stat: 'Strength', support: 'hire-0' });
  s = refill(s);
  assert.equal(s.survivors[1].support.id, 'hire-0');
  assert.equal(s.survivors[1].salvage, 0, 'no refund while hired help remains committed');
  s = act(s, 'raid', { playerId: 'ada', verb: 'withdraw', target });
  assert.equal(W.availableResidents(s)[0].id, 'guest-0');
  assert.equal(hub(s, 'repair', 'depot/shared').colony.town.damage.depot.paid, 1);
});

test('the Town interface shows the repair price, spends the selected resource and restores project controls', async t => {
  const s = camp();
  s.survivors[0].salvage = 1;
  s.colony.supplies = 7;
  W.damage(s, 'depot');
  const { click, window, state } = await launch(t, { save: JSON.stringify(s) });
  const find = selector => window.document.querySelector(selector);
  await click('[data-arrival=enter]');
  await click('[data-action=nav][data-id=town]');
  await click('[data-action=hub-place][data-id=depot]');
  assert.match(find('.depot-repair').textContent, /2 × 4 = 8/);
  assert.equal(find('.project'), null);
  await click('[data-id=repair][data-target="depot/personal"]');
  assert.equal(find('.depot-repair progress').value, 1);
  assert.equal(find('[data-id=repair][data-target="depot/personal"]').disabled, true);
  for (let i = 0; i < 7; i++) await click('[data-id=repair][data-target="depot/shared"]');
  assert.equal(find('.depot-repair'), null);
  assert.ok(find('.project'));
  const saved = state();
  assert.equal(saved.survivors[0].salvage, 0);
  assert.equal(saved.colony.supplies, 0);
  assert.equal(W.open(saved, 'depot'), true);
});

test('Town preserves a legacy over-cap refund and credits it exactly once as room opens', async t => {
  const s = camp();
  s.survivors[0].salvage = 101;
  s.colony.town.passbook = 'held';
  const { click, window, state } = await launch(t, { save: JSON.stringify(s) });
  const find = selector => window.document.querySelector(selector);
  const choose = place => click('[data-action=hub-place][data-id=' + place + ']');
  await click('[data-arrival=enter]');
  await click('[data-action=nav][data-id=town]');
  await choose('bar');
  assert.match(find('.town-purse').textContent, /99 scrap/);
  assert.match(find('.counter').textContent, /Escort refund · 2 scrap/);
  assert.equal(find('[data-id=passbook][data-target=keep]').disabled, true);
  assert.equal(find('[data-id=passbook][data-target=return]').disabled, false);
  await choose('trade');
  await click('[data-id=trade][data-action=hub-command]');
  assert.equal(state().survivors[0].salvage, 101 - W.rate(s));
  assert.equal(state().survivors[0].escortRefund, undefined);
  assert.doesNotMatch(find('.counter').textContent, /Escort refund/);
  await choose('bar');
  await click('[data-id=passbook][data-target=keep]');
  assert.equal(state().survivors[0].salvage, 99);
  assert.equal(state().colony.town.passbook, 'keep');
});
