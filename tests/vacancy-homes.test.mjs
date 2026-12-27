import assert from 'node:assert/strict';
import test from 'node:test';
import { E } from './vacancy-spare.mjs';

const { VacancyHomes:H, ColonyCalendar:C } = globalThis;
const now = Date.UTC(2027,2,14,5,30);
const play = (s,a) => E.apply(s,a,s.syncedAt);
const advance = (s,minutes) => E.sync(s,s.syncedAt+minutes*60000);
const create = (s,playerId) => play(s,{type:'createSurvivor',playerId,name:playerId,background:'guide',strength:'Intelligence'});
const member = (s,id='a') => s.survivors.find(p=>p.id===id);
const quote = (s,op,arg,id) => H.quote(s,member(s,id),op,arg);
function cabin(s,op='build',arg=H.defaults,id) {
  const q = quote(s,op,arg,id);
  assert.equal(q.error,'');
  return play(s,q.action);
}
function motel() {
  const s = E.create({now,seed:724});
  C.attach(s,'America/New_York',now);
  return ['a','b','c'].reduce(create,s);
}
function fireplace() {
  const s = cabin(motel());
  member(s).salvage = 6;
  return cabin(s,'hearth');
}
const key = (s,id,op,n) => play(s,{type:'roomKey',playerId:id,key:String(n),op});
function successor(s,id) {
  Object.assign(member(s,id),{condition:'Lost',successorAt:s.minute});
  return create(s,id);
}

test('old saves get a stable plot per key including saved keys, without disturbing the simulation',()=>{
  const old = key(motel(),'b','leave',2);
  for(const p of old.survivors.concat(old.resting)) delete p.home;
  delete old.lampRow;
  const s = E.sync(old,old.syncedAt);
  assert.equal(s.lampRow,1);
  assert.deepEqual(H.row(s).map(p=>p.home.lot),[1,3]);
  assert.equal(s.resting[0].home.lot,2);
  assert.deepEqual(E.sync(s,s.syncedAt),s);
  const stripped = structuredClone(s);
  delete stripped.lampRow;
  for(const p of stripped.survivors.concat(stripped.resting)) delete p.home;
  assert.deepEqual(stripped,old);
  const next = key(create(s,'d'),'b','return',2);
  assert.deepEqual(H.row(next).map(p=>p.home.lot),[1,2,3,4]);
  assert.deepEqual(next.survivors.map(p=>p.id),['a','c','d','b']);
});

test('a zero-scrap build is a free, permanent home with real choices for all nine slots',()=>{
  const s = motel();
  assert.equal(Object.keys(H.catalog).length,9);
  const free = {};
  for (const [slot,choices] of Object.entries(H.catalog)) {
    assert.equal(new Set(choices.map(c=>c.id)).size,choices.length);
    assert.equal(choices[0].id,H.defaults[slot]);
    assert.equal(choices[0].cost,0);
    assert.equal(choices[1].cost,0);
    free[slot] = choices[1].id;
    for(const item of choices) {
      assert.ok(item.name);
      const q = quote(s,'build',{...H.defaults,[slot]:item.id});
      assert.equal(q.cost,item.cost);
      assert.equal(Boolean(q.error),item.cost>0);
    }
  }
  assert.equal(quote(s,'build',{...free,custom:'unsafe'}).action,null);
  assert.equal(quote(s,'build',{paint:'cedar'}).action,null);
  const build = quote(s,'build',free).action;
  const next = play(s,build);
  assert.deepEqual(member(next).home.design,free);
  assert.equal(member(next).home.built,true);
  assert.throws(()=>play(next,build),/already/);
  const check = structuredClone(next);
  member(check).home = member(s).home;
  assert.deepEqual(check,s);
});

test('paid finishes are a single atomic purchase, re-equipping is free, and a stale design cannot overwrite another tab',()=>{
  const s = cabin(motel());
  const design = {...H.defaults,table:'flowers',shelf:'tools',bed:'rose',paint:'plum'};
  const p = member(s);
  const short = quote(s,'save',design);
  assert.equal(short.action,null);
  assert.equal(short.cost,8);
  assert.match(short.error,/8 personal scrap/);
  p.salvage = 8;
  const other = quote(s,'save',{...H.defaults,door:'red'}).action;
  const buy = quote(s,'save',design).action;
  assert.throws(()=>play(s,{...buy,target:buy.target.replace('flowers','unsafe')}),/catalog/);
  assert.throws(()=>play(s,{...buy,target:buy.target.replace('/8/','/0/')}),/changed/);
  assert.throws(()=>play(s,{...buy,target:buy.target+'/bonus'}),/changed/);
  const underfunded = structuredClone(s);
  member(underfunded).salvage = 7;
  assert.throws(()=>play(underfunded,buy),/scrap/);
  const result = play(s,buy);
  assert.throws(()=>play(result,buy));
  assert.throws(()=>play(result,other),/changed/);
  assert.deepEqual(result.colony,s.colony);
  assert.deepEqual(member(result,'b'),member(s,'b'));
  assert.equal(member(result).salvage,0);
  assert.deepEqual(member(result).home.owned,['bed:rose','table:flowers','shelf:tools']);
  const back = cabin(result,'save');
  assert.equal(quote(back,'save',design).cost,0);
  assert.deepEqual(member(cabin(back,'save',design)).home.design,design);
});

test('stars persist through rest, succession and cabin edits, without rewards or duplicate visitors',()=>{
  let s = cabin(motel());
  assert.ok(quote(s,'star',1,'a').error);
  assert.ok(quote(s,'star',2,'a').error);
  assert.ok(quote(s,'star',987,'a').error);
  const edit = quote(s,'save',{...H.defaults,paint:'sage'}).action;
  const star = quote(s,'star',1,'b').action;
  const other = quote(s,'star',1,'c').action;
  s = play(play(s,star),other);
  assert.throws(()=>play(s,star),/already/);
  s = play(s,edit);
  const owner = member(s);
  assert.deepEqual(owner.home.stars,[2,3]);
  assert.equal(owner.home.starCount,2);
  assert.equal(owner.home.design.paint,'sage');
  assert.equal(owner.salvage,0);
  assert.equal(member(s,'b').salvage,0);
  const left = key(s,'a','leave',1);
  assert.equal(H.row(left).length,2);
  assert.match(quote(left,'star',1,'c').error,/Choose/);
  s = key(left,'a','return',1);
  assert.deepEqual(member(s).home,owner.home);
  const old = quote(s,'save',{...H.defaults,door:'ivory'}).action;
  s = successor(successor(s,'b'),'a');
  assert.notEqual(member(s).keyNo,1);
  assert.deepEqual(member(s).home,owner.home);
  assert.throws(()=>play(s,old),/changed/);
  assert.match(quote(s,'star',1,'b').error,/already/);
  assert.equal(member(create(s,'d'),'d').home.lot,6);
});

test('rest requires a fireplace, a full point of headroom, no assignment or pledge and a safe motel',()=>{
  const bare = cabin(motel());
  member(bare).salvage = 5;
  assert.match(quote(bare,'hearth').error,/6 personal scrap/);
  assert.match(quote(bare,'rest').error,/fireplace/);
  const s = fireplace();
  const p = member(s);
  assert.equal(p.salvage,0);
  assert.match(quote(s,'hearth').error,/already/);
  Object.assign(p,{maxEnergy:4.75,energy:4});
  assert.match(quote(s,'rest').error,/energy/);
  p.energy = 3.75;
  const rest = quote(s,'rest').action;
  for(const condition of ['Stranded','Lost']) {
    const away = structuredClone(s);
    member(away).condition = condition;
    assert.throws(()=>play(away,rest),/Return/);
  }
  const displaced = structuredClone(s);
  displaced.colony.displaced=true;
  assert.match(quote(displaced,'rest').error,/Resettle/);
  const queue = play(s,{type:'join',playerId:'a',missionId:'depot',role:'repair'});
  assert.throws(()=>play(queue,rest),/assignment/);
  const away = advance(queue,queue.runs.depot.departsAt-queue.minute);
  assert.match(quote(away,'rest').error,/assignment/);
  const recruited = play(s,{type:'join',playerId:'b',missionId:'depot',role:'repair'});
  const aid = play(recruited,{type:'assist',playerId:'a',missionId:'depot'});
  assert.match(quote(aid,'rest').error,/assignment/);
  const raid = play(s,{type:'raid',playerId:'a',verb:'launch',target:'bandit-0'});
  const pledge = play(raid,{type:'raid',verb:'pledge',playerId:'a',target:raid.colony.town.raid.id,stat:'Composure'});
  assert.match(quote(pledge,'rest').error,/assignment/);
});

test('a fire restores exactly one energy with no side effects, once per club date including a 23-hour day',()=>{
  const s = fireplace();
  const p = member(s);
  Object.assign(p,{maxEnergy:4.25,energy:2.25,tired:true,health:2});
  const rest = quote(s,'rest').action;
  const warm = play(s,rest);
  const me = member(warm);
  assert.deepEqual(me,{...p,energy:3.25,home:{...p.home,version:p.home.version+1,restDay:H.day(s)}});
  assert.throws(()=>play(warm,rest),/midnight/);
  const inherited = successor(structuredClone(warm),'a');
  assert.deepEqual(member(inherited).home,me.home);
  assert.match(quote(inherited,'rest').error,/midnight/);
  const midnight = C.next(s.minute,s,1440);
  assert.equal(midnight-s.minute,22*60+30);
  const tonight = advance(warm,midnight-s.minute-1);
  assert.match(quote(tonight,'rest').error,/midnight/);
  const tomorrow = advance(tonight,1);
  member(tomorrow).energy = 0;
  assert.equal(H.day(tomorrow),H.day(s)+1);
  assert.equal(member(cabin(tomorrow,'rest')).energy,1);
  const stale = advance(s,midnight-s.minute);
  member(stale).energy = 0;
  assert.throws(()=>play(stale,rest),/changed/);
});

test('a full register never reissues an occupied lot, including after room rotation and relocation',()=>{
  let s = fireplace();
  const owner = member(s);
  const design = {...H.defaults,paint:'plum',bed:'rose'};
  owner.salvage = 3;
  s = cabin(s,'save',design);
  const home = structuredClone(member(s).home);
  for(let i=4;i<=24;i++) s = create(s,'member'+i);
  assert.equal(H.row(s).length,24);
  assert.throws(()=>create(s,'waiting'),/24 rooms/);
  const old = quote(s,'save',H.defaults).action;
  s = create(key(s,'a','leave',1),'waiting');
  assert.equal(member(s,'waiting').home.lot,25);
  assert.throws(()=>play(s,old),/key/);
  s = key(key(s,'waiting','leave',25),'a','return',1);
  assert.deepEqual(member(s).home,home);
  assert.equal(new Set(H.row(s).map(p=>p.home.lot)).size,24);
  s.colony.displaced = true;
  s = play(s,{type:'join',playerId:'a',missionId:'resettle'});
  s = advance(s,s.runs.resettle.endsAt-s.minute);
  assert.equal(s.colony.displaced,false);
  assert.deepEqual(member(s).home,home);
});
