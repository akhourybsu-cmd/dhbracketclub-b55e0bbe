import assert from 'node:assert/strict';
import test from 'node:test';
import { E } from './vacancy-spare.mjs';
import { launch, now } from './vacancy-host.mjs';

const W=globalThis.VacancyWorld;
const act=(s,action)=>E.apply(s,action,now);
const add=(s,playerId)=>act(s,{type:'createSurvivor',playerId,name:'Sam',background:'guide',strength:'Strength'});
const plan=(s,id='a')=>W.roadSign(s,id,E.availableSupplies(s));
const pay=(s,playerId='a',target=plan(s,playerId).target)=>act(s,{type:'hub',playerId,verb:'roadSign',target});
const advance=(s,minutes)=>act(s,{type:'advance',minutes});
function camp(ids='ab'){
  const s=[...ids].reduce(add,E.create({now,seed:366}));
  Object.assign(s.colony,{shelter:5,garden:2,filter:true,supplies:100});
  return s;
}
test('no established motel, no work on the sign. Shortages, repairs and relocation also take priority',()=>{
  for(const diff of [{shelter:4},{garden:1},{filter:false},{shortageStreak:1},{displaced:true}]){
    const s=camp();
    Object.assign(s.colony,diff);
    assert.throws(()=>pay(s),/garden|shortages|standing camp/);
    assert.equal(s.colony.supplies,100);
    assert.ok(!s.colony.roadSign);
  }
  const s=camp();
  s.colony.town.short.push('food');
  assert.throws(()=>pay(s),/shortages/);
  s.colony.town.short=[];
  W.damage(s,'depot');
  assert.throws(()=>pay(s),/Repair/);
});
test('the depot protects reservations and two full nights even with inactive players, dinner and a garden',()=>{
  let s=camp('abcdef');
  assert.equal(plan(s).reserve,12);
  s.colony.supplies=17;
  s.colony.pantryDay=1;
  const estimate=plan(s).target;
  s=act(s,{type:'join',missionId:'depot',playerId:'b',role:'repair'});
  assert.equal(E.availableSupplies(s),16);
  assert.throws(()=>pay(s,'b'),/assignment/);
  assert.throws(()=>pay(s,'a',estimate),/two nights/);
  s.colony.supplies+=2;
  assert.throws(()=>pay(s,'a',estimate),/changed/);
  s.colony.supplies--;
  const next=pay(s);
  assert.equal(E.availableSupplies(next),12);
  assert.equal(next.colony.supplies,13);
  assert.deepEqual(E.upkeep(next),E.upkeep(s));
});
test('midnight unlocks another payment. Namesakes, stale approvals, a successor and a move preserve the signed work',()=>{
  let s=camp();
  // Start before dawn so a successor can take the key the same colony day.
  s=advance(s,E.night(s).midnight-s.minute+1);
  const initial=s.colony.supplies;
  const estimate=plan(s).target;
  s=pay(s);
  assert.equal(s.colony.supplies,initial-5);
  assert.equal(s.reports[0].title,'The roadside sign');
  assert.deepEqual(s.reports[0].crewKeys,[1]);
  assert.throws(()=>pay(s),/already paid/);
  assert.throws(()=>pay(s,'b',estimate),/changed/);
  const guest=structuredClone(s);
  guest.colony.roadSign.daily=[];
  assert.deepEqual(plan(guest,'b'),plan(s,'b'));
  s=pay(s,'b');
  assert.equal(s.colony.supplies,initial-10);
  Object.assign(s.survivors[0],{condition:'Stranded',rescueBy:s.minute+1});
  s=advance(s,1);
  s=advance(s,s.survivors.find(p=>p.id==='a').successorAt-s.minute);
  s=add(s,'a');
  s=E.sync(JSON.parse(JSON.stringify(s)),now);
  assert.deepEqual(plan(s).payments.map(row=>row.keyNo),[1,2]);
  assert.throws(()=>pay(s),/already paid/);
  const midnight=E.night(s).midnight;
  s=advance(s,midnight-s.minute-1);
  assert.throws(()=>pay(s),/already paid/);
  s=advance(s,1);
  s=pay(s);
  assert.deepEqual(s.colony.roadSign.daily,['a']);
  W.relocate(s);
  assert.deepEqual(plan(s).payments.map(row=>row.keyNo),[1,2,3]);
});
test('the sign changes three times on the map. Final signatures survive reload and nobody can overpay',async t=>{
  let s=camp('abcdefg');
  const g=await launch(t,{save:JSON.stringify(s)});
  await g.click('[data-arrival=enter]');
  for(const id of 'abcdef'){
    s=pay(s,id);
    await g.refresh(JSON.stringify(s));
    const stage=Math.floor(plan(s).payments.length/2);
    if(stage)assert.ok(g.find('[data-scene="roadside-'+stage+'"]'));
  }
  assert.equal(s.colony.supplies,70);
  assert.equal(s.reports[0].outcome,'Lights on');
  assert.throws(()=>pay(s,'g'),/finished/);
  const other=await launch(t,{save:JSON.stringify(s),member:'g'});
  await other.click('[data-arrival=enter]');
  await other.click('[data-id=Courtyard]');
  assert.match(other.find('.drawer').textContent,/roadside sign is lit/);
  await other.click('.drawer [data-id=depot]');
  assert.equal(other.find('.road-sign ol').children.length,6);
  assert.equal(other.window.document.querySelector('[data-id=roadSign]'),null);
});
test('a reviewed cost opens a named receipt. No repeat spend from reloading the depot',async t=>{
  const g=await launch(t,{save:JSON.stringify(camp())});
  await g.click('[data-arrival=enter]');
  await g.click('[data-action=nav][data-id=town]');
  await g.click('[data-action=hub-place][data-id=depot]');
  await g.click('.road-sign>summary');
  await g.click('.road-sign details summary');
  assert.match(g.find('.road-sign details').textContent,/95 supplies/);
  assert.equal(g.state().colony.supplies,100);
  await g.click('[data-id=roadSign]');
  assert.equal(g.state().colony.supplies,95);
  assert.match(g.find('.drawer').textContent,/The roadside sign/);
  await g.click('.drawer-close');
  await g.refresh();
  assert.match(g.find('.road-sign').textContent,/Sam · Key 1 · You/);
  assert.match(g.find('.road-sign').textContent,/already paid/);
  assert.equal(g.window.document.querySelector('[data-id=roadSign]'),null);
});

test('a developing motel can see the remaining work and inspect the station before spending anything',async t=>{
  const s=camp();
  s.colony.filter=false;
  const g=await launch(t,{save:JSON.stringify(s)});
  await g.click('[data-arrival=enter]');
  await g.click('[data-action=nav][data-id=town]');
  await g.click('.town-places [data-id=depot]');
  await g.click('.road-sign>summary');
  assert.match(g.find('.road-sign summary').textContent,/2 of 3 ready/);
  assert.equal(g.window.document.querySelector('[data-id=roadSign]'),null);
  await g.click('.sign-checks [data-id=pump]');
  assert.match(g.find('.drawer').textContent,/flooded station/i);
  assert.deepEqual(g.state().runs,{});
  assert.equal(g.state().colony.supplies,100);
});

test('the last night shift counts once after opening and the finished register drops all payment prompts',async t=>{
  let s=camp('abcdef');
  for(const id of 'abcdef')s=pay(s,id);
  const town=s.colony.town;
  for(const v of W.facilities)town.levels[v.id]=5;
  town.levels.water=4;
  town.found.water=true;
  town.work.water=W.projectCost(s,'water');
  town.pending.water=E.nextRefill(s.minute,s);
  const g=await launch(t,{save:JSON.stringify(s)});
  await g.click('[data-arrival=enter]');
  await g.click('[data-action=nav][data-id=town]');
  await g.click('.town-places [data-id=depot]');
  const plans=()=>g.find('[data-project=building-list]');
  assert.match(plans().textContent,/31\/32/);
  assert.match(plans().textContent,/Water tanks · Opens/);
  assert.equal(plans().querySelector('[data-id=pledge]'),null);
  await g.advance(town.pending.water);
  assert.match(plans().textContent,/32\/32/);
  assert.doesNotMatch(plans().textContent,/payment costs|[Pp]ay 1|[Ff]unded upgrades/);
  assert.equal(plans().querySelectorAll('.town-finished').length,8);
  const repaired=g.state();
  W.damage(repaired,'depot');
  await g.refresh(JSON.stringify(repaired));
  assert.equal(g.window.document.querySelector('[data-id=roadSign]'),null);
  assert.equal(g.find('.road-sign ol').children.length,6);
  assert.ok(g.find('.road-sign [data-action=keepsake][data-id=lights]'));
  assert.ok(g.find('.depot-repair'));
});
