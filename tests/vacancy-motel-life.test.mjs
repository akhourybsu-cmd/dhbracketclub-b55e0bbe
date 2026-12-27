import assert from 'node:assert/strict';
import test from 'node:test';
import {launch,now} from './vacancy-host.mjs';

async function setup(t,count=2){
  const {window:w}=await launch(t);
  const e=w.ColonyEngine;
  let s=e.create({now,seed:172});
  for(const [i,background] of ['guide','medic','cook','mechanic','dispatcher','carpenter'].slice(0,count).entries()){
    s=e.apply(s,{type:'createSurvivor',playerId:'member'+i,name:['Sal','Kay','Rene','June','Kit','Tim'][i],
      background,strength:['medic','mechanic'].includes(background)?'Strength':'Intelligence'},now);
  }
  return {w,s,e,life:w.VacancyMotelLife};
}

test('courtyard follows real departures and returns and never renders a second copy of the player',async t=>{
  const {w,s,e,life}=await setup(t,4);
  const names=state=>Array.from(life.roster(state,'member0','day'),p=>p.name);
  s.survivors[2].condition='Stranded';
  s.survivors[3].condition='Lost';
  assert.deepEqual(names(s),['Kay','Desk runner']);
  const me=s.survivors[0];
  me.staff=w.VacancyStaff.state(me);
  me.staff.people.push({id:'x',trade:'Cook',name:'Ari'},{id:'y',trade:'Scout',name:'Tess'});
  me.staff.jobs.push({id:'x',partner:'y'});
  s.colony.town.guests.push({id:'guest-1',name:'Hal',background:'mechanic'});
  me.support={id:'guest-1'};
  assert.deepEqual(names(s),['Kay','Desk runner']);
  me.staff.jobs=[];
  delete me.support;
  assert.deepEqual(names(s),['Kay','Ari','Tess','Hal','Desk runner']);
  me.staff.people[1].restUntil=s.minute+80;
  assert.deepEqual(names(s),['Kay','Ari','Hal','Desk runner']);
  s.colony.displaced=true;
  assert.deepEqual(names(s),[]);
  const start=await setup(t);
  const r=e.apply(start.s,{type:'join',playerId:'member1',missionId:'cistern'},now);
  assert.deepEqual(names(r),['Desk runner']);
  const active=e.sync(r,now+60000*(r.runs.cistern.departsAt-r.minute));
  assert.deepEqual(names(active),['Desk runner']);
  const complete=e.sync(active,now+60000*(active.runs.cistern.endsAt-r.minute));
  assert.deepEqual(names(complete),['Kay','Desk runner']);
});

test('all five walking routes stay navigable, use individual props and never write to the save',async t=>{
  const {s,w,life}=await setup(t,6);
  const before=JSON.stringify(s);
  const crowd=life.create(s,'member0','day');
  assert.deepEqual(Array.from(crowd.models,p=>p.tool),['cloth','pail','tool','notes','crate']);
  assert.ok(crowd.models.every(p=>Object.keys(p).length===2));
  const previous=[],travelled=Array(5).fill(0);
  for(let frame=0;frame<=750;frame++){
    assert.equal(crowd.update(frame/20,null),undefined);
    assert.ok(crowd.poses.every(Number.isFinite));
    for(let i=0;i<5;i++){
      const p={x:crowd.poses[4*i],z:crowd.poses[4*i+1]};
      assert.ok(w.VacancyMotelPaths.valid(p),JSON.stringify({i,p}));
      if(frame){
        const a=previous[i],step=Math.hypot(a.x-p.x,a.z-p.z);
        assert.ok(step<.06 && w.VacancyMotelPaths.clear(a,p));
        travelled[i]+=step;
      }
      for(let j=0;j<i;j++)assert.ok(Math.hypot(p.x-previous[j].x,p.z-previous[j].z)>.75);
      previous[i]=p;
    }
  }
  assert.ok(travelled.every(n=>n>10));
  assert.equal(JSON.stringify(s),before);
});

test('a passer-by stops and greets once, yields space and resumes after the player leaves',async t=>{
  const {s,w,life}=await setup(t,1);
  const p=w.VacancyWalk.start();
  const crowd=life.create(s,'member0','night',p);
  assert.equal(crowd.models[0].tool,'lamp');
  crowd.update(0,p);
  p.x=crowd.poses[0];p.z=crowd.poses[1]+1;
  for(let i=1;i<=5;i++){
    const visitor=crowd.update(i/10,p);
    assert.equal(visitor.name,'Night watch');
    assert.equal(visitor.action,'ledger');
    assert.equal(crowd.motion[0],0);
  }
  assert.equal(crowd.motion[1],1);
  const restored=life.create(s,'member0','night',p);
  restored.update(.5,p);
  assert.deepEqual(restored.poses,crowd.poses);
  p.z=restored.poses[1];
  for(let i=6;i<=25;i++)restored.update(i/10,p);
  assert.ok(Math.hypot(p.x-restored.poses[0],p.z-restored.poses[1])>.64);
  assert.equal(restored.motion[1],0);
  Object.assign(p,w.VacancyWalk.start());
  assert.equal(restored.update(2.6,p),undefined);
  assert.equal(restored.motion[0],1);
  restored.update(0,p,true);
  assert.ok(restored.motion.every(n=>n===0));
});

test('meeting a neighbor, visiting the desk and reopening the counter preserve position without sending an action',async t=>{
  const {s}=await setup(t);
  const {window,find,click,refresh,saved}=await launch(t,{save:JSON.stringify(s)});
  let player,crowd;
  Object.defineProperties(window.HTMLElement.prototype,{clientWidth:{get:()=>390},clientHeight:{get:()=>650}});
  window.WebGLRenderingContext=class {};
  window.VacancyStreetRenderer.create=()=>({load(){},draw(_t,_pan,_tilt,_entry,p,c){player=p;crowd=c;}});
  await click('[data-arrival=enter]');
  const before=saved();
  await click('.walk-open');
  assert.equal(crowd.models.length,2);
  const spot={x:crowd.poses[0],z:crowd.poses[1]+1};
  Object.assign(player,spot);
  window.dispatchEvent(new window.Event('pageshow'));
  assert.equal(find('.walk-neighbor').dataset.id,'member1');
  assert.match(find('.walk-neighbor').textContent,/Kay/);
  window.document.dispatchEvent(new window.KeyboardEvent('keydown',{key:'e',bubbles:true}));
  assert.equal(find('.drawer').dataset.panel,'character');
  assert.equal(find('.drawer').dataset.item,'member1');
  await click('.drawer-close');
  assert.equal(player.z,spot.z);
  await click('.walk-routes');
  await click('[data-id="Motel office"].walk-direct');
  const note=find('.walk-line').textContent;
  await refresh();
  assert.equal(find('.walk-line').textContent,note);
  await click('.walk-map');
  assert.equal(find('.walk-enter').dataset.action,'walk-door');
  await click('.walk-enter');
  assert.equal(window.document.querySelector('.walk-line'),null);
  assert.equal(saved(),before);
});

test('enlisting and returning one member leaves the others on their own paths',async t=>{
  const {s,w,e,life}=await setup(t,3);
  const p=w.VacancyWalk.start();
  const before=life.create(s,'member0','day',p);
  before.update(1,p);
  const after=life.create(e.apply(s,{type:'join',playerId:'member1',missionId:'cistern'},now),'member0','day',p);
  after.update(1,p);
  assert.equal(after.models.length,2);
  assert.deepEqual(after.poses.slice(0,8),before.poses.slice(4,12));
  const returned=life.create(s,'member0','day',p);
  returned.update(1,p);
  assert.deepEqual(returned.poses,before.poses);
});

test('a guest, rested staff member and the night watch open the matching panels and keep the outdoor return path',async t=>{
  const {s,w}=await setup(t,1);
  s.colony.town.guests.push({id:'guest-1',name:'Hal',background:'mechanic',strength:'Strength'});
  const me=s.survivors[0];
  me.staff=w.VacancyStaff.state(me);
  me.staff.rooms=1;
  me.staff.people.push(w.VacancyStaff.applicants(s,me)[0]);
  s.minute=1260;
  const {window,find,click,saved}=await launch(t,{save:JSON.stringify(s)});
  Object.defineProperties(window.HTMLElement.prototype,{clientWidth:{get:()=>390},clientHeight:{get:()=>650}});
  let player,crowd;
  window.WebGLRenderingContext=class {};
  window.VacancyStreetRenderer.create=()=>({load(){},draw(_t,_pan,_tilt,_entry,p,c){player=p;crowd=c;}});
  await click('[data-arrival=enter]');
  const before=saved();
  await click('.walk-open');
  assert.equal(crowd.models.length,3);
  for(const [i,action] of ['spare','hub-place','ledger'].entries()){
    const x=crowd.poses[i*4],z=crowd.poses[i*4+1]+.9;
    Object.assign(player,{x,z});
    window.dispatchEvent(new window.Event('pageshow'));
    const cue=find('.walk-neighbor');
    assert.equal(cue.dataset.action,action);
    if(i===2)assert.match(cue.textContent,/Night watch/);
    await click('.walk-neighbor');
    assert.ok(find('.walk-sheet [data-counter-view]'));
    if(i===1){
      await click('.walk-sheet [data-action=hub-place]');
      assert.equal(find('.game-shell').dataset.view,'town');
      assert.match(find('.walk-return').textContent,/Motel grounds/);
      await click('.walk-return');
    }else{
      assert.equal(find('.drawer').dataset.panel,action);
      await click('.drawer-close');
    }
    assert.equal(player.x,x);
    assert.equal(player.z,z);
  }
  assert.equal(saved(),before);
});
