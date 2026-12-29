import test from 'node:test';
import assert from 'node:assert/strict';
import { E } from './vacancy-spare.mjs';
import { launch, now } from './vacancy-host.mjs';

const apply=(s,a)=>E.apply(s,{playerId:'a',...a},s.syncedAt);
const camp=()=>apply(E.create({now,seed:13}),{type:'createSurvivor',name:'Kit',background:'guide',strength:'Intelligence'});
async function play(t,s=camp()){
  const g=await launch(t,{save:JSON.stringify(s),member:'a'});
  await g.click('[data-arrival=enter]');
  return g;
}

test('one destination on the map follows the live recommendation without committing a shift',async t=>{
  const g=await play(t);
  const before=g.saved();
  assert.equal(g.find('.map-stage').dataset.targetPlace,'Courtyard');
  assert.equal(g.find('.map-pin.objective').dataset.id,'Courtyard');
  assert.equal(g.find('.map-tools .recommendations-link strong').textContent,'Goals');
  await g.click('.map-pin.objective');
  assert.equal(g.find('.drawer-foot [data-action=mission]').dataset.id,'cistern');
  await g.click('.drawer-foot [data-action=mission]');
  assert.equal(g.find('.drawer').dataset.item,'cistern');
  assert.equal(before,g.saved());
  await g.click('[data-action=join]');
  await g.click('.drawer-close');
  assert.equal(g.find('.map-pin.my-crew').dataset.id,'Courtyard');
  assert.ok(g.find('.shift-cue progress'));
  await g.advance();
  await g.advance();
  assert.equal(g.find('.shift-cue').dataset.id,'water');
  assert.match(g.find('.pack-arrived').textContent,/Your pack · View shift report\+1 water crate · \+1 scrap/);
  const after=g.saved();
  await g.click('.map-pin.objective');
  assert.equal(g.find('.drawer-foot [data-action=hub-place]').dataset.id,'water');
  await g.click('.drawer-foot [data-id=water]');
  assert.equal(g.find('.town-sign').dataset.service,'water');
  assert.equal(g.saved(),after,'Visiting the tanks cannot give away a crate');
});

test('an urgent watch leaves the goal visible and moves desk work into Explore',async t=>{
  const s=apply(camp(),{type:'join',missionId:'cistern'});
  s.colony.awareness=3;
  const g=await play(t,s);
  const before=g.saved();
  assert.equal(g.find('.map-signals').querySelectorAll('button').length,1);
  assert.ok(g.find('.map-signals .watch-ticket.high'));
  assert.ok(g.find('.operations .shift-cue .shift-meter'));
  await g.click('.fold-places>summary');
  await g.click('.map-notices [data-action=desk]');
  assert.ok(g.find('.drawer[data-panel=desk]'));
  assert.equal(g.saved(),before);
});

test('a former occupant’s loot cannot appear as a personal gain on the map',async t=>{
  const s=apply(camp(),{type:'join',missionId:'cistern'});
  const done=E.sync(s,s.syncedAt+600000);
  done.reports.find(r=>r.missionId==='cistern').crewKeys=[52];
  const g=await play(t,done);
  assert.equal(g.window.document.querySelector('.pack-arrived'),null);
});

test('the regional destination is available before sign-up and the other layer points back',async t=>{
  const g=await play(t,apply(camp(),{type:'join',missionId:'depot'}));
  assert.equal(g.find('.map-switch .follow-crew').dataset.id,'1');
  await g.click('.map-switch .follow-crew');
  assert.equal(g.find('.map-pin.objective').dataset.id,'County depot');
  assert.ok(g.find('.map-pin.my-crew.objective'));
  const before=g.saved();
  await g.click('.fold-places>summary');
  g.find('.fold-places>summary').dispatchEvent(new g.window.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
  assert.equal(g.find('.fold-places').open,false);
  assert.equal(g.saved(),before);
});

test('campaign pointers target known clues and the current wave, never an unseen site or paid command',async t=>{
  const g=await play(t);
  const {VacancyFrontUI:ui,VacancyFronts:F,FrontArt:art}=g.window;
  let s=camp();
  const run=(op,arg)=>{s=apply(s,F.quote(s,s.survivors[0],op,arg));};
  run('start');
  const goal=zone=>ui.fieldGoal(s,s.survivors[0],zone);
  const before=JSON.stringify(s);
  for(const [zone,target,to] of [['base','roads','go/roads'],['roads','threat0','see/threat0'],['site0','mission0','see/mission0']]){
    const plan=goal(zone);
    assert.ok(art.features(s,zone).find(place=>place.id===plan.target));
    assert.equal(plan.target,target);
    assert.equal(plan.to,to);
    assert.equal(plan.clues,0);
  }
  assert.equal(JSON.stringify(s),before);
  run('scout','0');
  assert.equal(goal('site0').title,'Choose a mission');
  assert.equal(goal('roads').clues,1);
  assert.notEqual(goal('roads').target,'threat0');
  s.fronts.attack={who:0,wave:1,at:s.minute+20,target:14,crew:[],breaches:0};
  assert.equal(goal('base').target,'post'+F.defense(s).post);
  assert.equal(goal('site0').to,'see/watch');
  assert.match(goal('base').title,/Wave 2/);
  s.fronts.attack=null;
  s.fronts.evidence=[0,1,2,3,4,5];
  assert.match(goal('base').hint,/\+2 defense/);
  s.fronts.stock.food=0;
  s.fronts.npcs.forEach(n=>n.job='idle');
  assert.equal(goal('base').to,'see/crew');
  s.colony.displaced=true;
  assert.equal(goal('base'),null);
});

test('close camera covers the display, fit keeps all sites between the instruments',async t=>{
  const g=await play(t);
  const {yardCamera}=g.window.VacancyFrontUI;
  for(const [w,h] of [[320,568],[390,844],[740,375],[1280,800],[1024,1024]]){
    const a=117,b=h-152;
    const fit=yardCamera(w,h,a,b,false);
    assert.ok(fit.x>=-0.01&&fit.y>=a-0.01);
    assert.ok(fit.x+960*fit.scale<=w+.01&&fit.y+640*fit.scale<=b+.01);
    for(const pos of [{x:478,y:607},{x:431,y:170},{x:827,y:116},{x:95,y:532}]){
      const {x,y,scale}=yardCamera(w,h,a,b,true,pos);
      assert.ok(scale*640>=h-.01&&scale*960>=w-.01);
      assert.ok(x+pos.x*scale>=0&&x+pos.x*scale<=w);
      assert.ok(y+pos.y*scale>=a&&y+pos.y*scale<=b);
    }
  }
});
