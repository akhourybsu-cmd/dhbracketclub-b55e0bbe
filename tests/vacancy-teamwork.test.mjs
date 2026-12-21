import assert from 'node:assert/strict';
import test from 'node:test';
import { E } from './vacancy-spare.mjs';
import { launch, now } from './vacancy-host.mjs';

const L=globalThis.VacancyLoot;
const act=(s,type,playerId,props={})=>E.apply(s,{type,playerId,...props},s.syncedAt);
const jump=(s,minute)=>E.sync(s,s.syncedAt+(minute-s.minute)*60_000);
const job=id=>E.MISSIONS.find(m=>m.id===id);
const ferry=(s,id)=>act(s,'join',id,{missionId:'ferry'});
const settle=s=>jump(s,s.runs.ferry.endsAt);
const balances=s=>s.survivors.map(v=>v.salvage);
function crew(){
  let s=E.create({now,seed:53});
  for(const id of 'ab')s=act(s,'createSurvivor',id,{name:id==='a'?'Kit':'Sam',background:'dispatcher',strength:'Strength'});
  s.survivors[0].stats.Charisma=2;
  s.survivors[1].stats.Strength=4;
  return s;
}

test('partner reward settles once with distinct workers and roles, including on reload',()=>{
  const saved=ferry(ferry(crew(),'a'),'b');
  assert.deepEqual(balances(saved),[0,0]);
  const done=settle(JSON.parse(JSON.stringify(saved)));
  assert.deepEqual(balances(done),[3,3]);
  const report=done.reports.find(v=>v.missionId==='ferry');
  assert.equal(report.tokens.filter(v=>v.includes('Teamwork · +1 scrap')).length,2);
  assert.deepEqual(balances(jump(done,done.minute+20)),[3,3]);
  const capped=crew();
  capped.survivors[0].salvage=98;
  assert.deepEqual(balances(settle(ferry(ferry(capped,'a'),'b'))),[99,3]);
});

test('withdrawal preserves solo pay, camp help and other teams never qualify',()=>{
  const s=crew();
  s.survivors[0].stats.Charisma=4;
  const solo=ferry(s,'a');
  const withdrawn=act(ferry(solo,'b'),'leave','b',{missionId:'ferry'});
  assert.deepEqual(balances(settle(solo)),[2,0]);
  assert.deepEqual(balances(settle(withdrawn)),[2,0]);
  const {crew:rows}=ferry(solo,'b').runs.ferry;
  assert.equal(L.partners(job('ferry'),rows),true);
  for(const id of ['cistern','pump','spillway','rescue','pantry'])assert.equal(L.partnerJob(job(id)),false);
  assert.equal(L.partners(job('ferry'),[rows[0],{...rows[1],role:'talk'}]),false);
  assert.equal(L.partners(job('ferry'),[rows[0],{...rows[1],role:'unknown'}]),false);
  assert.equal(L.partners(job('ferry'),[rows[0],{...rows[1],playerId:'a'}]),false);
  assert.equal(L.partners(job('depot'),[{playerId:'a',role:'repair'}]),false);
});

test('only successful rolled outcomes earn teamwork pay',()=>{
  for(const outcome of ['Closed','Failure','Complete','Costly success','Clean success','Exceptional success']){
    const s=ferry(ferry(crew(),'a'),'b'),tokens=[];
    L.finish(s,s.runs.ferry,job('ferry'),{outcome},false,tokens);
    const each=Number(outcome.endsWith(' success'));
    assert.deepEqual(balances(s),[each,each],outcome);
  }
});

test('the board and clipboard offer a real seat and preview the benefit before commitment',async t=>{
  const s=ferry(crew(),'a');
  const g=await launch(t,{save:JSON.stringify(s),member:'b'});
  await g.click('[data-arrival=enter]');
  const offer=g.window.VacancyRecommendations.list(s,s.survivors[1]).find(v=>v.next.id==='ferry');
  assert.match(offer.why,/Carry the provisions.*Strength.*1 extra scrap/);
  await g.click('[data-action=nav][data-id=board]');
  const button='.partner-invite[data-id=ferry]';
  assert.match(g.find(button).textContent,/Kit.*Carry the provisions.*83% → 100%.*\+1 scrap/);
  const before=g.saved();
  await g.click(button);
  assert.match(g.find('.drawer').textContent,/\+3 scrap \(includes 1 for teamwork\)/);
  assert.equal(g.saved(),before);
  await g.click('[data-action=join]');
  assert.equal(JSON.parse(g.saved()).runs.ferry.crew.length,2);
  assert.equal(g.window.document.querySelector(button),null);
  await g.advance(s.runs.ferry.endsAt);
  assert.deepEqual(balances(JSON.parse(g.saved())),[3,3]);
});

test('closed or ineligible seats disappear and full packs never promise extra scrap',async t=>{
  const s=ferry(crew(),'a');
  const g=await launch(t,{save:JSON.stringify(s),member:'b'});
  const seat=(state,i=1)=>g.window.VacancyBriefing.openSeat(state,state.survivors[i],job('ferry'));
  assert.equal(seat(s,0),null);
  assert.equal(seat(jump(s,s.runs.ferry.departsAt)),null);
  assert.equal(seat(ferry(s,'b')),null);
  s.survivors[1].salvage=97;
  assert.equal(seat(s).bonus,false);
  s.survivors[1].energy=1;
  assert.equal(seat(s),null);
});
