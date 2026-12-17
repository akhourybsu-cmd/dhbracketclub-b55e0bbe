import assert from 'node:assert/strict';
import test from 'node:test';
import { E } from './vacancy-spare.mjs';
import { launch, now } from './vacancy-host.mjs';

const W=globalThis.VacancyWorld;
function camp(){
  return E.apply(E.create({now,seed:23}),{type:'createSurvivor',playerId:'lee',name:'Lee',background:'guide',strength:'Strength'},now);
}
async function enter(t,s){
  const g=await launch(t,{save:JSON.stringify(s)});
  await g.click('[data-arrival=enter]');
  return {...g,visit:id=>g.click('.town-places [data-id='+id+']')};
}
const give=key=>'.delivery [data-target='+key+']';

test('previewing a crate never spends it and matches actual delivery, storage priority and midnight discounts',async t=>{
  const {window}=await enter(t,camp());
  const {previewDelivery}=window.VacancyMotel;
  for(const key of W.goods)for(const level of [1,4])for(const shortage of [false,true])for(const depot of ['open','broken'])for(const stock of [0,1,6]){
    const s=camp(), village=s.colony.town;
    village.levels.water=level;
    village.stock.materials=1;
    village.stock.parts=1;
    village.stock[key]=stock;
    s.survivors[0].goods[key]=1;
    if(shortage)village.short=[key];
    if(depot==='broken')W.damage(s,'depot');
    const before=structuredClone(s);
    const preview=previewDelivery(s,key);
    assert.deepEqual(s,before);
    const send=()=>E.apply(s,{type:'hub',playerId:'lee',verb:'give',target:key},now);
    if(!preview){
      assert.throws(send,/full|depot/);
      continue;
    }
    const after=send();
    const bill=E.upkeep(s),next=E.upkeep(after);
    assert.equal(preview.restored,shortage&&!after.colony.town.short.includes(key));
    assert.equal(preview.covered,next.due<bill.due);
    assert.equal(preview.held,bill.crates.find(k=>!next.crates.includes(k)));
  }
});

test('reopening upgraded storage credits tonight’s saving without claiming a crate was stored',async t=>{
  const s=camp();
  s.colony.supplies=1;
  s.colony.town.short=['water'];
  s.colony.town.levels.water=4;
  s.survivors[0].goods.water=1;
  const {click,find,state,window}=await enter(t,s);
  await click('.motel-sign');
  const route='.drawer [data-action=hub-place][data-id=water]';
  assert.equal(window.document.querySelectorAll(route).length,1);
  assert.match(find(route).textContent,/save 1 supply/);
  await click(route);
  assert.match(find('.donation-use').textContent,/Restores service now and saves 1/);
  await click(give('water'));
  assert.match(find('.delivery-receipt').textContent,/Service restored.*Saves 1/);
  assert.equal(state().colony.town.stock.water,0);
  assert.equal(E.night(state()).short,0);
  await click('.hud-item.resource');
  await click('.motel-tabs [data-id=stores]');
  await click('.motel-rules summary');
  assert.match(find('.motel-rules').textContent,/staff supper.*hot meal/);
});

test('the clerk explains when an earlier crate replaces a later one without reducing the bill',async t=>{
  const s=camp();
  s.colony.town.stock.parts=1;
  s.colony.town.stock.materials=1;
  s.survivors[0].goods.food=1;
  const {click,visit,find,advance,state}=await enter(t,s);
  await click('.nav-item[data-id=town]');
  await visit('food');
  assert.match(find('.donation-use').textContent,/saves 1 materials crate/);
  await click(give('food'));
  assert.match(find('.delivery-receipt').textContent,/Another crate stays in reserve/);
  await advance(1440);
  assert.equal(state().colony.town.stock.materials,1);
  assert.equal(state().colony.town.stock.food,0);
});

test('shared project payments warn at the last spare supply and the new shortage is visible on the bill',async t=>{
  const s=camp();
  s.colony.supplies=2;
  const {click,visit,find,state}=await enter(t,s);
  await click('.nav-item[data-id=town]');
  await visit('depot');
  assert.match(find('.counter .notice').textContent,/short by 1 tonight/);
  await click('[data-project=water] summary');
  const pay='[data-target="water/shared"]';
  assert.match(find(pay).getAttribute('aria-label'),/shared supply.*Water tanks/);
  assert.match(find('[data-project=water]').textContent,/Faster cistern/);
  await click(pay);
  assert.equal(E.night(state()).short,1);
  await click('.counter [data-action=ledger]');
  assert.match(find('.upkeep-result').textContent,/Short by 1 supply/);
});

test('limited trade does not quote a temporary fallback price and explains how to restore the post',async t=>{
  const s=camp();
  s.colony.town.levels.trade=4;
  s.colony.town.short=['materials'];
  s.survivors[0].goods.materials=1;
  const {click,visit,find,window}=await enter(t,s);
  const exchange='[data-action=hub-command][data-id=trade]';
  await click('.nav-item[data-id=town]');
  await visit('trade');
  assert.match(find('.counter').textContent,/Restore materials/);
  assert.equal(window.document.querySelector(exchange),null);
  await click('.counter [data-id=depot]');
  await click(give('materials'));
  await visit('trade');
  assert.match(find(exchange).textContent,/Trade 2 scrap/);
  assert.match(find('.counter').textContent,/Need 2 more scrap/);
});

test('guests wait for exactly two refills and the rack explains borrowed gear',async t=>{
  const s=camp();
  s.colony.town.guests=[{id:'guest-0',name:'June Mercer',strength:'Composure',background:'cook'}];
  s.colony.town.rack=[{name:'Pocket lamp',uses:0,fitted:false}];
  const {click,visit,find,advance,state}=await enter(t,s);
  await click('.nav-item[data-id=town]');
  await visit('housing');
  await click('[data-id=invite]');
  assert.match(find('.counter').textContent,/Day 2 · 12:00 AM/);
  await advance(720);
  assert.ok(state().survivors[0].support);
  assert.match(find('.counter').textContent,/Day 2 · 12:00 AM/);
  await advance(1440);
  assert.equal(state().survivors[0].support,undefined);
  await visit('armory');
  assert.match(find('.counter').textContent,/crossing pair/);
  await click('[data-id=claim]');
  assert.ok(state().survivors[0].items.includes('Pocket lamp'));
});
