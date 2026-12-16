import assert from 'node:assert/strict';
import test from 'node:test';
import { launch, now } from './vacancy-host.mjs';
import { E } from './vacancy-spare.mjs';

function colony() {
  return E.apply(E.create({ now, seed: 4 }), {
    type: 'createSurvivor', playerId: 'ada', name: 'Ada', background: 'cook', strength: 'Dexterity',
  }, now);
}

async function enter(t, save) {
  const game = await launch(t, { save: JSON.stringify(save) });
  await game.click('[data-arrival=enter]');
  await game.click('[data-action=nav][data-id=town]');
  return { ...game, visit: id => game.click('.town-places [data-id=' + id + ']') };
}

test('Town previews exactly which crate pays for tonight and which immediately restores service', async t => {
  const s = colony();
  s.colony.town.short = ['water'];
  Object.assign(s.survivors[0].goods, { water: 1, food: 2 });
  const { find, click, visit, state } = await enter(t, s);
  const preview = () => find('.donation-use').textContent;
  const give = id => click('.delivery [data-target=' + id + ']');
  await visit('housing');
  assert.match(find('.notice').textContent, /first crate restores service/);
  await click('.counter [data-id=water]');
  assert.match(preview(), /Restores service now/);
  await give('water');
  assert.deepEqual(state().colony.town.short, []);
  assert.equal(state().colony.town.stock.water, 0);
  assert.match(find('.delivery [data-target=water]').textContent, /None in pack/);
  await visit('food');
  const cost = E.night(state()).due;
  assert.match(preview(), /Saves 1 supply tonight/);
  await give('food');
  assert.equal(E.night(state()).due, cost - 1);
  assert.match(preview(), /Stores it for later/);
  await give('food');
  assert.equal(E.night(state()).due, cost - 1);
  assert.equal(state().colony.town.stock.food, 2);
});

test('Project funding distinguishes the personal balance, club stores and missing component', async t => {
  const s = colony();
  s.colony.town.levels.food = 4;
  s.colony.town.work.food = 10;
  s.survivors[0].salvage = 1;
  const { visit, find, state, click } = await enter(t, s);
  await visit('depot');
  const shared = '[data-target="food/shared"]';
  const own = '[data-target="food/personal"]';
  await click(own);
  assert.equal(state().survivors[0].salvage, 0);
  assert.equal(state().colony.supplies, s.colony.supplies);
  assert.match(find(own).textContent, /No scrap/);
  assert.equal(find(own).disabled, true);
  await click(shared);
  assert.equal(state().colony.supplies, s.colony.supplies - 1);
  assert.equal(find(shared).disabled, true);
  assert.match(find('[data-project=food]').textContent, /insulated door before the last payment/);
  assert.ok(find('[data-project=food] [data-id=fetch-food]'));
});

test('The passenger list previews motel-wide effects and a timed assignment rather than free water', async t => {
  const s = colony();
  s.colony.town.passbook = 'held';
  const { visit, find, state, click } = await enter(t, s);
  await visit('bar');
  assert.match(find('.counter').textContent, /You decide for the motel.*favor.*ferry trust.*48 hours/);
  assert.match(find('[data-id=passbook][data-target=keep]').textContent, /\+2 scrap/);
  await click('[data-id=passbook][data-target=return]');
  const c = state().colony;
  assert.equal(c.town.leads.waterway, s.minute + 48 * 60);
  assert.equal(c.trust, 1);
  assert.equal(c.town.favors, 1);
  assert.equal(c.town.stock.water, 0);
  assert.ok(find('.counter [data-id=waterway]'));
});

test('Residents distinguish your own companion from someone else’s, then release a reserved spot', async t => {
  const s = colony();
  s.colony.town.guests = [{ id:'guest-0', name:'June Mercer', background:'cook', strength:'Composure' }];
  const { visit, click, find, state } = await enter(t,s);
  await visit('housing');
  const companion = '[data-id=invite][data-target=guest-0]';
  await click(companion);
  assert.equal(find(companion).textContent, 'With you');
  assert.match(find('.counter').textContent, /\+1 on Composure checks/);
  assert.equal(state().survivors[0].support.id, 'guest-0');
  await click('[data-id=release]');
  assert.equal(find(companion).textContent, 'Invite');
  assert.equal(state().survivors[0].support, undefined);
});
