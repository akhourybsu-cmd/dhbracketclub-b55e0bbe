import assert from 'node:assert/strict';
import test from 'node:test';
import { E } from './vacancy-spare.mjs';
import { launch,now } from './vacancy-host.mjs';

const next='.walk-pager [data-id="+1"]',prev='.walk-pager [data-id="-1"]';
function motel(...neighbors){
  let s=E.create({now,seed:111});
  for(const id of ['Sam',...neighbors])s=E.apply(s,{
    type:'createSurvivor',playerId:id,name:id,background:'guide',strength:'Intelligence'
  },now);
  return s;
}
async function enter(t,s,room='Motel office'){
  const g=await launch(t,{save:JSON.stringify(s)});
  const w=g.window;
  Object.defineProperties(w.HTMLElement.prototype,{clientWidth:{get:()=>390},clientHeight:{get:()=>650}});
  w.WebGLRenderingContext=class {};
  w.VacancyStreetRenderer.create=()=>({load(){},draw(){}});
  await g.click('[data-arrival=enter]');
  await g.click('.walk-open');
  await g.click('.walk-routes');
  await g.click('.walk-direct[data-id="'+room+'"]');
  const key=key=>w.document.activeElement.dispatchEvent(new w.KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
  const ids=()=>Array.from(w.document.querySelectorAll('.walk-rack button'),el=>el.dataset.id);
  return {...g,ids,key};
}

test('the noticeboard pages through every visible job, with the same leaf after inspection and refresh',async t=>{
  const s=motel();
  const g=await enter(t,s);
  const before=g.saved();
  await g.click('.walk-spot[data-id=board]');
  const all=g.ids();
  assert.equal(all.length,3);
  assert.ok(all.includes('cistern'));
  assert.ok(g.find(prev).disabled);
  assert.ok(g.find('.walk-pager [data-action=nav][data-id=board]'));
  g.find('.walk-stub').focus();
  g.key('ArrowRight');
  const second=g.ids();
  assert.notDeepEqual(second,all);
  await g.click('.walk-stub');
  assert.ok(g.find('.walk-order'));
  g.key('Escape');
  assert.deepEqual(g.ids(),second);
  await g.refresh();
  assert.deepEqual(g.ids(),second);
  for(let page=1;page<20;page++){
    all.push(...g.ids());
    if(g.find(next).disabled)break;
    await g.click(next);
  }
  assert.deepEqual(all.sort(),E.MISSIONS.filter(m=>!m.line&&globalThis.VacancyWorld.visible(s,m)).map(m=>m.id).sort());
  assert.equal(g.saved(),before);
});

test('turning local orders clamps to the remaining jobs when the club finishes a delivery',async t=>{
  const s=motel();
  s.colony.town.short=['food','water','parts','materials'];
  const g=await enter(t,s);
  await g.click('.walk-jobs');
  assert.equal(g.ids().length,3);
  await g.click(next);
  assert.equal(g.ids().length,1);
  assert.ok(g.find(next).disabled);
  assert.ok(g.find('.walk-pager [data-action=walk-details]'));
  s.colony.town.short=['water','parts'];
  await g.refresh(JSON.stringify(s));
  assert.deepEqual(g.ids().sort(),['service-parts','service-water']);
  assert.equal(g.window.document.querySelector('.walk-pager'),null);
});

test('horizontal swipes turn Clinic leaves, never open a card, and ignore vertical, edge and multi-touch gestures',async t=>{
  const s=motel('June','Jo','Sal','Kit');
  s.survivors[1].name='Sam';
  const g=await enter(t,s,'Clinic');
  const before=g.saved();
  await g.click('.walk-spot[data-id=survivors]');
  const first=g.ids();
  assert.match(g.find('.walk-rack').textContent,/Sam · You/);
  assert.match(g.find('.walk-rack').textContent,/Sam · Key 2/);
  assert.equal(g.window.document.querySelectorAll('.walk-stub .wc-print').length,3);
  function swipe(x,y,dx,dy,count=1){
    const target=g.find('.walk-stub');
    const touch=(type,x,y)=>{
      const contact={identifier:1,clientX:x,clientY:y};
      target.dispatchEvent(new g.window.TouchEvent(type,{bubbles:true,cancelable:true,
        touches:type==='touchstart'?Array(count).fill(contact):[],changedTouches:[contact]}));
    };
    touch('touchstart',x,y);
    touch('touchend',x+dx,y+dy);
  }
  swipe(222,300,-100,-120);
  swipe(2,300,100,0);
  swipe(228,300,-100,0,2);
  assert.deepEqual(g.ids(),first);
  swipe(230,300,-120,1);
  assert.equal(g.ids().length,2);
  assert.deepEqual([...first,...g.ids()].sort(),['Jo','June','Kit','Sal','Sam']);
  g.key('ArrowLeft');
  assert.deepEqual(g.ids(),first);
  assert.equal(g.saved(),before);
});

test('the daybook includes the saved handover beyond the last 120, without reading it on a page turn',async t=>{
  let s=E.apply(motel(),{type:'join',playerId:'Sam',missionId:'cistern'},now);
  const advance=target=>E.sync(s,s.syncedAt+(target-s.minute)*60000);
  s=advance(s.runs.cistern.endsAt);
  const id=s.reports[0].id;
  s.colony.supplies=1000;
  s=advance(s.minute+125*1440);
  assert.ok(!s.reports.some(r=>r.id===id));
  const g=await enter(t,s);
  const before=g.saved();
  await g.click('.walk-spot[data-id=journal]');
  assert.ok(g.ids().includes(id));
  await g.click(next);
  assert.ok(!g.ids().includes(id));
  await g.click(prev);
  assert.equal(g.saved(),before);
  await g.click('.walk-stub[data-action=report][data-id="'+id+'"]');
  assert.equal(g.find('.drawer[data-panel=report]').dataset.item,id);
  assert.equal(g.saved(),before);
  await g.click('.drawer-close');
  assert.equal(g.state().survivors[0].reportRead.saved,undefined);
});
