import assert from 'node:assert/strict';
import test from 'node:test';
import { launch, now } from './vacancy-host.mjs';
import { E } from './vacancy-spare.mjs';

const act = (s, type, fields) => E.apply(s, { type, playerId: 'kit', ...fields }, s.syncedAt);
const use = '.find-label [data-action=item]';
const detail = g => g.find('.find-label').textContent;
const pick = (g, id) => g.click('[data-action=inspect-find][data-id=' + id + ']');
function camp(pack) {
  let s = E.create({ now, seed: 22 });
  for (const name of ['Kit', 'Jo']) {
    s = act(s, 'createSurvivor', { playerId: name.toLowerCase(), name, background: 'guide', strength: 'Intelligence' });
  }
  s.survivors[0].pack = pack;
  return s;
}

async function open(t, s, member = 'kit') {
  const g = await launch(t, { save: JSON.stringify(s), member });
  await g.click('[data-arrival=enter]');
  if (member === 'kit') await g.click('.hud-item.energy');
  else {
    await g.click('.nav-item[data-id=survivors]');
    await g.click('.crew-pass[data-id=kit]');
  }
  await g.click('[data-action=crew-tab][data-id=pack]');
  return g;
}

test('each field find has one description across the guide and a read-only teammate pack', async t => {
  const items = globalThis.VacancyLoot.items;
  const pack = Object.fromEntries(Object.keys(items).map(id => [id, 1]));
  const g = await open(t, camp(pack), 'jo');
  const { description } = g.window.VacancyPack;
  assert.equal(description('__proto__'), '');
  for (const [id, item] of Object.entries(items)) {
    await pick(g, id);
    assert.equal(g.find('.find-label strong').textContent, item.name);
    assert.ok(description(id));
    assert.equal(g.find('.find-label small').textContent, description(id));
    if (item.energy) assert.ok(description(id).includes(item.energy + ' energy'));
    if (item.bonus) assert.ok(description(id).includes('+' + item.bonus));
    assert.equal(g.window.document.querySelector('.find-label button'), null);
  }
  assert.deepEqual(g.state().survivors[0].pack, pack);
});

test('the pack previews actual recovery and warns of waste before using one item', async t => {
  const s = camp({ coffee: 2, bandage: 1 });
  Object.assign(s.survivors[0], { energy: 3.25, health: 1 });
  const g = await open(t, s);
  assert.match(g.find('.wound').textContent, /until health reaches 2/);
  assert.match(detail(g), /¾ energy.*rest is lost/);
  assert.equal(g.find(use).textContent, 'Use 1');
  await g.click(use);
  assert.equal(g.state().survivors[0].pack.coffee, 1);
  assert.equal(g.state().survivors[0].energy, 4);
  assert.match(detail(g), /Energy is full/);
  assert.equal(g.find(use).disabled, true);
  await pick(g, 'bandage');
  assert.match(detail(g), /Restores 2 health now/);
  await g.click(use);
  assert.equal(g.window.document.querySelector('.wound'), null);
  assert.equal(g.state().survivors[0].health, 3);
});

test('prepared items explain the trip, stacking and why a second copy stays in the pack', async t => {
  const g = await open(t, camp({ map: 2, padding: 1 }));
  assert.match(detail(g), /next risky trip.*before signing up.*work together/);
  await g.click(use);
  assert.match(detail(g), /Already prepared/);
  assert.equal(g.find(use).disabled, true);
  await pick(g, 'padding');
  assert.match(detail(g), /Prevents 1 wound.*even if nobody gets hurt/);
  await g.click(use);
  const bonuses = g.find('.packed-buffs').textContent;
  assert.match(bonuses, /next risky mission.*Route notes.*Quilted lining/);
  assert.deepEqual(g.state().survivors[0].prepared, { map: true, padding: true });
  assert.deepEqual(g.state().survivors[0].pack, { map: 1 });
});

test('a signed-up survivor can withdraw but an absent crew must wait', async t => {
  const s = act(camp({ meal: 1 }), 'join', { missionId: 'ferry' });
  const g = await open(t, s);
  assert.match(detail(g), /Withdraw before departure/);
  assert.equal(g.find(use).disabled, true);
  await g.advance(s.runs.ferry.departsAt);
  assert.match(detail(g), /Wait for this shift/);
  assert.equal(g.find(use).disabled, true);
});

test('a fixture helps the whole motel while a pledged item belongs to one survivor', async t => {
  const s = camp({ sling: 1, lantern: 1, bell: 1, winch: 1 });
  s.colony.awareness = 4;
  s.colony.town.short = ['materials'];
  const watch = E.sync(s, now);
  const pledged = act(watch, 'raid', { verb: 'pledge', target: watch.colony.town.defense.id, stat: 'Composure', gear: 'sling' });
  const g = await open(t, pledged);
  assert.match(detail(g), /\+2.*Reusable.*Pledged for this watch/);
  await pick(g, 'lantern');
  assert.match(detail(g), /\+3.*One piece of gear per pledge/);
  await pick(g, 'bell');
  assert.match(detail(g), /new watch with volunteers.*whole crew.*pledge ends/);
  assert.equal(g.find(use).disabled, true);
  await g.refresh(JSON.stringify(watch));
  await pick(g, 'winch');
  assert.match(detail(g), /new shifts for everyone.*Restore the materials delivery/);
  watch.colony.town.damage.depot = { paid: 0, cost: 10 };
  await g.refresh(JSON.stringify(watch));
  assert.match(detail(g), /Repair Bob’s depot/);
  assert.equal(g.find(use).disabled, true);
  await pick(g, 'bell');
  await g.click(use);
  assert.equal(g.state().colony.town.fixtures.bell, true);
  assert.equal(g.state().colony.town.defense.bell, false);
});
