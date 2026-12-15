import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { launch, now } from './vacancy-host.mjs';

for (const part of 'calendar county world pace loot shop raid-puzzles raids calls line requests patch desk-puzzles desk engine'.split(' ')) {
  await import('../supabase/functions/_shared/vacancy-' + part + '.js');
}
const E = globalThis.ColonyEngine;
function crew(xp=5) {
  let s = E.create({now,seed:1550});
  for (const playerId of ['a','b']) {
    s=E.apply(s,{type:'createSurvivor',playerId,name:'Sal',background:'cook',strength:'Intelligence'},now);
  }
  s.survivors[0].xp=xp;
  return E.apply(s,{type:'join',missionId:'garden',playerId:'a'},now);
}
const arrive = async (t,s,member='a',sounds=[]) => {
  const g=await launch(t,{save:JSON.stringify(s),member,sounds});
  assert.equal(g.window.document.querySelector('#reward-stage').childElementCount,0);
  await g.click('[data-arrival=enter]');
  return g;
};
const popup = '[data-moment=promotion]';
const done = s => E.sync(s,s.syncedAt+(s.runs.garden.endsAt-s.minute)*60000);

test('offline promotion is one personal, keyboard accessible reveal, independent of journal read status',async t=>{
  const earned=done(crew());
  const other=await arrive(t,earned,'b');
  assert.equal(other.window.document.querySelector(popup),null);
  const cues=[];
  const g=await arrive(t,earned,'a',cues);
  const {document}=g.window;
  const card=g.find(popup);
  assert.equal(card.getAttribute('aria-modal'),'true');
  assert.match(card.textContent,/Level 1.*Level 2.*\+1 point.*Energy refilled/);
  assert.equal(g.find('.moment-xp').querySelectorAll('i').length,6);
  assert.equal(document.activeElement.id,'moment-title');
  const key = k => document.dispatchEvent(new g.window.KeyboardEvent('keydown',{key:k,bubbles:true,cancelable:true}));
  key('Tab');
  assert.equal(document.activeElement.dataset.reward,'upgrade');
  await g.advance(g.state().minute+1);
  assert.equal(g.find(popup),card);
  assert.equal(cues.filter(c=>c==='level').length,1);
  key('Escape');
  await setImmediate();
  assert.equal(document.querySelector(popup),null);
  assert.equal(g.state().survivors[0].points,1);
  assert.equal(g.state().survivors[0].promotion,undefined);
  assert.equal(g.find('#app').hasAttribute('inert'),false);
  const next=await arrive(t,g.state());
  assert.equal(next.window.document.querySelector(popup),null);
  await next.openReport();
  assert.match(next.find('.report-receipt .promotion').textContent,/Sal reached level 2/);
  assert.equal(next.window.document.querySelector(popup),null);
});

test('a live level waits for a puzzle, opens training without spending, and shows the actual quarter gained',async t=>{
  const s=crew();
  const g=await arrive(t,s);
  await g.click('.operations [data-action=desk]');
  await g.click('[data-action=desk-open][data-id=keys]');
  await g.click('.vd-square:enabled');
  await g.advance(s.runs.garden.endsAt);
  assert.equal(g.window.document.querySelector(popup),null);
  assert.equal(g.find('[data-action=desk-undo]').disabled,false);
  await g.click('.drawer-close');
  await g.click('[data-reward=upgrade]');
  assert.equal(g.state().survivors[0].points,1);
  assert.equal(g.window.document.activeElement.textContent.includes('Training'),true);
  await g.click('[data-action=upgrade][data-id=Energy]');
  const success=g.find('[data-moment=upgrade]');
  assert.match(success.textContent,/Max energy.*4 → 4¼/);
  assert.equal(g.state().survivors[0].points,0);
  await g.click('[data-reward=dismiss]');
  await g.advance(g.state().minute+1);
  assert.equal(g.window.document.querySelector('[data-moment]'),null);
});

test('an ordinary XP gain or a request completion makes a single short receipt only for the worker',async t=>{
  const s=crew(0);
  const g=await arrive(t,s);
  await g.advance(s.runs.garden.endsAt);
  assert.match(g.find('[data-moment=practice]').textContent,/\+1 XP.*1\/6 to level 2/);
  assert.equal(g.find('#app').hasAttribute('inert'),false);
  await g.click('[data-reward=dismiss]');
  await g.advance(g.state().minute+1);
  assert.equal(g.window.document.querySelector('[data-moment]'),null);
  const friend=await arrive(t,s,'b');
  await friend.advance(s.runs.garden.endsAt);
  assert.equal(friend.window.document.querySelector('[data-moment]'),null);
  const req=globalThis.VacancyRequests.cards(s).find(c=>c.id==='camp');
  s.colony.requests.camp.progress=req.target-1;
  const c=await arrive(t,s);
  await c.advance(s.runs.garden.endsAt);
  assert.ok(c.find('[data-moment=request]').textContent.includes(req.title));
});

test('a second device can clear the level card and an older read marker never clears a new one',async t=>{
  const s=done(crew());
  const g=await arrive(t,s);
  const reportId=s.survivors[0].promotion.reportId;
  const closed=E.apply(s,{type:'dismissPromotion',playerId:'a',reportId},s.syncedAt);
  await g.refresh(JSON.stringify(closed));
  assert.equal(g.window.document.querySelector(popup),null);
  const newer=structuredClone(closed);
  Object.assign(newer.survivors[0],{level:3,points:2,promotion:{reportId:'r84',missionId:'depot',from:2,level:3}});
  await g.refresh(JSON.stringify(newer));
  assert.match(g.find(popup).textContent,/Level 3/);
  const key='vacancy:level-seen:club.a:'+s.colony.established;
  g.window.localStorage.setItem(key,reportId);
  g.window.dispatchEvent(new g.window.StorageEvent('storage',{key}));
  assert.match(g.find(popup).textContent,/Level 3/);
  g.window.dispatchEvent(new g.window.CustomEvent('vacancy-access-lost',{detail:'Sign in'}));
  assert.equal(g.window.document.querySelector(popup),null);
  assert.match(g.find('#app').textContent,/Colony unavailable/);
});
