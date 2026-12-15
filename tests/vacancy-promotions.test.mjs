import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

for (const part of 'calendar county world pace loot shop raid-puzzles raids calls line requests patch desk-puzzles desk engine'.split(' ')) {
  await import('../supabase/functions/_shared/vacancy-' + part + '.js');
}
const { ColonyEngine: E, VacancyDesk: D, VacancyDeskPuzzles: P } = globalThis;
const now = Date.UTC(2026, 11, 12, 14);
const act = (s, type, playerId, fields = {}) => E.apply(s, { type, playerId, ...fields }, s.syncedAt);
const later = (s, minutes) => E.sync(s, s.syncedAt + minutes * 60_000);
const join = (s, id, missionId) => act(s, 'join', id, { missionId });
const finish = (s, missionId) => later(s, s.runs[missionId].endsAt - s.minute);
const person = (s, id = 'a') => s.survivors.find(p => p.id === id);
const dismiss = (s, playerId, reportId) => act(s, 'dismissPromotion', playerId, { reportId });
const register = s => act(s, 'createSurvivor', 'a', { name:'Kit', background:'guide', strength:'Intelligence' });

function ready() {
  const s = register(E.create({ now, seed: 1234 }));
  person(s).xp = 5;
  return s;
}

test('browser and club agree on promotions without replaying old earned points', () => {
  const source = path => readFileSync(new URL(path, import.meta.url), 'utf8');
  assert.equal(source('../public/vacancy/engine.js'), source('../supabase/functions/_shared/vacancy-engine.js'));
  const old = ready();
  Object.assign(person(old), { level:4, points:3, xp:0 });
  const resumed = finish(join(old,'a','garden'),'garden');
  assert.equal(person(resumed).xp, 1);
  assert.equal(person(resumed).points, 3);
  assert.equal(person(resumed).promotion, undefined);
});

test('an offline return records promoted crew and assistant IDs even with identical names', () => {
  let s = ready();
  for (const id of ['b','c']) {
    s = act(s,'createSurvivor',id,{ name:'Kit', background:'guide', strength:'Intelligence' });
  }
  person(s,'c').xp = 5;
  s = act(join(join(s,'a','depot'),'b','depot'),'assist','c',{ missionId:'depot' });
  const returned = finish(s, 'depot');
  const reportId = returned.reports[0].id;
  const notice = { reportId, from:1, level:2, missionId:'depot' };
  assert.deepEqual(person(returned).promotion, notice);
  assert.equal(person(returned,'b').promotion, undefined);
  assert.deepEqual(person(returned,'c').promotion, notice);
  const replay = later(JSON.parse(JSON.stringify(returned)), 0);
  assert.deepEqual(replay, returned);
  const closed = dismiss(replay,'a',reportId);
  const expected = structuredClone(replay);
  delete person(expected).promotion;
  assert.deepEqual(closed, expected);
  assert.deepEqual(dismiss(closed,'a',reportId), closed);
  assert.deepEqual(person(closed,'c').promotion, notice);
  assert.throws(() => dismiss(closed,'outsider',reportId), /survivor/);
});

test('a stale close arriving as another mission finishes preserves the new promotion', () => {
  const first = finish(join(ready(),'a','pantry'), 'pantry');
  const oldId = person(first).promotion.reportId;
  person(first).xp = 5;
  const sent = join(first,'a','ferry');
  const end = sent.syncedAt + (sent.runs.ferry.endsAt - sent.minute) * 60_000;
  const second = E.apply(sent,{type:'dismissPromotion',playerId:'a',reportId:oldId},end);
  assert.deepEqual(second, E.sync(sent,end));
  const reportId = second.reports[0].id;
  assert.notEqual(reportId,oldId);
  assert.deepEqual(person(second).promotion,{ reportId, from:1, level:3, missionId:'ferry' });
  assert.equal(person(second).points,2);
  assert.equal(person(dismiss(second,'a',reportId)).promotion, undefined);
  assert.equal(person(dismiss(second,'a',reportId)).points,2);
});

test('a last-minute desk job that completes a shift immediately also records the promotion', () => {
  const signed = join(ready(),'a','garden');
  const s = later(signed, signed.runs.garden.endsAt - signed.minute - 1);
  const p = person(s);
  const solved = act(s,'desk','a',{ kind:'keys', ticket:'0', shift:D.quote(s,p).shift,
    moves:P.solve(D.board(s,p,'keys')) });
  assert.equal(solved.runs.garden,undefined);
  assert.equal(solved.minute,s.minute);
  assert.deepEqual(person(solved).promotion,{reportId:solved.reports[0].id,from:1,level:2,missionId:'garden'});
  assert.equal(person(solved).desk.last.minutes,1);
});

test('choosing an upgrade clears the notice and a successor never inherits it', () => {
  const s = finish(join(ready(),'a','pantry'),'pantry');
  for (const stat of ['Energy','Strength']) {
    const trained = act(s,'upgrade','a',{ stat });
    assert.equal(person(trained).points,0);
    assert.equal(person(trained).promotion, undefined);
  }
  assert.throws(() => act(s,'upgrade','a',{stat:'Luck'}), /skill/);
  assert.ok(person(s).promotion);
  Object.assign(person(s),{condition:'Lost',successorAt:s.minute});
  const replacement = register(s);
  assert.equal(person(replacement).level,1);
  assert.equal(person(replacement).promotion,undefined);
});

test('an upgrade racing a return spends the old point and preserves the fresh promotion', () => {
  const s = join(ready(),'a','garden');
  Object.assign(person(s), { level:2, points:1 });
  const returned = E.apply(s,{type:'upgrade', playerId:'a',stat:'Energy'},
    s.syncedAt + (s.runs.garden.endsAt - s.minute) * 60_000);
  assert.equal(person(returned).points,1);
  assert.equal(person(returned).maxEnergy,4.25);
  assert.deepEqual(person(returned).promotion,{reportId:returned.reports[0].id,from:2,level:3,missionId:'garden'});
});
