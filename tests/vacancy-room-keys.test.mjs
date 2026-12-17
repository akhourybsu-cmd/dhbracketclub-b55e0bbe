import assert from 'node:assert/strict';
import test from 'node:test';
import { E } from './vacancy-spare.mjs';
import { launch, now } from './vacancy-host.mjs';

const fresh = () => E.create({now,seed:333});
const act = (s,action) => E.apply(s,action,now);
const add = (s,id,name='Sam') => act(s,{type:'createSurvivor',playerId:id,name,background:'guide',strength:'Strength'});
const crew = n => Array.from({length:n},(_,i)=>'person'+i).reduce((s,id)=>add(s,id),fresh());
const key = (s,id,op,no) => act(s,{type:'roomKey',op,key:String(no),playerId:id});
const advance = (s,minutes) => act(s,{type:'advance',minutes});

test('a new life gets its own key, even with the same name, through two losses and report rollover',()=>{
  let s=crew(2);
  s.colony.supplies=1000;
  for(let i=0;i<2;i++){
    const p=s.survivors.find(row=>row.id==='person0');
    p.lastJob='spillway';
    p.condition='Stranded';p.rescueBy=s.minute+1;
    s=advance(s,1);
    const lost=s.survivors.find(row=>row.id==='person0');
    s=advance(s,lost.successorAt-s.minute);
    s=add(s,'person0');
  }
  for(let i=0;i<125;i++)s=advance(s,1440);
  s=E.sync(JSON.parse(JSON.stringify(s)),now);
  assert.equal(s.reports.some(r=>r.missionId==='succession'),false);
  assert.deepEqual(s.register.pages.map(r=>[r.keyNo,r.successor.keyNo,r.lastJob]),[[3,4,'spillway'],[1,3,'spillway']]);
  assert.equal(s.survivors[0].keyNo,2);
});

test('a rescue has two distinct named keys and no memorial',()=>{
  let s=crew(2);
  s.survivors[0].condition='Stranded';s.survivors[0].rescueBy=s.minute+1440;
  s=act(s,{type:'join',playerId:'person1',missionId:'rescue'});
  s=advance(s,100);
  assert.equal(s.register.pages[0].outcome,'Rescued');
  assert.equal(s.register.pages[0].keyNo,1);
  assert.equal(s.register.pages[0].rescuer.keyNo,2);
  assert.equal(s.survivors[0].condition,'Ready');
});

test('old saves keep evidence without linking namesakes or resetting the report or dice sequence',()=>{
  const s=crew(2);
  delete s.register;
  for(const p of s.survivors){delete p.keyNo;delete p.lastVisit;}
  s.reports.push({id:'r641',outcome:'Rescued',minute:431,story:'Two sets of footprints.'});
  const next=E.sync(s,now);
  assert.equal(next.rng,s.rng);
  assert.equal(next.seq,s.seq);
  assert.equal(next.register.pages[0].note,'Two sets of footprints.');
  assert.equal(next.register.pages[0].keyNo,undefined);
  assert.deepEqual(E.sync(next,now),next);
});

test('full rooms and parked survivors survive reload, keep the bill and prevent new-character rerolls',()=>{
  let s=crew(24);
  const me=s.survivors[0];
  me.goods.water=3;me.lastActive=1;
  const bill=E.upkeep(s);
  assert.throws(()=>add(s,'new'),/24 rooms/);
  assert.throws(()=>key(s,me.id,'leave',2),/key/);
  s=key(s,me.id,'leave',me.keyNo);
  assert.deepEqual(E.upkeep(s),bill);
  assert.throws(()=>add(s,me.id),/saved key/);
  s=add(s,'new');
  assert.throws(()=>key(s,me.id,'return',1),/24 rooms/);
  s=key(s,'new','leave',25);
  s=key(JSON.parse(JSON.stringify(s)),me.id,'return',1);
  assert.equal(s.survivors.length,24);
  assert.equal(s.survivors.at(-1).goods.water,3);
  assert.equal(s.survivors.at(-1).keyNo,1);
  assert.throws(()=>key(s,me.id,'return',1),/waiting/);
});

test('a lost key frees a room and an inactive key can wait after seven days without losing property',()=>{
  let s=crew(24);
  s.survivors[0].condition='Lost';s.survivors[0].successorAt=s.minute;
  s=add(s,'new');
  assert.throws(()=>add(s,'person0'),/24 rooms/);
  s.colony.supplies=100;
  s.survivors[1].salvage=7;
  s=E.sync(s,now+7*86400000);
  assert.ok(E.roomOffer(s,'person0').rotate);
  s=add(s,'person0');
  assert.equal(s.resting[0].id,'person1');
  assert.equal(s.resting[0].salvage,7);
  assert.equal(s.register.pages[0].successor.keyNo,26);
  s=key(s,'person1','return',2);
  assert.equal(s.survivors.at(-1).salvage,7);
  assert.equal(s.survivors.length,24);
});

test('work, staff, escrow, support and pending votes prevent release',()=>{
  const s=crew(2);
  const booked=act(s,{type:'join',playerId:'person0',missionId:'cistern'});
  assert.throws(()=>key(booked,'person0','leave',1),/assignment/);
  const p=s.survivors[0];
  p.staff={jobs:[{}]};
  assert.match(E.roomOffer(s,p.id).blocker,/staff/);
  delete p.staff;s.market.offers=[{to:p.id}];
  assert.match(E.roomOffer(s,p.id).blocker,/trade/);
  s.market.offers=[];p.support={};
  assert.match(E.roomOffer(s,p.id).blocker,/escort/);
  delete p.support;s.north.deadline=s.minute+100;p.north={eligible:true};
  assert.match(E.roomOffer(s,p.id).blocker,/vote/);
});

test('full register precedes creation and opens when a member turns in a key',async t=>{
  const s=crew(24);
  const {find,click,refresh,window}=await launch(t,{member:'new',save:JSON.stringify(s)});
  assert.match(find('.arrival-save').textContent,/24 rooms/);
  await click('[data-arrival=enter]');
  assert.equal(window.document.querySelector('#survivor-form'),null);
  assert.match(find('[data-panel=register]').textContent,/24 rooms/);
  await refresh(JSON.stringify(key(s,'person1','leave',2)));
  await click('.drawer-foot [data-action=create]');
  find('#survivor-form');
});

test('a lost profile is a memorial with succession instead of a full health meter',async t=>{
  let s=crew(2);
  s.survivors[0].condition='Stranded';s.survivors[0].rescueBy=s.minute+1;
  s=advance(s,1440);
  const {click,find,window}=await launch(t,{save:JSON.stringify(s)});
  await click('[data-arrival=enter]');
  await click('.lodge-id');
  assert.match(find('.key-memorial').textContent,/crossing/);
  assert.equal(window.document.querySelector('.crew-section-skills, .crew-vitals'),null);
  await click('[data-action=successor]');
  find('#survivor-form');
});

test('the last helper cannot check out and a returning member still has their unread result',()=>{
  let s=crew(2);
  s.survivors[1].condition='Stranded';
  s.survivors[1].rescueBy=s.minute+1;
  assert.throws(()=>key(s,'person0','leave',1),/must stay/);
  s=crew(2);
  s=act(s,{type:'join',playerId:'person0',missionId:'cistern'});
  s=advance(s,20);
  s.colony.supplies=1000;
  s=key(s,'person0','leave',1);
  s=E.sync(s,now+125*86400000);
  s=key(s,'person0','return',1);
  assert.equal(s.survivors.at(-1).reportRead.saved.missionId,'cistern');
});
