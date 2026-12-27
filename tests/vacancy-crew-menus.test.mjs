import assert from 'node:assert/strict';
import test from 'node:test';
import { E } from './vacancy-spare.mjs';
import { launch, now } from './vacancy-host.mjs';

async function register(t) {
  let s=E.create({now,seed:550});
  for(const playerId of ['Sam','Ro']){
    s=E.apply(s,{type:'createSurvivor',playerId,name:playerId,background:'guide',strength:'Intelligence'},now);
  }
  s=E.apply(s,{type:'join',playerId:'Ro',missionId:'depot'},now);
  Object.assign(s.survivors[0],{points:1,energy:2.75,health:3,pack:{mint:1,coffee:1,bandage:1}});
  const g=await launch(t,{save:JSON.stringify(s),member:'Sam'});
  await g.click('[data-arrival=enter]');
  await g.click('.nav-item[data-id=survivors]');
  return g;
}

test('roster stubs open my pack or a teammate’s current post without taking an action',async t=>{
  const g=await register(t);
  const snapshot=g.saved();
  const d=g.window.document;
  assert.equal(d.querySelectorAll('.crew-stubs [data-action=my-character]').length,1);
  assert.equal(d.querySelector('.crew-pass button'),null);
  await g.click('.crew-stubs [data-action=my-character]');
  g.find('.pack-tabs [data-id=pack][aria-pressed=true]');
  await g.click('[data-action=inspect-find][data-id=coffee]');
  assert.equal(g.find('.provision-preview').textContent,'Energy 2¾ → 4 / 4');
  await g.click('[data-action=inspect-find][data-id=bandage]');
  assert.equal(g.find('.provision-preview').textContent,'Health 3 → 4 / 4');
  await g.click('.drawer-close');
  await g.click('.crew-stubs [data-action=mission][data-id=depot]');
  g.find('.drawer[data-panel=mission][data-item=depot]');
  assert.equal(g.saved(),snapshot);
});

test('training notes show real role examples and quarter steps without spending points',async t=>{
  const g=await register(t);
  await g.click('.crew-pass[data-id=Sam]');
  const snapshot=g.saved();
  const note='.crew-stat [data-project$=Charisma]';
  await g.click(note+' summary');
  assert.equal(g.find(note).open,true);
  const ferry=E.MISSIONS.find(m=>m.id==='ferry');
  assert.ok(g.find(note).textContent.includes(ferry.roles.find(r=>r.stat==='Charisma').name));
  const amt=g.window.VacancyPack.amount;
  const value=g.state().survivors[0].stats.Charisma;
  assert.ok(g.find(note).textContent.includes(amt(value)+' → '+amt(value+.25)));
  assert.equal(g.window.document.querySelector('.crew-stat details button'),null);
  assert.equal(g.saved(),snapshot);
  await g.click('.crew-stat [data-action=upgrade][data-id=Charisma]');
  assert.equal(g.state().survivors[0].stats.Charisma,value+.25);
  assert.equal(g.state().survivors[0].points,0);
});
