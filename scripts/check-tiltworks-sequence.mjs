// Reproducible browser playthrough. Only the display clock is synthetic.
// No debug switch, score injection, dev controls, or reads of the game object.
import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "vite";

const video = process.argv.includes("--frames");
const dir = process.env.TILT_OUTPUT ?? (await mkdtemp(join(tmpdir(), "tilt-capture-")));
await mkdir(dir, { recursive: true });
console.log("Output", dir);
const cacheDir = await mkdtemp(join(tmpdir(), "tw-vite-"));
const server = await createServer({
  mode: "test",
  cacheDir,
  configFile: false,
  esbuild: { jsx: "automatic" },
  resolve: { alias: { "@": join(process.cwd(), "src") } },
  server: { host: "127.0.0.1", port: 0, hmr: false, watch: null },
  optimizeDeps: { entries: ["scripts/fixtures/tiltworks.html"] },
  logLevel: "error",
});
await server.listen();
const browser = await chromium.launch({
  executablePath: existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined,
});
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const failures = [];
  page.on("pageerror", (e) => {
    failures.push(e.message);
    console.error(e.message);
  });
  const cdp = await page.context().newCDPSession(page);
  await page.addInitScript(() => {
    let time = 1000,
      index = 0;
    const tasks = new Map();
    performance.now = () => time;
    window.requestAnimationFrame = (f) => {
      tasks.set(++index, f);
      return index;
    };
    window.cancelAnimationFrame = (id) => tasks.delete(id);
    window.nextFrame = (tick) => {
      time = 1000 + (tick * 1000) / 240;
      const calls = [...tasks.values()];
      tasks.clear();
      for (const f of calls) f(time);
    };
  });
  const open = async () => {
    await page.goto(new URL("scripts/fixtures/tiltworks.html", server.resolvedUrls.local[0]).href, {
      timeout: 120000,
      waitUntil: "domcontentloaded",
    });
    await page.waitForFunction(() => document.querySelector(".tw-play") !== null, null, {
      polling: 50,
      timeout: 60000,
    });
    await page.evaluate(async () => {
      await document.fonts.ready;
    });
    await page.waitForTimeout(480);
    console.log("Loaded", await page.title());
  };
  const click = (selector) => page.evaluate((sel) => document.querySelector(sel).click(), selector);
  const step = (now) => page.evaluate((t) => window.nextFrame(t), now);
  async function capture(name, format = "png") {
    const { data } = await cdp.send("Page.captureScreenshot", { format, quality: 94 });
    await writeFile(join(dir, name + "." + format), Buffer.from(data, "base64"));
  }
  await open();
  await click(".tw-sound");
  await step(0);
  await capture("attract");
  await click(".tw-options button:nth-child(2)");
  await click(".tw-drills button:first-child");
  const edges = new Map([
    [0, ["down", "Slash"]],
    [1200, ["up", "Slash"]],
    [1408, ["down", "Slash"]],
    [1540, ["down", "z"]],
    [2755, ["up", "z"]],
    [2963, ["down", "z"]],
    [4303, ["up", "z"]],
    [4463, ["down", "z"]],
  ]);
  const shots = new Map([
    [1150, "cradle"],
    [1460, "trestle"],
    [1580, "fork"],
    [1870, "wire"],
    [3060, "express"],
    [3240, "combo"],
    [3410, "lit"],
    [4650, "station"],
    [4880, "midnight"],
    [5000, "multiball"],
  ]);
  const times = [
    ...new Set([...edges.keys(), ...shots.keys(), ...Array.from({ length: 541 }, (_, i) => i * 10)]),
  ].sort((a, b) => a - b);
  const messages = new Set();
  for (const t of times) {
    await step(t);
    if (edges.has(t)) {
      const [action, key] = edges.get(t);
      await page.keyboard[action](key);
    }
    if (t % 40 === 0) messages.add(await page.locator(".tw-message").textContent());
    if (shots.has(t)) await capture(shots.get(t));
    if (video && t % 10 === 0) await capture("frame-" + String(t / 10).padStart(4, "0"), "jpeg");
  }
  console.log([...messages]);
  assert.ok([...messages].some((s) => s.includes("choose return")));
  assert.ok([...messages].some((s) => s.includes("Station 13 is lit")));
  assert.ok([...messages].some((s) => s.includes("Jackpot")));
  assert.ok(Number((await page.locator(".tw-points").innerText()).replace(/\D/g, "")) >= 110800);
  for (const key of ["z", "Slash"]) await page.keyboard.up(key);
  console.log("PASS legal keyboard combo and live score.");

  // Repeat from a fresh right feed using the browser's touch pipeline. The
  // player can let go of the shooting bat once the ball reaches the fork.
  await click('[aria-label="Repeat drill"]');
  const touchEdges = new Map(edges);
  touchEdges.set(1520, ["up", "Slash"]);
  for (const t of times) {
    await step(5400 + t);
    if (touchEdges.has(t)) {
      const [edge, key] = touchEdges.get(t);
      const down = edge === "down";
      await cdp.send("Input.dispatchTouchEvent", {
        type: down ? "touchStart" : "touchEnd",
        touchPoints: down ? [{ x: key === "z" ? 50 : 340, y: 773, id: 1 }] : [],
      });
    }
    if (t === 5000) {
      assert.match(await page.locator(".tw-message").textContent(), /Jackpot/);
      assert.ok(Number((await page.locator(".tw-points").innerText()).replace(/\D/g, "")) >= 110800);
      await capture("touch-multiball");
    }
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  console.log("PASS touch-zone combo through the fork, Express and Midnight.");
  await open();
  await click(".tw-play");
  let tick = 0,
    launches = 0;
  const run = async (n) => {
    while (n > 0) {
      const h = Math.min(34, n);
      tick += h;
      await step(tick);
      n -= h;
    }
  };
  // A short first pull must re-arm the same ball with a usable hint.
  await page.keyboard.down("Space");
  await run(34);
  await page.keyboard.up("Space");
  await run(32);
  assert.equal(await page.getAttribute(".tw-root", "data-phase"), "play");
  while (tick < 1200 && (await page.getAttribute(".tw-root", "data-phase")) !== "ready") await run(32);
  assert.match(await page.locator(".tw-message").textContent(), /Too soft.*50%/);
  assert.equal(await page.locator(".tw-counters b").textContent(), "Ball 1 / 3");
  await capture("short-pull");
  console.log("PASS short pull, power guidance and same-ball retry.");
  const turns = [];
  while (tick < 240 * 240) {
    const phase = await page.getAttribute(".tw-root", "data-phase");
    if (phase === "results") break;
    if (phase === "ready") {
      turns.push(await page.locator(".tw-counters b").textContent());
      await page.keyboard.down("Space");
      await run(235);
      if (!launches) await capture("plunger");
      await page.keyboard.up("Space");
      launches++;
      await run(32);
      // The clock is synthetic, but the HUD is still committed by React.
      // Wait for the plunge to paint before deciding if we can serve again.
      await page.waitForFunction(() => document.querySelector(".tw-root").dataset.phase === "play", null, {
        polling: 20, timeout: 5000,
      });
    } else await run(32);
  }
  // A hands-off full pull drains inside the save on this cabinet. Each
  // numbered ball receives exactly one replacement, never another save.
  assert.deepEqual(turns, [1, 2, 3].flatMap(n => Array(2).fill("Ball " + n + " / 3")));
  assert.equal(await page.getAttribute(".tw-root", "data-phase"), "results");
  await page.waitForTimeout(400);
  await capture("results");
  const stored = await page.evaluate(() =>
    Object.keys(localStorage).filter((k) => k.startsWith("dh:tiltworks:best:")),
  );
  assert.equal(stored.length, 1);
  assert.equal(await page.evaluate(key => localStorage.getItem(key), stored[0]), "31000");
  await click(".tw-play");
  await run(16);
  assert.equal(await page.getAttribute(".tw-root", "data-phase"), "ready");
  assert.deepEqual(failures, []);
  console.log(
    "PASS muted standard game,",
    launches,
    "launches, all three turns, completion, local best and Play Again.",
  );
} catch (error) {
  console.error(error);
  throw error;
} finally {
  await browser.close();
  await server.close();
  await rm(cacheDir, { recursive: true, force: true });
}
