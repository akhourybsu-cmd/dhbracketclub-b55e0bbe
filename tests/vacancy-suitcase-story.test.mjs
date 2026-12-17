import assert from 'node:assert/strict';
import test from 'node:test';
import { E } from './vacancy-spare.mjs';
import { launch, now } from './vacancy-host.mjs';

const { VacancyDesk: desk, VacancyDeskPuzzles: puzzles } = globalThis;
function rooms() {
  let s = E.create({now, seed:13});
  for (const name of ['Kit','Lee']) {
    s = E.apply(s, {type:'createSurvivor', playerId:name, name, background:'guide', strength:'Intelligence'}, now);
  }
  return s;
}
function file(s, kind) {
  const p = s.survivors[0];
  return E.apply(s, {type:'desk', playerId:p.id, kind, ticket:String(desk.serial(p,kind)),
    shift:desk.quote(s,p).shift, moves:puzzles.solve(desk.board(s,p,kind))}, s.syncedAt);
}
const card = s => desk.kinds.reduce(file,s);

test('each full card adds one entry to the same personal story at the desk and in the Journal', async t => {
  let s = rooms();
  const g = await launch(t,{save:JSON.stringify(s)});
  const pages = data => g.window.VacancyDeskUI.pages(data.survivors[0]);
  const journal = id => g.window.VacancyStory.book(s,id).byId.suitcase.entries;
  for (let i = 0; i <= 13; i++) {
    const log = pages(s);
    assert.equal(log.length, Math.min(i,12));
    assert.equal(journal('Lee').length, 0);
    assert.deepEqual(journal('Kit').map(entry => entry.lines[0]), log);
    if (i < 12) assert.doesNotMatch(log.join(' '), /Dear Bobby|peach pie/);
    if (i < 13) s = card(s);
  }
  const log = pages(s);
  assert.match(log[1], /star.*school bus/);
  assert.match(log[7], /eleven.*peaches/);
  assert.match(log[8], /twelfth.*ours/);
  assert.match(log[11], /star.*Dear Bobby.*Friday pie.*drove that bus.*peach pie/);
});

test('a returning clerk can read the ending from the receipt and reread the whole case without filing again', async t => {
  let s = rooms();
  for (let i = 0; i < 11; i++) s = card(s);
  s = file(file(s,'route'),'water');
  const g = await launch(t,{save:JSON.stringify(s)});
  await g.click('[data-arrival=enter]');
  await g.click('.nav-item[data-id=board]');
  await g.click('.board-view [data-action=desk]');
  assert.match(g.find('.fd-card').textContent,/Page 12\/12/);
  await g.click('.drawer [data-action=desk-open][data-id=keys]');
  for (const move of puzzles.solve(desk.board(s,s.survivors[0],'keys'))) {
    await g.click('.drawer [data-action=desk-play][data-id="' + parseInt(move,16) + '"]');
  }
  await g.click('.drawer [data-action=desk-submit]');
  assert.match(g.find('.drawer .fd-note').textContent,/12 \/ 12 · End.*Dear Bobby/);
  const before = g.saved();
  await g.click('.drawer [data-action=desk-book]');
  assert.equal(g.window.document.querySelectorAll('.fd-note').length,12);
  assert.doesNotMatch(g.find('.drawer-body').textContent,/another page/);
  await g.click('.drawer [data-action=desk]');
  assert.doesNotMatch(g.find('.fd-card').textContent,/suitcase|Page 13/);
  assert.equal(g.saved(),before);
});
