import test from 'node:test';
import assert from 'node:assert/strict';
import { E } from './vacancy-spare.mjs';

const A=globalThis.VacancyStaff;
const now=Date.UTC(2026,11,15,14);
const me=s=>s.survivors[0];
const book=s=>me(s).staff;
const workers=s=>book(s).people;
const command=(s,action)=>E.apply(s,action,s.syncedAt);
const act=(s,op,target,id='Alex')=>command(s,{type:'staff',playerId:id,op,target});
const send=(s,rows,id)=>act(s,'dispatch',JSON.stringify(rows),id);
const after=(s,minutes)=>E.sync(s,s.syncedAt+minutes*60000);
function add(s,id){
  return command(s,{type:'createSurvivor',playerId:id,name:id,background:'dispatcher',strength:'Strength'});
}
function motel(level=5){
  const s=add(E.create({seed:77,now}),'Alex');
  Object.assign(me(s),{level,salvage:9,goods:{...me(s).goods,food:12,water:12}});
  s.colony.town.levels.housing=3;
  s.colony.supplies=60;
  return s;
}
function fitted(n=1){
  let s=motel();
  for(let i=1;i<=n;i++){
    if(i>1)book(s).duties=[0,2,6][i-1];
    s=act(s,'key',String(i));
    s=act(s,'hire',A.applicants(s,me(s))[0].id);
  }
  return s;
}
const row=(s,i,post,pay='food',extras={})=>({id:workers(s)[i].id,post,pay,...extras});
const cancel=s=>act(s,'withdraw',book(s).jobs[0].token);

test('legacy survivor keeps their gear, human jobs and clock. Keys gate the staff register, once per member',()=>{
  let s=motel(1);
  delete s.staff;delete me(s).staff;delete s.spareKeys;
  s=command(s,{type:'join',playerId:'Alex',missionId:'cistern'});
  assert.equal(s.spareKeys,1);
  assert.equal(book(s),undefined);
  assert.deepEqual(A.state(me(s)).people,[]);
  assert.throws(()=>act(s,'key','1'),/Come home/);
  assert.equal(Object.keys(s.runs).length,1);
  s=command(s,{type:'leave',playerId:'Alex',missionId:'cistern'});
  assert.deepEqual(A.nextKey(s,me(s)).missing,['level']);
  assert.throws(()=>act(s,'key','1'),/requirements/);
  me(s).level=2;
  s.colony.town.short=['water'];
  assert.throws(()=>act(s,'key','1'),/water/);
  s.colony.town.short=[];
  const before=structuredClone(me(s).items);
  s=act(s,'key','1');
  assert.equal(me(s).salvage,9);
  assert.deepEqual(me(s).items,before);
  assert.deepEqual(A.nextKey(s,me(s)).missing,['level','duties']);
  me(s).level=3;book(s).duties=2;
  s.colony.town.levels.housing=1;
  assert.throws(()=>act(s,'key','2'),/requirements/);
  s.colony.town.levels.housing=2;
  assert.throws(()=>act(s,'key','1'),/price/);
  s=act(s,'key','2');
  assert.equal(me(s).salvage,6);
  assert.deepEqual(A.nextKey(s,me(s)).missing,['level','housing','duties']);
  s.colony.town.levels.housing=3;me(s).level=5;book(s).duties=6;me(s).salvage=5;
  assert.throws(()=>act(s,'key','3'),/requirements/);
  me(s).salvage=6;
  s=act(s,'key','3');
  assert.equal(me(s).salvage,0);
  assert.throws(()=>act(s,'key','4'),/three/);
  assert.equal(book(s).rooms,3);
});

test('three interviews rotate on the club date. A pinned interview and earned trades survive relocation and succession',()=>{
  let s=act(motel(),'key','1');
  const slate=A.applicants(s,me(s));
  assert.deepEqual(slate.map(w=>w.name),['Cora Venn','Rafi Cole','Juneau Moss']);
  s=after(act(s,'pin',slate[1].id),900);
  assert.deepEqual(A.applicants(s,me(s)).map(w=>w.name),['Rafi Cole','Alma Cruz','Kitani Rowe','Nico Park']);
  assert.throws(()=>act(s,'hire',slate[0].id),/applicant/);
  s=act(s,'hire',slate[1].id);
  const w=workers(s)[0];
  assert.throws(()=>act(s,'train',w.id+':Scout'),/six/);
  w.history=6;
  assert.throws(()=>act(s,'train',w.id+':Cook'),/six/);
  s=act(s,'train',w.id+':Scout');
  assert.equal(A.duration(s,me(s),workers(s)[0],'walk'),90);
  assert.throws(()=>act(s,'train',w.id+':Mechanic'),/six/);
  const away=send(s,[row(s,0,'walk')]);
  assert.throws(()=>act(away,'transfer',w.id),/rested/);
  away.colony.displaced=true;
  const done=after(away,90);
  assert.equal(book(done).safeWalks,1);
  assert.throws(()=>send(done,[row(done,0,'radio')]),/Resettle/);
  Object.assign(me(done),{condition:'Lost',successorAt:done.minute});
  const newLeader=add(done,'Alex');
  assert.deepEqual(book(newLeader),book(done));
  assert.equal(me(newLeader).level,1);
  assert.equal(me(newLeader).salvage,0);
  const moved=act(s,'transfer',w.id);
  assert.equal(book(moved).rooms,1);
  assert.equal(workers(moved).length,0);
  assert.equal(book(moved).alumni[0].name,'Rafi Cole');
  assert.equal(me(moved).salvage,me(s).salvage);
});

test('no partial charges on unavailable staff, duplicate rows, facility closures, overdraw, wrong target or an invalid order',()=>{
  const s=add(fitted(3),'Lee');
  const alex=me(s);
  const one=row(s,0,'supper'),two=row(s,1,'radio');
  assert.throws(()=>send(s,[one],'Lee'),/your people/);
  assert.throws(()=>send(s,[{...one,workerId:'Lee',ends:s.minute}]),/details/);
  assert.throws(()=>send(s,[{...one,tool:'cart'}]),/tools/);
  assert.throws(()=>send(s,[one,two,row(s,1,'walk')]),/different person/);
  assert.throws(()=>send(s,[one,row(s,1,'supper')]),/different duty/);
  assert.throws(()=>send(s,[row(s,0,'walk'),row(s,1,'safe')]),/one staff party/);
  assert.throws(()=>send(s,[{...one,pay:'salvage'}]),/food or water/);
  assert.throws(()=>send(s,[one,row(s,1,'__proto__')]),/open posting/);
  assert.throws(()=>act(s,'dispatch','{}'),/three duties/);
  assert.throws(()=>act(s,'dispatch','[}'),/Review/);
  s.colony.town.short=['parts'];
  assert.throws(()=>send(s,[one,two]),/Reopen/);
  s.colony.town.short=[];
  s.colony.town.levels.housing=1;
  assert.throws(()=>send(s,[one,two]),/fewer/);
  s.colony.town.levels.housing=3;
  alex.goods.food=1;
  assert.throws(()=>send(s,[one,two]),/food/);
  assert.equal(alex.goods.food,1);
  assert.equal(s.staff.kitchen,null);
  assert.equal(book(s).jobs.length,0);
  const reserved=send(s,[one]);
  assert.throws(()=>send(reserved,[one]),/different duty/);
  const recalled=cancel(reserved);
  assert.equal(recalled.staff.kitchen,null);
  assert.equal(me(recalled).goods.food,0);
  assert.throws(()=>send(recalled,[row(s,0,'walk','water')]),/rest/);
});

test('paid hotel duties follow elapsed time offline independently of the ferry, an absence cannot auto-repeat them',()=>{
  const s=fitted(3),crew=workers(s);
  const rows=[row(s,0,'supper'),row(s,1,'radio','water'),row(s,2,'walk')];
  const plan=A.plan(s,me(s),rows);
  assert.deepEqual(plan.orders.map(j=>j.ends-s.minute),[60,60,120]);
  assert.equal(me(s).goods.food,12);
  const booked=send(s,rows);
  assert.equal(E.availableEnergy(booked,'Alex'),4);
  assert.equal(me(booked).goods.food,10);
  assert.equal(me(booked).goods.water,11);
  const ferry=command(booked,{type:'join',playerId:'Alex',missionId:'ferry'});
  assert.deepEqual(ferry.runs.ferry.crew.map(r=>r.playerId),['Alex']);
  assert.equal(A.plate(after(ferry,59)),false);
  const start=after(ferry,60);
  assert.ok(book(start).radio);
  assert.equal(book(start).jobs.length,1);
  assert.equal(A.plate(start),true);
  assert.equal(me(start).energy,2);
  assert.equal(workers(start)[0].history,crew[0].history+1);
  const home=after(JSON.parse(JSON.stringify(start)),60);
  assert.ok(home.runs.ferry);
  assert.equal(book(home).jobs.length,0);
  assert.equal(book(home).ticket,true);
  const week=after(ferry,7*1440);
  const replay=after(home,7*1440-120);
  assert.deepEqual(book(week),book(replay));
  assert.equal(book(week).duties,9);
  assert.equal(A.plate(week),false);
  assert.equal(week.staff.kitchen,null);
  assert.deepEqual(after(week,0),week);
});

test('one kitchen for the whole motel. Even a plate arriving exactly at midnight covers only a real shortfall',()=>{
  let s=add(fitted(),'Lee');
  Object.assign(s.survivors[1],{level:2,goods:{food:1,water:1}});
  s=act(s,'key','1','Lee');
  s=act(s,'hire',A.applicants(s,s.survivors[1])[0].id,'Lee');
  const order=[row(s,0,'supper')];
  assert.throws(()=>send(after(s,841),order),/after midnight/);
  const booked=send(after(s,840),order);
  assert.throws(()=>send(booked,order,'Lee'),/kitchen/);
  const {due}=E.upkeep(booked);
  for(const short of [0,1,2]){
    booked.colony.supplies=due-short;
    const bill=E.night(booked);
    assert.equal(bill.kitchen,'cooking');
    assert.equal(bill.short,Math.max(0,short-1));
    const next=after(booked,60);
    assert.equal(bill.plate,next.colony.lastUpkeep.plate);
    assert.equal(next.colony.lastUpkeep.plate,Math.min(short,1));
    assert.equal(next.colony.supplies,0);
    assert.equal(next.colony.shortageStreak,Number(short>1));
    assert.equal(next.staff.kitchen,null);
  }
  const rested=after(booked,60);
  assert.equal(A.availableAt(rested,workers(rested)[0]),booked.minute+720);
  assert.throws(()=>send(rested,[row(rested,0,'walk')]),/rest/);
});

test('daily limit follows club midnight across both US daylight saving changes, never shortens the 12 hour gap',()=>{
  for(const [date,hours] of [['2026-03-08T05:00:00Z',23],['2026-11-01T04:00:00Z',25]]){
    const s=fitted();
    s.syncedAt=Date.parse(date);
    globalThis.ColonyCalendar.attach(s,'America/New_York',s.syncedAt);
    const started=send(s,[row(s,0,'supper')]);
    assert.equal(A.availableAt(started,workers(started)[0]),hours*60);
    const late=after(started,hours*60-1);
    assert.throws(()=>send(late,[row(s,0,'walk')]),/rest/);
    const tomorrow=after(late,1);
    assert.equal(book(send(tomorrow,[row(s,0,'walk')])).jobs.length,1);
  }
});

function road(draw=12,note=false){
  // Select the next host draw for each deterministic test case. No action
  // accepts a seed, chosen result, worker history, start time or finish time.
  const s=fitted(2);
  book(s).safeWalks=3;
  book(s).note=note;
  let seed=0;
  while(Math.floor(((Math.imul(seed,1664525)+1013904223)>>>0)/4294967296*12)!==draw-1)seed++;
  s.staffSeed=seed;
  return s;
}
const solo=s=>row(s,0,'solo','water',{name:workers(s)[0].name,note:book(s).note});
const pair=s=>row(s,0,'pair','food',{partner:workers(s)[1].id,extra:'water',note:book(s).note});

test('the marked road gives the same coat safely on two different club dates, even with one worker',()=>{
  let s=fitted();
  const first=row(s,0,'safe');
  assert.throws(()=>send(s,[solo(s)]),/two keys/);
  s=after(send(s,[first]),150);
  assert.equal(book(s).coat,false);
  assert.equal(book(s).lotDay,1);
  assert.equal(s.staffSeed,undefined);
  assert.throws(()=>send(s,[first]),/rest/);
  s=after(s,900);
  s=after(send(s,[first]),150);
  assert.equal(book(s).coat,true);
  assert.equal(s.staffSeed,undefined);
  assert.throws(()=>send(after(s,1440),[first]),/already/);
});

test('twelve field faces per post, with and without a route note. A note never cancels a loss',()=>{
  const faces=(kind,note)=>Array.from({length:12},(_,i)=>A.result(kind,note,i+1));
  for(const kind of ['safe','uncertain','pair','solo']){
    for(const note of [true,false]){
      const expected=A.risk(kind,note),rolls=faces(kind,note);
      assert.equal(Object.values(expected).reduce((n,k)=>n+k),12);
      for(const [k,n] of Object.entries(expected))assert.equal(rolls.filter(outcome=>outcome===k).length,n);
    }
  }
  assert.deepEqual(A.risk('solo'),{lost:1,injured:2,empty:0,success:9});
  assert.deepEqual(A.risk('solo',true),{lost:1,injured:1,empty:0,success:10});
  assert.deepEqual(A.risk('pair'),{lost:0,injured:2,empty:0,success:10});
  assert.deepEqual(A.risk('uncertain',true),{lost:0,injured:0,empty:1,success:11});
  assert.equal(A.risk('safe').success,12);
  assert.throws(()=>A.result('pair',false,13));
});

test('the leader must approve a named solo trip at home and the exact odds. Withdrawal before minute five restores both shifts',()=>{
  const s=road(1,true);
  assert.throws(()=>send(s,[{...solo(s),name:'Someone else'}]),/name/);
  assert.throws(()=>send(s,[{...solo(s),note:false}]),/odds/);
  assert.throws(()=>send(s,[{...pair(s),partner:workers(s)[0].id}]),/different person/);
  const away=command(s,{type:'join',playerId:'Alex',missionId:'ferry'});
  assert.throws(()=>send(away,[solo(away)]),/home/);
  assert.equal(book(send(away,[row(s,0,'supper')])).jobs.length,1);
  const posted=send(s,[pair(s)]);
  assert.equal(A.capacity(me(posted),'food'),19);
  assert.equal(A.capacity(me(posted),'water'),19);
  assert.equal(book(posted).note,false);
  assert.equal(me(posted).goods.food,11);
  assert.equal(me(posted).goods.water,11);
  assert.equal(A.next(posted),s.minute+5);
  const restored=cancel(after(posted,4));
  assert.equal(restored.staffSeed,s.staffSeed);
  assert.equal(restored.staffDraws,undefined);
  assert.deepEqual(me(restored).goods,me(s).goods);
  assert.equal(book(restored).note,true);
  assert.ok(workers(restored).every(w=>A.availableAt(restored,w)===restored.minute));
  assert.throws(()=>act(restored,'withdraw',pair(s).id+':'+s.minute),/matching/);
  const replacement=send(cancel(posted),[solo(s)]);
  assert.throws(()=>act(replacement,'withdraw',book(posted).jobs[0].token),/matching/);
  assert.equal(book(cancel(replacement)).jobs.length,0);
  const departed=after(posted,5);
  assert.throws(()=>cancel(departed),/left/);
  assert.equal(A.capacity(me(departed),'food'),20);
  assert.equal(Object.values(departed.staffDraws).length,1);
  const replay=after(JSON.parse(JSON.stringify(departed)),150);
  assert.deepEqual(replay,after(posted,155));
  assert.deepEqual(replay.staffDraws,{});
  assert.equal(workers(replay).length,2);
  assert.equal(workers(replay)[0].restUntil,replay.minute+1440);
  assert.equal(workers(replay)[1].restUntil,undefined);
  assert.equal(book(replay).coat,false);
});

test('solo loss reopens exactly one room at midnight and protects the name from reuse',()=>{
  const s=road(1,true);
  const lost=after(send(s,[solo(s)]),155);
  assert.equal(workers(lost).length,1);
  assert.equal(book(lost).memorial[0].name,'Cora Venn');
  assert.equal(book(lost).rooms,2);
  assert.equal(A.status(lost,me(lost)).free,0);
  const opened=after(lost,1440-lost.minute);
  assert.equal(A.status(opened,me(opened)).free,1);
  const next=after(opened,1440);
  assert.ok(!A.applicants(next,me(next)).some(w=>w.name==='Cora Venn'));
  const newHire=act(next,'hire',A.applicants(next,me(next))[0].id);
  assert.equal(book(newHire).memorial.length,1);
  assert.equal(workers(newHire).length,2);
  assert.equal(me(newHire).salvage,me(s).salvage);
});

test('injuries benefit from one course of care and never shorten the minimum gap. A note upgrades one injury to success',()=>{
  const s=road(3);
  const hurt=after(send(s,[solo(s)]),155);
  const due=workers(hurt)[0].restUntil;
  assert.equal(due,hurt.minute+1440);
  assert.throws(()=>send(hurt,[row(hurt,0,'recover')]),/rest/);
  const treated=after(send(hurt,[row(hurt,1,'recover')]),90);
  assert.equal(workers(treated)[0].restUntil,due-360);
  assert.equal(workers(treated)[0].treated,true);
  const tomorrow=after(treated,1440-treated.minute);
  assert.throws(()=>send(tomorrow,[row(tomorrow,1,'recover')]),/nursing/);
  assert.throws(()=>send(tomorrow,[row(tomorrow,0,'walk')]),/rest/);
  const noted=road(3,true);
  const success=after(send(noted,[solo(noted)]),155);
  assert.equal(book(success).coat,true);
  assert.equal(book(success).note,false);
  assert.equal(workers(success)[0].restUntil,undefined);
});

test('one rain case per chapter without injury. A route pencil improves one empty face and refunds on red withdrawal',()=>{
  const s=road(2);
  const parcel=row(s,0,'parcel','food',{note:false});
  const empty=after(send(s,[parcel]),120);
  assert.equal(book(empty).parcel,true);
  assert.equal(book(empty).greenhouse,false);
  assert.equal(workers(empty)[0].restUntil,undefined);
  assert.throws(()=>send(after(empty,1440),[parcel]),/already written/);
  me(s).market={locker:[{id:'pencil',charges:2}]};
  const pencil=after(send(s,[{...parcel,note:true}]),120);
  assert.equal(book(pencil).greenhouse,true);
  assert.equal(me(pencil).market.locker[0].charges,1);
  const pending=send(s,[{...solo(s),note:true}]);
  assert.equal(me(pending).market.locker[0].charges,1);
  assert.equal(me(cancel(pending)).market.locker[0].charges,2);
});

test('a cart charge saves time on just one of two orders, and a mechanic restores one charge',()=>{
  const s=fitted(3);
  me(s).market={locker:[{id:'cart',charges:1}]};
  const rows=[row(s,0,'walk'),row(s,1,'hold'),row(s,2,'repair')];
  const quote=A.plan(s,me(s),rows);
  assert.deepEqual(quote.orders.map(j=>j.ends-s.minute),[100,90,90]);
  assert.equal(me(s).market.locker[0].charges,1);
  const current=send(s,rows);
  assert.equal(me(current).market.locker[0].charges,0);
  const returned=after(current,120);
  assert.equal(me(returned).market.locker[0].charges,1);
  assert.equal(book(returned).hold,true);
  assert.equal(book(returned).ticket,true);
  assert.equal(book(returned).note,true);
});

test('a new survivor earns three keys, a second trade and a patch from ordinary paid camp shifts alone',()=>{
  let s=add(E.create({seed:333,now}),'Alex');
  const work=missionId=>{
    s=command(s,{type:'join',playerId:'Alex',missionId});
    while(s.runs[missionId])s=after(s,E.nextEvent(s)-s.minute);
  };
  const hire=number=>{
    s=act(s,'key',String(number));
    s=act(s,'hire',A.applicants(s,me(s))[0].id);
  };
  const fund=cost=>{
    for(let i=0;i<cost;i++){
      s=command(s,{type:'hub',playerId:'Alex',verb:'pledge',target:'housing/personal'});
    }
  };
  // Clock each half-day off the actual club refill, with one human practice
  // credit available per refill. No fixture ranks, supplies or buildings.
  for(let day=1;day<=13;day++){
    work('cistern');
    if(day===1)s=command(s,{type:'hub',playerId:'Alex',verb:'give',target:'water'});
    s=after(s,E.nextRefill(s.minute,s)-s.minute);
    work('meal');
    if(day===3){hire(1);fund(4);}
    if(day===6)hire(2);
    if(day===9)fund(7);
    if(day===12)hire(3);
    if(day===10)s=act(s,'train',workers(s)[0].id+':Nurse');
    if(day>=3)s=send(s,[row(s,0,'supper')]);
    s=after(s,E.nextRefill(s.minute,s)-s.minute);
  }
  assert.equal(book(s).rooms,3);
  assert.equal(workers(s).length,3);
  assert.equal(workers(s)[0].history,11);
  assert.equal(workers(s)[0].second,'Nurse');
  assert.ok(book(s).reports.some(r=>r.text.includes('service patch')));
  assert.equal(book(s).duties,11);
  assert.equal(s.colony.town.levels.housing,3);
  assert.ok(me(s).level>=5);
  assert.ok(me(s).salvage>=0);
});
