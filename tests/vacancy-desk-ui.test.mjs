import assert from 'node:assert/strict';
import test from 'node:test';
import { launch, now } from './vacancy-host.mjs';

for (const part of 'calendar county world pace loot shop raid-puzzles raids calls line requests patch desk-puzzles desk engine'.split(' ')) {
  await import('../supabase/functions/_shared/vacancy-' + part + '.js');
}
const E = globalThis.ColonyEngine;
const playerId = 'a';
function start() {
  return E.apply(E.create({ now, seed:1550 }), {
    type:'createSurvivor', playerId, name:'Ava', background:'guide', strength:'Intelligence'
  }, now);
}

async function file(game, kind, afterFirstMove) {
  const s = game.state();
  const board = game.window.VacancyDesk.board(s, s.survivors[0], kind);
  const moves = game.window.VacancyDeskPuzzles.solve(board);
  await game.click('.drawer [data-action=desk-open][data-id=' + kind + ']');
  for (const [i, cell] of [...moves].entries()) {
    await game.click('.drawer [data-action=desk-play][data-id="' + parseInt(cell,16) + '"]');
    if (i === 0 && afterFirstMove) await afterFirstMove();
  }
  await game.click('.drawer [data-action=desk-submit]');
  return game.find('.drawer[data-panel=desk-receipt]').textContent;
}

test('a returning crew does not interrupt a desk puzzle or lose its stamp', async t => {
  const shift = E.apply(start(), { type:'join', missionId:'garden', playerId }, now);
  const game = await launch(t, { save:JSON.stringify(shift), member:playerId });
  await game.click('[data-arrival=enter]');
  await game.click('.operations [data-action=desk]');
  const receipt = await file(game, 'keys', async () => {
    await game.advance(shift.runs.garden.endsAt);
    assert.equal(game.state().runs.garden, undefined);
  });
  assert.match(receipt, /1\/3 stamps/);
  assert.match(receipt, /No active shift/);
  assert.equal(game.state().survivors[0].desk.last.minutes, 0);
  assert.equal(game.state().reports.length, 1);
});

test('the board offers off-duty jobs, unique stamps and a saved story with no spoilers', async t => {
  const s = start();
  const game = await launch(t, { save:JSON.stringify(s), member:playerId });
  async function open(g) {
    await g.click('[data-arrival=enter]');
    await g.click('.nav-item[data-id=board]');
    await g.click('.board-view [data-action=desk]');
  }
  await open(game);
  const back = () => game.click('.drawer [data-action=desk]');
  assert.match(await file(game, 'water'), /1\/3 stamps/);
  await back();
  assert.match(await file(game, 'water'), /Already stamped/);
  await back();
  assert.match(await file(game, 'keys'), /2\/3 stamps/);
  await back();
  assert.match(await file(game, 'route'), /Card complete.*bus ticket/);
  assert.equal(game.state().survivors[0].energy, s.survivors[0].energy);
  assert.equal(game.state().survivors[0].salvage, s.survivors[0].salvage + 1);
  assert.equal(game.state().colony.supplies, s.colony.supplies + 1);
  const reload = await launch(t, { save:game.saved(), member:playerId });
  await open(reload);
  await reload.click('.drawer [data-action=desk-book]');
  assert.match(reload.find('.fd-note').textContent, /bus ticket/);
  assert.equal(reload.window.document.querySelectorAll('.fd-note').length, 1);
  assert.doesNotMatch(reload.find('.drawer').textContent, /ticket punch/);
});
