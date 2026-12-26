import test from 'node:test';
import assert from 'node:assert/strict';
import { launch, now } from './vacancy-host.mjs';

async function atMotel(t) {
  const { window: { ColonyEngine: e } } = await launch(t);
  const colony = e.apply(e.create({ now, seed: 46 }), {
    type: 'createSurvivor', playerId: 'sam', name: 'Sam', background: 'guide', strength: 'Intelligence',
  }, now);
  const game = await launch(t, { save: JSON.stringify(colony) });
  await game.click('[data-arrival=enter]');
  return game;
}

const street = id => '[data-action=street][data-id="' + id + '"]';
const visit = '.street-controls [data-action=place]';

test('street view, including the no-WebGL path, visits the same five places without writing to the colony', async t => {
  const { window, click, find, saved } = await atMotel(t);
  const before = saved();
  await click(street('open'));
  const visited = [];
  for (let i = 0; i < 5; i++) {
    const place = find(visit).dataset.id;
    visited.push(place);
    find('[data-street-scene] img');
    await click(visit);
    assert.equal(find('.drawer').dataset.item, place);
    assert.equal(find('.drawer [data-action=hub-place]').dataset.id, window.VacancyMap.services[place]);
    await click('.drawer-close');
    assert.equal(window.document.activeElement, find(visit));
    await click(street('next'));
  }
  assert.deepEqual(visited, ['Motel office', 'Clinic', 'Garage', 'Courtyard', 'Diner']);
  assert.equal(find(visit).dataset.id, 'Motel office');
  const key = key => window.document.activeElement.dispatchEvent(new window.KeyboardEvent('keydown', { key, bubbles: true }));
  key('ArrowLeft');
  assert.equal(find(visit).dataset.id, 'Diner');
  key('ArrowRight');
  assert.equal(find(visit).dataset.id, 'Motel office');
  key('Escape');
  assert.equal(window.document.activeElement, find(street('open')));
  assert.equal(saved(), before);
});

test('an existing pin opens in street view at the selected building and the same service remains reachable', async t => {
  const { click, find, refresh, window, saved } = await atMotel(t);
  const before = saved();
  await click('[data-action=place][data-id=Garage]');
  await click('.street-preview');
  await refresh();
  assert.equal(find(visit).dataset.id, 'Garage');
  await click(visit);
  await click('.drawer [data-action=hub-place]');
  assert.equal(find('.game-shell').dataset.view, 'town');
  await click('[data-action=nav][data-id=map]');
  find('.motel-air');
  assert.equal(window.document.querySelector('.street-stage'), null);
  await click('[data-action=map-layer][data-id="1"]');
  find('.county-ink');
  assert.equal(window.document.querySelector(street('open')), null);
  assert.equal(saved(), before);
});

test('building details use earned upgrades, the crew roster, shortages and damage from the current snapshot', async t => {
  const { state, window } = await atMotel(t);
  const s = state();
  const scene = place => window.VacancyStreet.snapshot(s, place, 'dusk');
  assert.equal(scene('Motel office').restored, false);
  assert.equal(scene('Garage').van, false);
  assert.equal(scene('Garage').occupied, true);
  s.runs.cistern = { crew: [{ playerId: 'sam' }] };
  Object.assign(s.colony, { van: true, garden: 2, filter: true,
    roadSign: { payments: Array.from({ length: 6 }, () => ({})) } });
  s.colony.town.damage.depot = true;
  s.colony.town.levels.bar = 3;
  s.colony.town.short = ['food'];
  assert.equal(scene('Motel office').restored, true);
  assert.equal(scene('Garage').van, true);
  assert.equal(scene('Garage').occupied, false);
  assert.equal(scene('Courtyard').broken, true);
  assert.equal(scene('Courtyard').garden, 2);
  assert.equal(scene('Courtyard').filter, true);
  assert.equal(scene('Diner').level, 3);
  assert.equal(scene('Diner').closed, true);
  assert.equal(scene('Clinic').closed, false);
  assert.equal(scene('Clinic').sky, 'dusk');
});

test('a lost graphics context restores the same scene and one canvas across drawer changes', async t => {
  const { click, window, find, refresh, saved } = await atMotel(t);
  const history = [];
  window.WebGLRenderingContext = class {};
  window.VacancyStreetRenderer.create = () => ({
    load: data => history.push(data.place),
    draw: () => {},
  });
  await click(street('open'));
  const canvas = find('[data-street-scene] canvas');
  await refresh();
  assert.equal(find('[data-street-scene] canvas'), canvas);
  assert.deepEqual(history, ['Motel office']);
  const before = saved();
  await click(street('next'));
  const lost = new window.Event('webglcontextlost', { cancelable: true });
  canvas.dispatchEvent(lost);
  assert.ok(lost.defaultPrevented);
  find('[data-street-scene=Clinic] img');
  canvas.dispatchEvent(new window.Event('webglcontextrestored'));
  assert.equal(find('[data-street-scene=Clinic] canvas'), canvas);
  assert.deepEqual(history, ['Motel office', 'Clinic', 'Clinic']);
  await click(visit);
  await click('.drawer-close');
  assert.equal(find('[data-street-scene] canvas'), canvas);
  assert.equal(saved(), before);
});

test('the county tour wraps within the region and returns to the same map without changing a save', async t => {
  const { click, find, saved, refresh, window } = await atMotel(t);
  const before = saved();
  await click('[data-action=map-layer][data-id="1"]');
  await click('.map-pin[data-id="Ferry landing"]');
  await click('.street-preview');
  for (const site of ['Ferry landing', 'Pumping station', 'County depot']) {
    assert.equal(find(visit).dataset.id, site);
    assert.match(find('[data-street-scene] img').src, /sites\/(ferry|pump|depot)\.webp/);
    await click(street('next'));
  }
  await refresh();
  assert.equal(find(visit).dataset.id, 'Ferry landing');
  await click(visit);
  find('.drawer [data-action="mission"][data-id="ferry"]');
  await click('.drawer-close');
  await click(street('map'));
  find('.map-stage.regional');
  assert.equal(window.document.activeElement.dataset.id, '1');
  assert.equal(saved(), before);
});

test('the worksite, role previews and Can join filter use the actual crew and do not dispatch anyone', async t => {
  const { click, find, saved, window, state, refresh } = await atMotel(t);
  const before = saved(), e = window.ColonyEngine;
  await click('[data-action=nav][data-id=board]');
  await click('[data-action=board-tier][data-id="-1"]');
  const jobs = [...window.document.querySelectorAll('.board-panel .mission-row')];
  assert.ok(jobs.length);
  for (const job of jobs) {
    assert.ok(!e.canJoin(state(),'sam',job.dataset.id) || !e.canAssist(state(),'sam',job.dataset.id));
  }
  await click('.board-panel [data-id=depot]');
  const roles = [...window.document.querySelectorAll('.shift-roles button')];
  assert.equal(roles.length, 2);
  for (const role of roles) {
    const check = e.forecast(state(), 'depot', 'sam', role.dataset.id).checks[0];
    assert.equal(role.querySelector('.role-odds').textContent, Math.round(check.odds * 100) + '%');
  }
  const chosen = roles[1].dataset.id;
  await click('[data-action=role][data-id="'+chosen+'"]');
  await click('.inspect-site');
  await refresh();
  find('.inspecting [data-street-scene="County depot"] img');
  window.document.activeElement.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  find('.inspect-site[aria-expanded=false]');
  assert.equal(find('.shift-roles .selected').dataset.id, chosen);
  assert.equal(saved(), before);
  await click('[data-action=join]');
  assert.equal(state().runs.depot.crew[0].role, chosen);
  await click('.drawer-close');
  find('.board-break');
  await click('.board-break button');
  find('.mission-row.assigned[data-id=depot]');
});
