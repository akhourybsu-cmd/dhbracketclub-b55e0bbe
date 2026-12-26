import assert from 'node:assert/strict';
import test from 'node:test';
import { E } from './vacancy-spare.mjs';
import { launch, now } from './vacancy-host.mjs';

const W=globalThis.VacancyWorld;
const mission=id=>E.MISSIONS.find(m=>m.id===id);
const jump=(s,t)=>E.sync(s,s.syncedAt+(t-s.minute)*60_000);
const act=(s,a,playerId='a')=>E.apply(s,{playerId,...a},s.syncedAt);
const plan=s=>W.freightPlan(s,E.availableSupplies(s));
const join=(s,missionId='ferry',p='a')=>act(s,{type:'join',missionId},p);
const send=(s,target=plan(s).target,p='a')=>act(s,{type:'hub',verb:'freight',target},p);
function camp(n=2,seed=23){
  let s=E.create({now,seed});
  for(const name of ['a','b','c','d','e'].slice(0,n)){
    s=act(s,{type:'createSurvivor',name:'Lee '+name,background:'dispatcher',strength:'Strength'},name);
  }
  s.colony.supplies=40;
  return s;
}

test('protect the first order, first county contact, reservations and struggling motels',()=>{
  const s=camp();
  const cap=()=>E.freightQuote(s,mission('ferry')).cap;
  assert.equal(cap(),0);
  const lead=E.MISSIONS.find(m=>m.faction);
  assert.equal(E.freightQuote(s,lead).cap,0);
  s.colony.town.standing[lead.faction]=1;
  assert.equal(E.freightQuote(s,lead).cap,2);
  s.colony.ferryFilled=true;
  assert.equal(cap(),1);
  for(const flag of [{shortageStreak:1},{shelter:2},{displaced:true},{supplies:20}]){
    const changed=structuredClone(s);
    Object.assign(changed.colony,flag);
    assert.equal(E.freightQuote(changed,mission('ferry')).cap,0);
    assert.throws(()=>send(changed));
  }
  s.colony.town.short=['water'];
  assert.equal(cap(),0);
  s.colony.town.short=[];
  s.colony.town.damage.depot={cost:6,paid:0};
  assert.equal(cap(),0);
  assert.throws(()=>send(s),/Repair/);
  assert.equal(plan(camp(5)).reserve,35);
  const reserved=camp();
  reserved.colony.supplies=26;
  const booked=join(reserved,'depot');
  assert.throws(()=>send(booked,plan(booked).target,'b'),/Need 1 more/);
  assert.equal(send(reserved).colony.supplies,21);
});

test('one booking fixes the split through a reload. Pre-update crews keep the whole load',()=>{
  let s=camp();
  s.colony.ferryFilled=true;
  s.colony.van=true;
  s.colony.freight.sent=11;
  s=join(s);
  s.colony.supplies=19;
  s=join(s,'ferry','b');
  const q=E.freightQuote(s,mission('ferry'),2);
  assert.equal(q.cap,1);
  const old=structuredClone(s);
  delete old.runs.ferry.freightCap;
  delete old.colony.freight;
  const end=s.runs.ferry.endsAt;
  const legacy=jump(old,end);
  assert.equal(legacy.colony.freight.sent,0);
  const actual=jump(JSON.parse(JSON.stringify(s)),end);
  const report=actual.reports.find(r=>r.missionId==='ferry');
  const load=legacy.colony.supplies-19;
  assert.ok(load>=q.min&&load<=q.max);
  assert.equal(actual.colony.supplies,20);
  assert.equal(report.freight.amount,load-1);
  assert.equal(actual.colony.freight.sent,11+load-1);
  assert.equal(actual.colony.town.favors,legacy.colony.town.favors+1);
  assert.deepEqual(actual.survivors,legacy.survivors);
  assert.deepEqual(jump(actual,end+2).colony.freight,actual.colony.freight);
});

test('repeat county visit grants all first-contact benefits and shares only the extra crates',()=>{
  const s=act(camp(),{type:'hub',verb:'listen'});
  const id=s.reports[0].missionId;
  const lead=mission(id);
  s.colony.town.standing[lead.faction]=1;
  const crew=join(join(s,id),id,'b');
  assert.equal(crew.runs[id].freightCap,2);
  crew.rng=1234;
  const back=jump(crew,crew.runs[id].endsAt);
  assert.equal(back.colony.town.standing[lead.faction],2);
  assert.equal(back.colony.supplies,42);
  assert.ok(back.colony.freight.sent>=1);
  assert.equal(back.reports.find(r=>r.missionId===id).freight.amount,back.colony.freight.sent);
});

test('failed trades never send cargo or earn favors',()=>{
  const s=camp(1,2000); // A one on the first check.
  s.colony.ferryFilled=true;
  const party=join(s);
  const result=jump(party,party.runs.ferry.endsAt);
  assert.equal(result.reports[0].outcome,'Failure');
  assert.equal(result.colony.freight.sent,0);
  assert.equal(result.colony.town.favors,0);
  assert.equal(result.reports[0].freight,undefined);
  assert.equal(result.colony.supplies,40);
});

test('direct delivery checks stale balances and the motel-wide day, even on the next circuit',()=>{
  const s=camp();
  s.colony.freight.sent=47;
  const quote=plan(s);
  s.colony.supplies--;
  assert.throws(()=>send(s,quote.target),/order changed/);
  const next=send(s);
  assert.equal(plan(next).packed,4);
  assert.equal(plan(next).stop,0);
  assert.equal(next.colony.town.favors,1);
  assert.throws(()=>send(next,plan(next).target,'b'),/today/);
  const morning=jump(next,E.night(next).midnight);
  assert.throws(()=>send(morning,quote.target),/order changed/);
  assert.equal(send(morning).colony.freight.sent,57);
});

test('Bob previews the actual spend, preserves letters in the Journal and closes a stale quote',async t=>{
  const s=camp();
  s.colony.freight.sent=10;
  const g=await launch(t,{save:JSON.stringify(s)});
  await g.click('[data-arrival=enter]');
  await g.click('.nav-item[data-id=town]');
  await g.click('.town-places [data-id=depot]');
  await g.click('.cargo-ticket');
  await g.click('.cargo-order summary');
  assert.match(g.find('.cargo-order').textContent,/leaves 35/);
  const other=g.state();
  other.colony.supplies--;
  await g.refresh(JSON.stringify(other));
  assert.equal(g.find('.cargo-order').open,false);
  await g.click('.cargo-order summary');
  assert.match(g.find('.cargo-order').textContent,/leaves 34/);
  await g.click('.cargo-order button');
  assert.equal(g.state().colony.supplies,34);
  assert.match(g.find('.drawer .cargo-ticket').textContent,/Read reply/);
  await g.click('.drawer .cargo-ticket');
  assert.match(g.find('.cargo-note[open]').textContent,/Platform Two/);
  await g.click('.drawer-close');
  await g.click('.nav-item[data-id=journal]');
  await g.click('.cargo-ticket');
  assert.match(g.find('.cargo-banner').textContent,/Little Diamond.*3 \/ 12/);
  assert.equal(g.window.document.querySelector('.cargo-order'),null);
  assert.match(g.find('.drawer').textContent,/today’s truck/);
});

test('a volunteer can inspect the split before booking a second seat',async t=>{
  const s=camp();
  s.colony.ferryFilled=true;
  const g=await launch(t,{save:JSON.stringify(join(s)),member:'b'});
  await g.click('[data-arrival=enter]');
  await g.click('.nav-item[data-id=board]');
  await g.click('.partner-invite[data-id=ferry]');
  assert.match(g.find('.job-return').textContent,/1 to the motel · 1–2 to county freight/);
  assert.match(g.find('.seat-gain').textContent,/\+1 county crate/);
  assert.equal(g.state().runs.ferry.crew.length,1);
});

test('the crew cannot be silently moved to freight by a supply change during sign-up',()=>{
  const s=camp();
  s.colony.supplies=20;
  s.colony.ferryFilled=true;
  const offer={type:'join',missionId:'ferry',split:String(E.freightQuote(s,mission('ferry')).cap)};
  s.colony.supplies++;
  assert.throws(()=>act(s,offer),/share changed/);
  assert.equal(s.runs.ferry,undefined);
  const r=act(s,{...offer,split:'1'});
  assert.equal(r.runs.ferry.freightCap,1);
});
