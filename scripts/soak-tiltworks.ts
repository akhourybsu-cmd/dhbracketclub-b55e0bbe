// node --import tsx scripts/soak-tiltworks.ts
// Reproduce complete games from public controls, without bypassing any clocks.
import assert from "node:assert/strict";
import { createGame, tickGame } from "../src/lib/tiltworks/game";
import type { Controls } from "../src/lib/tiltworks/types";
import { HZ } from "../src/lib/tiltworks/types";

const initial = 128548;
let seed = initial;
function random() {
  seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
  return seed / 2 ** 32;
}
const stats: Record<string, number> = {};
let longest = 0,
  ticks = 0;
for (let i = 1; i <= 100; i++) {
  const g = createGame();
  const startSeed = seed;
  const c: Controls = { left: false, right: false, nudge: 0, launch: 0, charge: 0 };
  let settlements = 0;
  try {
    while (g.tick < HZ * 240 && g.phase !== "results") {
      // Half hands-off plunges including short pulls, half independent changing flipper holds.
      c.launch =
        g.phase === "ready" ? (i <= 50 && g.tick === 0 ? 0.375 + i * 0.002 : 0.51 + random() * 0.49) : 0;
      if (g.tick % 15 === 0 && i > 50) {
        c.left = random() < 0.32;
        c.right = random() < 0.32;
      }
      tickGame(g, c);
      ticks++;
      for (const e of g.events)
        if (e.tick === g.tick) {
          stats[e.type] = (stats[e.type] ?? 0) + 1;
          if (e.type === "bonus") assert.equal(++settlements, g.turn);
        }
      for (const b of g.balls) {
        assert.ok(Number.isFinite(b.x + b.y + b.z + b.vx + b.vy + b.spin));
        if (b.where === "field")
          assert.ok(b.x > 0 && b.x < g.table.width && b.y > 0 && b.y < g.table.height);
      }
      if (g.phase === "play") assert.ok(g.balls.some((b) => b.where !== "trough"));
    }
    assert.equal(g.phase, "results");
    assert.equal(settlements, 3);
    assert.equal(g.recovered, false);
    assert.ok(g.balls.every((b) => b.where === "trough"));
    longest = Math.max(longest, g.tick);
  } catch (error) {
    console.error({ game: i, startSeed, tick: g.tick, balls: g.balls });
    throw error;
  }
}
assert.equal(stats.results, 100);
assert.equal(stats.search ?? 0, 0, "A ball stalled. Inspect the search event coordinates.");
console.log({ initial, ticks, longest, stats });
