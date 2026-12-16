// Node 22+. Probe the recorded film independently of the renderer.
// Run with node scripts/audit-call-sheet-film.mts
import assert from "node:assert/strict";
import { generateRoster, defaultPlan, starterBook } from "../supabase/functions/_shared/call-sheet/book.ts";
import { simulateGame, type GameInput } from "../supabase/functions/_shared/call-sheet/engine.ts";

const team = (id: string) => ({ id, name: id, plan: defaultPlan(), book: starterBook(), roster: generateRoster(id) });
const game: GameInput = { rulesVersion: 5, gameId: "kicks", seed: "", home: team("Bay"), away: team("Ridge") };
const counts = {
  games: 100, events: 0, kickoffs: 0, placekicks: 0, onside: 0, puntMuffs: 0, tryReturns: 0,
  tackle: 0, deflection: 0, assist: 0, passes: 0, endZoneReleases: 0, retainedSpots: 0, incompletions: 0,
};
for (let i = 0; i < counts.games; i++) {
  const input = { ...game, seed: "film-" + i };
  const film = simulateGame(input), headless = simulateGame(input, false);
  assert.deepEqual(film.state, headless.state, input.seed);
  for (const [index, event] of film.events.entries()) {
    const { outcome, participants, before, after, ball, actors, geometry, credits } = event;
    const label = input.seed + " #" + event.seq + " " + outcome;
    counts.events++;
    assert.deepEqual(credits, headless.events[index].credits, label);
    assert.deepEqual(geometry, headless.events[index].geometry, label);
    if (!event.counted) continue;
    const roster = new Map(actors.map(a => [a.id, a]));
    assert.equal(roster.size, 22, label);
    for (const { path } of [...actors, ball]) {
      assert.equal(path[0][0], 0, label);
      assert.equal(path.at(-1)![0], 1, label);
      for (const [n, [t, x, y]] of path.entries())
        assert.ok(x >= (geometry?.pass && before.direction === 1 ? -10 : 0) && x <= (geometry?.pass && before.direction === -1 ? 110 : 100) && y >= 0 && y <= 53.3 && (!n || path[n-1][0] <= t), label);
    }
    const held = ball.control!.filter(c => c.kind === "held");
    for (const { holder } of held) assert.ok(holder && roster.has(holder), label);
    if (outcome === "kickoff" || outcome === "freeKick") {
      counts.kickoffs++;
      const kick = actors.filter(a => a.side === before.offense && a.id !== participants.kicker);
      const yard = (x: number) => before.direction === 1 ? x : 100 - x;
      const zone = actors.filter(a => a.side !== before.offense && yard(a.path[0][1]) >= 65 && yard(a.path[0][1]) <= 70);
      assert.equal(kick.length, 10, label);
      assert.ok(kick.every(a => yard(a.path[0][1]) === 60), label);
      assert.ok(zone.length >= 9 && zone.filter(a => yard(a.path[0][1]) === 65).length >= 7, label);
      const landing = ball.control!.find(c => c.kind === "held" || c.kind === "dead")!.t;
      for (const { path } of [...kick, ...zone]) {
        assert.ok(path.some(([t]) => t === landing), label);
        for (const [t, x, y] of path) if (t <= landing) assert.ok(x === path[0][1] && y === path[0][2], label);
      }
    }
    if (["fieldGoal", "missedFieldGoal", "extraPoint"].includes(outcome)) {
      counts.placekicks++;
      assert.equal(held[0].holder, participants.holder, label);
    }
    if (geometry?.onside || participants.muffer) {
      counts.onside += Number(!!geometry?.onside);
      counts.puntMuffs += Number(!!participants.muffer);
      assert.equal(held.at(-1)?.holder, participants.recoverer, label);
      if (geometry?.onside)
        assert.equal(after.clock, Math.max(0, before.clock - geometry.onside.liveSeconds), label);
    }
    if (before.phase === "try" && event.scoringSide && event.scoringSide !== before.offense) {
      counts.tryReturns++;
      assert.equal(held.at(-1)!.holder, participants.returner, label);
      assert.equal(ball.path.at(-1)![1], before.direction === 1 ? 0 : 100, label);
    }
    const contacts = geometry?.contacts ?? [];
    assert.equal(contacts.length, credits.filter(c => ["passBreakups", "tackles", "assists"].includes(c.stat)).length, label);
    for (const { kind, player, at } of contacts) {
      counts[kind]++;
      assert.deepEqual(roster.get(player)!.path.find(([t]) => t === at[0]), at, label);
      assert.deepEqual(ball.path.find(([t]) => t === at[0]), at, label);
      if (kind === "deflection") assert.equal(ball.control!.find(c => c.kind === "dead")!.t, at[0], label);
    }
    if (geometry?.pass) {
      counts.passes++;
      const flight = ball.control!.findIndex(c => c.kind === "flight");
      assert.ok(flight >= 0, label);
      const [from, to] = ball.control!.slice(flight, flight + 2).map(c => ball.path.find(([t]) => t === c.t)![1]);
      const { release, touch, direction, passerContact } = geometry.pass;
      assert.equal(direction === "forward", touch[0] > release[0] || passerContact, label);
      const project = (depth: number) => before.direction === 1 ? before.yard + depth : 100 - before.yard - depth;
      assert.ok(Math.abs(from - project(release[0])) < 0.011 && Math.abs(to - project(touch[0])) < 0.011, label);
      if (before.yard + release[0] < 0) counts.endZoneReleases++;
      if (!passerContact && direction === "forward") assert.ok((to - from) * before.direction > 0, label);
    }
    if (outcome === "incomplete") {
      counts.incompletions++;
      assert.equal(before.ballHash, after.ballHash, label);
    }
    if (geometry?.dead && !["incomplete", "throwaway"].includes(outcome)) {
      const [, x, y] = ball.path.at(-1)!;
      assert.deepEqual([x,y], [geometry.dead.x,geometry.dead.y], label);
      if (before.phase === "snap" && after.phase === "snap" && before.drive === after.drive && outcome !== "kneel") {
        counts.retainedSpots++;
        const nextY = 26.65 + (after.ballHash ?? 0) * 3.08;
        assert.ok(Math.abs(nextY - Math.min(29.73, Math.max(23.57, y))) < 0.01, label);
      }
    }
  }
}
console.log(JSON.stringify(counts));
