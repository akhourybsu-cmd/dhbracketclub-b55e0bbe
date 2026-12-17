import '../supabase/functions/_shared/vacancy-calendar.js';
import '../supabase/functions/_shared/vacancy-county.js';
import '../supabase/functions/_shared/vacancy-world.js';
import '../supabase/functions/_shared/vacancy-pace.js';
import '../supabase/functions/_shared/vacancy-loot.js';
import '../supabase/functions/_shared/vacancy-shop.js';
import '../supabase/functions/_shared/vacancy-raids.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import '../supabase/functions/_shared/vacancy-calls.js';
import '../supabase/functions/_shared/vacancy-line.js';
import '../supabase/functions/_shared/vacancy-requests.js';
import '../supabase/functions/_shared/vacancy-patch.js';
import '../supabase/functions/_shared/vacancy-engine.js';

const E = globalThis.ColonyEngine;

const now = Date.UTC(2026, 11, 3, 14);
const act = (state, type, fields) => E.apply(state, { type, ...fields }, now);
const advance = (state, minutes) => act(state, 'advance', { minutes });

function survivor(state, id, background, strength = 'Strength') {
  return act(state, 'createSurvivor', { playerId: id, name: id, background, strength });
}

function crew(seed = 42) {
  let state = E.create({ seed, now });
  state = survivor(state, 'EJ', 'mechanic');
  state = survivor(state, 'Alex', 'guide');
  return survivor(state, 'Jo', 'medic');
}

test('depot holds, camp assist, repeatable report, and the playable van payoff', () => {
  let state = crew();
  const first = { playerId: 'EJ', missionId: 'depot', role: 'repair' };
  assert.equal(E.forecast(state, 'depot', 'EJ', 'repair').checks[0].odds, 3 / 6);
  state = act(state, 'join', first);
  assert.equal(E.availableSupplies(state), 6);
  assert.equal(E.availableEnergy(state, 'EJ'), 2);
  state = act(state, 'leave', first);
  assert.equal(E.availableSupplies(state), 7);
  state = act(state, 'join', first);
  state = act(state, 'join', { playerId: 'Alex', missionId: 'depot', role: 'route' });
  assert.equal(E.forecast(state, 'depot').checks[0].odds, 5 / 6);
  state = act(state, 'assist', { playerId: 'Jo', missionId: 'depot' });
  const offline = E.sync(state, now + 150 * 60_000);
  state = advance(state, 150);
  assert.deepEqual(state.reports, offline.reports);
  assert.equal(state.reports.length, 1);
  assert.equal(state.reports[0].outcome, 'Costly success');
  assert.equal(state.colony.battery, true);
  assert.equal(state.colony.supplies, 6);
  assert.equal(state.colony.awareness, 1);
  assert.equal(E.status(state, 'install').phase, 'open');
  state = act(state, 'join', { playerId: 'Jo', missionId: 'install' });
  state = advance(state, 40);
  assert.equal(state.colony.van, true);
  assert.equal(state.colony.battery, false);
  assert.equal(E.status(state, 'install').phase, 'locked');
});

test('the clock charges once at midnight and preserves an unfunded crew’s pledges', () => {
  let state = crew();
  state = act(state, 'join', E.station(state,'EJ','pump','intake').action);
  assert.equal(E.availableSupplies(state), 5);
  state = advance(state, 45);
  assert.equal(state.reports[0].outcome, 'Did not depart');
  assert.equal(E.availableSupplies(state), 7);
  assert.equal(E.availableEnergy(state, 'EJ'), 4);
  state = act(state, 'join', { playerId: 'EJ', missionId: 'pantry' });
  state = advance(state, 25);
  assert.equal(state.colony.pantryDay, 1);
  state = advance(state, 720 - state.minute);
  assert.equal(state.colony.supplies, 7);
  assert.equal(E.availableEnergy(state, 'EJ'), 4);
  state = advance(state, 720);
  assert.equal(state.colony.supplies, 4);
  assert.equal(state.colony.lastUpkeep.paid, 3);
  assert.equal(state.reports.filter(r => r.missionId === 'upkeep').length, 1);
});

test('a missed rescue allows the same member a newcomer at dawn and preserves the old report', () => {
  let state = crew();
  const old = state.survivors[0];
  old.condition = 'Stranded';
  old.rescueBy = state.minute + 1;
  state = advance(state, 1);
  assert.equal(state.survivors[0].condition, 'Lost');
  const next = state.survivors[0].successorAt;
  assert.throws(() => survivor(state, 'EJ', 'guide'), /newcomer can arrive/);
  state = advance(state, next - state.minute);
  assert.equal(E.canReplace(state, 'EJ'), true);
  state = act(state, 'createSurvivor', { playerId: 'EJ', name: 'Remy', background: 'guide', strength: 'Strength' });
  assert.equal(state.survivors.filter(p => p.id === 'EJ').length, 1);
  assert.equal(state.survivors.find(p => p.id === 'EJ').name, 'Remy');
  assert.ok(state.reports.some(r => r.outcome === 'Survivor lost' && r.crew.includes('EJ')));
});
