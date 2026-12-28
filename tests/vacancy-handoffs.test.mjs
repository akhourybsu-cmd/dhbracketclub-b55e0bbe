import assert from 'node:assert/strict';
import test from 'node:test';
import {E} from './vacancy-spare.mjs';
import {launch,now} from './vacancy-host.mjs';

async function start(t,energy=3){
  const s=E.apply(E.create({now,seed:937}),{type:'createSurvivor',playerId:'jo',name:'Jo',background:'guide',strength:'Charisma'},now);
  s.colony.town.levels.trade=2;
  Object.assign(s.survivors[0],{energy,salvage:40,pack:{coffee:1,map:1}});
  Object.assign(s.survivors[0].goods,{parts:2,water:1});
  const g=await launch(t,{save:JSON.stringify(s)});
  await g.click('[data-arrival=enter]');
  return g;
}

test('the purchase slip opens the actual stack without buying or using it again',async t=>{
  const g=await start(t);
  await g.click('.nav-item[data-id=town]');
  await g.click('.town-places [data-id=trade]');
  const buy='.cart-good [data-id=buy]';
  const id=g.find(buy).dataset.target.split('/')[0];
  const item=g.window.VacancyLoot.items[id];
  const count=(g.state().survivors[0].pack[id]||0)+1;
  await g.click(buy);
  const paid=g.saved();
  assert.equal(g.find('.moment-balance').textContent,count+' packed · '+(40-item.price)+' scrap left');
  assert.equal(g.find('.moment-pack').dataset.item,id);
  await g.click('.moment-pack');
  assert.ok(g.find('.find-label').textContent.includes(item.name));
  assert.match(g.find('.find-label').textContent,/Just added/);
  assert.equal(g.saved(),paid);
  assert.equal(g.state().survivors[0].pack[id],count);
});

test('opening a new drawer retires any shortcut on the shop receipt',async t=>{
  const g=await start(t);
  await g.click('.nav-item[data-id=town]');
  await g.click('.town-places [data-id=trade]');
  await g.click('.cart-good [data-id=buy]');
  assert.ok(g.find('.moment-pack'));
  await g.click('.cart-good [data-action=my-character]');
  assert.equal(g.window.document.querySelector('.moment-pack'),null);
});

test('out of energy → check pocket → use → return to the same shift keeps every spend explicit',async t=>{
  const g=await start(t,0);
  await g.click('.nav-item[data-id=board]');
  await g.click('.board-panel [data-action=mission][data-id=depot]');
  const saved=g.saved();
  await g.click('.drawer-foot [data-id="pack:coffee"]');
  assert.match(g.find('.find-label').textContent,/Diner coffee/);
  assert.equal(g.saved(),saved);
  await g.click('.find-label [data-action=item]');
  const restored=g.saved();
  assert.equal(g.state().survivors[0].energy,2);
  await g.click('.drawer-foot [data-action=panel-back]');
  assert.match(g.find('.shift-terms').textContent,/Injury risk.*Motel holds 1 supply/);
  const odds=g.find('.shift-forecast .forecast-check strong').textContent;
  assert.ok(g.find('[data-action=join]').textContent.endsWith(odds));
  assert.equal(g.saved(),restored);
  await g.click('[data-action=join][data-id=depot]');
  assert.equal(g.state().runs.depot.crew.length,1);
  assert.match(g.find('.shift-ticket').textContent,/energy held/);
  await g.click('[data-action=leave]');
  assert.ok(!g.state().runs.depot?.crew.length);
  assert.equal(g.state().survivors[0].energy,2);
});

test('crate shortcuts focus the right counter without donating or offering empty stock',async t=>{
  const g=await start(t);
  const before=g.saved();
  for(const key of ['parts','water']){
    await g.click('.nav-item[data-id=survivors]');
    await g.click('.crew-pass[data-id=jo]');
    await g.click('.pack-tabs [data-id=pack]');
    assert.equal(g.window.document.querySelector('[data-crate=food]'),null);
    await g.click('[data-crate='+key+']');
    assert.equal(g.find('.walk-found [data-id=give]').dataset.target,key);
    assert.equal(g.saved(),before);
  }
});
