// Check the same snaps across the official scorebook, drive chart and film.
import assert from "node:assert/strict";
import { defaultPlan, generateRoster, starterBook } from "../supabase/functions/_shared/call-sheet/book.ts";
import { scorebook, simulateGame } from "../supabase/functions/_shared/call-sheet/engine.ts";
import {
  isRedZoneSnap, isTakeaway, changedOnDowns, teamNetYards,
} from "../supabase/functions/_shared/call-sheet/scorebook.ts";
import { drives, keyMatchup } from "../src/components/callSheet/filmData.ts";
import { driveMetrics } from "../src/components/callSheet/statistics.ts";

const side = (id: string) => ({ id, name: id, roster: generateRoster(id), book: starterBook(), plan: defaultPlan() });
const input = { home: side("Bay"), away: side("Ridge"), seed: "football", rulesVersion: 5 as const };
const totals = {
  games: 100, events: 0, drives: 0, trips: 0, downs: 0, takeaways: 0, cleanPasses: 0, penaltyFirsts: 0,
};
for (let i = 0; i < totals.games; i++) {
  const gameId = "film-" + i;
  const { events, state } = simulateGame({ ...input, gameId });
  totals.events += events.length;
  const stats = scorebook(events);
  assert.deepEqual(stats.score, state.score, gameId);
  const chart = drives(events);
  for (const id of ["home", "away"] as const) {
    const box = stats.teams[id], list = events.filter(e => e.before.offense === id);
    const report = driveMetrics(events, id);
    assert.equal(report.redTrips, box.redZoneTrips || 0, gameId);
    assert.equal(report.redTrips, new Set(list.filter(isRedZoneSnap).map(e => e.driveId)).size, gameId);
    assert.equal(report.turnovers, (box.interceptionsThrown || 0) + (box.fumblesLost || 0), gameId);
    const own = chart.filter(d => d.first.before.offense === id);
    assert.equal(own.length, report.total, gameId);
    assert.equal(own.reduce((n, d) => n + d.yards, 0), teamNetYards(box), gameId);
    totals.trips += report.redTrips;
    totals.drives += report.total;
    totals.penaltyFirsts += box.firstDownsByPenalty || 0;
  }
  for (const event of events) {
    const label = gameId + " #" + event.seq;
    if (changedOnDowns(event)) totals.downs++;
    if (isTakeaway(event)) {
      totals.takeaways++;
      assert.ok(!changedOnDowns(event), label);
    }
    if (event.turnover) assert.ok(changedOnDowns(event) || isTakeaway(event), label);
    if (event.pressureTime === null && ["complete", "incomplete", "interception"].includes(event.outcome)) {
      totals.cleanPasses++;
      const pair = keyMatchup(event);
      assert.equal(pair?.attack, event.participants.target, label);
      assert.equal(pair?.defense, event.participants.cover, label);
      assert.equal(pair?.kind, "coverage", label);
    }
  }
}
console.log(JSON.stringify(totals));
