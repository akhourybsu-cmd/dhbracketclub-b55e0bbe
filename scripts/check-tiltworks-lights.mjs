// node scripts/check-tiltworks-lights.mjs [--webkit]
// Run the actual canvas renderer at phone size, without a server or game account.
// Captures use the same legal controls in both modes. No canned awards or frames.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, webkit } from "@playwright/test";
import { build } from "esbuild";

const engine = process.argv.includes("--webkit") ? webkit : chromium;
const dir = process.env.TILT_OUTPUT ?? await mkdtemp(join(tmpdir(), "tilt-lights-"));
await mkdir(dir, { recursive: true });
const bundle = await build({
  stdin: {
    contents: `export * from "./src/lib/tiltworks/game.ts";
      export * from "./src/lib/tiltworks/render.ts";
      export { HZ } from "./src/lib/tiltworks/types.ts";`,
    resolveDir: process.cwd(),
  },
  define: { "import.meta.env.DEV": "false" },
  bundle: true, globalName: "tableQA", format: "iife", write: false, target: "es2022",
});

function capture(reduced) {
  const { createGame, tickGame, createRenderer, HZ } = globalThis.tableQA;
  const canvas = document.querySelector("canvas");
  const renderer = createRenderer(canvas);
  const shots = {};
  const awards = [];
  const state = [];
  function frame(g, name, time = g.tick * 1000 / HZ) {
    renderer.draw(g, { attract: g.phase === "attract", reduced, charge: g.charge, time });
    shots[name] = canvas.toDataURL().split(",")[1];
    state.push([g.tick, g.phase, g.score, g.balls.map(b => [b.where, b.x, b.y, b.vx, b.vy])]);
  }

  const idle = createGame("attract");
  frame(idle, "attract", 0);
  frame(idle, "departure", 4800);

  function play(g, controls, snapshots) {
    const last = Math.max(...Object.keys(snapshots).map(Number));
    renderer.draw(g, { reduced, time: 0 });
    for (let tick = 0; tick < last; tick++) {
      tickGame(g, { left: false, right: false, charge: 0, launch: 0, nudge: 0, ...controls(tick) });
      renderer.sample?.(g);
      for (const e of g.events) {
        if (e.tick === g.tick && ["skill", "pop", "sling", "jackpot", "super"].includes(e.type)) {
          awards.push(e.id ? e.type + "/" + e.id : e.type);
        }
      }
      if (snapshots[g.tick]) frame(g, snapshots[g.tick]);
    }
  }

  const pull = power => t => ({
    charge: t < 240 ? power * (t + 1) / 240 : 0,
    launch: t === 240 ? power : 0,
  });
  play(createGame(), pull(1), { 240: "charged", 291: "plunge", 1032: "sling" });
  play(createGame(), pull(0.5), { 1094: "skill", 1136: "bumper" });

  // Hold both feeds, send the right ball up Trestle first, then take
  // Express with the left. Once they settle, flip early into Station 13.
  play(createGame("multi"), t => ({
    right: t < 1200 || t >= 1408,
    left: t < 1700 || (t >= 1908 && t < 4300) || t >= 4460,
  }), {
    1200: "cradled", 1450: "ramp", 1536: "jackpot", 2100: "both-routes",
    4560: "super", 4672: "sendoff",
  });
  renderer.dispose();
  return { shots, awards, state };
}

const browser = await engine.launch({
  executablePath: engine === chromium && existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : engine.executablePath(),
});
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2,
  });
  await page.setContent(`<meta name="viewport" content="width=device-width, initial-scale=1">
    <canvas style="width:354px;height:710px"></canvas>`);
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  const normal = await page.evaluate(capture, false);
  const reduced = await page.evaluate(capture, true);
  for (const [mode, run] of Object.entries({ normal, reduced })) {
    for (const [name, png] of Object.entries(run.shots)) {
      await writeFile(join(dir, mode + "-" + name + ".png"), Buffer.from(png, "base64"));
    }
  }
  console.log("Captures", dir);
  // Compare only frames within the same browser run. No device-specific goldens.
  assert.ok(normal.shots.attract !== normal.shots.departure, "Attract needs moving lights");
  assert.ok(reduced.shots.attract === reduced.shots.departure, "Reduced attract must stay still");
  assert.ok(normal.shots.super !== reduced.shots.super, "Super should have a quieter presentation");
  assert.deepEqual(normal.state, reduced.state, "Motion settings changed play");
  assert.deepEqual(normal.awards, reduced.awards);
  for (const cue of ["skill", "sling", "pop", "jackpot/ramp", "jackpot/orbit", "super"]) {
    assert.ok(normal.awards.some(key => key === cue || key.startsWith(cue + "/")), "Missing " + cue);
  }
  console.log("PASS", engine.name(), "attract, reduced motion, plunger, impacts, route jackpots and Super");
} finally {
  await browser.close();
}
