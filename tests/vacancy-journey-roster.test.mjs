import test from 'node:test';
import assert from 'node:assert/strict';
import {E} from './vacancy-spare.mjs';
import {now,launch} from './vacancy-host.mjs';

const play=(s,action)=>E.apply(s,action,s.syncedAt);
const jump=(s,m)=>E.sync(s,s.syncedAt+(m-s.minute)*60000);
const post=(s,playerId,missionId,role)=>play(s,{playerId,type:'join',missionId,...(role?{role}:{})});
const away=(s,id)=>jump(s,s.runs[id].departsAt);
const back=(s,id)=>jump(s,s.runs[id].endsAt);
const receipt=(s,id)=>s.reports.find(r=>r.missionId===id);
const keys=scene=>Array.from(scene.people,p=>p.keyNo);
const tools=scene=>Array.from(scene.people,p=>p.tool);
function camp(seed=1550,same=false){
  let s=E.create({now,seed});
  for(const playerId of ['a','b','c']){
    s=play(s,{type:'createSurvivor',playerId,name:same?'Lee':'Lee '+playerId,background:'guide',strength:'Intelligence'});
  }
  return s;
}

test('cistern shows only a confirmed trip, preserving key order, coat and actual shared water',async t=>{
  const {window}=await launch(t);
  const {departure,homecoming}=window.VacancyJourneyRoster;
  let s=post(post(camp(),'b','cistern','water1'),'a','cistern','water0');
  assert.equal(departure(s,s.runs.cistern),null);
  s=away(s,'cistern');
  const before=structuredClone(s);
  const out=departure(s,E.status(s,'cistern'));
  assert.equal(departure(s,{...s.runs.cistern,crew:[...s.runs.cistern.crew].reverse()}),null);
  assert.deepEqual(keys(out),[2,1]);
  assert.deepEqual(tools(out),['cloth','pail']);
  assert.equal(out.site,'Cistern');
  assert.equal(out.cargo,'');
  assert.equal(out.home,false);
  assert.equal(out.people[0].coat,window.VacancyShiftWatch.colourFor(s.survivors[1]));
  assert.deepEqual(s,before);
  assert.equal(departure({...s,colony:{...s.colony,displaced:true}},s.runs.cistern),null);
  const done=back(s,'cistern');
  assert.equal(departure(done,s.runs.cistern),null);
  const r=receipt(done,'cistern');
  const recovered=homecoming(done,r);
  assert.equal(recovered.home,true);
  assert.equal(recovered.key,out.key);
  assert.equal(recovered.cargo,'3 supplies');
  assert.deepEqual(tools(recovered),['pail','pail']);
  assert.deepEqual(keys(recovered),[2,1]);
  for(const patch of [{dispatchId:null},{crewKeys:null},{crewKeys:[1,1]},{crewKeys:[1,2]},{tokens:null},{minute:done.minute+1}]){
    assert.equal(homecoming(done,{...r,...patch}),null);
  }
  assert.equal(homecoming({...done,colony:{...done.colony,displaced:true}},r),null);
});

test('local assignments and cancelled parties never leave the court',async t=>{
  const {window}=await launch(t);
  const {departure,homecoming}=window.VacancyJourneyRoster;
  const s=away(post(camp(),'a','pantry'),'pantry');
  assert.equal(departure(s,s.runs.pantry),null);
  const done=back(s,'pantry');
  assert.equal(homecoming(done,receipt(done,'pantry')),null);
  const pump=play(s,E.station(s,'b','pump','intake').action);
  const cancelled=away(pump,'pump');
  assert.equal(receipt(cancelled,'pump').outcome,'Did not depart');
  assert.equal(homecoming(cancelled,receipt(cancelled,'pump')),null);
});

test('depot leaves the camp assistant behind and brings back a battery only on success',async t=>{
  const {window}=await launch(t);
  const {departure,homecoming}=window.VacancyJourneyRoster;
  for(const seed of [1550,1]){
    let s=post(camp(seed),'a','depot','repair');
    s=play(s,{type:'assist',missionId:'depot',playerId:'c'});
    s=away(s,'depot');
    const out=departure(s,s.runs.depot);
    assert.deepEqual(keys(out),[1]);
    assert.equal(out.site,'County depot');
    assert.deepEqual(tools(out),['tool']);
    s=back(s,'depot');
    const r=receipt(s,'depot');
    assert.deepEqual(r.crewKeys,[1,3]);
    const trip=homecoming(s,r);
    assert.deepEqual(keys(trip),[1]);
    assert.equal(trip.cargo,seed===1550?'Van battery':'No battery');
    assert.deepEqual(tools(trip),[seed===1550?'battery':'bag']);
  }
});

test('stranded namesakes stay behind until a successful rescue, including archived reports',async t=>{
  const {window}=await launch(t);
  const {homecoming}=window.VacancyJourneyRoster;
  let s=camp(1508,true);
  s=play(s,E.station(s,'b','pump','brace').action);
  s=play(s,E.station(s,'a','pump','intake').action);
  s=back(s,'pump');
  const pump=receipt(s,'pump');
  assert.ok(pump.tokens.includes('Return · Failure'));
  assert.equal(s.survivors[0].condition,'Stranded');
  const trip=homecoming(s,pump);
  assert.deepEqual(keys(trip),[2]);
  assert.equal(trip.cargo,'Filter · 3 supplies');
  s=back(post(s,'c','rescue'),'rescue');
  const rescue=receipt(s,'rescue');
  const saved=homecoming(s,rescue);
  assert.equal(saved.cargo,'Rescued Lee');
  assert.deepEqual(keys(saved),[3,1]);
  assert.deepEqual(tools(saved),['lamp','rest']);
  assert.equal(homecoming(s,{...rescue,rescuedKey:null}),null);
  assert.deepEqual(keys(homecoming(s,pump)),[2]);
  assert.equal(homecoming({...s,register:{pages:[]}},pump),null);
});

test('county leads and Night Line stages show their actual county stop and separate storage crates from supplies',async t=>{
  const {window}=await launch(t);
  const {departure,homecoming}=window.VacancyJourneyRoster;
  let c=play(camp(937),{type:'hub',playerId:'a',verb:'listen'});
  const lead='lead-town-0';
  c=away(post(post(c,'a',lead),'b',lead),lead);
  const county=departure(c,c.runs[lead]);
  assert.equal(county.site,'Ferry landing and high-bank houses');
  c=back(c,lead);
  const returned=homecoming(c,receipt(c,lead));
  assert.deepEqual(keys(returned),[1,2]);
  assert.equal(returned.cargo,'3 supplies');
  let s=camp();
  const [first,left]=globalThis.VacancyLine.jobs(s.colony.line.channels[0].call);
  for(const m of [first,left]){
    s=away(post(s,'a',m.id),m.id);
    const out=departure(s,s.runs[m.id]);
    assert.equal(out.site,county.site);
    s=back(s,m.id);
    const trip=homecoming(s,receipt(s,m.id));
    assert.equal(trip.key,out.key);
    assert.equal(trip.cargo,m===first?'1 supply':'1 supply · 1 food crate');
    assert.deepEqual(tools(trip),['crate']);
  }
});

test('the ferry reload counts only what reached the motel after county freight',async t=>{
  const {window}=await launch(t);
  let s=E.create({now,seed:23});
  for(const playerId of ['a','b']){
    s=play(s,{type:'createSurvivor',playerId,name:'Lee '+playerId,background:'dispatcher',strength:'Strength'});
  }
  Object.assign(s.colony,{supplies:40,van:true,ferryFilled:true});
  s.colony.freight.sent=11;
  s=post(s,'a','ferry');
  s.colony.supplies=19;
  s=post(s,'b','ferry');
  s=JSON.parse(JSON.stringify(back(s,'ferry')));
  const r=receipt(s,'ferry');
  assert.ok(r.freight.amount>0);
  const trip=window.VacancyJourneyRoster.homecoming(s,r);
  assert.equal(trip.cargo,'1 supply');
  assert.deepEqual(tools(trip),['crate','bag']);
});

test('the battery is gripped in both hands and the rescued survivor carries nothing',async t=>{
  const {window}=await launch(t);
  window.VacancyDistrictModels={build(){}};
  window.VacancyMotelWildlife={build(){}};
  window.HTMLCanvasElement.prototype.getContext=()=>({fillRect(){}});
  const people=['battery','rest'].map(tool=>({coat:0x479b95,tool}));
  const {mesh}=window.VacancyStreetModels.build({lens:'district',place:'Motel grounds',sky:'night',people});
  assert.ok(mesh.every(Number.isFinite));
  const bones=[];
  for(let i=12;i<mesh.length;i+=16)if(mesh[i])bones.push(mesh[i]);
  assert.ok(bones.includes(30));
  assert.ok(!bones.includes(28));
  assert.ok(bones.includes(48));
  assert.ok(!bones.includes(50)&&!bones.includes(51));
  assert.ok(bones.length<=4600);
});
