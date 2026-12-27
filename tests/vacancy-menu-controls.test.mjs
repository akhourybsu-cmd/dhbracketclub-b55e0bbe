import assert from 'node:assert/strict';
import test from 'node:test';
import {setImmediate} from 'node:timers/promises';
import {E} from './vacancy-spare.mjs';
import {launch,now} from './vacancy-host.mjs';

async function motel(t){
  let s=E.create({now,seed:1550});
  for(const id of ['a','b'])s=E.apply(s,{type:'createSurvivor',playerId:id,name:'Lee '+id,
    background:'guide',strength:'Intelligence'},now);
  const g=await launch(t,{save:JSON.stringify(s),member:'a'});
  await g.click('[data-arrival=enter]');
  const d=g.window.document;
  const key=async (selector,key)=>{
    const control=g.find(selector);
    control.focus();
    control.dispatchEvent(new g.window.KeyboardEvent('keydown',{bubbles:true,cancelable:true,key}));
    await setImmediate();
  };
  const swipe=async (selector,from,to,dy=0)=>{
    const control=g.find(selector);
    for(const [name,clientX] of [['touchstart',from],['touchend',to]]){
      const e=new g.window.Event(name,{bubbles:true,cancelable:true});
      const touch={clientX,clientY:name==='touchstart'?20:20+dy,identifier:1};
      Object.assign(e,{touches:[touch],changedTouches:[touch]});
      control.dispatchEvent(e);
    }
    await setImmediate();
  };
  return {...g,d,key,swipe};
}
const board='.nav-item[data-id=board]';
const open='.board-grid .mission-row';
const arrow='.file-turn button:last-child';

test('next and previous stay in Board order and filter, keep the original focus, and never book',async t=>{
  const g=await motel(t);
  const snapshot=g.saved();
  await g.click(board);
  await g.click('[data-action=board-tier][data-id="1"]');
  const order=Array.from(g.d.querySelectorAll(open),r=>r.dataset.id);
  assert.ok(order.length>=2);
  await g.click(open);
  for(const id of order){
    assert.equal(g.find('.drawer').dataset.item,id);
    assert.equal(g.find('.file-turn b').textContent,(order.indexOf(id)+1)+' / '+order.length);
    await g.click(arrow);
    assert.equal(g.find(arrow),g.d.activeElement);
  }
  await g.key(arrow,'ArrowLeft');
  assert.equal(g.find('.drawer').dataset.item,order.at(-1));
  await g.click('.drawer-close');
  assert.equal(g.d.activeElement,g.find(open));
  assert.equal(g.saved(),snapshot);
});

test('a club refresh removes a closed file from Can join and clears browsing after booking',async t=>{
  const g=await motel(t);
  await g.click(board);
  await g.click('[data-action=board-tier][data-id="-1"]');
  await g.click(open+'[data-id=cistern]');
  g.find('.file-turn');
  const shift=E.apply(g.state(),{type:'join',playerId:'b',missionId:'pantry'},now);
  await g.refresh(JSON.stringify(shift));
  const count=g.d.querySelectorAll(open).length;
  assert.equal(g.find('.file-turn b').textContent.split(' / ')[1],String(count));
  await g.click('.drawer-foot [data-action=join]');
  assert.deepEqual(g.state().runs.cistern.crew.map(c=>c.playerId),['a']);
  assert.equal(g.d.querySelector('.file-turn'),null);
  assert.equal(g.find('.drawer').dataset.item,'cistern');
});

test('only deliberate horizontal swipes turn a file. Checkpoints and risky actions stay separate',async t=>{
  const g=await motel(t);
  const snapshot=g.saved();
  await g.click(board);
  await g.click(open+'[data-id=cistern]');
  const sheet=()=>g.find('.drawer').dataset.item;
  await g.swipe(arrow,200,110,140);
  await g.swipe(arrow,8,130);
  await g.swipe(arrow,100,121);
  await g.swipe('.drawer-foot [data-action=join]',200,100);
  await g.key('.drawer-foot [data-action=join]','ArrowRight');
  assert.equal(sheet(),'cistern');
  await g.swipe(arrow,220,100);
  assert.notEqual(sheet(),'cistern');
  await g.swipe(arrow,90,200);
  assert.equal(sheet(),'cistern');
  await g.click('.drawer-close');
  await g.click('.nav-item[data-id=map]');
  await g.click('.shift-cue');
  assert.equal(g.d.querySelector('.file-turn'),null);
  assert.equal(g.saved(),snapshot);
});

test('motel tabs, navigation and survivor tabs move by touch and keyboard without an extra confirmation',async t=>{
  const g=await motel(t);
  const snapshot=g.saved();
  await g.click('.hud-item.resource');
  const selected='.motel-tabs [aria-pressed=true]';
  await g.swipe(selected,190,90);
  assert.equal(g.find(selected).dataset.id,'stores');
  await g.key(selected,'End');
  assert.equal(g.find(selected).dataset.id,'town');
  assert.equal(g.d.activeElement,g.find(selected));
  await g.click('.drawer-close');
  await g.key('.nav-item[data-id=map]','End');
  assert.equal(g.find('.game-nav [aria-current]').dataset.id,'journal');
  await g.swipe('.nav-item[data-id=journal]',120,190);
  assert.equal(g.find('.game-nav [aria-current]').dataset.id,'survivors');
  await g.click('.crew-current');
  await g.key('.pack-tabs [aria-pressed=true]','ArrowRight');
  assert.equal(g.find('.pack-tabs [aria-pressed=true]').dataset.id,'pack');
  assert.equal(g.saved(),snapshot);
});

test('the dock restores each screen’s scroll without serializing any club data',async t=>{
  const g=await motel(t);
  g.window.scrollTo=({top})=>{g.window.scrollY=top;};
  await g.click(board);
  g.window.scrollY=480;
  await g.click('.nav-item[data-id=survivors]');
  assert.equal(g.window.scrollY,0);
  await g.click('.crew-filters [data-id=free]');
  g.window.scrollY=125;
  await g.click(board);
  assert.equal(g.window.scrollY,480);
  await g.click('.nav-item[data-id=survivors]');
  assert.equal(g.window.scrollY,125);
  assert.equal(g.find('.crew-filters [aria-pressed=true]').dataset.id,'free');
  await g.click('.nav-item[data-id=survivors]');
  assert.equal(g.window.scrollY,0);
});
