import assert from 'node:assert/strict';
import test from 'node:test';
import { E } from './vacancy-spare.mjs';
import { launch, now } from './vacancy-host.mjs';

const ids=['a','b','c','d','e','f'];
const act=(s,playerId,type,args={})=>E.apply(s,{playerId,type,...args},now);
function camp(){
  let s=E.create({now,seed:139});
  for(const [i,id] of ids.entries())s=act(s,id,'createSurvivor',{
    name:['Rae','June','Pat','Ava','Ty','Dee'][i], background:'guide', strength:'Intelligence'});
  return s;
}
function restore(payments){
  let s=camp();
  Object.assign(s.colony,{shelter:5,garden:2,filter:true,supplies:100});
  for(const id of ids.slice(0,payments)){
    const {target}=globalThis.VacancyWorld.roadSign(s,id,E.availableSupplies(s));
    s=act(s,id,'hub',{verb:'roadSign',target});
  }
  return s;
}
async function enter(t,s,sounds){
  const g=await launch(t,{save:JSON.stringify(s),member:'a',sounds});
  await g.click('[data-arrival=enter]');
  return g;
}
const nav=id=>'[data-action=nav][data-id='+id+']';
const turn=id=>'.drawer-foot [data-action=keepsake][data-id='+id+']';

test('a real signup reveals the receipt, then the whole cistern crew works until the report arrives',async t=>{
  let s=camp();
  for(const [i,id] of ids.slice(1,4).entries())s=act(s,id,'join',{missionId:'cistern',role:'water'+(i+1)});
  const g=await enter(t,s);
  await g.click(nav('board'));
  await g.click('.board-panel [data-action=mission][data-id=cistern]');
  await g.click('.inspect-site');
  g.find('.drawer-body').scrollTop=340;
  await g.click('[data-action=join]');
  assert.equal(g.find('.drawer-body').scrollTop,0);
  assert.equal(g.window.document.activeElement,g.find('#drawer-title'));
  assert.equal(g.find('.watch-steps [aria-current]').textContent,'Signed up');
  const crew=()=>g.window.VacancyStreet.snapshot(g.state(),'Cistern','day').staff;
  assert.equal(crew().length,0);
  await g.advance(g.state().runs.cistern.departsAt);
  assert.deepEqual(Array.from(crew(),p=>p.tool),['cloth','lamp','notes','pail']);
  assert.equal(g.find('.watch-steps [aria-current]').textContent,'At work');
  await g.click('.inspect-site');
  assert.equal(g.window.document.querySelectorAll('.watch-swatch').length,4);
  assert.equal(g.window.document.querySelectorAll(".watch-cutouts > g").length,4);
  const replay=await enter(t,g.state());
  assert.deepEqual(Array.from(replay.window.VacancyStreet.snapshot(replay.state(),'Cistern','day').staff,p=>p.coat),
    Array.from(crew(),p=>p.coat));
  await g.advance(g.state().runs.cistern.endsAt);
  assert.equal(crew().length,0);
  g.find('.drawer[data-panel=report]');
  assert.equal(g.state().survivors[0].goods.water,1);
});

test('garage helpers stay at camp and simultaneous shifts at one place show the correct people',async t=>{
  let s=act(camp(),'a','join',{missionId:'depot',role:'repair'});
  s=act(s,'b','assist',{missionId:'depot'});
  const g=await enter(t,s);
  await g.advance(g.state().runs.depot.departsAt);
  const snapshot=(name,job)=>g.window.VacancyStreet.snapshot(g.state(),name,'day',job);
  assert.deepEqual(Array.from(snapshot('County depot').staff,p=>p.tool),['tool']);
  assert.deepEqual(Array.from(snapshot('Garage').staff,p=>p.tool),['cloth']);
  assert.equal(snapshot('Garage','install').staff.length,0);
  s=act(camp(),'a','join',{missionId:'meal'});
  s=act(s,'b','join',{missionId:'pantry'});
  s=E.sync(s,now+60000*(s.runs.meal.departsAt-s.minute));
  assert.equal(g.window.VacancyStreet.snapshot(s,'Diner','day').staff.length,2);
  assert.equal(g.window.VacancyStreet.snapshot(s,'Diner','day','pantry').staff[0].tool,'crate');
});

test('an unfinished sign leads to the right project, then the signed depot copy survives reports rolling off',async t=>{
  const g=await enter(t,restore(2));
  await g.click(nav('journal'));
  const before=g.saved();
  await g.click('.keepsake-link');
  assert.equal(g.window.document.querySelectorAll('.keepsake-ledger li').length,2);
  assert.equal(g.window.document.querySelector('.keepsake-scene'),null);
  await g.click('[data-action=sign-project]');
  g.find('[data-project=road-sign][open]');
  assert.equal(g.saved(),before);
  const s=restore(6);
  s.reports=[];
  const sounds=[];
  const h=await enter(t,s,sounds);
  const signed=h.saved();
  await h.click(nav('journal'));
  await h.click('.keepsake-link');
  h.find('.keepsake-scene [data-street-scene] img[src$="neon.webp"]');
  await h.click(turn('kitchen'));
  assert.deepEqual(sounds.filter(cue=>cue==='horn'||cue==='spoon'),['horn','spoon']);
  await h.refresh();
  h.find('[data-print=kitchen]');
  await h.click(turn('counter'));
  assert.match(h.find('.keepsake-print').textContent,/WELCOME/);
  await h.click(turn('book'));
  const ledger=h.find('.keepsake-ledger');
  assert.equal(ledger.querySelectorAll('li').length,6);
  assert.match(ledger.textContent,/Rae · Key 1 · You/);
  assert.match(ledger.textContent,/Dee · Key 6/);
  await h.click(turn('lights'));
  await h.click('.drawer-close');
  await h.click(nav('town'));
  await h.click('[data-action=hub-place][data-id=depot]');
  await h.click('[data-project=road-sign] summary');
  await h.click('[data-project=road-sign] [data-action=keepsake]');
  h.find('[data-print=lights]');
  assert.equal(h.saved(),signed);
});

test('a restoration report links to its memory, and opening an old view cannot spoil another colony',async t=>{
  const g=await enter(t,restore(6));
  await g.openReport();
  await g.click(turn('lights'));
  g.find('[data-print=lights]');
  await g.refresh(JSON.stringify(restore(1)));
  assert.equal(g.window.document.querySelector('.keepsake-scene'),null);
  assert.equal(g.window.document.querySelectorAll('.keepsake-ledger li').length,1);
});

test('the resting camera frames every staffed site and station posts follow roles, even in reverse order',async t=>{
  const s=camp();
  const {window}=await enter(t,s);
  // Build the actual vertex buffer. The atlas is only needed for painting.
  const paint=()=>{};
  window.HTMLCanvasElement.prototype.getContext=()=>({
    save:paint,restore:paint,translate:paint,scale:paint,fillRect:paint,strokeRect:paint,fillText:paint,
    createRadialGradient:()=>({addColorStop:paint})
  });
  for(const id of ['pump','spillway','rescue','depot','ferry','cistern','install','garden','pantry','clinic','service-food']){
    const m=E.MISSIONS.find(row=>row.id===id);
    const place=window.VacancyStreet.siteFor(m);
    const crew=m.roles.map(({id:role},i)=>({role,playerId:ids[i]})).reverse();
    s.runs={[id]:{missionId:id,phase:'active',crew,assistants:[]}};
    const snapshot=window.VacancyStreet.snapshot(s,place,'dusk',id);
    const {mesh,angle}=window.VacancyStreetModels.build(snapshot);
    assert.ok(mesh.every(Number.isFinite),id);
    const heads=new Map();
    // The head joint holds its world pivot. Compare its projected center
    // with the half-width of the narrow inspection camera.
    for(let i=0;i<mesh.length;i+=16){
      if(mesh[i+12]!==7)continue;
      const x=mesh[i+13],z=mesh[i+15];
      const center=(x*Math.cos(angle)-(z+.25)*Math.sin(angle))/(12.25-x*Math.sin(angle)-z*Math.cos(angle));
      heads.set(x,center);
    }
    assert.equal(heads.size,crew.length,id);
    const centers=[...heads.values()];
    for(const [i,pos] of centers.entries()){
      assert.ok(Math.abs(pos)*1.61<.9,id+' worker cropped');
      assert.ok(centers.slice(0,i).every(other=>Math.abs(pos-other)>.06),id+' overlapping workers');
    }
    if(id==='pump'||id==='spillway')assert.deepEqual(Array.from(snapshot.staff,v=>v.post),[2,1,0]);
  }
});
