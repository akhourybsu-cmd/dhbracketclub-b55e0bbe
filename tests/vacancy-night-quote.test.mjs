import test from 'node:test';
import assert from 'node:assert/strict';
import { E } from './vacancy-spare.mjs';
import { launch, now } from './vacancy-host.mjs';

const apply=(s,type,props={},playerId='a')=>E.apply(s,{type,playerId,...props},s.syncedAt);
const jump=(s,minute)=>E.sync(s,s.syncedAt+(minute-s.minute)*60_000);
const join=(s,missionId,id='a')=>apply(s,'join',{missionId},id);
const town=(s,verb,target)=>apply(s,'hub',{verb,target});
const pair=(s,id)=>join(join(s,id),id,'b');
function start(count=1){
  let s=E.create({now,seed:53});
  for(const id of [...'abcdef'].slice(0,count))
    s=apply(s,'createSurvivor',{name:id,background:'dispatcher',strength:'Strength'},id);
  return s;
}
function forecast(s,missionId,playerId='a'){
  const before=structuredClone(s);
  const quote=E.quoteNight(s,{missionId,playerId});
  assert.deepEqual(s,before);
  const queued=join(s,missionId,playerId);
  const reload=JSON.parse(JSON.stringify(queued));
  const actual=jump(reload,quote.midnight);
  const paid=actual.colony.lastUpkeep;
  assert.equal(quote.due,paid.due);
  assert.equal(quote.paid,paid.paid);
  assert.equal(quote.left,actual.colony.supplies);
  assert.equal(quote.shelter,actual.colony.shelter);
  return {quote,actual};
}
function lastMinutes(){
  let s=start(5);
  for(const id of 'abcd')s=join(s,'cistern',id);
  s=jump(s,s.runs.cistern.endsAt);
  for(let i=0;i<4;i++)s=town(s,'pledge','trade/shared');
  s=jump(s,720);
  for(let i=0;i<4;i++)s=town(s,'pledge','housing/shared');
  return jump(s,1438);
}

test('the fifth person leaving at 23:59 raises the bill before the cistern returns',async t=>{
  const s=lastMinutes();
  assert.equal(E.night(s).short,0);
  assert.equal(jump(s,1440).colony.shortageStreak,0);
  const {quote,actual}=forecast(s,'cistern','e');
  assert.deepEqual([quote.start,quote.end,quote.due,quote.short],[1439,1447,5,1]);
  assert.deepEqual(actual.colony.town.short,['parts']);
  assert.equal(jump(actual,1447).colony.supplies,2);
  const g=await launch(t,{save:JSON.stringify(s),member:'e'});
  const offer=g.window.VacancyMotelActions.list(s,s.survivors[4])[0];
  assert.equal(offer.next.action,'clock');
  await g.click('[data-arrival=enter]');
  await g.click('[data-action=nav][data-id=board]');
  await g.click('.mission-row[data-id=cistern]');
  assert.match(g.find('.drawer').textContent,/covered exactly without you.*short by 1 with you.*Another worker.*after midnight/);
  const late=forecast(jump(s,1439),'cistern','e').quote;
  assert.equal(late.start,1440);
  assert.equal(late.short,0);
});

test('shift quote resolves the exact midnight return, garden, storage minimum, and a matching service restoration',()=>{
  const bed=start();
  bed.colony.garden=1;
  bed.colony.supplies=1;
  const pace=globalThis.VacancyPace.plan(bed,{id:'garden'});
  const exact=jump(bed,1440-pace.window-pace.duration);
  assert.equal(forecast(exact,'garden').quote.short,0);
  assert.equal(forecast(jump(exact,exact.minute+1),'garden').quote.short,1);
  const s=start();
  s.colony.supplies=1;
  s.colony.town.levels.water=4;
  const pantry=forecast(s,'pantry');
  assert.equal(pantry.quote.due,E.night(s).due);
  assert.match(pantry.actual.reports.find(r=>r.missionId==='pantry').tokens.join(' '),/Bill unchanged/);
  s.colony.town.short=['food','water'];
  assert.equal(E.night(s).short,1);
  assert.equal(forecast(s,'service-water').quote.short,0);
  assert.equal(forecast(s,'service-food').quote.short,1);
});

test('the minimum bill can change before tonight when a funded project opens at noon',()=>{
  const s=start();
  s.colony.town.levels.water=3;
  s.colony.town.work.water=10;
  s.colony.town.pending.water=720;
  const before=structuredClone(s);
  assert.equal(E.night(s).due,1);
  assert.deepEqual(s,before);
  assert.equal(jump(s,1440).colony.lastUpkeep.due,1);
  s.colony.town.pending.water=1440;
  assert.equal(E.night(s).due,2);
});

test('an uncertain pickup is excluded, a confirmed rescue affects the roster without writing a page',()=>{
  let s=start(2);
  Object.assign(s.survivors[1],{condition:'Stranded',rescueBy:710});
  assert.equal(E.night(s).due,2);
  const before=structuredClone(s);
  assert.equal(E.quoteNight(s,{missionId:'rescue',playerId:'a'}).due,3);
  assert.deepEqual(s,before);
  s=join(s,'rescue');
  const pages=structuredClone(s.register.pages);
  assert.equal(E.night(s).due,3);
  assert.deepEqual(s.register.pages,pages);
  assert.equal(jump(s,1440).register.pages.length,pages.length+1);
  const ferry=E.night(pair(start(2),'ferry'));
  assert.equal(ferry.uncertain,true);
  assert.equal(ferry.projected,7);
});

test('midnight projection follows club wall time across both US daylight changes',()=>{
  for(const [time,hours] of [[Date.UTC(2026,2,8,5),23],[Date.UTC(2026,10,1,4),25]]){
    const s=start();
    s.syncedAt=time;
    globalThis.ColonyCalendar.attach(s,'America/New_York',time);
    const next=E.night(s).midnight;
    assert.equal(next-s.minute,hours*60);
    assert.equal(forecast(jump(s,next-9),'cistern').quote.end,next);
  }
});

test('well-stocked repeat ferry orders lock at signup and a county delivery earns a full order',()=>{
  let s=start(2);
  assert.deepEqual(E.ferryQuote(s,2),{light:false,min:3,clean:4,max:6});
  s=pair(s,'ferry');
  s=jump(s,s.runs.ferry.endsAt);
  assert.deepEqual(E.ferryQuote(s,2),{light:true,min:2,clean:2,max:3});
  const low=structuredClone(s);
  low.colony.supplies=5;
  assert.equal(E.ferryQuote(low,2).light,false);
  low.colony.supplies=10;
  low.colony.town.short=['water'];
  assert.equal(E.ferryQuote(low,2).light,false);
  const locked=pair(s,'ferry');
  locked.colony.supplies=1;
  assert.equal(E.ferryQuote(locked,2).light,true);
  const result=jump(locked,locked.runs.ferry.endsAt);
  assert.ok([3,4].includes(result.colony.supplies));
  delete locked.runs.ferry.lightLoad;
  const old=jump(locked,locked.runs.ferry.endsAt);
  assert.ok(old.colony.supplies>result.colony.supplies);
  s=jump(s,720);
  s=town(s,'listen','');
  const id=s.reports[0].missionId;
  s=pair(s,id);
  s.rng=1234;
  s=jump(s,s.runs[id].endsAt);
  assert.match(s.reports[0].tokens.join(' '),/Fresh orders/);
  assert.equal(E.ferryQuote(s,2).light,false);
});
