import test from 'node:test';
import assert from 'node:assert/strict';
import { launch, now } from './vacancy-host.mjs';

async function checkIn(t) {
  const { window: { ColonyEngine: engine } } = await launch(t);
  const state = engine.apply(engine.create({ now, seed: 156 }), {
    type:'createSurvivor', playerId:'sam', name:'Sam', background:'guide', strength:'Intelligence',
  }, now);
  const g = await launch(t, { save:JSON.stringify(state) });
  const loads = [];
  g.window.WebGLRenderingContext = class {};
  g.window.VacancyStreetRenderer.create = () => ({ load: m => loads.push(m), draw: () => {} });
  await g.click('[data-arrival=enter]');
  return { ...g, loads };
}

test('one read-only camera travels with the player, including the clock, front desk and all primary tabs', async t => {
  const { click, find, window, saved, refresh, loads } = await checkIn(t);
  const before = saved();
  const selector = '.world-scene.interactive canvas';
  const canvas = find(selector);
  const check = place => {
    assert.equal(find(selector), canvas);
    assert.equal(loads.at(-1).place, place);
    assert.equal(window.document.querySelectorAll('.world-scene').length, 1);
  };
  check('Motel grounds');
  await refresh();
  assert.equal(loads.length, 1);
  await click('[data-action=map-layer][data-id="1"]');
  check('Bellwether county');
  await click('.map-pin[data-id="Ferry landing"]');
  check('Ferry landing');
  await click('.drawer-close');
  for (const [id, place] of Object.entries({town:'Courtyard',board:'Dispatch room',survivors:'Bunkhouse',journal:'Records room'})) {
    await click('.nav-item[data-id='+id+']');
    check(place);
  }
  await click('.world-look');
  assert.equal(find('.world-look').getAttribute('aria-expanded'), 'true');
  await click('.topbar [data-action=clock]');
  check('Motel office');
  await click('.fold-break>summary');
  await click('.drawer [data-action=desk]');
  check('Front desk');
  assert.equal(saved(), before);
});

test('context recovery and painted mode never strand an expanded room or mutate the colony', async t => {
  const { window, click, find, saved, refresh } = await checkIn(t);
  const before = saved();
  await click('.nav-item[data-id=board]');
  await click('.world-look');
  const canvas = find('.world-room canvas');
  canvas.dispatchEvent(new window.Event('webglcontextlost', { cancelable:true }));
  assert.equal(window.document.querySelector('.world-room .interactive'), null);
  find('.main-view .page-view');
  canvas.dispatchEvent(new window.Event('webglcontextrestored'));
  assert.equal(find('.world-room canvas'), canvas);
  await click('.lodge-menu');
  await click('.fold-settings>summary');
  await click('[data-action=world-mode]');
  await refresh();
  assert.equal(window.localStorage.getItem('vacancy.painted'), '1');
  assert.equal(window.document.querySelector('.world-scene'), null);
  await click('[data-action=world-mode]');
  await click('.drawer-close');
  assert.equal(find('.world-look').getAttribute('aria-expanded'),'false');
  assert.equal(find('.world-room canvas'), canvas);
  assert.equal(saved(), before);
});

test('walking the whole circuit opens real services and never starts a job or spends resources', async t => {
  const { click, find, saved } = await checkIn(t);
  const before = saved();
  await click('.nav-item[data-id=board]');
  await click('.world-look');
  const walk = direction => click('.world-travel [data-id='+direction+']');
  for (const place of ['Bunkhouse','Records room','Courtyard','Diner','Cistern','Garage','Front desk','Dispatch room']) {
    await walk('next');
    assert.equal(find('.world-room .interactive').dataset.worldScene,place);
  }
  await walk('prev');
  await click('.world-enter');
  find('.drawer[data-panel=desk]');
  await click('.drawer-close');
  await walk('prev');
  await click('.world-enter');
  assert.equal(find('.game-shell').dataset.view,'town');
  assert.equal(find('.world-room .interactive').dataset.worldScene, 'Garage');
  assert.equal(saved(), before);
});

test('every new room and district builds a bounded, finite mesh from a live snapshot', async t => {
  const { window, state } = await checkIn(t);
  const s = state();
  const art = window.VacancyWorldView;
  const paint = () => {};
  window.HTMLCanvasElement.prototype.getContext = () => ({
    save:paint,restore:paint,translate:paint,scale:paint,fillRect:paint,strokeRect:paint,fillText:paint,
    createRadialGradient:()=>({addColorStop:paint}),
  });
  for (const place of ['Front desk','Records room','Dispatch room','Bunkhouse','Motel grounds','Bellwether county']) {
    const snapshot = art.describe(s, place, 'night', 3);
    if (snapshot.lens === 'indoor') {
      assert.equal(snapshot.roster, 1);
      assert.equal(snapshot.unread, 3);
      assert.equal(snapshot.dispatches, 0);
    }
    const { mesh, lights, lens, total } = window.VacancyStreetModels.build(snapshot);
    assert.equal(lens, snapshot.lens);
    assert.ok(mesh.every(Number.isFinite), place);
    assert.equal(mesh.length, total * 16);
    assert.ok(total > 5000 && total < 60000, place);
    assert.equal(lights.length, 12);
  }
  for (const aspect of [.5, 1, 1.5, 3]) {
    const camera = window.VacancyStreetRenderer.districtCamera(aspect);
    const [x, y] = camera.project(0, 0, 0);
    assert.equal(x, .5);
    assert.ok(Math.abs(y - .5) < .00001);
    assert.ok(camera.project(7, 0, 6)[0] > x);
    assert.ok(camera.project(7, 0, -4)[1] < y);
  }
});
