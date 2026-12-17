import assert from 'node:assert/strict';
import test from 'node:test';
import { E } from './vacancy-spare.mjs';
import { launch, now } from './vacancy-host.mjs';

const W=globalThis.VacancyWorld;
const act=(s,type,opts={})=>E.apply(s,{type,playerId:'a',...opts},s.syncedAt);
const add=(s,playerId='a')=>act(s,'createSurvivor',{playerId,name:playerId,background:'guide',strength:'Intelligence'});
const camp=()=>add(E.create({now,seed:53}));
const until=(s,minute)=>E.sync(s,s.syncedAt+(minute-s.minute)*60000);
const has=(actions,id)=>actions.some(row=>row.next.id===id);
async function suggestions(t){
  const g=await launch(t,{save:JSON.stringify(camp())});
  return (s,who='a')=>{
    const before=structuredClone(s);
    const rows=g.window.VacancyMotelActions.list(s,s.survivors.find(p=>p.id===who));
    assert.deepEqual(s,before);
    for(const row of rows){
      assert.equal(row.group,'motel');
      assert.ok(['mission','hub-place','ledger'].includes(row.next.action));
      if(row.next.action==='mission')assert.equal(E.canJoin(s,who,row.next.id),'',row.title);
      if(row.next.action==='hub-place')assert.ok(W.place(row.next.id));
    }
    return rows;
  };
}

test('office advice follows check-in, sign-up, the first haul and an actual donation',async t=>{
  const list=await suggestions(t);
  let s=camp();
  assert.equal(list(s,'outsider').length,0);
  assert.equal(list(s).length,1);
  assert.equal(list(s)[0].next.id,'cistern');
  s=act(s,'join',{missionId:'cistern'});
  assert.equal(list(s).length,0);
  s=until(s,s.runs.cistern.endsAt);
  assert.ok(has(list(s),'garden'));
  assert.ok(has(list(s),'water'));
  Object.assign(s.colony,{shelter:1,supplies:1,shortageStreak:1});
  assert.equal(E.night(s).short,1);
  const [first]=list(s);
  assert.equal(first.priority,95);
  assert.equal(first.next.id,'water');
  assert.match(first.why,/1 supply/);
  s=act(s,'hub',{verb:'give',target:'water'});
  assert.equal(E.night(s).short,0);
  assert.ok(!has(list(s),'water'));
  assert.ok(has(list(s),'clinic'));
});

test('the bill respects a frozen shift, the pantry minimum, the last minute and the exchange cap',async t=>{
  const list=await suggestions(t);
  let s=add(camp(),'b');
  s.colony.supplies=0;
  s.minute=1431;
  s=act(s,'join',{playerId:'b',missionId:'cistern'});
  assert.equal(s.runs.cistern.endsAt,1440);
  s=until(s,1432);
  assert.equal(list(s)[0].next.id,'pantry');
  assert.equal(list(s,'b')[0].next.action,'ledger');
  s=camp();
  s.colony.supplies=0;
  s.minute=1431;
  assert.equal(list(s)[0].next.id,'cistern');
  const done=until(act(s,'join',{missionId:'cistern'}),1440);
  assert.equal(done.colony.shortageStreak,0);
  s.minute++;
  assert.equal(list(s)[0].next.id,'pantry');
  s.colony.town.levels.food=4;
  assert.equal(E.night(s).due,1);
  assert.equal(list(s)[0].next.action,'ledger');
  s.survivors[0].salvage=10;
  assert.equal(list(s)[0].next.id,'trade');
  s=act(s,'hub',{verb:'trade'});
  s.colony.supplies=0;
  assert.equal(list(s)[0].next.action,'ledger');
});

test('a missed delivery is separate from a locked depot or tonight’s bill',async t=>{
  const list=await suggestions(t);
  const s=camp(),p=s.survivors[0],town=s.colony.town;
  p.goods.parts=1;
  town.short=['parts'];
  assert.equal(list(s)[0].next.id,'armory');
  W.damage(s,'depot');
  assert.ok(has(list(s),'service-parts'));
  assert.ok(!has(list(s),'armory'));
  assert.ok(has(list(s),'depot'));
  p.energy=0;
  s.colony.supplies=1;
  assert.ok(!has(list(s),'depot'));
  p.salvage=1;
  assert.ok(has(list(s),'depot'));
  p.goods.water=1;
  town.short=['water'];
  assert.ok(list(s).some(r=>r.next.id==='water'&&r.priority===77));
  town.levels.water=4;
  s.colony.supplies=0;
  assert.match(list(s)[0].why,/Reopen storage/);
  town.short=[];
  town.stock.water=1;
  assert.ok(!has(list(s),'water'));
});

test('the board keeps battery timing, expedition costs and partners tied to the real crew',async t=>{
  const list=await suggestions(t);
  let s=camp();
  s.survivors[0].lastActive=1;
  Object.assign(s.colony,{garden:2,battery:true,batteryDryAt:s.minute+1});
  assert.ok(!has(list(s),'install'));
  s=until(s,s.minute+1);
  assert.ok(has(list(s),'install'));
  s=act(s,'join',{missionId:'install'});
  s=until(s,s.runs.install.endsAt);
  assert.ok(has(list(s),'ferry'));
  s.colony.trust=3;
  s.survivors[0].energy=4;
  assert.ok(!has(list(s),'pump'));
  s=add(s,'b');
  assert.ok(has(list(s),'pump'));
  s.colony.supplies=2;
  assert.equal(E.night(s).left,0);
  assert.ok(!has(list(s),'pump'));
  s.colony.supplies=9;
  s.colony.filter=true;
  assert.ok(has(list(s),'spillway'));
  s.colony.awareness=globalThis.VacancyRaids.threshold-1;
  assert.ok(!has(list(s),'spillway'));
});

test('construction recommends missing components, excludes pending projects and never spends the nightly reserve',async t=>{
  const list=await suggestions(t);
  const s=camp(),town=s.colony.town;
  s.survivors[0].lastActive=1;
  s.colony.supplies=2;
  assert.ok(!has(list(s),'trade'));
  s.survivors[0].salvage=1;
  assert.ok(has(list(s),'trade'));
  town.levels.housing=4;
  town.work.housing=W.projectCost(s,'housing')-1;
  assert.ok(has(list(s),'fetch-housing'));
  town.found.housing=true;
  assert.ok(list(s).some(row=>row.next.id==='depot'&&row.title.includes('Housing')));
  const paid=act(s,'hub',{verb:'pledge',target:'housing/personal'});
  assert.ok(paid.colony.town.pending.housing);
  assert.ok(!has(list(paid),'depot'));
  paid.colony.displaced=true;
  assert.equal(list(paid).length,0);
});

test('a critical roof can be saved right up to the last possible departure',async t=>{
  const list=await suggestions(t),s=camp();
  s.survivors[0].waterDay=1;
  Object.assign(s.colony,{supplies:0,shelter:1,shortageStreak:1,pantryDay:1});
  const m=E.MISSIONS.find(job=>job.id==='clinic');
  const pace=globalThis.VacancyPace.plan(s,m);
  s.minute=1440-pace.duration-pace.window;
  assert.equal(list(s)[0].next.id,'clinic');
  const saved=until(act(s,'join',{missionId:'clinic'}),1440);
  assert.equal(saved.colony.shelter,1);
  assert.equal(saved.colony.displaced,false);
  s.minute++;
  assert.equal(list(s)[0].next.action,'ledger');
  assert.ok(!has(list(s),'clinic'));
});

test('storage advice stops at the actual discount threshold and avoids competing with staff supper',async t=>{
  const list=await suggestions(t),s=camp();
  s.survivors[0].lastActive=1;
  const {levels}=s.colony.town;
  Object.assign(levels,{trade:2,water:3});
  const storage=()=>list(s).find(r=>r.next.action==='hub-place'&&r.next.id==='depot');
  assert.match(storage().title,/food stores/);
  const before=E.night(s);
  levels.food++;
  assert.equal(E.night(s).due,before.due-1);
  assert.equal(storage(),undefined);
  s.colony.supplies=0;
  s.survivors[0].goods.food=1;
  s.staff.kitchen={ready:true,expires:1440};
  assert.equal(E.night(s).plate,1);
  assert.ok(!has(list(s),'food'));
});
