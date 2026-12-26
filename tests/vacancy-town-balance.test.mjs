import assert from 'node:assert/strict';
import test from 'node:test';
import { E } from './vacancy-spare.mjs';
import { launch, now } from './vacancy-host.mjs';

const W=globalThis.VacancyWorld;
const camp=()=>E.apply(E.create({now,seed:23}),{
  type:'createSurvivor',playerId:'lee',name:'Lee',background:'guide',strength:'Strength'
},now);
const water='[data-project="water"]';
const pay='[data-target="water/shared"]';

async function depot(t,s){
  const g=await launch(t,{save:JSON.stringify(s)});
  await g.click('[data-arrival=enter]');
  await g.click('.nav-item[data-id=town]');
  await g.click('.town-places [data-id=depot]');
  return g;
}

for(const morning of [true,false])test('final storage payment forecasts a '+(morning?'noon opening before':'midnight opening after')+' upkeep',async t=>{
  const s=morning?camp():E.sync(camp(),now+4*3600_000);
  s.colony.supplies=2;
  s.colony.town.levels.water=3;
  s.colony.town.work.water=9;
  const g=await depot(t,s);
  const before=g.saved();
  await g.click('.town-plans > summary');
  assert.match(g.find('.town-bill').textContent,/Covered exactly/);
  if(morning){
    assert.match(g.find(water+' .town-forecast').textContent,/Bill drops to 1.*covered exactly/);
    assert.equal(g.find(pay).closest('.town-risk'),null);
  }else{
    assert.match(g.find(water+' .town-risk').textContent,/short by 1 tonight/);
    await g.click(water+' .town-risk summary');
  }
  assert.equal(g.saved(),before);
  for(const selector of [pay,'[data-target="water/personal"]']){
    assert.equal(g.find(selector).dataset.projectKey,W.projectKey(s,'water'));
  }
  await g.click(pay);
  assert.equal(g.state().colony.supplies,1);
  await g.advance(1440);
  assert.equal(g.state().colony.lastUpkeep.due,morning?1:2);
  assert.equal(g.state().colony.shortageStreak,morning?0:1);
  assert.equal(g.state().colony.town.levels.water,4);
});

test('the last repair payment counts unlocked crates before warning and only the payment opens the depot',async t=>{
  const s=camp();
  s.colony.supplies=1;
  W.damage(s,'depot');
  const town=s.colony.town;
  town.damage.depot.paid=town.damage.depot.cost-1;
  town.stock.materials=1;
  town.overflow.parts=1;
  const g=await depot(t,s);
  assert.match(g.find('.town-bill').textContent,/Short by 1/);
  assert.match(g.find('.depot-repair .town-forecast').textContent,/Bill drops to 0.*covered exactly/);
  assert.equal(g.state().colony.town.damage.depot.paid,town.damage.depot.paid);
  assert.equal(g.state().colony.town.overflow.parts,1);
  await g.click('[data-target="depot/shared"]');
  assert.equal(g.state().colony.town.damage.depot,undefined);
  assert.equal(g.state().colony.town.stock.parts,1);
  assert.equal(g.state().colony.supplies,0);
  assert.match(g.find('.town-bill').textContent,/Covered exactly/);
  await g.advance(1440);
  assert.equal(g.state().colony.shortageStreak,0);
  assert.equal(g.state().colony.town.stock.parts,0);
  assert.equal(g.state().colony.town.stock.materials,0);
});

test('reviewing a risky payment is free, closes on a changed balance, and distinguishes losing the motel',async t=>{
  const s=camp();
  Object.assign(s.colony,{supplies:2,shortageStreak:1,shelter:1});
  s.survivors[0].salvage=1;
  const g=await depot(t,s);
  await g.click('.town-plans > summary');
  await g.click(water+' > summary');
  const risk=water+' .town-risk';
  assert.equal(g.find(pay).closest('.town-risk').open,false);
  await g.click(risk+' summary');
  assert.equal(g.find(risk).open,true);
  assert.match(g.find(risk).textContent,/short by 1 tonight.*lose the motel/);
  const changed=g.state();
  assert.equal(changed.colony.supplies,2);
  changed.colony.supplies--;
  await g.refresh(JSON.stringify(changed));
  assert.equal(g.find(risk).open,false);
  assert.match(g.find(risk).textContent,/short by 2 tonight/);
  await g.click('[data-target="water/personal"]');
  assert.equal(g.state().colony.supplies,1);
  assert.equal(g.state().colony.town.work.water,1);
  assert.equal(g.state().survivors[0].salvage,0);
});

test('a timely roof repair prevents a false warning that the last room will be lost',async t=>{
  const s=camp();
  Object.assign(s.colony,{supplies:0,shortageStreak:1,shelter:1});
  const working=E.apply(s,{type:'join',playerId:'lee',missionId:'clinic'},now);
  const g=await launch(t,{save:JSON.stringify(working)});
  await g.click('[data-arrival=enter]');
  await g.click('.motel-sign');
  assert.match(g.find('.motel-banner').textContent,/lose 1 shelter/);
  assert.doesNotMatch(g.find('.motel-banner').textContent,/cost us the motel/);
  await g.advance(1440);
  assert.equal(g.state().colony.shelter,1);
  assert.equal(g.state().colony.shortageStreak,2);
});

test('the first payment can draw on supper but the next one needs a shortage review',async t=>{
  const s=camp();
  s.colony.supplies=2;
  s.staff.kitchen={ready:true,expires:1440};
  const g=await depot(t,s);
  await g.click('.town-plans > summary');
  await g.click(water+' > summary');
  assert.match(g.find(water+' .town-forecast').textContent,/Staff supper covers the gap/);
  await g.click(pay);
  assert.match(g.find('.town-bill').textContent,/Covered by supper/);
  assert.match(g.find(water+' .town-risk').textContent,/short by 1 tonight/);
  await g.advance(1440);
  assert.equal(g.state().colony.lastUpkeep.plate,1);
  assert.equal(g.state().colony.shortageStreak,0);
});

test('a competing project contribution cannot silently change a safe payment to a shortage',async t=>{
  const s=camp();
  s.colony.supplies=3;
  const g=await depot(t,s);
  const budget=g.find(pay).dataset.budget;
  assert.ok(budget);
  const action={type:'hub',verb:'pledge',target:'water/shared',playerId:'lee',budget};
  const prior=E.apply(s,action,now);
  assert.equal(E.night(prior).short,0);
  assert.equal(prior.colony.supplies,2);
  assert.throws(()=>E.apply(prior,action,now),/forecast changed/);
  assert.equal(prior.colony.supplies,2);
  assert.equal(prior.colony.town.work.water,1);
});
