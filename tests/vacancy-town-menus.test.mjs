import assert from 'node:assert/strict';
import test from 'node:test';
import {launch,now} from './vacancy-host.mjs';
import {E} from './vacancy-spare.mjs';

async function town(t){
  const s=E.apply(E.create({now,seed:937}),{type:'createSurvivor',playerId:'jo',name:'Jo',background:'cook',strength:'Dexterity'},now);
  s.colony.town.levels.trade=2;
  s.survivors[0].salvage=40;
  const g=await launch(t,{save:JSON.stringify(s)});
  await g.click('[data-arrival=enter]');
  await g.click('.nav-item[data-id=town]');
  await g.click('.town-places [data-id=trade]');
  return g;
}

test('counter controls route to the same service picker and retain keyboard focus without spending anything',async t=>{
  const g=await town(t);
  const old=g.saved();
  const selected=()=>g.find('.town-places [aria-pressed=true]').dataset.id;
  const next='.town-sign [data-counter-step="1"]';
  const key=key=>g.window.document.activeElement.dispatchEvent(new g.window.KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
  await g.click(next);
  assert.equal(selected(),'news');
  assert.equal(g.window.document.activeElement,g.find(next));
  key('ArrowRight');
  assert.equal(selected(),'depot');
  g.find('.town-places [aria-pressed=true]').focus();
  key('End');
  assert.equal(selected(),'news');
  key('Home');
  assert.equal(selected(),'depot');
  assert.equal(g.window.document.activeElement,g.find('.town-places [aria-pressed=true]'));
  const swipe=(x,y)=>{
    for(const [type,clientX,clientY] of [['pointerdown',175,100],['pointerup',x,y]]){
      const event=new g.window.MouseEvent(type,{clientX,clientY,bubbles:true});
      Object.assign(event,{pointerId:1,isPrimary:true});
      g.find('.town-sign').dispatchEvent(event);
    }
  };
  swipe(125,210);
  assert.equal(selected(),'depot');
  swipe(75,104);
  assert.equal(selected(),'bar');
  assert.equal(g.saved(),old);
});

test('inspecting an item previews the actual personal price and quantity without purchasing',async t=>{
  const g=await town(t);
  const old=g.saved();
  const id=g.find('.cart-good [data-id=buy]').dataset.target.split('/')[0];
  const price=g.window.VacancyLoot.items[id].price;
  await g.click('.cart-inspect summary');
  assert.ok(g.find('.cart-inspect').open);
  assert.ok(g.find('.cart-quote').textContent.includes('40 → '+(40-price)+' scrap'));
  assert.match(g.find('.cart-quote').textContent,/In pack · 0 → 1/);
  assert.equal(g.saved(),old);
  await g.click('.cart-good [data-id=buy]');
  assert.equal(g.state().survivors[0].salvage,40-price);
  assert.equal(g.state().survivors[0].pack[id],1);
  assert.match(g.find('.cart-quote').textContent,/In pack · 1 → 2/);
});
