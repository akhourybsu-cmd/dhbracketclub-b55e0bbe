import assert from 'node:assert/strict';
import test from 'node:test';
import { E } from './vacancy-spare.mjs';
import { launch,now } from './vacancy-host.mjs';

async function room(t,place='Motel office',setup=()=>{}){
  const state=E.apply(E.create({now,seed:111}),{
    type:'createSurvivor',playerId:'sam',name:'Sam',background:'guide',strength:'Intelligence'
  },now);
  setup(state);
  const g=await launch(t,{save:JSON.stringify(state)});
  const w=g.window;
  let walker;
  Object.defineProperties(w.HTMLElement.prototype,{clientWidth:{get:()=>390},clientHeight:{get:()=>650}});
  w.WebGLRenderingContext=class {};
  w.VacancyStreetRenderer.create=()=>({load(){},draw(t,x,y,z,person){walker=person;}});
  await g.click('[data-arrival=enter]');
  await g.click('.walk-open');
  await g.click('.walk-routes');
  await g.click('.walk-direct[data-id="'+place+'"]');
  const key=name=>w.document.dispatchEvent(new w.KeyboardEvent('keydown',{key:name,bubbles:true}));
  return {...g,view:()=>walker,key};
}

test('a single room canvas follows each sign, then restores the original position and input',async t=>{
  const {click,key,find,saved,advance,view,window,state}=await room(t);
  const p=view();
  const canvas=find('.map-stage canvas');
  Object.assign(p,{x:-2,z:0});
  await advance(state().minute+1);
  assert.ok(find('.walk-enter[data-counter="0"]'));
  key('e');
  assert.ok(find('.walk-sheet .walk-rack'));
  assert.equal(view().counter,0);
  await click('.walk-switch [data-id="2"]');
  assert.equal(view().counter,2);
  assert.equal(canvas,find('.walk-lens canvas'));
  await advance(state().minute+1);
  const before=saved();
  assert.equal(view().counter,2);
  await click('.walk-sheet [data-action=story]');
  assert.ok(find('.drawer[data-panel=story]'));
  key('Escape');
  assert.equal(view().counter,2);
  await click('.walk-switch [data-id="1"]');
  assert.equal(view().counter,1);
  assert.equal(window.document.querySelectorAll('.walk-puzzles button').length,3);
  await click('.walk-puzzles [data-id=water]');
  assert.ok(find('.fd-work'));
  key('Escape');
  assert.equal(find('.walk-sheet').dataset.panel,'desk');
  key('Escape');
  assert.equal(view(),p);
  assert.deepEqual([view().x,view().z,view().counter],[-2,0,undefined]);
  assert.equal(canvas,find('.map-stage canvas'));
  assert.equal(saved(),before);
});

test('work order details open and fold away without joining, even after a host update',async t=>{
  const {click,find,key,refresh,saved,window}=await room(t);
  const before=saved();
  await click('.walk-spot[data-id=board]');
  await click('.walk-stub[data-id=cistern]');
  assert.ok(find('.walk-order'));
  await click('.walk-sheet [data-action=walk-details]');
  assert.ok(find('.drawer .shift-scene'));
  assert.equal(window.document.querySelector('.walk-sheet'),null);
  await refresh();
  key('Escape');
  assert.ok(find('.walk-order'));
  key('Escape');
  assert.ok(find('.walk-stub[data-id=cistern]'));
  await click('.drawer-close');
  assert.equal(find('.walk-jobs').dataset.id,'Motel office');
  assert.equal(saved(),before);
});

test('the daybook takes the newest shift from the server and leaves it unread until opened and dismissed',async t=>{
  const {click,find,state,refresh,saved,advance}=await room(t);
  await click('.walk-spot[data-id=journal]');
  assert.match(find('.walk-rack').textContent,/First page/);
  const active=E.apply(state(),{type:'join',playerId:'sam',missionId:'cistern'},now);
  await refresh(JSON.stringify(active));
  await advance(active.runs.cistern.endsAt);
  const after=saved();
  const report=find('.walk-stub[data-action=report]');
  assert.ok(state().reports.some(r=>r.id===report.dataset.id));
  await click('.drawer-close');
  assert.equal(saved(),after);
  await click('.walk-spot[data-id=journal]');
  await click('.walk-stub[data-action=report]');
  assert.equal(find('.drawer[data-panel=report]').dataset.item,report.dataset.id);
  assert.equal(saved(),after);
  await click('.drawer-close');
  assert.notEqual(saved(),after);
});

test('an object inspected on foot points to the live quote and never presses a transaction button',async t=>{
  const g=await room(t,'Garage',s=>{s.colony.town.levels.trade=2;s.survivors[0].salvage=42;});
  const before=g.saved();
  await g.click('.walk-spot[data-id=trade]');
  const item=g.state().colony.town.shop.stock.at(-1);
  await g.click('#prop-trade-'+item);
  await g.click('.walk-sheet [data-action=hub-place]');
  assert.ok(g.find('.walk-found .cart-inspect').open);
  assert.equal(g.window.document.activeElement,g.find('.walk-found'));
  assert.equal(g.find('.walk-found [data-id=buy]').dataset.target.split('/')[0],item);
  await g.click('.walk-return');
  assert.equal(g.find('.walk-jobs').dataset.id,'Garage');
  assert.equal(g.saved(),before);
});

test('Board is reachable again after signing up and a tab change drops old navigation history',async t=>{
  const g=await room(t);
  await g.click('.walk-spot[data-id=board]');
  await g.click('.walk-stub[data-id=cistern]');
  const sign='.walk-switch [data-id="0"]';
  assert.equal(g.find(sign).getAttribute('aria-pressed'),'false');
  await g.click('.drawer-foot [data-action=join]');
  assert.ok(g.state().runs.cistern);
  await g.click(sign);
  assert.ok(g.find('.walk-stub[data-id=cistern]'));
  await g.click('.walk-stub[data-id=cistern]');
  await g.click('.walk-switch [data-id="2"]');
  g.key('Escape');
  assert.ok(g.find('.walk-jobs'));
});

test('a ferry sign replacing the battery job is actionable without changing the old order',async t=>{
  const g=await room(t,'Garage');
  await g.click('.walk-spot[data-id=depot]');
  const s=g.state();
  s.colony.van=true;
  await g.refresh(JSON.stringify(s));
  const sign='.walk-switch [data-id="0"]';
  assert.equal(g.find('.walk-sheet').dataset.item,'depot');
  assert.equal(g.find(sign).getAttribute('aria-pressed'),'false');
  await g.click(sign);
  assert.equal(g.find('.walk-sheet').dataset.item,'ferry');
  assert.equal(g.find(sign).getAttribute('aria-pressed'),'true');
});

test('phone Back folds the site inspection first, then the briefing, then resumes walking',async t=>{
  const g=await room(t,'Garage');
  const back=async()=>{
    const event=new Promise(resolve=>g.window.addEventListener('popstate',resolve,{once:true}));
    g.window.history.back();
    await event;
  };
  await g.click('.walk-spot[data-id=depot]');
  await g.click('[data-action=walk-details]');
  await g.click('.drawer .inspect-site');
  await back();
  assert.ok(g.find('.drawer .inspect-site[aria-expanded=false]'));
  await back();
  assert.equal(g.find('.walk-sheet').dataset.item,'depot');
  await back();
  assert.equal(g.find('.walk-jobs').dataset.id,'Garage');
});

test('All jobs brings the three puzzles back to the office counter',async t=>{
  const g=await room(t);
  await g.click('.walk-spot[data-action=desk]');
  await g.click('.walk-puzzles [data-id=water]');
  await g.click('.drawer-foot [data-action=desk]');
  assert.equal(g.find('.walk-sheet').dataset.panel,'desk');
  g.key('Escape');
  assert.ok(g.find('.walk-jobs'));
});
