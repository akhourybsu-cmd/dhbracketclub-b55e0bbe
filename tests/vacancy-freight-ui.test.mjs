import assert from 'node:assert/strict';
import test from 'node:test';
import { E } from './vacancy-spare.mjs';
import { launch, now } from './vacancy-host.mjs';

const startOrder='.cargo-order summary';
const pay='.cargo-order button';
const selected='.cargo-note[data-project="reply-3"]';

async function freight(t,sent=0){
  const s=E.apply(E.create({now,seed:301}),{
    type:'createSurvivor',playerId:'a',name:'Jan',background:'dispatcher',strength:'Strength'
  },now);
  s.colony.supplies=40;
  s.colony.freight.sent=sent;
  const g=await launch(t,{save:JSON.stringify(s)});
  await g.click('[data-arrival=enter]');
  await g.click('.nav-item[data-id=journal]');
  assert.equal(g.find('.fold-archive').open,false);
  await g.click('.journal-desk > .cargo-ticket');
  return g;
}

async function refresh(g,supply){
  const changed=g.state();
  changed.minute++;
  if(supply!==undefined)changed.colony.supplies=supply;
  await g.refresh(JSON.stringify(changed));
}

test('receipt opens its own letter first and respects a closed letter through a colony refresh',async t=>{
  const g=await freight(t,46);
  await g.click(startOrder);
  await g.click(pay);
  await g.click('.drawer .cargo-ticket');
  assert.equal(g.find('.cargo-note'),g.find(selected));
  assert.match(g.find(selected+' p').textContent,/kettle/);
  assert.equal(g.find(selected).open,true);
  await g.click(selected+' summary');
  await refresh(g);
  assert.equal(g.find(selected).open,false);
  assert.equal(g.window.document.activeElement,g.find(selected+' summary'));
  await g.click('.trail-back');
  assert.equal(g.window.document.activeElement,g.find('.drawer .cargo-ticket'));
  await g.click('.drawer .cargo-ticket');
  assert.equal(g.find(selected).open,true);
  assert.equal(g.state().colony.freight.sent,51);
  assert.equal(g.state().colony.town.favors,1);
});

test('an open order keeps keyboard focus until the quote changes and then requires a new review',async t=>{
  const g=await freight(t);
  await g.click(startOrder);
  await refresh(g);
  assert.equal(g.window.document.activeElement,g.find(startOrder));
  g.find(pay).focus();
  await refresh(g);
  assert.equal(g.window.document.activeElement,g.find(pay));
  await refresh(g,39);
  assert.equal(g.find('.cargo-order').open,false);
  assert.equal(g.window.document.activeElement,g.find(startOrder));
  assert.match(g.find('.cargo-order').textContent,/leaves 34 available/);
  assert.equal(g.state().colony.freight.sent,0);
});

test('a lost reserve explains the pause in the open drawer and offers no stale spend button',async t=>{
  const g=await freight(t);
  await g.click(startOrder);
  g.find(pay).focus();
  await refresh(g,17);
  assert.equal(g.window.document.querySelector(pay),null);
  assert.equal(g.window.document.activeElement,g.find('.cargo-pause'));
  assert.match(g.find('.cargo-pause').textContent,/21 available supplies in reserve/);
  await refresh(g,40);
  assert.equal(g.window.document.activeElement,g.find(startOrder));
  assert.equal(g.find('.cargo-order').open,false);
  assert.equal(g.state().colony.freight.sent,0);
});
