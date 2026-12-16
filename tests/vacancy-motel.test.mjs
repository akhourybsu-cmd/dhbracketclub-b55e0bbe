import test from 'node:test';
import assert from 'node:assert/strict';
import { E } from './vacancy-spare.mjs';
import { launch, now } from './vacancy-host.mjs';

const W=globalThis.VacancyWorld;
const after=(s,minutes)=>E.sync(s,s.syncedAt+minutes*60000);
const act=(s,action)=>E.apply(s,{playerId:'p0',...action},s.syncedAt);
function colony(count=1){
  let s=E.create({seed:13,now});
  for(let i=0;i<count;i++)s=act(s,{type:'createSurvivor',playerId:'p'+i,name:'Guest '+i,background:'mechanic',strength:'Strength'});
  for(const p of s.survivors)p.lastActive=1;
  return s;
}
const open=async(t,s)=>{
  const game=await launch(t,{save:JSON.stringify(s)});
  await game.click('[data-arrival=enter]');
  await game.click('.motel-sign');
  return game;
};

test('the midnight forecast agrees with real settlement for savings, locked goods, garden and shelter',()=>{
  for(const people of [1,3,6,12]){
    const seed=colony(people);
    seed.minute=1439;
    for(const n of [0,1,4,12])for(const lock of [false,true])for(const garden of [0,2])for(const pantryDay of [0,1]){
      const s=structuredClone(seed);
      Object.assign(s.colony,{garden,supplies:n,pantryDay,shortageStreak:1});
      const t=s.colony.town;
      t.levels.food=4;
      t.stock={food:2,water:0,parts:1,materials:2};
      if(lock)W.damage(s,'depot');
      const forecast=E.night(s);
      const {colony:c}=after(s,1);
      assert.deepEqual(forecast.crates,c.lastUpkeep.crates);
      assert.equal(forecast.paid,c.lastUpkeep.paid);
      assert.equal(forecast.damage,4-c.shelter);
      assert.equal(forecast.left,c.supplies);
      assert.equal(forecast.short,c.lastUpkeep.due-c.lastUpkeep.paid);
      assert.equal(c.town.stock.food,1);
      if(lock)assert.equal(c.town.stock.parts,1);
    }
  }
});

test('mission pledges cannot fund tonight and the preview never changes a save',()=>{
  let s=colony();
  s.minute=1439;
  s.colony.supplies=2;
  s=act(s,{type:'join',missionId:'depot'});
  const before=structuredClone(s);
  const b=E.night(s);
  assert.equal(b.free,1);
  assert.equal(b.paid,1);
  assert.equal(b.short,1);
  assert.deepEqual(s,before);
  const midnight=after(s,1);
  assert.equal(midnight.colony.supplies,1);
  assert.equal(midnight.colony.shortageStreak,1);
});

test('a large motel can be short even when every delivery is stocked',()=>{
  const s=colony(6);
  s.minute=1439;
  Object.assign(s.colony,{supplies:0,shortageStreak:1});
  for(const k of W.goods)s.colony.town.stock[k]=1;
  const next=after(s,1);
  assert.deepEqual(next.colony.town.short,[]);
  assert.equal(next.colony.shelter,3);
  const report=next.reports.find(r=>r.missionId==='upkeep');
  assert.doesNotMatch(report.story,/Recovery shifts/);
  assert.ok(report.tokens.includes('Short by 2'));
  assert.ok(report.tokens.includes('Shelter −1'));
});

test('a roof job returning after displacement cannot restore a lost room and relocation keeps the notebook',()=>{
  const s=colony();
  s.minute=1435;
  Object.assign(s.colony,{supplies:0,shortageStreak:1,shelter:1});
  Object.assign(s.colony.town,{passbook:'held',leads:{waterway:2999}});
  const started=act(s,{type:'join',missionId:'clinic'});
  const flooded=after(started,10);
  assert.equal(flooded.colony.displaced,true);
  assert.equal(flooded.colony.shelter,0);
  assert.ok(!flooded.reports[0].tokens.includes('Shelter +1'));
  const moved=after(act(flooded,{type:'join',missionId:'resettle'}),20);
  assert.equal(moved.colony.shelter,3);
  assert.equal(moved.colony.town.passbook,'held');
  assert.equal(moved.colony.town.leads.waterway,2999);
});

test('Motel status distinguishes a tonight donation, a repeat crate and a current service shortage',async t=>{
  const s=colony();
  Object.assign(s.colony,{supplies:0,shortageStreak:1,shelter:1});
  s.colony.town.short=['water'];
  Object.assign(s.survivors[0].goods,{food:2,water:1});
  const {click,find,window,saved,state}=await open(t,s);
  const start=saved();
  assert.match(find('.motel-sign').textContent,/Short by 2/);
  assert.match(find('.motel-banner').textContent,/cost us the motel/);
  assert.match(find('.motel-pair [data-id=town]').textContent,/6\/8 open/);
  await click('.motel-tabs [data-id=town]');
  assert.equal(window.document.querySelectorAll('.motel-places .warning').length,2);
  await click('.motel-tabs [data-id=stores]');
  assert.equal(window.document.querySelectorAll('.motel-store').length,4);
  assert.equal(saved(),start);
  await click('.motel-store[data-id=food]');
  const give=k=>'[data-action=hub-command][data-target='+k+'][data-id=give]';
  await click(give('food'));
  assert.match(find('.delivery-receipt').textContent,/Covers 1/);
  await click(give('food'));
  assert.match(find('.delivery-receipt').textContent,/Stocked for later/);
  await click('.hud-item.resource');
  await click('.drawer [data-id=water][data-action=hub-place]');
  await click(give('water'));
  assert.match(find('.delivery-receipt').textContent,/Service restored/);
  assert.equal(state().colony.town.stock.water,0);
  await click('.hud-item.resource');
  assert.match(find('.motel-pair [data-id=town]').textContent,/8\/8 open/);
  assert.match(find('.upkeep-result').textContent,/Short by 1/);
});

test('refresh updates risks in the open panel and the suggested job respects eligibility and time left',async t=>{
  const s=colony();
  s.colony.supplies=0;
  const {click,find,window,refresh,state}=await open(t,s);
  const job=id=>'.drawer [data-action=mission][data-id='+id+']';
  find(job('cistern'));
  const next=state();
  next.survivors[0].waterDay=1;
  next.colony.town.short=['parts'];
  W.damage(next,'depot');
  await refresh(JSON.stringify(next));
  assert.equal(window.document.querySelector(job('cistern')),null);
  find(job('pantry'));
  find(job('service-parts'));
  assert.match(find('.drawer [data-action=hub-place][data-id=depot]').textContent,/0\/8 paid/);
  next.minute=1439;
  await refresh(JSON.stringify(next));
  assert.equal(window.document.querySelector(job('pantry')),null);
  await click(job('service-parts'));
  assert.equal(find('.drawer').dataset.item,'service-parts');
});

test('after flooding no stale Town or pantry shortcut survives on an open ledger',async t=>{
  const s=colony();
  s.minute=1439;
  Object.assign(s.colony,{supplies:0,shortageStreak:1,shelter:1});
  const {click,find,window,advance}=await open(t,s);
  await click('.motel-tabs [data-id=stores]');
  await advance(1440);
  assert.match(find('.motel-banner').textContent,/Shelter lost/);
  assert.equal(window.document.querySelector('.motel-tabs, .drawer [data-action=hub-place]'),null);
  await click('.drawer [data-action=mission][data-id=resettle]');
  assert.equal(find('.drawer').dataset.item,'resettle');
});

test('locker space reserved for a refundable water crate is honored in the cistern preview',async t=>{
  const s=colony();
  s.survivors[0].north={trust:0,letters:{},swaps:0,aid:{status:'held',crate:'water'}};
  s.survivors[0].goods.water=19;
  const game=await launch(t,{save:JSON.stringify(s)});
  await game.click('[data-arrival=enter]');
  await game.click('.nav-item[data-id=board]');
  await game.click('.mission-row[data-id=cistern]');
  assert.match(game.find('.shift-haul').textContent,/Pack full/);
});
