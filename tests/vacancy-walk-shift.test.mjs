import test from 'node:test';
import assert from 'node:assert/strict';
import { E } from './vacancy-spare.mjs';
import { launch, now } from './vacancy-host.mjs';

function start(){
  return E.apply(E.create({now,seed:42}),{
    type:'createSurvivor',playerId:'jo',name:'Jo',background:'guide',strength:'Intelligence'
  },now);
}
async function order(t,s,place,id,member){
  const g=await launch(t,{save:JSON.stringify(s),member});
  g.window.WebGLRenderingContext=class {};
  g.window.VacancyStreetRenderer.create=()=>({load(){},draw(){}});
  await g.click('[data-arrival=enter]');
  if(member&&!s.survivors.some(p=>p.id===member))await g.click('.drawer-close');
  await g.click('.walk-open');
  await g.click('.walk-routes');
  await g.click('.walk-direct[data-id="'+place+'"]');
  await g.click('.walk-spot[data-id="'+id+'"]');
  assert.equal(g.saved(),JSON.stringify(s));
  return g;
}

test('the cistern work order lets a player pick a post, sign up once and follow that shift',async t=>{
  const s=start();
  const {find,window,click,saved,state,advance}=await order(t,s,'Courtyard','cistern');
  assert.match(find('.walk-order').textContent,/\+1 supply per worker.*\+1 water crate/);
  assert.equal(window.document.querySelectorAll('.order-roles button').length,4);
  await click('.order-roles [data-id=water2]');
  assert.equal(find('.order-roles [aria-pressed=true]').dataset.id,'water2');
  assert.equal(saved(),JSON.stringify(s));
  await click('.drawer-foot [data-action=join]');
  const r=state().runs.cistern;
  assert.deepEqual(r.crew.map(c=>[c.playerId,c.role]),[['jo','water2']]);
  assert.equal(E.availableEnergy(state(),'jo'),E.availableEnergy(s,'jo')-1);
  assert.ok(find('.drawer-foot [data-action=leave]'));
  await advance(r.departsAt);
  assert.equal(window.document.querySelector('.drawer [data-action=leave]'),null);
  const before=saved();
  await click('.drawer [data-action=inspect-site]');
  assert.ok(find('.field-watch'));
  await click('.field-watch [data-action=inspect-site]');
  assert.ok(find('.walk-order'));
  assert.equal(saved(),before);
});

test('the garage order keeps role choice, risk and the shared pledge in the full briefing',async t=>{
  const {window,find,click,saved}=await order(t,start(),'Garage','depot');
  assert.match(find('.walk-order').textContent,/2 energy.*1 shared supply.*Injury risk/);
  assert.equal(window.document.querySelector('.drawer [data-action=join]'),null);
  const before=saved();
  await click('.drawer-foot [data-action=walk-details]');
  assert.ok(find('.drawer .shift-forecast'));
  assert.ok(find('.drawer .role-options'));
  assert.ok(find('.drawer-foot [data-action=join]'));
  assert.equal(saved(),before);
});

test('the short ticket follows real capacity and locks on the next club snapshot',async t=>{
  const s=start();
  s.survivors[0].salvage=99;
  s.survivors[0].goods.materials=globalThis.VacancyNorth.packLimit(s.survivors[0],'materials');
  const {window,find,refresh,saved}=await order(t,s,'Clinic','clinic');
  assert.match(find('.walk-order').textContent,/Pack full.*Scrap full/);
  s.colony.shelter=5;
  await refresh(JSON.stringify(s));
  assert.match(find('.walk-order').textContent,/roof is sound/);
  assert.equal(window.document.querySelector('.drawer [data-action=join]'),null);
  assert.equal(saved(),JSON.stringify(s));
});

test('the pantry handbill shows actual upkeep with a minimum bill and preserves withdrawal',async t=>{
  const s=start();
  s.colony.town.levels.water=4;
  const {click,state,find}=await order(t,s,'Diner','pantry');
  assert.match(find('.walk-order').textContent,/bill won’t drop/);
  await click('.drawer-foot [data-action=join]');
  await click('.drawer-foot [data-action=leave]');
  assert.equal(state().runs.pantry,undefined);
  assert.equal(E.availableEnergy(state(),'jo'),E.availableEnergy(s,'jo'));
});

test('a fifth worker who tips the motel into shortage must see the full bill before joining',async t=>{
  let s=start();
  for(const id of 'abcd')s=E.apply(s,{
    type:'createSurvivor',playerId:id,name:id,background:'guide',strength:'Intelligence'
  },now);
  for(const id of 'abcd')s=E.apply(s,{type:'join',playerId:id,missionId:'cistern'},now);
  s=E.sync(s,s.syncedAt+(s.runs.cistern.endsAt-s.minute)*60000);
  s.colony.supplies=4;
  assert.equal(E.night(s).short,0);
  assert.equal(E.quoteNight(s,{missionId:'garden',playerId:'jo'}).short,1);
  const g=await order(t,s,'Courtyard','garden');
  assert.match(g.find('.walk-order').textContent,/shortage/);
  assert.equal(g.window.document.querySelector('.drawer [data-action=join]'),null);
  await g.click('.drawer-foot [data-action=walk-details]');
  assert.match(g.find('.drawer .shift-forecast').textContent,/short by 1/);
  await g.click('.drawer [data-action=walk-collapse]');
  assert.ok(g.find('.walk-order'));
  assert.equal(g.saved(),JSON.stringify(s));
});

test('exhausted workers see the energy requirement without a second sign-up path',async t=>{
  const s=start();
  s.survivors[0].energy=0;
  const g=await order(t,s,'Diner','meal');
  assert.match(g.find('.drawer-foot').textContent,/Requires 1 available energy/);
  assert.equal(g.window.document.querySelector('.drawer [data-action=join]'),null);
  await g.click('.drawer-foot [data-action=walk-details]');
  assert.equal(g.window.document.querySelector('.drawer [data-action=join]'),null);
  assert.equal(g.saved(),JSON.stringify(s));
});

test('visitors without a room key can see a working crew without a personal haul or a crash',async t=>{
  let s=E.apply(start(),{type:'join',playerId:'jo',missionId:'cistern'},now);
  s=E.sync(s,now+(s.runs.cistern.departsAt-s.minute)*60000);
  const g=await order(t,s,'Courtyard','cistern','visitor');
  assert.match(g.find('.walk-order').textContent,/Jo on duty/);
  assert.doesNotMatch(g.find('.walk-order').textContent,/water crate|scrap/);
  assert.equal(g.window.document.querySelector('.drawer [data-action=join]'),null);
  await g.click('.drawer-foot [data-action=walk-details]');
  assert.equal(g.find('.drawer').dataset.item,'cistern');
  assert.equal(g.saved(),JSON.stringify(s));
});
