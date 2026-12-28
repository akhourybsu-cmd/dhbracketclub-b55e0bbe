import assert from 'node:assert/strict';
import test from 'node:test';
import { E } from './vacancy-spare.mjs';
import { launch, now } from './vacancy-host.mjs';

function motel(pack) {
  let s=E.create({now,seed:24});
  for (const playerId of ['Jo','Ada']) {
    s=E.apply(s,{type:'createSurvivor',playerId,name:playerId,background:'guide',strength:'Charisma'},now);
  }
  Object.assign(s.survivors[0],{energy:1,salvage:12,pack});
  s.colony.town.levels.trade=2;
  return s;
}

async function inspect(t,s,member='Jo') {
  const g=await launch(t,{save:JSON.stringify(s),member});
  await g.click('[data-arrival=enter]');
  await g.click('.nav-item[data-id=survivors]');
  await g.click('.crew-pass[data-id=Jo]');
  await g.click('.pack-tabs [data-id=pack]');
  return g;
}

test('pockets have readable labels, quantities and separate categories for gear, fixtures and consumables',async t=>{
  const s=motel({coffee:9,map:1,sling:1,winch:1});
  const g=await inspect(t,s);
  assert.equal(g.find('.find-grid [data-id=coffee] span').textContent,'Coffee');
  assert.equal(g.find('.find-grid [data-id=coffee]').getAttribute('aria-label'),'Diner coffee × 9');
  assert.match(g.find('.find-type').textContent,/Energy · 9 in pack · Full stack/);
  await g.click('.find-grid [data-id=sling]');
  assert.match(g.find('.find-type').textContent,/Pledge gear/);
  assert.ok(!g.window.document.querySelector('.find-label [data-action=item]'));
  await g.click('.find-grid [data-id=winch]');
  assert.match(g.find('.find-type').textContent,/Motel upgrade/);
  assert.match(g.find('.find-block').textContent,/from your pack to the motel/);
  await g.click('.find-label [data-action=item]');
  assert.equal(g.state().colony.town.fixtures.winch,true);
  assert.match(g.find('.no-finds').textContent,/Installed at the motel/);
  assert.ok(!g.window.document.querySelector('.finds [data-action=item]'));
  await g.click('.find-grid [data-id=map]');
  await g.click('.find-label [data-action=item]');
  assert.match(g.find('.no-finds').textContent,/Prepared for the next risky trip/);
  assert.ok(!g.window.document.querySelector('.finds [aria-pressed=true]'));
  assert.equal(g.state().survivors[0].pack.coffee,9);
});

test('a separate tool locker leads to the right register without giving a visitor access',async t=>{
  const s=motel({bandage:1});
  const save=E.apply(s,{type:'market',playerId:'Jo',op:'buy',target:'pencil/'+globalThis.VacancyMarket.day(s)},now);
  const owner=await inspect(t,save);
  assert.match(owner.find('.pack-locker').textContent,/1 tool/);
  await owner.click('.pack-locker');
  assert.match(owner.find('.sk-shop').textContent,/My locker.*Route pencil/);
  const visitor=await inspect(t,save,'Ada');
  assert.equal(visitor.window.document.querySelector('.pack-locker'),null);
  assert.equal(visitor.window.document.querySelector('.find-label button'),null);
});

test('a purchase marker requires the actual item in the owner’s current selection',async t=>{
  const s=motel({mint:1,coffee:2});
  const {window:w}=await inspect(t,s);
  const tools={trigger:()=>'',esc:String};
  const view=(find,selected=true)=>w.VacancyPack.bag(s,s.survivors[0],selected,{find,packAdded:'coffee'},tools);
  assert.match(view('coffee'),/Just added/);
  assert.doesNotMatch(view('coffee',false),/Just added/);
  assert.doesNotMatch(view('mint'),/Just added/);
  delete s.survivors[0].pack.coffee;
  assert.doesNotMatch(view('coffee'),/Just added/);
  assert.match(view('coffee'),/Diner coffee · None left/);
});
