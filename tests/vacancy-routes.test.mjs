import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import '../public/vacancy/calendar.js';
import '../public/vacancy/spare-data.js';
import '../public/vacancy/county.js';
import '../public/vacancy/world.js';
import '../public/vacancy/pace.js';
import '../public/vacancy/loot.js';
import '../public/vacancy/shop.js';
import '../public/vacancy/raid-puzzles.js';
import '../public/vacancy/raid-stories.js';
import '../public/vacancy/raids.js';
import '../public/vacancy/calls.js';
import '../public/vacancy/line.js';
import '../public/vacancy/requests.js';
import '../public/vacancy/patch.js';
import '../public/vacancy/engine.js';

const { ColonyEngine: E, VacancyRaids: R, VacancyRaidPuzzles: P, VacancyRaidStories: stories } = globalThis;
const minute = 60_000;
const clock = Date.UTC(2026, 11, 12, 14);
const event = (s) => s.colony.town.raid ?? s.colony.town.defense;
const trail = (s, player = 'a') => R.trail(event(s), player);
const act = (s, verb, extra = {}, playerId = 'a') =>
  E.apply(s, { type: 'raid', playerId, verb, target: event(s)?.id, ...extra }, s.syncedAt);
const join = (s, id, stat = 'Intelligence') => act(s, 'pledge', { stat }, id);
const explore = (s, route, id) => act(s, 'explore', { route: String(route) }, id);
const settle = (s) => E.sync(s, s.syncedAt + (event(s).endsAt - s.minute) * minute);

function start(site = 'bandit-0', seed = 1, now = clock) {
  let s = E.create({ now, seed });
  for (const playerId of ['a', 'b', 'c']) {
    s = E.apply(
      s,
      { type: 'createSurvivor', playerId, name: playerId, background: 'guide', strength: 'Intelligence' },
      now,
    );
  }
  if (site === 'defense') {
    s.colony.awareness = R.threshold;
    s.survivors[0].energy = 0;
    return join(E.sync(s, now), 'a', 'Composure');
  }
  return act(s, 'launch', { target: site });
}

// Use exactly the recommendations available to a player. Never send a seed,
// encounter, point total or reward in a solution request.
function solution(trip, choice) {
  const { kind, seed } = R.challenge(trip, choice);
  let picks = kind === 'relay' ? '000000000' : kind === 'cargo' ? '00000000' : '';
  for (let n = 0; n < 10 && !P.valid(kind, seed, picks); n++) {
    const i = P.hint(kind, seed, picks);
    picks = kind === 'signal' ? picks + i : picks.slice(0, i) + '1' + picks.slice(i + 1);
  }
  assert.ok(P.valid(kind, seed, picks), kind);
  return { route: String(trip.route), choice: String(choice), answer: picks };
}
const finish = (s, choice, id) => act(s, 'solve', solution(trail(s, id), choice), id);
const complete = (s, route, choice, id) => finish(explore(s, route, id), choice, id);

test('the scene sheet covers county raids and the watch, and Yard 17 has its own illustration', () => {
  const svg = readFileSync(new URL('../public/vacancy/assets/raid-scenes.svg', import.meta.url), 'utf8');
  const { document } = new JSDOM(svg, { contentType: 'image/svg+xml' }).window;
  for (const site of Object.keys(stories)) {
    if (site === R.yardId) {
      const yard = readFileSync(new URL('../public/vacancy/assets/spare/yard.webp', import.meta.url));
      assert.equal(yard.toString('ascii', 8, 12), 'WEBP');
      assert.equal(stories[site].routes.length, 3);
      continue;
    }
    const scene = document.getElementById(site);
    assert.equal(scene?.localName, 'symbol', site);
    assert.equal(scene.getAttribute('viewBox'), '0 0 400 144');
    assert.ok(scene.childElementCount);
  }
  assert.equal(document.querySelector('script, foreignObject'), null);
  for (const ref of document.querySelectorAll('[href]')) {
    assert.ok(document.getElementById(ref.getAttribute('href').slice(1)));
  }
});

test('all 36 base encounters and 72 decisions can be reached, solved and read back in the journal', () => {
  const sites = R.bases.map((b) => b.id).concat('defense');
  // The expansion's nine cases require the North Road verdict. vacancy-yard
  // plays those through the archive rather than the standard county launcher.
  assert.deepEqual(Object.keys(stories).sort(), [...sites, R.yardId].sort());
  const titles = new Set(),
    labels = new Set(),
    endings = new Set(),
    kinds = new Set();
  for (const site of sites) {
    const story = stories[site];
    assert.ok(story.intro && story.won && story.lost);
    assert.equal(story.routes.length, 3);
    for (const [route, path] of story.routes.entries()) {
      assert.ok(path.name);
      assert.equal(path.encounters.length, 3);
      const found = new Set();
      // Vary the founding minute, without editing the drawn encounter.
      for (let n = 0; n < 64 && found.size < 3; n++) {
        const s = explore(start(site, 1, clock + n * minute), route);
        const trip = trail(s);
        if (found.has(trip.variant)) continue;
        found.add(trip.variant);
        const entry = path.encounters[trip.variant];
        assert.ok(entry.title && entry.scene);
        titles.add(entry.title);
        assert.equal(entry.choices.length, 2);
        assert.notEqual(R.challenge(trip, 0).kind, R.challenge(trip, 1).kind);
        for (const [choice, option] of entry.choices.entries()) {
          assert.ok(option.label && option.end);
          labels.add(option.label);
          endings.add(option.end);
          kinds.add(R.challenge(trip, choice).kind);
          const result = settle(finish(s, choice)).reports.find((r) => r.eventId === event(s).id);
          assert.equal(result.site, site);
          const [saved] = result.raidResult.trails;
          assert.equal(saved.name, 'a');
          assert.equal(saved.route, route);
          assert.equal(saved.variant, trip.variant);
          assert.equal(saved.choice, choice);
        }
      }
      assert.equal(found.size, 3, site + '/' + route);
    }
  }
  assert.equal(titles.size, 36);
  assert.equal(labels.size, 72);
  assert.equal(endings.size, 72);
  assert.deepEqual(kinds, new Set(['cargo', 'relay', 'signal']));
});

test('existing raids and watches keep their pledge, deadline and automatic resolution with no side trip', () => {
  for (const site of ['bandit-0', 'defense']) {
    const current = start(site),
      legacy = structuredClone(current);
    delete event(legacy).trails;
    const restored = E.sync(legacy, clock + minute);
    assert.deepEqual(event(restored), event(current));
    const pending = explore(restored, 1);
    assert.equal(event(pending).endsAt, event(current).endsAt);
    assert.deepEqual(R.forecast(event(pending)), R.forecast(event(current)));
    // Inspecting a route counts as a visit even when no puzzle is submitted.
    const baseline=settle(current);
    assert.equal(pending.survivors[0].lastVisit,restored.minute);
    baseline.survivors[0].lastVisit=restored.minute;
    assert.deepEqual(settle(pending),baseline);
    assert.equal(trail(finish(pending, 1)).points, 1);
  }
});

test('only a pledged volunteer can commit one route and one validated choice before the deadline', () => {
  const s = start();
  assert.throws(() => explore(s, 0, 'b'), /Join/);
  assert.throws(() => act(s, 'solve', { route: '0', choice: '0', answer: '1' }), /path/);
  for (const route of [0, undefined, '00', '-1', '3', '__proto__'])
    assert.throws(() => act(s, 'explore', { route }), /route/);
  const pending = explore(s, 0);
  const valid = solution(trail(pending), 0);
  const before = structuredClone(pending);
  assert.throws(() => explore(pending, 1), /already/);
  for (const extra of [
    { route: '1' },
    { choice: '2' },
    { choice: 0 },
    { answer: '0' },
    { answer: valid.answer + ' ' },
    { answer: [valid.answer] },
    { answer: '1'.repeat(49) },
    { answer: undefined, points: 3 },
  ])
    assert.throws(() => act(pending, 'solve', { ...valid, ...extra }), /path|puzzle/);
  assert.throws(() => act(pending, 'solve', valid, 'b'), /Join/);
  assert.throws(() => act(join(pending, 'b'), 'solve', valid, 'b'), /path/);
  const request = { type: 'raid', playerId: 'a', verb: 'solve', target: event(s).id, ...valid };
  assert.throws(() => E.apply(pending, request, clock + R.raidMinutes * minute), /closed/);
  assert.deepEqual(pending, before);
  const solved = E.apply(pending, request, clock + R.raidMinutes * minute - 1);
  assert.equal(trail(solved).points, 2);
  assert.throws(() => finish(solved, 0), /finished/);
  assert.throws(() => finish(solved, 1), /finished/);
  assert.throws(() => E.apply(settle(solved), request, clock + R.raidMinutes * minute), /closed/);
});

test('the gamble has both outcomes, survives withdrawal and never advances the mission or loot dice', () => {
  const points = new Set();
  for (let seed = 1; seed <= 32; seed++) {
    const s = start('bandit-0', seed),
      pending = explore(s, 0);
    const saved = E.sync(JSON.parse(JSON.stringify(pending)), clock + minute);
    const trip = trail(saved);
    assert.deepEqual(trip, trail(pending));
    assert.equal(trip.points, undefined);
    const done = finish(saved, 1);
    assert.deepEqual(trail(done), trail(finish(pending, 1)));
    const n = trail(done).points;
    points.add(n);
    assert.equal(done.rng, s.rng);
    assert.equal(done.lootSeed, s.lootSeed);
    assert.equal(R.forecast(event(done)).points, 3 + n);
    const away = act(done, 'withdraw');
    assert.equal(R.forecast(event(away)).points, 0);
    assert.throws(() => finish(away, 1), /Join/);
    const back = join(away, 'a');
    assert.deepEqual(trail(back), trail(done));
    assert.throws(() => explore(back, 0), /already/);
    assert.throws(() => finish(back, 1), /finished/);
    assert.equal(settle(back).reports[0].raidResult.roll, settle(s).reports[0].raidResult.roll);
  }
  assert.deepEqual(points, new Set([1, 3]));
});

test('a revised pledge counts a completed path once, with the same fractional odds as settlement', () => {
  const s = start();
  s.survivors[0].stats.Dexterity = 2.25;
  const done = complete(s, 0, 0);
  const revision = { stat: 'Dexterity' };
  const preview = R.contribution(done, event(done), done.survivors[0], revision);
  const plan = R.forecast(event(done), preview);
  assert.equal(plan.points, 4.25);
  assert.equal(plan.odds, 13 / 24);
  const changed = act(done, 'pledge', revision);
  assert.deepEqual(R.forecast(event(changed)), plan);
  const { raidResult } = settle(changed).reports[0];
  assert.equal(raidResult.points, plan.points);
  assert.equal(raidResult.total, raidResult.credit + raidResult.roll);
  assert.equal(raidResult.target, event(done).target);
});

test('three active routes earn one shared bonus and settle offline once, with no upfront payout', () => {
  const team = join(join(start(), 'b'), 'c');
  const s = complete(complete(complete(team, 0, 0, 'a'), 1, 0, 'b'), 2, 1, 'c');
  assert.equal(s.colony.supplies, 6);
  assert.equal(s.colony.town.favors, 0);
  assert.ok(R.sweep(R.activeTrails(event(s))));
  const settled = settle(s);
  assert.equal(settled.colony.supplies, 6 + 4 + 1 + 2);
  assert.equal(settled.colony.town.favors, 1);
  assert.equal(settled.reports[0].raidResult.trails.length, 3);
  assert.deepEqual(
    settled.survivors.map((p) => p.energy),
    [3, 3, 3],
  );
  assert.deepEqual(E.sync(settled, settled.syncedAt), settled);
  const short = act(s, 'withdraw', {}, 'c');
  assert.ok(!R.sweep(R.activeTrails(event(short))));
  const end = settle(short);
  assert.equal(end.colony.supplies, 6 + 4 + 1);
  assert.equal(end.colony.town.favors, 0);
  assert.equal(end.reports[0].raidResult.trails.length, 2);
  assert.equal(end.survivors[2].energy, 4);
  const overlap = complete(complete(complete(team, 0, 0, 'a'), 1, 0, 'b'), 1, 1, 'c');
  assert.ok(!R.sweep(R.activeTrails(event(overlap))));
});

test('losses forfeit victory loot, while hiding tracks can stop a patrol and scrap respects its cap', () => {
  const s = start('regime-0');
  s.colony.awareness = 3;
  for (const [route, choice] of [
    [1, 0],
    [2, 1],
  ]) {
    const end = settle(complete(s, route, choice));
    assert.equal(end.colony.supplies, 6);
    assert.equal(end.colony.town.favors, 0);
    assert.equal(end.colony.awareness, 4);
    assert.ok(end.colony.town.defense);
  }
  const quiet = settle(complete(s, 2, 0));
  assert.equal(quiet.colony.awareness, 3);
  assert.equal(quiet.colony.town.defense, undefined);
  const personal = complete(s, 1, 1);
  assert.equal(personal.survivors[0].salvage, 0);
  assert.equal(settle(personal).survivors[0].salvage, 1);
  const abandoned = settle(act(personal, 'withdraw'));
  assert.equal(abandoned.reports[0].outcome, 'Called off');
  assert.equal(abandoned.survivors[0].salvage, 0);
  personal.survivors[0].salvage = 99;
  assert.equal(settle(personal).survivors[0].salvage, 99);
});

test('a zero-energy watch can complete a route, with the bell counted once and no crew costs', () => {
  const s = start('defense');
  event(s).bell = true;
  const watch = complete(join(s, 'b', 'Composure'), 2, 1, 'a');
  assert.equal(R.forecast(event(watch)).points, 3 + 3 + 1 + 1);
  assert.equal(watch.survivors[0].energy, 0);
  const end = settle(watch);
  assert.equal(end.reports[0].outcome, 'Held the gate');
  assert.equal(end.colony.town.favors, 1);
  assert.equal(end.colony.supplies, s.colony.supplies);
  assert.equal(end.colony.awareness, 0);
});

test('finishing all three routes helps a weak crew without guaranteeing loot against a strong base', () => {
  let s = start('regime-0');
  for (const id of ['a', 'b', 'c']) s = join(s, id, 'Charisma');
  s = complete(complete(complete(s, 0, 0, 'a'), 1, 0, 'b'), 2, 1, 'c');
  assert.ok(R.sweep(R.activeTrails(event(s))));
  assert.equal(R.forecast(event(s)).odds, 2 / 6);
  const end = settle(s);
  assert.equal(end.reports[0].outcome, 'Failure');
  assert.equal(end.colony.supplies, 6);
  assert.equal(end.colony.town.favors, 0);
});

test('concurrent watch and county routes are attributed to their own crew and deadline', () => {
  let s = complete(start(), 1, 1);
  s.colony.awareness = 4;
  s = E.sync(s, clock);
  const { raid, defense } = s.colony.town;
  const target = defense.id;
  s = act(s, 'pledge', { target, stat: 'Composure' }, 'b');
  assert.throws(() => act(s, 'explore', { target, route: '0' }, 'a'), /already/);
  s = act(s, 'explore', { target, route: '0' }, 'b');
  const submission = solution(R.trail(s.colony.town.defense, 'b'), 0);
  assert.throws(() => act(s, 'solve', { target: raid.id, ...submission }, 'b'), /already/);
  s = act(s, 'solve', { target, ...submission }, 'b');
  const first = settle(s);
  assert.equal(first.reports[0].eventId, raid.id);
  assert.equal(first.reports[0].raidResult.trails[0].name, 'a');
  assert.equal(first.survivors[0].salvage, 1);
  assert.equal(event(first).id, target);
  assert.equal(R.forecast(event(first)).points, 5);
  const second = settle(first);
  assert.equal(second.reports[0].eventId, target);
  assert.equal(second.reports[0].raidResult.trails[0].name, 'b');
  assert.equal(second.survivors[0].salvage, 1);
  assert.equal(R.events(second).length, 0);
});

test('Goodwill clears surplus marks once and leaves an active patrol’s four marks for the watch', () => {
  const crew = complete(complete(join(join(start(), 'b'), 'c'), 2, 0, 'a'), 2, 0, 'b');
  for (const surplus of [0, 1, 2, 3]) {
    crew.colony.awareness = R.threshold + surplus;
    const both = E.sync(crew, clock);
    const afterRaid = settle(both);
    assert.equal(afterRaid.reports[0].outcome, 'Raid won');
    assert.deepEqual(event(afterRaid), both.colony.town.defense);
    assert.equal(afterRaid.colony.awareness, R.threshold + Math.max(0, surplus - 2));
    assert.equal(afterRaid.reports[0].tokens.filter(t => t.endsWith('Notoriety −1')).length, Math.min(2, surplus));
    const afterWatch = settle(afterRaid);
    assert.equal(afterWatch.colony.awareness, Math.max(0, surplus - 2));
  }
  const watch = complete(start('defense'), 2, 0);
  watch.colony.awareness = R.threshold + 1;
  assert.equal(settle(watch).colony.awareness, 0);
});

test('the zero-odds explanation accounts for quarter-point skills and an active watch reserves marks on both routes', t => {
  const { window } = new JSDOM('', { runScripts: 'outside-only' });
  t.after(() => window.close());
  Object.assign(window, {
    ColonyEngine: E, VacancyWorld: globalThis.VacancyWorld, VacancyRaids: R,
    VacancyRaidPuzzles: P, VacancyRaidStories: stories, VacancyLoot: globalThis.VacancyLoot,
  });
  for (const file of ['raid-path-ui', 'raid-ui']) {
    window.eval(readFileSync(new URL('../public/vacancy/' + file + '.js', import.meta.url), 'utf8'));
  }
  const helpers = { esc: String, icon: String, trigger: String, duration: String, clock: String };
  const s = start('bandit-2');
  const odds = () => {
    const view = window.VacancyRaidUI(s, s.survivors[0], {}, helpers).detail(event(s).id);
    window.document.body.innerHTML = view.body;
    return window.document.querySelector('.raid-forecast').textContent;
  };
  assert.match(odds(), /0\.25 more/);
  s.survivors[0].stats.Dexterity += 0.25;
  assert.match(odds(), /25% on a 6/);
  s.colony.awareness = R.threshold;
  for (const mission of [s, start('defense')]) {
    const open = explore(mission, 2);
    const paths = window.VacancyRaidPaths(open, open.survivors[0], {}, helpers);
    assert.match(paths.detail(event(open), false).body, /No extra marks/);
  }
});
