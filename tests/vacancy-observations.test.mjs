import assert from 'node:assert/strict';
import test from 'node:test';
import { E } from './vacancy-spare.mjs';

const now = Date.UTC(2026,2,7,14);
const minute = 60_000;
const { VacancyMarket: M, VacancyWorld: W, ColonyCalendar: calendar } = globalThis;
const act = (s, playerId, type, props={}, events, at=s.syncedAt) =>
  E.apply(s,{type,playerId,...props},at,events);

function inn() {
  let s = E.create({now,seed:43});
  calendar.attach(s,'America/New_York',now);
  for (const playerId of ['alice','bailey','charlie']) {
    s = act(s,playerId,'createSurvivor',{name:playerId,background:'guide',strength:'Intelligence'});
  }
  return s;
}

test('an offline catch-up outlives the report cap, uses actual civil midnights and keeps helpers separate',()=>{
  const job={missionId:'depot'};
  let s=act(inn(),'alice','join',job);
  s=act(s,'bailey','assist',job);
  const at=now+125*1440*minute;
  const events=[];
  const result=E.sync(structuredClone(s),at,events);
  assert.deepEqual(result,E.sync(s,at));
  const [dispatch,...nights]=events;
  assert.deepEqual(dispatch,{
    kind:'dispatch',minute:s.runs.depot.endsAt,supplies:6,mission_id:'depot',
    dispatch_id:'1',outcome:'Failure',tier:2,min_crew:1,max_crew:2,crew:1,assistants:1,
    paired_after:null,desk_minutes:0,return_failed:false,
  });
  assert.equal(nights.length,125);
  assert.equal(nights[1].minute-nights[0].minute,23*60);
  assert.deepEqual(nights[0].levels,[1,1,1]);
  assert.equal(nights[1].shortage,nights[1].due-nights[1].paid);
  assert.ok(nights.length>120 && result.reports.length<=120);
  assert.ok(nights.some(n=>n.base_cost===0 && n.paid===0));
  assert.doesNotMatch(JSON.stringify(events),/alice|bailey|charlie|seed|playerId/i);
  const later=[];
  E.sync(JSON.parse(JSON.stringify(result)),at,later);
  assert.deepEqual(later,[]);
});

test('recruitment minutes describe the actual field pair after a withdrawal',()=>{
  const job={missionId:'ferry'};
  let s=act(inn(),'alice','join',job);
  const events=[];
  s=act(s,'bailey','join',job,events,now+2*minute);
  s=act(s,'bailey','leave',job,events,now+3*minute);
  s=act(s,'charlie','join',job,events,now+5*minute);
  assert.deepEqual(events,[]);
  const finish = s.syncedAt+(s.runs.ferry.endsAt-s.minute)*minute;
  E.sync(s,finish-minute,events);
  assert.deepEqual(events,[]);
  const done=E.sync(s,finish,events);
  assert.equal(events.length,1);
  assert.equal(events[0].paired_after,5);
  assert.equal(events[0].crew,2);
  assert.equal(events[0].assistants,0);
  assert.equal(events[0].outcome,done.reports.find(r=>r.missionId==='ferry').outcome);
});

test('optional spending and expiring offers are separate from upkeep and reveal no item or player',()=>{
  let s=inn();
  Object.assign(s.colony,{shelter:5,garden:2,filter:true,supplies:100});
  const events=[];
  const sign={verb:'roadSign',target:W.roadSign(s,'alice',E.availableSupplies(s)).target};
  s=act(s,'alice','hub',sign,events);
  assert.throws(()=>act(s,'alice','hub',sign,events));
  assert.deepEqual(events,[{kind:'project',minute:s.minute,supplies:95,spent:5}]);
  s.colony.town.levels.trade=2;
  s.survivors[0].salvage=10;
  s=act(s,'alice','market',{op:'buy',target:'cart/'+M.day(s)},events);
  const tag=M.stamp(M.locker(s.survivors[0])[0]);
  s=act(s,'alice','market',{op:'offer',target:tag+'/2/bailey'},events);
  const [offer]=M.offers(s);
  E.sync(s,now+(offer.expires-s.minute+5)*minute,events);
  const expired=events.filter(e=>e.kind==='expired');
  assert.equal(expired.length,1);
  assert.equal(expired[0].minute,offer.expires);
  assert.deepEqual(Object.keys(expired[0]).sort(),['kind','minute','supplies']);
});
