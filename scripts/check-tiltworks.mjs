// Chromium emulation. Performance reports software response in a local Vite
// fixture, not touch-to-photon latency or a physical phone benchmark.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, expect } from "@playwright/test";
import { createServer } from "vite";

const dir = await mkdtemp(join(tmpdir(), "tiltworks-"));
const cacheDir = await mkdtemp(join(tmpdir(), "tilt-vite-"));
const server = await createServer({
  mode:"test", cacheDir, optimizeDeps: { entries:["scripts/fixtures/tiltworks.html"] },
  server: { host: "127.0.0.1", port: 0, hmr: false, watch: null }, logLevel: "error",
});
let browser;
try {
  await server.listen();
  const fixture = server.resolvedUrls.local[0] + "scripts/fixtures/tiltworks.html";
  browser = await chromium.launch({ executablePath: existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined });
  const page = await browser.newPage({ viewport:{ width:390, height:844 }, isMobile:true, hasTouch:true });
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.setDefaultTimeout(12000);
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, ...touchPoints) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints });
  const down = (...fingers) => touch("touchStart", ...fingers);
  const up = finger => touch("touchEnd", finger);
  const cancel = () => touch("touchCancel");
  const button = name => page.getByRole("button", { name, exact:true });
  const waitFor = (fn, arg) => page.waitForFunction(fn, arg, { timeout: 4000 });
  const ready = () => waitFor(() => window.tiltworks.game.phase === "ready" && !document.querySelector("dialog"));
  const held = (left, right) => waitFor(([l,r]) => {
    const t = window.tiltworks;
    return t.game.bats[0].held === l && t.game.bats[1].held === r &&
      t.debug.inputs.state.left === l && t.debug.inputs.state.right === r;
  }, [left,right]);
  const owner = () => page.evaluate(() => [...window.tiltworks.debug.inputs.owners.values()].sort());
  const L = { x:34,y:776,id:1 };
  const R = { x:346,y:776,id:2 };
  async function point(control) {
    const bounds = await page.locator('[data-tw-control="' + control + '"]').boundingBox();
    assert(bounds, control);
    return { x: Math.round(bounds.x + bounds.width/2), y: Math.round(bounds.y + bounds.height/2), id:4 };
  }

  // Instrument resources in this disposable page only. Check actual CDP
  // listener counts separately so aborted handlers are not counted as live.
  await page.addInitScript(() => {
    const active = new Set();
    window.pendingFrames = () => active.size;
    const request = requestAnimationFrame.bind(window);
    const cancel = cancelAnimationFrame.bind(window);
    window.requestAnimationFrame = callback => {
      const id = request(time => { active.delete(id); callback(time); });
      active.add(id);
      return id;
    };
    window.cancelAnimationFrame = id => { active.delete(id); cancel(id); };
    window.activeAudio = 0;
    const Native = window.AudioContext;
    if (Native) window.AudioContext = class extends Native {
      constructor(...args) { super(...args); window.activeAudio++; }
      close() { window.activeAudio--; return super.close(); }
    };
  });
  await page.goto(fixture + "?tiltdebug=1", {timeout:80000});
  await button("Lab").click({timeout:45000});
  await button("Play").tap();
  await ready();
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    window.edgeTimes = [];
    const mark = e => window.edgeTimes.push([e.timeStamp, performance.now()]);
    window.addEventListener("pointerdown", mark, true);
    window.addEventListener("keydown", mark, true);
  });
  console.log("Cabinet ready");
  for (const [a,b] of [[L,R],[R,L]]) {
    await down(a);
    await held(a===L,a===R);
    for (let i=0; i<20; i++) {
      await down(b);
      await up(b);
      const state = await owner();
      if (state.length !== 1) console.log("Ownership failure", i, await page.evaluate(() => ({
        phase:window.tiltworks.game.phase,
        previousFrames:window.tiltworks.debug.metrics.frames.slice(-5),
        hidden:document.hidden,
        dialog:document.querySelector("dialog")?.getAttribute("aria-label"),
        target:document.elementFromPoint(346,776)?.closest("[data-tw-control]")?.getAttribute("data-tw-control"),
      })));
      assert.deepEqual(state, [a===L ? "left" : "right"]);
    }
    await held(a===L,a===R);
    await up(a);
    await held(false,false);
  }
  await down(L,R);
  await held(true,true);
  await up(R);
  await held(true,false);
  await touch("touchMove", { ...L,x:R.x });
  await held(true,false);
  const same = { ...L,x:66,id:3 };
  await down(same);
  await up(L);
  await held(true,false);
  await cancel();
  await held(false,false);
  await page.keyboard.down("ShiftLeft");
  await down(L,R);
  await held(true,true);
  await up(L);
  await held(true,true);
  await page.keyboard.up("ShiftLeft");
  await held(false,true);
  await up(R);
  await held(false,false);

  const timings = await page.evaluate(() => window.tiltworks.debug.metrics.inputs);
  assert.equal(timings.length, 46);
  assert(timings.every(entry => entry.changedTick === entry.tick));
  const visible = timings.filter(entry => entry.drawn !== undefined);
  assert(visible.length && visible.every(entry => entry.drawn >= entry.consumed));
  console.log("Sub-frame taps back at rest before draw", timings.length-visible.length);
  function report(title, times) {
    times.sort((a,b) => a-b);
    const q = p => times[Math.ceil(p*times.length)-1].toFixed(2);
    console.log(title, times.length, "samples p50", q(.50), "ms p95", q(.95), "ms");
  }
  const starts = await page.evaluate(() => window.edgeTimes);
  const handler = e => starts.find(([stamp])=>stamp===e.received)?.[1] ?? e.received;
  report("Handler to tick", timings.map(e => Math.max(0, e.consumed-handler(e))));
  report("Handler to draw", visible.map(e => Math.max(0, e.drawn-handler(e))));
  report("Event to draw", visible.map(e => e.drawn-e.received));
  const plunger = await point("plunger");
  await down(plunger);
  await touch("touchMove", { ...plunger,y:plunger.y+70 });
  await waitFor(() => parseInt(document.querySelector(".tw-pull").dataset.power) > 0);
  await down({ ...plunger,id:8 });
  assert.deepEqual(await owner(),["plunger"]);
  await cancel();
  await waitFor(() => !window.tiltworks.debug.inputs.active);
  await ready();
  assert.equal(await page.evaluate(() => window.tiltworks.game.charge),0);
  await down(plunger);
  await touch("touchMove", { ...plunger,y:plunger.y+80 });
  await up({ ...plunger,y:plunger.y+80 });
  await waitFor(() => window.tiltworks.game.phase === "play");
  await down(L);
  const nudge = await point("nudgeRight");
  await down(nudge);
  await up(nudge);
  await held(true,false);
  await waitFor(() => window.tiltworks.game.tilt>0);
  await page.setViewportSize({width:844,height:390});
  await expect(button("Resume")).toBeVisible();
  assert.deepEqual(await owner(), []);
  await cancel();
  await page.setViewportSize({width:390,height:844});
  await button("Resume").tap();
  await held(false,false);
  assert.equal(await page.evaluate(() => window.scrollY),0);
  console.log("PASS touch, capture, simultaneous keyboard, plunger, nudge, rotate, resume");

  // Start with the normal practice feed, using legal controls to settle both
  // balls. Collect only the frames with both balls present.
  await page.evaluate(() => window.tiltworks.start("multi"));
  await down(L,R);
  await held(true,true);
  await waitFor(() => window.tiltworks.game.tick > 245);
  await page.evaluate(() => window.tiltworks.debug.metrics.frames.length=0);
  await page.waitForTimeout(6000);
  const multi = await page.evaluate(() => {
    const { game,debug } = window.tiltworks;
    return { active:game.multiball, frames:debug.metrics.frames, tick:game.tick };
  });
  if (!multi.active || multi.tick<=1440) console.log("Multiball diagnostics", multi.tick, multi.active,
    multi.frames.length, Math.max(...multi.frames), await page.evaluate(() => ({
      stage:window.tiltworks.game.phase,
      paused:!!document.querySelector('dialog'),
      held:window.tiltworks.game.bats.map(b => b.held),
      balls:window.tiltworks.game.balls.map(b => [b.where,b.x,b.y]),
    })));
  assert(multi.active && multi.tick>1440, "lost a ball or paused during multiball");
  report("Two live cradles, frame interval",multi.frames);
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", {value:true, configurable:true});
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(button("Resume")).toBeVisible();
  assert.deepEqual(await owner(), []);
  const pausedAt = await page.evaluate(() => window.tiltworks.game.tick);
  await cancel();
  await page.evaluate(() => {
    delete document.hidden;
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.waitForTimeout(100);
  assert.equal(await page.evaluate(() => window.tiltworks.game.tick),pausedAt);
  await button("Resume").tap();
  await down(L,R);
  await waitFor(start => window.tiltworks.game.tick>start+32, pausedAt);
  await held(true,true);
  assert(await page.evaluate(() => window.tiltworks.game.multiball));
  await cancel();
  console.log("PASS hidden-page event, deliberate resume and re-hold");

  // Force the drain boundary in this isolated diagnostic fixture. Only the
  // cabinet handoff is under test here. Real play is checked separately.
  const drainFixture = () => page.evaluate(() => {
    const { game } = window.tiltworks;
    game.phase = "play";
    game.saveUntil = 0;
    for (const ball of game.balls) ball.where="trough";
  });
  await page.evaluate(() => window.tiltworks.start("standard"));
  await ready();
  await down(L);
  await page.keyboard.down("ShiftRight");
  await held(true,true);
  await drainFixture();
  await waitFor(() => window.tiltworks.game.phase === "bonus");
  assert.deepEqual(await owner(), []);
  await page.keyboard.press("Space");
  await ready();
  await held(false,false);
  assert.equal(await page.evaluate(() => window.tiltworks.game.turn),2);
  await cancel();
  await page.keyboard.up("ShiftRight");
  await page.evaluate(() => window.tiltworks.start("multi"));
  await drainFixture();
  await waitFor(() => window.tiltworks.game.phase === "bonus");
  await page.keyboard.press("Space");
  await button("Play standard game").click();
  await ready();
  assert.equal(await page.evaluate(() => window.tiltworks.game.mode),"standard");
  console.log("PASS held inputs cleared on bonus and practice results to fresh standard game");

  async function listeners() {
    const { result } = await cdp.send("Runtime.evaluate",{ expression:"window" });
    const { listeners } = await cdp.send("DOMDebugger.getEventListeners",{ objectId:result.objectId });
    await cdp.send("Runtime.releaseObject", {objectId:result.objectId});
    return listeners.filter(l => ["keydown","keyup","blur","pagehide","orientationchange"].includes(l.type)).length;
  }
  const count = await listeners();
  for (let i=0; i<10; i++) {
    if (i) {
      await button("Re-enter").click();
      await button("Lab").click();
      await button("Play").click();
      await ready();
    }
    assert.equal(await listeners(),count);
    await page.keyboard.press("KeyP");
    await button("Back to DH Games").click();
    await expect(button("Re-enter")).toBeVisible();
    assert.equal(await listeners(), count-5);
    assert.deepEqual(await page.evaluate(() => [!!window.tiltworks, window.pendingFrames(), window.activeAudio]), [false,0,0]);
  }
  console.log("PASS ten clean exits in StrictMode");

  for (const [width,height] of [[320,568],[360,800],[390,844],[412,915],[768,1024],[568,320],[844,390],[1440,900]]) {
    await page.setViewportSize({width,height});
    await page.goto(fixture);
    await button("Mute sound").waitFor();
    await page.evaluate(() => document.fonts.ready);
    if (width===390 || width===844) {
      await page.locator(".tw-root").evaluate((el,w) => {
        for (const [edge,value] of Object.entries(w===390
          ? {top:47,bottom:34} : {left:47,right:47,bottom:21})) el.style.setProperty("--"+edge,value+"px");
      }, width);
    }
    const snap = phase => page.screenshot({ path:join(dir, width+"-"+phase+".png") });
    await snap("home");
    await button("Play").tap();
    await expect(button("Pause")).toBeVisible();
    await page.waitForTimeout(260);
    for (const selector of [".tw-glass",".tw-pull",".tw-round",".tw-apron",".tw-message"]) {
      const b = await page.locator(selector).boundingBox();
      assert(b && b.x >= -1 && b.y >= -1 && b.x+b.width <= width+1 && b.y+b.height <= height+1, width + " " + selector);
    }
    await snap("ready");
    if (width===390) {
      await page.locator(".tw-root").evaluate(el => el.style.filter="grayscale(100%)");
      await snap("grayscale");
    }
    assert.deepEqual(await page.evaluate(() => [window.scrollX,window.scrollY,document.documentElement.scrollWidth]), [0,0,width]);
  }
  console.log("PASS portrait, landscape and simulated safe areas. Captures",dir);
  await page.keyboard.press("Escape");
  await button("Settings").click();
  for (const name of ["Mute sounds", "Strong contrast", "Reduce motion", "Soften flashes", "Always outline flip zones"]) {
    await page.getByRole("switch",{name}).click();
  }
  await button("Off").click();
  await button("Close").click();
  await button("Resume").click();
  await page.waitForTimeout(950);
  await page.keyboard.down("Space");
  await page.waitForTimeout(770);
  await page.keyboard.up("Space");
  await expect(page.locator(".tw-root")).toHaveAttribute("data-phase","play");
  await expect(page.locator(".tw-nudge").first()).toBeHidden();
  await page.reload();
  await expect(button("Enable sound")).toBeVisible();
  await expect(page.locator(".tw-root")).toHaveAttribute("data-reduced","true");
  await expect(page.locator(".tw-grips")).toHaveAttribute("data-outlines","true");
  await expect(page.locator(".tw-grips")).toHaveAttribute("data-nudge","off");
  await button("Settings").click();
  await page.getByRole("slider",{name:"Volume"}).press("Home");
  await page.getByRole("switch",{name:"Mute sounds"}).click();
  assert(Number(await page.getByRole("slider",{name:"Volume"}).inputValue()) > 0);
  await button("Close").click();
  await expect(button("Mute sound")).toBeVisible();
  console.log("PASS settings, key focus after pause, reload and unmute at zero volume");
  assert.deepEqual(errors, []);
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await browser?.close();
  await server.close();
  await rm(cacheDir,{ recursive:true, force:true });
}
