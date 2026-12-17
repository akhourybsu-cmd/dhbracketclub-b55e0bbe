import assert from 'node:assert/strict';
import test from 'node:test';
import {E} from './vacancy-spare.mjs';
import {launch,now} from './vacancy-host.mjs';

const apply=(s,action)=>E.apply(s,{playerId:'a',...action},s.syncedAt);
const add=(s,playerId)=>apply(s,{type:'createSurvivor',playerId,name:playerId==='a'?'Kit':'Lee',background:'guide',strength:'Intelligence'});
const camp=()=>add(E.create({now,seed:13}),'a');
const road=(s,op,target)=>apply(s,{type:'north',op,target});
const openVote=s=>road(road(road(s,'route','9'),'inspect','marigold'),'answer','listen');
const until=(s,minute)=>E.sync(s,s.syncedAt+(minute-s.minute)*60000);
async function play(t,s,member='a'){
  const g=await launch(t,{save:JSON.stringify(s),member});
  await g.click('[data-arrival=enter]');
  return {...g,plan:(data=s,id=member)=>g.window.VacancyGuidance.plan(data,data.survivors.find(p=>p.id===id))};
}

test('first shift, clock refresh and return guide the player to the right job or water counter',async t=>{
  const g=await play(t,camp());
  const before=g.saved();
  await g.click('.nav-item[data-id=board]');
  await g.click('.board-view .story-sign');
  assert.match(g.find('.story-first').textContent,/diner needs clean water/);
  assert.match(g.find('.story-other').textContent,/Inez/);
  await g.click('.drawer-foot [data-id=cistern]');
  assert.equal(g.saved(),before);
  await g.click('[data-action=join]');
  if(g.window.document.querySelector('.drawer-close'))await g.click('.drawer-close');
  await g.click('.nav-item[data-id=journal]');
  await g.click('.story-book');
  assert.match(g.find('.story-lead').textContent,/Work starts.*report is due.*front desk/);
  const shift=g.state().runs.cistern;
  await g.advance(shift.departsAt);
  assert.match(g.find('.story-cover').textContent,/On shift/);
  await g.advance(shift.endsAt);
  assert.match(g.find('.story-lead').textContent,/This water is yours/);
  await g.click('.drawer-foot [data-id=water]');
  assert.equal(g.state().survivors[0].goods.water,1);
  assert.equal(g.state().colony.town.stock.water,0);
});

test('a held crate and an uncast vote stay distinct, and a late arrival gets the right instructions',async t=>{
  let s=camp();
  s.survivors[0].goods.water=1;
  s=add(road(openVote(s),'pledge','water'),'b');
  const g=await play(t,s);
  assert.match(g.plan().now.why,/Marta.*separate vote/);
  assert.match(g.plan(s,'b').now.why,/before you arrived/);
  assert.equal(g.plan(s,'b').now.next.id,'north');
  const before=g.saved();
  await g.click('.shift-cue[data-action=road-page][data-id=relief]');
  assert.match(g.find('.sk-road').textContent,/crate is on hold/i);
  assert.equal(g.saved(),before);
  const sent=road(s,'deliver','water');
  assert.equal(g.plan(sent).now.next.id,'ballot');
  const busy=apply(sent,{type:'join',missionId:'pantry'});
  assert.equal(g.plan(busy).now.next.id,'pantry');
  assert.match(g.plan(busy).also.why,/Sign when you’re free/);
});

test('each decision leads to its own evidence, then optional work without repeating the vote',async t=>{
  const s=camp();
  s.colony.supplies=100;
  s.survivors[0].lastActive=1;
  const g=await play(t,s);
  const {outcome}=globalThis.VacancySpareData.homecoming;
  for(const [id,ending] of [['shelter','allied'],['trade','wary'],['close','hostile']]){
    const vote=road(openVote(s),'vote',id);
    assert.equal(g.window.VacancyGuidance.road(vote,vote.survivors[0]).waiting,true);
    assert.equal(g.plan(vote).now.next.id,'garden','waiting is not an urgent task');
    const result=until(vote,vote.north.deadline);
    const plan=g.plan(result);
    assert.ok(plan.now.why.includes(outcome[ending].action));
    assert.equal(plan.now.next.id,'north');
    const complete=road(result,'match',String(outcome[ending].right));
    const after=g.plan(complete);
    const epilogue=g.window.VacancyGuidance.road(complete,complete.survivors[0]);
    assert.equal(epilogue.done,true);
    assert.match(epilogue.why,/end of North Road/);
    assert.equal(after.now.next.id,'garden');
    assert.equal(E.canJoin(complete,'a',after.now.next.id),'');
  }
});

test('rescue guidance distinguishes the missing survivor, their teammate and a committed rescuer',async t=>{
  const s=add(openVote(camp()),'b');
  Object.assign(s.survivors[1],{condition:'Stranded',rescueBy:s.minute+1440});
  const g=await play(t,s);
  assert.match(g.plan().now.why,/bring Lee home/);
  assert.match(g.plan(s,'b').now.why,/can’t rescue yourself/);
  const signed=apply(s,{type:'join',missionId:'rescue'});
  assert.equal(g.plan(signed).now.next.id,'rescue');
  assert.equal(g.plan(signed).also.next.id,'ballot');
  assert.match(g.plan(signed,'b').now.why,/rescue crew is due/);
  s.survivors[1].rescueBy=s.minute+1;
  assert.equal(g.plan().now.next.id,'ballot');
  assert.match(g.window.VacancyGuidance.emergency(s,s.survivors[0]).why,/no longer make it/);
});

test('guidance follows actual services, reserves, assignment costs and shared crew availability',async t=>{
  const s=camp(), p=s.survivors[0];
  p.lastActive=1;
  const g=await play(t,s);
  p.goods.water=1;
  p.energy=0;
  s.colony.town.short=['water'];
  const offered=(id,data=s)=>g.window.VacancyRecommendations.list(data,data.survivors[0]).find(item=>item.next.id===id);
  assert.match(offered('water').why,/reopens services/);
  assert.match(offered('water').why,/can wait/);
  s.colony.town.short=[];
  assert.match(g.plan().now.why,/midnight/);
  p.goods.water=0;
  assert.equal(g.plan().now.next.action,'patch');
  p.energy=1;
  s.colony.line.channels[2].branch=true;
  assert.notEqual(g.plan().now.topic,'line');
  p.energy=2;
  assert.equal(g.plan().now.next.id,'2');
  s.colony.line.channels[2].branch=false;
  p.energy=4;
  s.colony.garden=2;
  assert.equal(g.plan().now.next.id,'depot');
  s.colony.battery=true;
  s.colony.batteryDryAt=s.minute+100;
  assert.ok(g.window.VacancyRecommendations.list(s,p).some(row=>row.title.includes('drying')));
  s.colony.batteryDryAt=s.minute;
  assert.equal(g.plan().now.next.id,'install');
  Object.assign(s.colony,{battery:false,van:true,trust:3});
  assert.equal(offered('pump'),undefined,'a solo player cannot staff the station');
  const pair=add(s,'b');
  assert.match(offered('pump',pair).why,/partner/);
  pair.colony.filter=true;
  assert.match(offered('spillway',pair).why,/partner/);
  Object.assign(pair.colony,{supplies:0,shelter:1,shortageStreak:1});
  assert.match(g.plan(pair).now.why,/last room/);
});
