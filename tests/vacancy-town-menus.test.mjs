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

test('the cart balances queued refunds, distinguishes pack limits from a short purse and links to owned items',async t=>{
  const g=await town(t);
  const s=g.state(),p=s.survivors[0],id=s.colony.town.shop.stock.at(-1);
  const item=g.window.VacancyLoot.items[id];
  const buy='.cart-good [data-target^="'+id+'/"]';
  const card=()=>g.find(buy).closest('.cart-good');
  p.salvage=0;
  await g.refresh(JSON.stringify(s));
  assert.ok(g.find(buy).disabled);
  assert.ok(g.find(buy).textContent.includes('Need '+item.price+' more'));
  assert.ok(card().querySelector('summary').textContent.includes(g.window.VacancyPack.description(id)));
  p.salvage=99;
  p.pack[id]=9;
  await g.refresh(JSON.stringify(s));
  assert.ok(g.find(buy).disabled);
  assert.ok(g.find(buy).textContent.includes('Limit 9'));
  p.pack[id]=2;
  p.escortRefund=1;
  await g.refresh(JSON.stringify(s));
  const quote=card().querySelector('.cart-quote').textContent;
  assert.ok(quote.includes('99 → '+(100-item.price)+' scrap'));
  assert.ok(quote.includes('In pack · 2 → 3'));
  await g.click(buy);
  const paid=g.state().survivors[0];
  assert.equal(paid.salvage,100-item.price);
  assert.equal(paid.pack[id],3);
  assert.equal(card().querySelector('.cart-owned').dataset.id,'pack:'+id);
  assert.ok(card().querySelector('.cart-owned').textContent.includes('3 in pack'));
});

test('the 3D garage leaves the cart heading and first price visible on a short phone',async t=>{
  const g=await town(t);
  const root=g.find('#app');
  const counter=g.find('.town-sign');
  const layout=g.find('.town-layout');
  const button=g.find('.town-places [data-id=trade]');
  const room=g.window.document.createElement('div');
  room.className='world-room';
  room.style.position='sticky';
  room.getBoundingClientRect=()=>({right:390});
  Object.defineProperty(room,'offsetHeight',{value:170});
  root.prepend(room);
  g.find('.game-nav').getBoundingClientRect=()=>({width:390,top:670});
  Object.defineProperty(g.window,'innerWidth',{value:390});
  const calls=[];
  for(const [node,top] of [[layout,320],[counter,475]]){
    node.getBoundingClientRect=()=>({top,left:16});
    node.scrollIntoView=()=>calls.push([top,node.style.scrollMarginTop]);
  }
  g.find('.cart-good').getBoundingClientRect=()=>({bottom:850});
  g.window.VacancyHub.revealCart(root,button);
  // With the pinned scene, keeping the picker would hide the price.
  assert.deepEqual(calls,[[475,'176px']]);
  assert.equal(counter.style.scrollMarginTop,'');
  room.remove();
  g.window.VacancyHub.revealCart(root,button);
  assert.equal(calls[1][0],320);
});
