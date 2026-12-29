import assert from 'node:assert/strict';
import test from 'node:test';
import { E } from './vacancy-spare.mjs';
import { launch, now } from './vacancy-host.mjs';

const { VacancyRaids: R, VacancyRaidPuzzles: puzzles, VacancySpareData: data } = globalThis;
const minute = 60_000;
const event = s => s.colony.town.raid;
const apply = (s, action) => E.apply(s, action, s.syncedAt);
const raid = (s, verb, fields = {}, playerId = 'a') =>
  apply(s, { type: 'raid', playerId, verb, target: event(s)?.id, ...fields });
const start = s => raid(s, 'launch', { target: 'yard-17' });
const elapse = (s, minutes) => E.sync(s, s.syncedAt + minute * minutes);
const settle = s => elapse(s, event(s).endsAt - s.minute);
const sign = (s, playerId) => raid(s, 'pledge', { stat: 'Intelligence' }, playerId);
const all = s => sign(sign(start(s), 'b'), 'c');

function camp(matched = true) {
  let s = E.create({ now, seed: 1 });
  for (const playerId of ['a', 'b', 'c']) {
    s = apply(s, { type: 'createSurvivor', playerId, name: playerId, background: 'guide', strength: 'Intelligence' });
  }
  s.colony.supplies = 50;
  s.north.ending = 'wary';
  return matched ? apply(s, {
    type: 'north', op: 'match', target: String(data.homecoming.outcome.wary.right), playerId: 'b',
  }) : s;
}

function solve(s, playerId, index, decision) {
  const route = String(index), choice = String(decision);
  const active = raid(s, 'explore', { route }, playerId);
  const trip = R.trail(event(active), playerId);
  const { kind, seed } = R.challenge(trip, decision);
  // Play the same puzzle that the server generated for this survivor.
  let answer = kind === 'signal' ? '' : kind === 'cargo' ? '00000000' : '000000000';
  for (let i = 0; i < 10 && !puzzles.valid(kind, seed, answer); i++) {
    const n = puzzles.hint(kind, seed, answer);
    answer = kind === 'signal' ? answer + n : answer.slice(0, n) + '1' + answer.slice(n + 1);
  }
  const done = raid(active, 'solve', { route, choice, answer }, playerId);
  assert.equal(R.trail(event(done), playerId).points, 2);
  return done;
}

test('Yard 17 needs the matching witness account, a clear watch and an unreserved supply', () => {
  const s = camp(false);
  assert.equal(R.sites(s).length, 3);
  assert.throws(() => start(s), /county base/);
  const unlocked = camp();
  const yard = R.sites(unlocked).find(site => site.id === 'yard-17');
  assert.equal(yard.stat, 'Intelligence');
  assert.equal(yard.target, 10);
  assert.equal(yard.loot, 4);
  unlocked.colony.awareness = 4;
  assert.throws(() => start(unlocked), /Defend/);
  unlocked.colony.awareness = 0;
  unlocked.colony.supplies = 0;
  assert.throws(() => start(unlocked), /supply/);
});

test('three routes earn only four supplies once and steadily fill all nine permanent records', () => {
  let s = camp();
  for (let day = 0; day < 3; day++) {
    const before = s.colony.supplies;
    let active = all(s);
    assert.equal(event(active).endsAt, s.minute + 60);
    assert.equal(event(active).loot, day ? 0 : 4);
    for (const [i, id] of ['a', 'b', 'c'].entries()) active = solve(active, id, i, (day + i) % 2);
    assert.ok(R.sweep(R.activeTrails(event(active))));
    assert.deepEqual(event(active).trails.map(t => t.variant), [day, day, day]);
    assert.equal(Object.keys(R.archive(active).files).length, day * 3);
    s = settle(JSON.parse(JSON.stringify(active)));
    assert.equal(s.reports[0].outcome, 'Raid won');
    assert.equal(s.colony.supplies, before - 1 + (day ? 0 : 4));
    assert.equal(s.colony.town.favors, 0);
    assert.equal(s.lootSeed, active.lootSeed);
    assert.equal(s.reports[0].finds, undefined);
    assert.deepEqual(s.survivors.map(p => p.energy), [3, 3, 3]);
    assert.deepEqual(s.survivors.map(p => p.salvage), active.survivors.map(p => p.salvage));
    assert.equal(Object.keys(R.archive(s).files).length, (day + 1) * 3);
    assert.deepEqual(elapse(s, 0), s);
    if (day < 2) assert.throws(() => start(elapse(s, 1379)), /alert/);
    s = elapse(s, 1380);
  }
  const saved = R.archive(s);
  assert.equal(saved.won, true);
  assert.equal(saved.wonAt, saved.filedAt[0]);
  assert.equal(saved.filedAt[8], saved.wonAt + 2880);
  assert.deepEqual(Object.values(saved.files), [0, 1, 0, 1, 0, 1, 0, 1, 0]);
  s.reports = [];
  assert.deepEqual(R.archive(elapse(s, 1)), saved);
  assert.throws(() => start(s), /Every file/);
});

test('withdrawal keeps the launch cost, drops unattended accounts and never counts as a defeat', () => {
  const pending = solve(start(camp()), 'a', 1, 1);
  const end = settle(raid(pending, 'withdraw'));
  assert.equal(end.reports[0].outcome, 'Called off');
  assert.equal(end.colony.supplies, 49);
  assert.equal(end.survivors[0].energy, 4);
  assert.equal(end.colony.awareness, 0);
  assert.deepEqual(R.archive(end), { won: false, files: {} });
  assert.throws(() => start(end), /alert/);
});

test('relocating the motel keeps the first Yard win, permanent files and county alert clock', () => {
  const first = settle(solve(all(camp()), 'b', 2, 1));
  const alertEnds = first.colony.town.raidedUntil['yard-17'];
  assert.deepEqual(R.archive(first), { won: true, wonAt: first.minute, files: { 6: 1 }, filedAt: { 6: first.minute } });

  // The second shortage closes the last room at midnight, before the county alert ends.
  Object.assign(first.colony, { shelter: 1, shortageStreak: 1, supplies: 0 });
  const flooded = elapse(first, 1440 - first.minute);
  assert.equal(flooded.colony.displaced, true);
  const packing = apply(flooded, { type: 'join', playerId: 'a', missionId: 'resettle' });
  const next = elapse(packing, packing.runs.resettle.endsAt - packing.minute);
  assert.equal(next.colony.displaced, false);
  assert.deepEqual(R.archive(next), R.archive(first));
  assert.throws(() => start(next), /alert/);
  const open = elapse(next, alertEnds - next.minute);
  assert.equal(event(start(open)).loot, 0, 'The club cannot claim the first win twice');
});

test('missing files are assigned independently, withdrawals and repeat visits cannot rewrite the first account', () => {
  let s = solve(solve(solve(all(camp()), 'a', 0, 0), 'b', 0, 1), 'c', 0, 1);
  assert.deepEqual(event(s).trails.map(t => t.variant), [0, 1, 2]);
  s = settle(raid(s, 'withdraw', {}, 'b'));
  assert.deepEqual(R.archive(s).files, { 0: 0, 2: 1 });
  s = solve(solve(all(elapse(s, 1380)), 'b', 0, 0), 'c', 0, 1);
  assert.equal(R.trail(event(s), 'b').variant, 1);
  assert.deepEqual(R.archive(settle(s)).files, { 0: 0, 1: 0, 2: 1 });
});

test('a failed raid keeps the solved account, adds a mark and leaves the first win unclaimed', () => {
  const s = settle(solve(start(camp()), 'a', 2, 0));
  assert.equal(s.reports[0].outcome, 'Failure');
  assert.equal(s.colony.awareness, 1);
  assert.equal(s.colony.supplies, 49);
  assert.equal(s.survivors[0].energy, 3);
  assert.deepEqual(R.archive(s), { won: false, files: { 6: 0 }, filedAt: { 6: s.minute } });
  const retry = all(elapse(s, 1380));
  const won = settle(retry);
  assert.equal(won.colony.supplies, retry.colony.supplies + 4);
  assert.equal(R.archive(won).wonAt, won.minute);
  assert.equal(R.archive(won).filedAt[6], s.minute);
});

test('Yard gear uses the one pledge slot and requires ownership at this site', () => {
  const s = camp();
  s.colony.town.levels.trade = 2;
  s.survivors[0].salvage = 8;
  const pledge = { stat: 'Intelligence', gear: 'signalstaff' };
  assert.throws(() => raid(start(s), 'pledge', pledge), /equipment/);
  const bought = apply(s, { type: 'market', playerId: 'a', op: 'buy', target: 'signalstaff/0' });
  const elsewhere = raid(bought, 'launch', { target: 'bandit-0' });
  assert.throws(() => raid(elsewhere, 'pledge', pledge), /equipment/);
  const here = raid(start(bought), 'pledge', pledge);
  assert.equal(R.forecast(event(here)).points, 4);
  assert.throws(() => raid(here, 'pledge', pledge, 'b'), /equipment/);
  assert.equal(settle(here).survivors[0].market.locker[0].id, 'signalstaff');
});

test('the Board opens the free witness, a real puzzle and a readable archived account after reload', async t => {
  const game = await launch(t, { save: JSON.stringify(camp()) });
  const { click, find, state } = game;
  await click('[data-arrival=enter]');
  await click('[data-action=nav][data-id=board]');
  await click('.watch-ticket');
  await click('.raid-site[data-id="yard-17"]');
  await click('.yard-witness summary');
  assert.ok(find('.yard-witness').textContent.includes(data.homecoming.closing.witness));
  assert.equal(state().colony.supplies, 50);
  assert.match(find('.raid-risk').textContent, /first win earns 4/);
  await click('[data-action=raid-start]');
  assert.doesNotMatch(find('.drawer-body').textContent, /\+2 supplies/);
  await click('[data-action=raid-open]');
  await click('[data-action=raid-explore][data-id="1"]');
  await click('[data-action=raid-choice][data-id="1"]');
  for (let i = 0; find('[data-action=raid-submit]').disabled; i++) {
    assert.ok(i < 10);
    await click('[data-action=raid-puzzle][data-id=hint]');
    await click('.rp-suggest');
  }
  await click('[data-action=raid-submit]');
  assert.match(find('.trail-finish').textContent, /Crew \+2/);
  await game.advance(event(state()).endsAt);
  assert.match(find('.yard-book').textContent, /1\/9 files/);
  const again = await launch(t, { save: game.saved() });
  await again.click('[data-arrival=enter]');
  await again.click('.watch-ticket');
  await again.click('.raid-site[data-id="yard-17"]');
  await again.click('.yard-book summary');
  await again.click('.yard-file summary');
  assert.ok(again.find('.yard-file').textContent.includes(data.yard.routes[1].encounters[0].choices[1].end));
  assert.ok(again.find('[data-action=raid-start]').disabled, 'Alert persists after reload');
});

test('the second Yard win celebrates the new file without promising the first haul again', async t => {
  const first = settle(solve(all(camp()), 'b', 2, 1));
  const second = solve(all(elapse(first, 1380)), 'b', 2, 0);
  assert.equal(event(second).loot, 0);
  const g = await launch(t, { save: JSON.stringify(second) });
  await g.click('[data-arrival=enter]');
  await g.advance(event(second).endsAt);
  if (g.window.document.querySelector('.drawer')) await g.click('.drawer-close');
  const report = g.state().reports[0];
  assert.equal(report.outcome, 'Raid won');
  assert.ok(report.tokens.includes('Archive · 2/9'));
  const note = g.find('[data-moment=raid]').textContent;
  assert.match(note, /Raid won.*Archive · 2\/9/);
  assert.doesNotMatch(note, /supplies/);
});
