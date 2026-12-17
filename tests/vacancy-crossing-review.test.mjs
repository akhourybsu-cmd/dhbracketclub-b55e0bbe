import assert from 'node:assert/strict';
import test from 'node:test';
import { E } from './vacancy-spare.mjs';
import { launch, now } from './vacancy-host.mjs';

async function station(t, players = ['a','b']) {
  let state = E.create({now,seed:17});
  for (const playerId of players) {
    state = E.apply(state, {type:'createSurvivor',playerId,name:'Lee',background:'guide',strength:'Intelligence'},now);
  }
  const game = await launch(t,{save:JSON.stringify(state),member:'a'});
  await game.click('[data-arrival=enter]');
  await game.click('.nav-item[data-id=board]');
  await game.click('[data-action=board-tier][data-id="3"]');
  await game.click('.mission-row[data-id=pump]');
  return game;
}
const review = '.drawer [data-action=cross-review]';
const sign = '.drawer [data-action=cross-sign]';
const role = '.drawer [data-action=cross-role][data-id=brace]';

test('a solo survivor sees the missing partner before spending a shift', async t => {
  const {find,window,state} = await station(t,['a']);
  assert.match(find('.drawer').textContent,/another club member/i);
  assert.equal(window.document.querySelector(review+', '+sign+', .drawer [data-action=join]'),null);
  assert.equal(state().runs.pump,undefined);
});

test('a new intake volunteer invalidates an open quote and cannot pass the risk back',async t=>{
  const {find,click,window,state,refresh} = await station(t);
  await click(review);
  assert.equal(window.document.querySelector(sign),null);
  await click(role);
  assert.match(find('#crossing-terms').textContent,/Key 1 \(you\)/);
  assert.match(find(sign).textContent,/accept the risk/);
  const original=state();
  assert.equal(original.runs.pump,undefined);
  const revised=E.apply(original,E.station(original,'b','pump','intake').action,now);
  await refresh(JSON.stringify(revised));
  assert.equal(window.document.querySelector(sign),null);
  assert.match(find('.crossing-slip').textContent,/Choose again/);
  await click(role);
  assert.match(find('#crossing-terms').textContent,/Key 2/);
  await click(sign);
  const booked=state();
  assert.equal(booked.runs.pump.crossingVolunteer,'b');
  assert.equal(booked.runs.pump.crew.length,2);
  const cancelled=E.apply(booked,{type:'leave',playerId:'b',missionId:'pump'},now);
  await refresh(JSON.stringify(cancelled));
  assert.equal(state().runs.pump,undefined);
  assert.equal(state().colony.supplies,7);
  assert.deepEqual(state().survivors.map(p=>p.energy),[4,4]);
  assert.match(find('.drawer').textContent,/Did not depart/i);
});
