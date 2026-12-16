import assert from 'node:assert/strict';
import test from 'node:test';
import { E } from './vacancy-spare.mjs';

const calendar = globalThis.ColonyCalendar;
const minute = 60_000;
function motel(zone, now) {
  const state = E.create({ now, seed: 120 });
  calendar.attach(state, zone, now);
  return E.apply(state, { type: 'createSurvivor', playerId: 'a', name: 'Jo',
    background: 'mechanic', strength: 'Charisma' }, now);
}

test('a jump from 23:59 to 01:00 settles the prior night once and opens funded projects', () => {
  const now = Date.UTC(2026, 8, 6, 3);
  const s = motel('America/Santiago', now);
  const p = s.survivors[0];
  p.energy = 0;
  p.health = 2;
  s.colony.pantryDay = 1;
  const refill = s.minute + 60;
  assert.equal(E.nextRefill(s.minute, s), refill);
  assert.equal(E.nextRefill(refill - 1, s), refill);
  assert.equal(E.clock(refill, s), 'Day 2 · 1:00 AM');
  s.colony.town.pending.trade = refill;
  const before = E.sync(s, now + 59 * minute);
  assert.equal(before.survivors[0].energy, 0);
  assert.equal(before.colony.lastUpkeep, null);
  const paid = E.sync(before, now + 60 * minute);
  assert.deepEqual(paid, E.sync(s, now + 60 * minute));
  assert.equal(paid.colony.lastUpkeep.paid, 1);
  assert.equal(paid.colony.supplies, 6);
  assert.equal(paid.survivors[0].energy, p.maxEnergy);
  assert.equal(paid.survivors[0].health, 3);
  assert.equal(paid.colony.town.levels.trade, 2);
  assert.equal(E.nextRefill(refill, paid), refill + 11 * 60);
  const noon = E.sync(paid, now + 12 * 60 * minute);
  assert.equal(noon.reports.filter(r => r.missionId === 'upkeep').length, 1);
  assert.equal(noon.survivors[0].health, 4);
});

test('an unrelated event at the second midnight cannot charge or refill the motel again', () => {
  const now = Date.UTC(2026, 10, 1, 3);
  const s = motel('America/Havana', now);
  const first = s.minute + 60;
  const repeated = first + 60;
  assert.equal(E.clock(first, s), E.clock(repeated, s));
  s.colony.battery = true;
  s.colony.batteryDryAt = repeated;
  const paid = E.sync(s, now + 60 * minute);
  const working = E.apply(paid, { type: 'join', playerId: 'a', missionId: 'garden' }, paid.syncedAt);
  const done = E.sync(working, now + 120 * minute);
  assert.equal(E.status(done, 'install').phase, 'open');
  assert.equal(done.survivors[0].energy, 3);
  assert.equal(done.colony.supplies, 5);
  assert.equal(done.reports.filter(r => r.missionId === 'upkeep').length, 1);
  assert.equal(E.nextRefill(first, s), repeated + 720);
});

test('a missing scheduled minute lands on the first valid minute of the new interval', () => {
  const s = motel('America/New_York', Date.UTC(2026, 2, 8, 6, 45));
  assert.equal(calendar.next(s.minute, s, 1440, 150), s.minute + 15);
  assert.equal(E.nextRefill(s.minute, s), s.minute + 9 * 60 + 15);
  const island = motel('Australia/Lord_Howe', Date.UTC(2026, 9, 3, 13, 30));
  assert.equal(E.nextRefill(island.minute, island), island.minute + 690);
});
