import assert from 'node:assert/strict';
import test from 'node:test';
import { E } from './vacancy-spare.mjs';

const { VacancyRaids:R, VacancyWorld:W }=globalThis;
const now=Date.UTC(2026,11,12,14);
const raid=(s,playerId,verb,target,fields={})=>E.apply(s,{type:'raid',playerId,verb,target,...fields},s.syncedAt);
const active=s=>s.colony.town.raid;
const finish=s=>E.sync(JSON.parse(JSON.stringify(s)),s.syncedAt+(active(s).endsAt-s.minute)*60000);
const receipt=s=>s.reports.find(r=>r.raidResult&&r.missionId==='raid');

function ready(){
  let s=E.create({now,seed:23});
  for(const playerId of ['a','b','c']){
    s=E.apply(s,{type:'createSurvivor',playerId,name:'River',background:'guide',strength:'Strength'},now);
  }
  s.colony.supplies=100;
  for(const p of s.survivors){
    p.stats.Intelligence=4;
    p.stats.Dexterity=4;
    p.stats.Strength=4;
    p.raidWins=[s.minute-250,s.minute-150];
  }
  return s;
}

function pair(s,id='bandit-0'){
  const started=raid(s,'a','launch',id);
  return raid(started,'b','pledge',active(started).id,{stat:active(started).stat});
}

function preview(s,id,site,fields){
  const p=s.survivors.find(v=>v.id===id);
  const plan=R.contribution(s,site.mode?site:{...site,crew:[]},p,fields||{stat:R.best(p,site)});
  return R.booking(s,site,p,plan);
}

test('releasing a depot reservation never silently changes a full launch into a shared load',()=>{
  const s=ready(),base=R.bases[0];
  s.colony.supplies=57;
  const held=E.apply(s,{type:'join',playerId:'c',missionId:'depot'},now);
  const booking=preview(held,'a',base);
  assert.equal(R.haul(held,base,'a').eligible,false);
  const free=E.apply(held,{type:'leave',playerId:'c',missionId:'depot'},now);
  assert.equal(R.haul(free,base,'a').eligible,true);
  assert.throws(()=>raid(free,'a','launch',base.id,{booking}),/plan changed/);
  assert.equal(free.colony.supplies,57);
  assert.equal(active(free),undefined);
  const updated=raid(free,'a','launch',base.id,{booking:preview(free,'a',base)});
  assert.equal(active(updated).haulLimit,2);
  assert.equal(updated.colony.supplies,56);
});

test('a changed split requires review even when the odds and crew points stay identical',()=>{
  const s=ready();
  const launched=raid(s,'a','launch','regime-0');
  const invited=raid(launched,'c','pledge',active(launched).id,{stat:'Strength'});
  invited.colony.town.favors=1;
  const fields={stat:'Strength',favor:'yes'},id=active(invited).id;
  const booking=preview(invited,'b',active(invited),fields);
  // Compare equally skilled crews with different recent win histories.
  const changed=structuredClone(invited);
  changed.survivors[2].raidWins=[];
  assert.equal(R.haul(invited,active(invited),'b').crates,6);
  assert.equal(R.haul(changed,active(changed),'b').crates,0);
  const next=preview(changed,'b',active(changed),fields);
  assert.throws(()=>raid(invited,'b','pledge',id,{...fields,booking:next}),/plan changed/);
  assert.throws(()=>raid(changed,'b','pledge',id,{...fields,booking}),/plan changed/);
  assert.equal(changed.colony.town.favors,1);
  const joined=raid(changed,'b','pledge',id,{...fields,booking:next});
  assert.equal(joined.colony.town.favors,0);
  assert.equal(finish(joined).colony.supplies,108);
});

test('unrelated updates keep the quote valid while a successor or an offline launch needs a new look',()=>{
  const s=ready(),base=R.bases[0],booking=preview(s,'a',base);
  const start=state=>raid(state,'a','launch',base.id,{booking});
  s.colony.supplies++;
  assert.ok(active(start(E.sync(s,now+59*60000))));
  assert.throws(()=>start(E.sync(s,now+60*60000)),/expired/);
  s.survivors[0].keyNo=4;
  assert.throws(()=>start(s),/plan changed/);
});

test('the roll only shares a load after two recent crew wins for every attending survivor',()=>{
  const s=ready();
  const boundary=s.minute+R.raidMinutes-5*1440;
  for(const [wins,expected] of [
    [undefined,0],[[s.minute],0],[[boundary,s.minute],0],[[boundary+1,s.minute],2]
  ]){
    s.survivors[1].raidWins=wins;
    const trip=pair(s);
    assert.equal(R.haul(trip,active(trip)).crates,expected);
    const result=finish(trip);
    assert.equal(result.colony.supplies,99+4-expected);
    assert.equal(result.colony.freight.sent,expected);
    assert.equal(result.survivors[1].raidWins.at(-1),active(trip).endsAt);
    assert.equal(result.survivors[1].raidWins.length,wins?2:1);
    assert.deepEqual(result.survivors[2].raidWins,s.survivors[2].raidWins);
  }
});

test('all three sites conserve cargo, preserve loot and issue at most one delivery receipt',()=>{
  for(const [id,loot,home] of [['bandit-0',4,2],['bandit-2',6,2],['regime-0',9,3]]){
    const s=ready();
    s.colony.freight.sent=11;
    s.colony.town.favors=1;
    let trip=pair(s,id);
    const event=active(trip);
    trip=raid(trip,'a','pledge',event.id,{stat:event.stat,favor:'yes'});
    assert.equal(R.forecast(active(trip)).odds,1);
    const legacy=structuredClone(trip);
    delete active(legacy).haulLimit;
    const previous=finish(legacy),after=finish(trip);
    assert.equal(previous.colony.supplies,99+loot);
    assert.equal(receipt(previous).freight,undefined);
    assert.equal(after.colony.supplies,99+home);
    const f=receipt(after).freight;
    assert.deepEqual([f.supplies,f.amount,f.delivered],[home,loot-home,true]);
    assert.equal(after.colony.freight.sent,11+loot-home);
    assert.equal(after.colony.town.favors,1);
    // Freight adds receipt lines. Each item must still point to the same text and owner.
    const lootLines=r=>(r.finds||[]).map(({id,keyNo,playerId,tokenIndex})=>
      [id,keyNo,playerId,r.tokens[tokenIndex]]);
    assert.deepEqual(lootLines(receipt(after)),lootLines(receipt(previous)));
    assert.deepEqual(receipt(after).raidResult,receipt(previous).raidResult);
    assert.deepEqual(after.survivors,previous.survivors);
    assert.deepEqual(E.sync(structuredClone(after),after.syncedAt),after);
  }
});

test('the two-reserve threshold counts the opening cost, pledges and the condition of the motel',()=>{
  const s=ready();
  const threshold=2*W.freightPlan(s,E.availableSupplies(s)).reserve;
  s.colony.supplies=threshold+1;
  const full=pair(s);
  assert.equal(finish(full).colony.freight.sent,2);
  // A stale full-load promise is never downgraded, even after fresh donations.
  s.colony.supplies--;
  const prior=pair(s);
  prior.colony.supplies=100;
  assert.equal(finish(prior).colony.supplies,104);
  s.colony.supplies++;
  const reserved=E.apply(s,{type:'join',playerId:'c',missionId:'depot'},now);
  assert.equal(E.availableSupplies(reserved),threshold);
  assert.equal(R.haul(reserved,R.bases[0],'a').eligible,false);
  for(const drop of [
    v=>{ v.colony.supplies--; },
    v=>{ v.colony.shortageStreak=1; },
    v=>{ v.colony.shelter=2; },
    v=>{ v.colony.town.short.push('water'); },
    v=>{ W.damage(v,'depot'); },
  ]){
    const growing=structuredClone(full);
    drop(growing);
    const before=growing.colony.supplies;
    const result=finish(growing);
    assert.equal(result.colony.supplies,before+4);
    assert.equal(result.colony.freight.sent,0);
  }
});

test('cancellation, failure and a solo raid never use a cooperative win slot',()=>{
  const s=ready();
  const history=s.survivors.map(p=>p.raidWins);
  const pairUp=pair(s);
  const solo=raid(pairUp,'b','withdraw',active(pairUp).id);
  const cancelled=raid(solo,'a','withdraw',active(solo).id);
  for(const p of s.survivors)for(const stat of E.STATS)p.stats[stat]=1;
  const fail=pair(s,'regime-0');
  assert.equal(R.forecast(active(fail)).odds,0);
  for(const x of [cancelled,solo,fail]){
    const after=finish(x);
    assert.equal(after.colony.freight.sent,0);
    assert.deepEqual(after.survivors.map(p=>p.raidWins),history);
  }
});
