import assert from 'node:assert/strict';
import test from 'node:test';
import { E } from './vacancy-spare.mjs';

const now = Date.UTC(2026,11,12,14);
const play = (s,action) => E.apply(s,action,s.syncedAt);
const at = (s,minute,events) => E.sync(s,s.syncedAt+(minute-s.minute)*60_000,events);
const book = (s,id,role) => play(s,E.station(s,id,'pump',role).action);
function crew(){
  let s=E.create({now,seed:10});
  for(const playerId of ['a','b','c']){
    s=play(s,{type:'createSurvivor',playerId,name:playerId,background:'guide',strength:'Intelligence'});
  }
  return s;
}

test('a tonic after a costly return cannot pledge energy lost at midnight',()=>{
  let s=book(book(at(crew(),721),'a','intake'),'b','brace');
  s=at(s,s.runs.pump.endsAt);
  const b=s.survivors[1];
  assert.deepEqual([b.energy,b.tired,b.pack.tonic],[0,true,1]);
  s=play(s,{type:'item',playerId:'b',target:'tonic'});
  assert.equal(E.availableEnergy(s,'b'),4);
  const old=E.station(s,'b','pump','intake').action;
  s=at(s,1438);
  assert.match(E.canJoin(s,'b','pump','intake'),/Fatigue.*3 energy.*12:00 AM.*4 at departure/);
  assert.equal(E.station(s,'b','pump','intake'),null);
  assert.throws(()=>play(s,old),/Fatigue/);
  assert.equal(s.runs.pump,undefined);
  assert.equal(E.canJoin(s,'b','ferry','talk'),'');
  assert.equal(E.availableEnergy(at(s,1440),'b'),3);
});

test('a later seat uses the frozen departure, including one minute before noon',()=>{
  const s=at(crew(),674);
  s.survivors[1].tired=true;
  const open=at(book(s,'a','intake'),718);
  assert.equal(open.runs.pump.departsAt,719);
  const quote=E.station(open,'b','pump','brace');
  assert.equal(quote.depart,719);
  const away=at(play(open,quote.action),719);
  assert.equal(away.runs.pump.phase,'active');
  assert.equal(E.availableEnergy(away,'b'),0);
  const noon=at(away,720);
  assert.equal(noon.runs.pump.phase,'active');
  assert.equal(E.availableEnergy(noon,'b'),3);
});

test('an exact noon departure honors fractional capacity and the fatigue deduction',()=>{
  const s=at(crew(),675);
  Object.assign(s.survivors[1],{tired:true,maxEnergy:4.75,energy:4.75,points:1});
  const open=book(s,'a','intake');
  assert.equal(open.runs.pump.departsAt,720);
  assert.match(E.canJoin(open,'b','pump','brace'),/3\.75 energy.*12:00 PM/);
  const upgraded=play(open,{type:'upgrade',playerId:'b',stat:'Energy'});
  const away=at(book(upgraded,'b','brace'),720);
  assert.equal(away.runs.pump.phase,'active');
  assert.deepEqual(away.survivors.map(p=>p.energy),[0,0,4]);
  assert.equal(away.survivors[1].tired,false);
});

test('an older underfunded crossing is released once on refill with no costs or inherited risk',()=>{
  const saved=book(book(at(crew(),681),'a','intake'),'b','brace');
  saved.survivors[1].tired=true;
  saved.survivors[0].prepared={map:true};
  const before=structuredClone(saved);
  const quote=E.night(saved);
  assert.equal(quote.uncertain,false);
  assert.equal(quote.left,at(saved,quote.midnight).colony.supplies);
  assert.deepEqual(saved,before);
  const events=[];
  const noon=at(JSON.parse(JSON.stringify(saved)),720,events);
  assert.equal(noon.runs.pump,undefined);
  assert.equal(E.availableSupplies(noon),saved.colony.supplies);
  assert.deepEqual(noon.survivors.map(p=>E.availableEnergy(noon,p.id)),[4,3,4]);
  assert.deepEqual(noon.survivors[0].prepared,{map:true});
  assert.match(noon.reports[0].why,/Fatigue/);
  const later=at(noon,saved.runs.pump.endsAt,events);
  assert.equal(events.filter(e=>e.kind==='dispatch').length,1);
  assert.equal(later.reports.filter(r=>r.outcome==='Did not depart').length,1);
  assert.deepEqual(later,at(saved,saved.runs.pump.endsAt));
});

test('departure rejects an unfunded crew member or assistant before charging anyone',()=>{
  for(const [index,energy] of [[0,1.75],[1,.75]]){
    let s=play(crew(),{type:'join',playerId:'a',missionId:'depot',role:'repair'});
    s=play(s,{type:'assist',playerId:'b',missionId:'depot'});
    s.survivors[index].energy=energy;
    const when=at(s,s.runs.depot.departsAt);
    assert.equal(when.runs.depot,undefined);
    assert.equal(E.availableSupplies(when),s.colony.supplies);
    assert.deepEqual(when.survivors.map(p=>p.energy),s.survivors.map(p=>p.energy));
    assert.equal(when.survivors[1].lastAssistDay,0);
    assert.equal(when.reports[0].outcome,'Did not depart');
    assert.match(when.reports[0].why,/energy/);
  }
});
