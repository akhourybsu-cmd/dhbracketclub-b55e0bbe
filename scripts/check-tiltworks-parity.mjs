// node --import tsx scripts/check-tiltworks-parity.mjs
// Compare unminified server logic and minified browser logic without app auth,
// networking or a test database. Install Chromium and WebKit with Playwright.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { chromium, webkit } from "@playwright/test";
import { build } from "esbuild";
import * as game from "../supabase/functions/_shared/tiltworks/game.ts";
import * as replay from "../supabase/functions/_shared/tiltworks/replay.ts";

function play(engine = globalThis.tiltworks) {
  const { createGame, tickGame, CabinetTape, verifyCabinet } = engine;
  let seed = 182014;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  }
  const results = [];
  const snapshots = [];
  for (let i = 0; i < 8; i++) {
    const g = createGame();
    const tape = new CabinetTape();
    const c = { left: false, right: false, nudge: 0, launch: 0, charge: 0 };
    while (g.tick < 240 * 240 && g.phase !== "results") {
      c.launch = g.phase === "ready" ? 0.51 + random() * 0.49 : 0;
      if (g.tick % 15 === 0) {
        c.left = random() < 0.32;
        c.right = random() < 0.32;
      }
      tape.record(g.tick + 1, c);
      tickGame(g, c);
      if (g.tick % 60 === 0) {
        snapshots.push([
          g.score, g.tick, g.phase,
          ...g.balls.flatMap((b) => [b.x, b.y, b.vx, b.vy, b.spin]),
          ...g.bats.flatMap((b) => [b.angle, b.omega]),
        ]);
      }
    }
    const run = tape.finish(g);
    if (!run) throw new Error("Incomplete game " + i);
    results.push(verifyCabinet("fixture", run.events, run.summary));
  }
  return { results, snapshots };
}

const expected = play({ ...game, ...replay });
const bundle = await build({
  stdin: {
    contents: 'export * from "./src/lib/tiltworks/game.ts"; export * from "./src/lib/tiltworks/replay.ts";',
    resolveDir: process.cwd(),
  },
  bundle: true, globalName: "tiltworks", format: "iife", write: false, minify: true, target: "es2022",
});
for (const engine of [chromium, webkit]) {
  const browser = await engine.launch({
    executablePath: engine === chromium && existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : engine.executablePath(),
  });
  try {
    const page = await browser.newPage();
    await page.addScriptTag({ content: bundle.outputFiles[0].text });
    const actual = await page.evaluate(play);
    assert.deepEqual(actual.results, expected.results);
    assert.equal(actual.snapshots.length, expected.snapshots.length);
    for (const [i, sample] of actual.snapshots.entries()) {
      assert.deepEqual(sample, expected.snapshots[i], engine.name() + " diverged at sample " + i);
    }
    console.log("PASS", engine.name(), actual.results.length, "verified games,", actual.snapshots.length, "samples");
  } finally {
    await browser.close();
  }
}
