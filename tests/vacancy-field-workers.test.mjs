import assert from 'node:assert/strict';
import test from 'node:test';
import { E } from './vacancy-spare.mjs';
import { launch, now } from './vacancy-host.mjs';

const ids=['a','b','c','d'];
const apply=(state,playerId,type,fields)=>E.apply(state,{playerId,type,...fields},now);
function camp(){
  let state=E.create({now,seed:139});
  for(const [i,id] of ids.entries())state=apply(state,id,'createSurvivor',{
    name:['Amy','Bo','Cory','Don'][i],background:'guide',strength:'Intelligence'
  });
  return state;
}

test('actual workers keep their own coat and station across reversed signups, refresh and return',async t=>{
  const {window}=await launch(t);
  const watch=window.VacancyShiftWatch;
  let state=camp();
  for(const [i,id] of ids.entries()){
    state=apply(state,id,'join',{missionId:'cistern',role:'water'+(3-i)});
  }
  const people=s=>Array.from(watch.roster(s,'Cistern','cistern'));
  const departure=now+60000*(state.runs.cistern.departsAt-state.minute);
  assert.equal(people(state).length,0);
  state=E.sync(state,departure);
  const workers=people(state);
  assert.deepEqual(workers.map(p=>p.playerId),ids);
  assert.deepEqual(workers.map(p=>p.post),[3,2,1,0]);
  assert.deepEqual(workers.map(p=>p.tool),['notes','lamp','cloth','pail']);
  assert.equal(new Set(workers.map(watch.jacket)).size,4);
  for(const person of workers){
    assert.equal(watch.jacket(person),watch.jacket(state.survivors.find(s=>s.id===person.playerId)));
  }
  assert.deepEqual(people(JSON.parse(JSON.stringify(state))),workers);
  const returned=E.sync(state,departure+60000*(state.runs.cistern.endsAt-state.minute));
  assert.equal(people(returned).length,0);
});

test('the tester, guide and camp helper are distinct, even when the guide signs first',async t=>{
  const {window}=await launch(t);
  let state=apply(camp(),'a','join',{missionId:'depot',role:'route'});
  state=apply(state,'b','join',{missionId:'depot',role:'repair'});
  state=apply(state,'c','assist',{missionId:'depot'});
  state=E.sync(state,now+60000*(state.runs.depot.departsAt-state.minute));
  const list=place=>Array.from(window.VacancyShiftWatch.roster(state,place,'depot'),
    p=>[p.playerId,p.post,p.tool]);
  assert.deepEqual(list('County depot'),[['a',1,'lamp'],['b',0,'tool']]);
  assert.deepEqual(list('Garage'),[['c',0,'cloth']]);
});

test('fully staffed close-up sites fit the mesh budget, with grounded boots and attached props',async t=>{
  const {window}=await launch(t);
  const paint=()=>{};
  window.HTMLCanvasElement.prototype.getContext=()=>({
    save:paint,restore:paint,translate:paint,scale:paint,fillRect:paint,strokeRect:paint,fillText:paint,
    createRadialGradient:()=>({addColorStop:paint}),
  });
  const watch=window.VacancyShiftWatch;
  const state=camp();
  for(const id of ['pump','cistern','ferry','depot']){
    const m=E.MISSIONS.find(m=>m.id===id);
    const place=window.VacancyStreet.siteFor(m);
    const crew=m.roles.map((role,i)=>({role:role.id,playerId:ids[i]}));
    state.runs={[m.id]:{phase:'active',missionId:id,crew,assistants:[]}};
    const snapshot=window.VacancyStreet.snapshot(state,place,'day',id);
    const {mesh,total}=window.VacancyStreetModels.build(snapshot);
    assert.ok(total<60000 && mesh.every(Number.isFinite),place+' used '+total+' vertices');
    for(const person of snapshot.staff){
      const [x,y,z]=watch.marks[place][person.post];
      let arm=false,sole=false;
      for(let i=0;i<mesh.length;i+=16){
        const joint=mesh[i+12];
        if(joint>8.5&&joint<10.5&&Math.hypot(mesh[i+13]-x,mesh[i+15]-z)<.01){
          arm=true;
          assert.ok(Math.abs(mesh[i+14]-y-1.13)<.01,'joint at the shoulder');
        }
        if(Math.abs(mesh[i+1]-y)<.001&&Math.hypot(mesh[i]-x,mesh[i+2]-z)<.29){
          const color=[6,7,8].reduce((v,k)=>v*256+Math.round(255*mesh[i+k]),0);
          if(color===0x1f2c32)sole=true;
        }
      }
      assert.ok(arm&&sole,place+' worker '+person.post);
    }
  }
});
