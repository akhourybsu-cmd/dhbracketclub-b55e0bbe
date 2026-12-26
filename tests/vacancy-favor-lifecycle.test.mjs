import assert from 'node:assert/strict';
import test from 'node:test';
import { E } from './vacancy-spare.mjs';
import { launch, now } from './vacancy-host.mjs';

const { VacancyRaids:R, VacancyWorld:W }=globalThis;
const at=(s,minute)=>E.sync(JSON.parse(JSON.stringify(s)),s.syncedAt+(minute-s.minute)*60000);
const act=(s,playerId,action)=>E.apply(s,{...action,playerId},s.syncedAt);
const raid=(s,playerId,verb,target,fields)=>act(s,playerId,{type:'raid',verb,target,...fields});
const town=s=>s.colony.town;
const ship=s=>act(s,'c',{type:'hub',verb:'freight',target:W.freightPlan(s,E.availableSupplies(s)).target});
const spend={stat:'Strength',favor:'yes'};
function camp(seed=1){
  let s=E.create({now,seed});
  for(const id of 'abc'){
    s=act(s,id,{type:'createSurvivor',name:'Lin',background:'guide',strength:'Intelligence'});
  }
  return s;
}

test('shared freight favors stay reserved across overlapping events, edits and reloads',()=>{
  let s=camp();
  s.colony.supplies=100;
  for(let day=0;day<4;day++)s=at(ship(s),s.minute+1440);
  assert.equal(s.colony.freight.sent,20);
  assert.equal(town(s).favors,1);
  s=raid(s,'a','launch','regime-0');
  const trip=town(s).raid;
  s=raid(s,'a','pledge',trip.id,spend);
  s.colony.awareness=R.threshold;
  s=at(s,s.minute);
  const watch=town(s).defense;
  assert.equal(town(s).favors,0);
  assert.throws(()=>raid(s,'b','pledge',watch.id,spend),/No favor/);
  s=raid(s,'a','pledge',trip.id,{...spend,stat:'Charisma'});
  assert.equal(town(s).favors,0);
  s=ship(s);
  assert.equal(s.colony.freight.sent,25);
  assert.equal(town(s).favors,1);
  s=raid(s,'b','pledge',watch.id,spend);
  s=raid(s,'b','withdraw',watch.id);
  assert.equal(town(s).favors,1);
  assert.throws(()=>raid(s,'b','withdraw',watch.id),/joined/);
  s=raid(s,'b','pledge',watch.id,spend);
  s=at(s,trip.endsAt);
  assert.equal(s.reports.find(r=>r.eventId===trip.id).outcome,'Failure');
  assert.equal(town(s).favors,0);
  assert.equal(town(s).defense.id,watch.id);
  assert.throws(()=>raid(s,'a','withdraw',trip.id),/closed/);
  s=at(s,watch.endsAt);
  assert.equal(R.events(s).length,0);
  assert.equal(town(s).favors,0);
  assert.equal(s.reports.filter(r=>r.raidResult&&r.tokens.some(t=>t.includes('favor −1'))).length,2);
  assert.deepEqual(at(s,s.minute),s);
});

test('a ferry delivery and a raid at the same minute keep their separate cargo and favor receipts',()=>{
  let s=camp(1000);
  Object.assign(s.colony,{supplies:40,van:true,ferryFilled:true});
  s.colony.freight.sent=11;
  for(const id of 'ab')s=act(s,id,{type:'join',missionId:'ferry'});
  const end=s.runs.ferry.endsAt;
  s=raid(at(s,end-R.raidMinutes),'c','launch','regime-0');
  const trip=town(s).raid;
  assert.equal(trip.endsAt,end);
  assert.throws(()=>raid(at(s,end-1),'c','pledge',trip.id,spend),/No favor/);
  assert.throws(()=>E.apply(s,{type:'raid',verb:'pledge',playerId:'c',target:trip.id,...spend},
    s.syncedAt+R.raidMinutes*60000),/closed/);
  const returned=at(s,end);
  const freight=returned.reports.find(r=>r.missionId==='ferry').freight;
  assert.ok(freight.delivered);
  assert.equal(returned.colony.freight.sent,11+freight.amount);
  assert.equal(town(returned).favors,1);
  assert.equal(returned.reports.filter(r=>r.raidResult).length,1);
  assert.deepEqual(at(at(s,end-1),end),returned);
  assert.deepEqual(at(returned,end),returned);
});

for(const settles of [true,false])test('evacuation refunds only unresolved crews when the raid closes '+
  (settles?'exactly at':'after')+' midnight',()=>{
  let s=at(camp(),settles?1380:1430);
  Object.assign(s.colony,{supplies:1,shelter:1,shortageStreak:1});
  s.colony.freight.sent=25;
  town(s).favors=2;
  s=raid(s,'a','launch','regime-0');
  const trip=town(s).raid;
  s=raid(s,'a','pledge',trip.id,spend);
  s.colony.awareness=R.threshold;
  s=at(s,s.minute);
  const watch=town(s).defense;
  s=raid(s,'b','pledge',watch.id,spend);
  s=at(s,1440);
  const returned=settles?1:2;
  assert.ok(s.colony.displaced);
  assert.equal(town(s).favors,returned);
  assert.equal(R.events(s).length,0);
  const calledOff=s.reports.filter(r=>r.outcome==='Called off');
  assert.equal(calledOff.length,returned);
  const receipts=[trip,watch].map((event,i)=>{
    const r=s.reports.find(r=>r.eventId===event.id);
    assert.deepEqual(r.crew,['Lin']);
    assert.deepEqual(r.crewKeys,[s.survivors[i].keyNo]);
    if(settles&&!i)assert.equal(r.outcome,'Failure');
    else assert.ok(r.tokens.includes('1 shared favor returned'));
    return r;
  });
  s=act(s,'c',{type:'join',missionId:'resettle'});
  s=at(s,s.runs.resettle.endsAt);
  assert.equal(town(s).favors,returned);
  assert.equal(s.colony.freight.sent,25);
  assert.throws(()=>raid(s,'a','launch','regime-0'),/on alert/);
  assert.throws(()=>raid(s,'b','withdraw',watch.id),/closed/);
  // Force Journal rollover through normal nights. Each namesake keeps
  // their own latest settlement or cancellation, never the other's.
  s.colony.supplies=1000;
  s=at(s,s.minute+125*1440);
  assert.equal(s.reports.length,120);
  for(const [i,r] of receipts.entries())assert.equal(s.survivors[i].reportRead.saved.id,r.id);
});

test('identical raid finds remain signed by the right survivor after reload',async t=>{
  let s=raid(camp(),'a','launch','bandit-0');
  s=raid(s,'b','pledge',town(s).raid.id,{stat:'Intelligence'});
  s.lootSeed=5;
  s=at(s,town(s).raid.endsAt);
  const result=s.reports[0];
  assert.equal(result.outcome,'Raid won');
  assert.deepEqual(result.finds.map(f=>f.id),['map','map']);
  assert.deepEqual(result.finds.map(f=>f.keyNo),result.crewKeys);
  for(const [i,member] of ['a','b'].entries()){
    const g=await launch(t,{member,save:JSON.stringify(s)});
    await g.click('[data-arrival=enter]');
    await g.openReport();
    const labels=[...g.window.document.querySelectorAll('.report-receipt .find-effect')].map(el=>el.closest('li').textContent);
    assert.equal(labels.length,2);
    assert.ok(labels[i].includes('Lin · Key '+(i+1)+' · You · Found Route notes'));
    assert.ok(!labels[1-i].includes('You'));
  }
});
