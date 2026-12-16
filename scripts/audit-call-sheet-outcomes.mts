// Independent audit cohorts. Avoid aggregating them into a single error rate.
// node --import tsx scripts/audit-call-sheet-outcomes.mts
import assert from "node:assert/strict";
import { defaultPlan, generateRoster, starterBook } from "../supabase/functions/_shared/call-sheet/book.ts";
import {
  ENGINE_VERSION,
  scorebook,
  simulateGame,
  type SnapEvent,
} from "../supabase/functions/_shared/call-sheet/engine.ts";
import { hashY } from "../supabase/functions/_shared/call-sheet/spatialGeometry.ts";
import { interferenceSpot } from "../supabase/functions/_shared/call-sheet/flight.ts";
const team = (id: string) => ({
  id,
  name: id,
  roster: generateRoster(id),
  book: starterBook(),
  plan: defaultPlan(),
});
const input = { home: team("Bay"), away: team("Ridge"), rulesVersion: ENGINE_VERSION, seed: "football" } as const;
const counts = {
  regular: 4000,
  postseason: 1000,
  regularOT: 0,
  playoffOT: 0,
  ties: 0,
  events: 0,
  spikes: 0,
  kneels: 0,
  retained: 0,
  misses: 0,
};
const flags = {
  games: 2400,
  interference: 0,
  accepted: 0,
  holding: 0,
  liveOffside: 0,
  grounding: 0,
  runoff: 0,
  declinedHolds: 0,
  offsets: 0,
};
function checkSnap(e: SnapEvent) {
  const a = e.after,
    b = e.before;
  if (a.phase === "snap") {
    assert.ok(a.down >= 1 && a.down <= 4 && a.yard > 0 && a.yard < 100 && a.lineToGain <= 100);
    assert.ok(a.toGo === a.lineToGain - a.yard && a.toGo > 0);
    assert.ok(Math.abs(a.ballHash ?? 0) <= 1);
  }
  if (e.outcome === "kneel" && b.phase === "snap") {
    counts.kneels++;
    assert.equal(e.points, 0);
  }
  if (e.outcome === "spike") {
    counts.spikes++;
    assert.ok(a.clock > 0);
  }
  if (!e.counted || a.offense !== b.offense || a.phase !== "snap" || b.phase !== "snap") return;
  if (e.outcome === "incomplete" || e.outcome === "throwaway") {
    counts.misses++;
    assert.equal(a.ballHash, b.ballHash);
  } else if (["complete", "run", "sack", "scramble"].includes(e.outcome)) {
    counts.retained++;
    const expected = Math.max(23.57, Math.min(29.73, e.geometry!.dead!.y));
    assert.ok(Math.abs(hashY(a) - expected) < 0.001);
  }
}
function checkFlag(e: SnapEvent) {
  const p = e.penalty;
  if (e.clock?.runoff) flags.runoff++;
  if (!p) return;
  if (p.name === "Pass interference") {
    flags.interference++;
    if (p.disposition === "accepted") flags.accepted++;
    const depth = p.spot! - e.before.yard;
    assert.ok(depth > 1 && depth <= 100 - e.before.yard);
    assert.equal(interferenceSpot(e.geometry?.pass, p.contactAt!, depth), depth);
  }
  if (p.name === "Defensive holding") {
    flags.holding++;
    if (e.geometry?.pass) assert.ok(p.contactAt! < e.geometry.pass.releasedAt);
  }
  if (p.name === "Offside" && p.contactAt === 0) flags.liveOffside++;
  if (p.name === "Intentional grounding") flags.grounding++;
  if (p.disposition === "offsetting") {
    flags.offsets++;
    if ([1, 3].includes(e.before.period) && e.after.clock === 0)
      assert.ok(!e.clock?.reason.includes("Untimed"));
  }
  if (
    p.name === "Offensive holding" &&
    p.disposition === "declined" &&
    e.before.period === 4 &&
    e.after.clock <= 300
  ) {
    flags.declinedHolds++;
    assert.ok(!["running", "ready"].includes(e.clock!.restart));
  }
}
for (const postseason of [false, true]) {
  for (let i = 0; i < (postseason ? counts.postseason : counts.regular); i++) {
    const gameId = (postseason ? "post-" : "reg-") + i;
    const { state, events } = simulateGame({ ...input, postseason, gameId }, false);
    assert.equal(state.phase, "final", gameId);
    assert.deepEqual(scorebook(events).score, state.score, gameId);
    if (state.period >= 5) counts[postseason ? "playoffOT" : "regularOT"]++;
    if (state.score.home === state.score.away) {
      assert.ok(!postseason, gameId);
      counts.ties++;
    }
    counts.events += events.length;
    for (const event of events) checkSnap(event);
  }
}
console.log(JSON.stringify(counts));
for (let i = 0; i < flags.games; i++) {
  const { events } = simulateGame({ ...input, gameId: "audit-" + i }, false);
  for (const event of events) checkFlag(event);
}
console.log(JSON.stringify(flags));
