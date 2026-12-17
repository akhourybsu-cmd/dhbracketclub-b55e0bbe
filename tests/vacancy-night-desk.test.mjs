import assert from 'node:assert/strict';
import test from 'node:test';
import { E } from './vacancy-spare.mjs';
import { launch, now } from './vacancy-host.mjs';

const { VacancyLine: line, VacancyWorld: world } = globalThis;
const send = (s,type,playerId,attrs) => E.apply(s,{type,playerId,...attrs},s.syncedAt);
const add = (s,name) => send(s,'createSurvivor',name,{name,background:'guide',strength:'Intelligence'});
const until = (s,minute) => E.sync(JSON.parse(JSON.stringify(s)),s.syncedAt+(minute-s.minute)*60000);
function trip(s,missionId,playerId='Jo',role='lead'){
  s=send(s,'join',playerId,{missionId,role});
  return until(s,s.runs[missionId].endsAt);
}

test('the first lost lead helps another key, then the return has its own practice and both routes share it',()=>{
  const first='line-lunchpail-0';
  let s=add(add(E.create({now,seed:1972}),'Jo'),'Kit');
  s=trip(s,first);
  assert.equal(s.reports[0].outcome,'Failure');
  assert.equal(s.survivors[0].health,3);
  assert.equal(s.survivors[0].xp,1);
  assert.equal(s.colony.awareness,1);
  assert.deepEqual(s.colony.line.channels[0].failedKeys,[s.survivors[0].keyNo]);
  s.rng=1972; // Same die, same stats. The shared clue changes the result.
  s=trip(s,first,'Kit');
  assert.equal(s.reports[0].outcome,'Costly success');
  assert.match(s.reports[0].why,/trail \+1/);
  assert.equal(s.colony.line.channels[0].failedKeys,undefined);
  for(const route of [1,2]){
    s.rng=1972;
    s=trip(s,'line-lunchpail-'+route);
    assert.equal(s.reports[0].outcome,'Failure');
    assert.equal(s.survivors[0].xp,2);
  }
  assert.match(s.reports[0].tokens.join(' '),/No XP/);
  s.rng=1550;
  s=trip(s,'line-lunchpail-2','Kit');
  assert.equal(s.colony.line.channels[0].cleared,1);
  assert.equal(s.colony.line.channels[0].failedKeys,undefined);
});

test('100 alternate route failures at six energy cannot fund refills, even after reload',()=>{
  let s=add(E.create({now,seed:1972}),'Jo');
  Object.assign(s.survivors[0],{energy:6,maxEnergy:6,level:9});
  s.colony.supplies=1000000; // Keep the experiment isolated from relocation.
  s.colony.line.channels[0].branch=true;
  let refills=0;
  for(let i=0;i<100;i++){
    if(s.survivors[0].energy<1){
      refills++;
      s=until(s,E.nextRefill(s.minute,s));
    }
    s.rng=1972;
    const id='line-lunchpail-'+(1+i%2);
    s=trip(s,id);
    assert.equal(s.reports.find(r=>r.missionId===id).outcome,'Failure');
    assert.equal(s.survivors[0].xp,1);
    assert.equal(s.survivors[0].level,9);
  }
  assert.ok(refills>=15);
  assert.equal(s.colony.line.channels[0].misses,3);
});

test('zero health earns no miss XP, while a refill restores health and ordinary promotion opportunities',()=>{
  let s=add(E.create({now,seed:1972}),'Jo');
  Object.assign(s.survivors[0],{health:0,xp:5});
  s=trip(s,'line-lunchpail-0');
  assert.equal(s.survivors[0].xp,5);
  assert.equal(s.survivors[0].energy,3);
  assert.match(s.reports[0].tokens.join(' '),/No XP/);
  s=until(s,E.nextRefill(s.minute,s));
  assert.equal(s.survivors[0].health,1);
  s.rng=1550;
  s=trip(s,'line-lunchpail-0');
  assert.equal(s.survivors[0].level,2);
  assert.equal(s.survivors[0].energy,s.survivors[0].maxEnergy);
});

test('a 100-call mixed run at growing energy capacity keeps progressing and requires periodic rest',()=>{
  let s=add(E.create({now,seed:1550}),'Jo'), stops=0, misses=0;
  s.colony.supplies=1000000;
  const who=()=>s.survivors[0];
  for(let n=0;n<100;n++){
    if(who().energy<1){
      stops++;
      s=until(s,E.nextRefill(s.minute,s));
    }
    const [best]=line.jobs(s.colony.line.channels[0].call).filter(m=>world.visible(s,m))
      .flatMap(m=>m.roles.map(role=>({id:m.id,role:role.id,score:who().stats[role.stat]})))
      .sort((a,b)=>b.score-a.score);
    s=trip(s,best.id,'Jo',best.role);
    if(s.reports.find(r=>r.missionId===best.id).outcome==='Failure')misses++;
    if(who().points)s=send(s,'upgrade','Jo',{stat:'Energy'});
  }
  assert.ok(who().maxEnergy>=6 && stops>=8 && misses>0 && s.colony.line.channels[0].cleared>0);
});

test('both keys hear a rescue once, the watch has a different cue',async t=>{
  const s=add(add(E.create({now,seed:1}),'Jo'),'Kit');
  const sounds=[];
  const {window}=await launch(t,{save:JSON.stringify(s),sounds});
  const [jo,kit]=s.survivors;
  const before=structuredClone(s);
  before.survivors[0].condition='Stranded';
  const after=structuredClone(s);
  after.reports=[{id:'r1',missionId:'rescue',outcome:'Rescued',crewKeys:[kit.keyNo],rescuedKey:jo.keyNo}];
  const settle=window.VacancyFeedback.settled;
  sounds.length=0;
  settle(null,before,after,jo.id);
  settle(null,before,after,kit.id);
  settle(null,after,after,kit.id);
  const watch=structuredClone(after);
  watch.reports.unshift({id:'r2',eventId:'w1',missionId:'defense',site:'defense',raidResult:{},outcome:'Held the gate'});
  settle(null,after,watch,jo.id);
  assert.deepEqual(sounds,['rescue','rescue','gate']);
});
