import assert from 'node:assert/strict';
import test from 'node:test';
import { E } from './vacancy-spare.mjs';
import { launch, now } from './vacancy-host.mjs';

const desk = globalThis.VacancyDesk;
const puzzles = globalThis.VacancyDeskPuzzles;
const act = (s, action) => E.apply(s, {playerId:'a', ...action}, s.syncedAt);
const solve = (s, kind) => puzzles.solve(desk.board(s, s.survivors[0], kind));

function start() {
  let s = E.create({now, seed:1550});
  for (const [playerId, name] of [['a', 'Ava'], ['b', 'Bee']]) {
    s = act(s, {type:'createSurvivor', playerId, name, background:'guide', strength:'Intelligence'});
  }
  return s;
}

async function open(t, s) {
  const g = await launch(t, {save:JSON.stringify(s), member:'a'});
  await g.click('[data-arrival=enter]');
  await g.click('.nav-item[data-id=board]');
  await g.click('.board-view [data-action=desk]');
  return g;
}

const openKeys = '.drawer [data-action=desk-open][data-id=keys]';
const cell = i => '.drawer [data-action=desk-play][data-id="' + i + '"]';

async function fileKeys(g) {
  const moves = solve(g.state(), 'keys');
  await g.click(openKeys);
  for (const d of moves) await g.click(cell(parseInt(d,16)));
  await g.click('.drawer [data-action=desk-submit]');
}

test('shaving the last minute off a shift opens its own report from the receipt', async t => {
  let s = act(start(), {type:'join', missionId:'pantry'});
  s = E.sync(s, s.syncedAt + (s.runs.pantry.endsAt - s.minute - 1) * 60000);
  const g = await open(t, s);
  await fileKeys(g);
  const after = g.state();
  assert.equal(after.runs.pantry, undefined);
  assert.equal(after.survivors[0].desk.last.minutes, 1);
  const report = after.reports.find(r => r.dispatchId === s.runs.pantry.dispatchId);
  assert.equal(g.find('.fd-result').dataset.id, String(report.id));
  await g.click('.fd-result');
  assert.match(g.find('.drawer[data-panel=report]').textContent, /Pantry/i);
});

test('filing while short a crossing partner changes the due time only and tracks a cancellation', async t => {
  const initial = start();
  const s = act(initial, E.station(initial, 'a', 'pump', 'intake').action);
  const g = await open(t, s);
  assert.match(g.find('.fd-ticket').textContent, /One more volunteer.*start time stays fixed/);
  await fileKeys(g);
  const {departsAt, endsAt} = g.state().runs.pump;
  assert.equal(departsAt, s.runs.pump.departsAt);
  assert.equal(endsAt, s.runs.pump.endsAt - 5);
  assert.match(g.find('.fd-receipt').textContent, /One more volunteer/);
  await g.advance(departsAt);
  assert.match(g.find('.fd-receipt').textContent, /Did not depart/);
  assert.doesNotMatch(g.find('.fd-receipt').textContent, /min saved/);
  assert.equal(g.find('.fd-result').dataset.id, String(g.state().reports[0].id));
});

test('the last stamp can unlock a page even when neither reward is due', async t => {
  const s = [...desk.kinds, 'route', 'water'].reduce((state, kind) => {
    const p = state.survivors[0];
    return act(state, {type:'desk', kind, ticket:String(desk.serial(p,kind)),
      shift:desk.quote(state,p).shift, moves:solve(state,kind)});
  }, start());
  const g = await open(t, s);
  assert.match(g.find(openKeys).textContent, /Last stamp/);
  assert.match(g.find('.fd-card').textContent, /No payout on this card.*Page 2\/12/);
  await fileKeys(g);
  assert.match(g.find('.fd-receipt').textContent, /No payout on this card.*noon.*already got/);
  assert.equal(g.state().survivors[0].salvage, s.survivors[0].salvage);
  assert.equal(g.state().colony.supplies, s.colony.supplies);
  assert.equal(g.state().survivors[0].desk.cards, 2);
});

test('a dead end offers a reversible hint with keyboard focus and no server writes', async t => {
  const g = await open(t, start());
  const before = g.saved();
  await g.click(openKeys);
  await g.click(cell(0));
  await g.click(cell(6));
  await g.click('.drawer [data-action=desk-hint]');
  assert.match(g.find('.fd-clue').textContent, /Undo 2 moves/);
  await g.click('.drawer [data-action=desk-undo]');
  await g.click('.drawer [data-action=desk-hint]');
  assert.match(g.find('.fd-clue').textContent, /Undo 1 move/);
  assert.equal(g.window.document.activeElement.dataset.action, 'desk-undo');
  await g.click('.drawer [data-action=desk-undo]');
  await g.click('.drawer [data-action=desk-hint]');
  assert.match(g.find('.fd-clue').textContent, /Follow the star/);
  assert.equal(g.saved(), before);
});
