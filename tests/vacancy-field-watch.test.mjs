import assert from 'node:assert/strict';
import test from 'node:test';
import { E } from './vacancy-spare.mjs';
import { launch, now } from './vacancy-host.mjs';

const members=['a','b','c','d'];
const act=(s,playerId,type,options)=>E.apply(s,{playerId,type,...options},now);
function crew(){
  let s=E.create({now,seed:139});
  for(const [i,id] of members.entries())s=act(s,id,'createSurvivor',{
    name:['Rae','June','Pat','Ava'][i],background:'guide',strength:'Intelligence'
  });
  return s;
}
async function watch(t,s,id){
  const g=await launch(t,{save:JSON.stringify(s),member:'a'});
  await g.click('[data-arrival=enter]');
  await g.click('[data-action=nav][data-id=board]');
  await g.click('.board-panel [data-action=mission][data-id='+id+']');
  await g.advance(g.state().runs[id].departsAt);
  g.find('.drawer-body').scrollTop=36;
  await g.click('.inspect-site');
  return g;
}
const choose=id=>'.field-crew [data-id="'+id+'"]';

test('every modeled assignment can show its entire roster with distinct selectable workstations',async t=>{
  const {window:w}=await launch(t);
  const s=crew();
  for(const m of E.MISSIONS){
    const site=w.VacancyStreet.siteFor(m);
    if(!w.VacancyStreet.print(s,site))continue;
    const roster=members.slice(0,m.maxCrew).map((playerId,i)=>({playerId,role:m.roles[i].id}));
    s.runs={[m.id]:{missionId:m.id,phase:'active',crew:roster.reverse(),assistants:[]}};
    const workers=w.VacancyStreet.snapshot(s,site,'day',m.id).staff;
    assert.equal(workers.length,m.maxCrew,m.id);
    assert.equal(new Set(workers.map(p=>p.post)).size,m.maxCrew,m.id);
    for(const p of workers)assert.ok(w.VacancyShiftWatch.marks[site][p.post],m.id+' missing post for '+p.playerId);
  }
});

test('close-ups clear the intake wheel and the worker in front of the ferry loader',async t=>{
  const {window:w}=await launch(t);
  const {lens,camera}=w.VacancyFieldWatch;
  for(const [place,post,blockX,blockZ,clearance] of [
    ['Pumping station',0,.46,1.99,.91],
    ['Ferry landing',1,3.77,3.94,.68],
  ]){
    const [x,,z]=w.VacancyShiftWatch.marks[place][post];
    const shot=lens({place,staff:[{post}]},0,null,0);
    for(const t of [0,4.6,13.86]){
      const {eye}=camera(shot,.46,t,0,0);
      const line=x+(eye[0]-x)*(blockZ-z)/(eye[2]-z);
      assert.ok(Math.abs(line-blockX)>clearance,place+' blocked at '+t);
    }
  }
});

test('the camera follows the real shift and clock through sync, then hands off to the one finished report',async t=>{
  let s=crew();
  for(const [i,id] of members.entries())s=act(s,id,'join',{missionId:'cistern',role:'water'+i});
  const g=await watch(t,s,'cistern');
  const before=g.saved();
  const list=g.window.document.querySelectorAll('.field-crew [data-id]');
  assert.deepEqual(Array.from(list,b=>b.dataset.id),['','d','b','a','c']);
  await g.click(choose('c'));
  assert.match(g.find('.field-track strong').textContent,/Pat/);
  assert.equal(g.find('.field-watch [data-street-scene]').dataset.frame,'3');
  g.find('.watch-cutouts > g:nth-child(4).tracked');
  assert.equal(g.saved(),before);
  const {departsAt,endsAt}=g.state().runs.cistern;
  await g.advance(departsAt+2);
  assert.equal(g.find('.field-timing progress').value,2);
  assert.equal(g.find(choose('c')).getAttribute('aria-pressed'),'true');
  await g.advance(endsAt);
  g.find('[data-panel=report]');
  assert.equal(g.window.document.querySelector('.field-watch'),null);
  assert.equal(g.state().survivors[0].goods.water,1);
  await g.refresh();
  assert.equal(g.state().survivors[0].goods.water,1);
});

test('a helper is only at the garage, the main crew stays at the depot, and back restores the sheet without changes',async t=>{
  let s=act(crew(),'a','join',{missionId:'depot',role:'repair'});
  s=act(s,'b','assist',{missionId:'depot'});
  const g=await watch(t,s,'depot');
  const before=g.saved();
  const area=()=>g.find('.field-watch [data-street-scene]').dataset.streetScene;
  assert.equal(area(),'County depot');
  await g.click(choose('b'));
  assert.equal(area(),'Garage');
  assert.match(g.find('.field-track strong').textContent,/June · Camp assist/);
  await g.refresh();
  assert.equal(area(),'Garage');
  await g.click(choose(''));
  assert.equal(area(),'County depot');
  await g.click('.inspect-site');
  assert.equal(g.find('.drawer-body').scrollTop,36);
  assert.equal(g.window.document.activeElement,g.find('.inspect-site'));
  assert.equal(g.saved(),before);
});

test('crew selection projects every station into reach and changes focus continuously without moving the simulation',async t=>{
  const {window}=await launch(t);
  const {lens,camera}=window.VacancyFieldWatch;
  for(const [place,marks] of Object.entries(window.VacancyShiftWatch.marks)){
    const model={place,staff:marks.map((_,post)=>({post}))};
    const group=lens(model,-1,null,1);
    for(const aspect of [.46,.66,1.2,2.15]){
      const view=camera(group,aspect,1,0,0);
      const dot=(p,q)=>p.reduce((n,v,i)=>n+v*q[i],0);
      for(const [i,[x,y,z]] of marks.entries()){
        const delta=[x-view.eye[0],y+1-view.eye[1],z-view.eye[2]];
        const k=view.f*.5/dot(delta,view.forward);
        const u=.5+dot(delta,view.right)*k/aspect,v=.5-dot(delta,view.up)*k;
        assert.ok(u>.02&&u<.98&&v>.13&&v<.78,place+' '+i+' at '+aspect+' '+[u,v]);
        assert.equal(view.pick(u,v),i);
        const focus=lens(model,i,group,2);
        assert.equal(focus.frame(2).near,0);
        assert.equal(focus.frame(0).near,1,'reduced motion skips the move');
        assert.equal(camera(focus,aspect,3,0,0).pick(.5,.5),i);
        const reverse=lens(model,-1,focus,2.15);
        assert.equal(reverse.frame(2.15).near,focus.frame(2.15).near);
      }
    }
  }
});
