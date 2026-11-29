// Real endless runs, controls, and checkpoints backed by the isolated Nexus fixture.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, expect } from "@playwright/test";
import { installNexusFixture } from "./nexus-ui-fixture.mjs";

const base = process.env.NEXUS_QA_URL || "http://127.0.0.1:8080";
const output = process.env.NEXUS_QA_OUTPUT || await mkdtemp(join(tmpdir(), "nexus-counter-weapons-"));
await mkdir(output, { recursive: true });
const browser = await chromium.launch({
  executablePath: existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined,
  headless: true,
});
async function check(width, height, touch) {
  const context = await browser.newContext({ viewport: { width, height }, isMobile: touch, hasTouch: touch, reducedMotion: touch ? "reduce" : "no-preference" });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  const go = path => page.goto(base + "/scripts/fixtures/nexus-core.html?route=" + encodeURIComponent(path));
  const capture = name => page.screenshot({ path: join(output, width + "-" + name + ".png") });
  async function press(control) {
    await expect(control).toBeVisible();
    await expect.poll(() => control.evaluate(el => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1;
    }), { message: (await control.innerText()) + " must be visible without scrolling" }).toBe(true);
    if (touch) await control.tap();
    else { await control.focus(); await page.keyboard.press("Enter"); }
  }
  const button = name => page.getByRole("button", { name });
  try {
    await installNexusFixture(page);
    await go("/nexus");
    await expect(page.getByRole("link", { name: "View Repulsor ring" })).toBeVisible();
    await capture("home");
    await press(button("PLAY"));
    await expect(page.getByRole("tab", { name: "Quick" })).toHaveAttribute("aria-selected", "true");
    await press(button(/Battle speed 1 times/));
    // One deliberate purchase on a real starter; all wave clears below come from the engine.
    await press(button(/^Suggested: /).first());
    // Capture contact after the entry reveal, with the actual fleet on screen.
    await expect.poll(() => page.evaluate(() => {
      const run = JSON.parse(localStorage.getItem("nexus_core_run_v2:member:club") || "null");
      return run?.time ?? 0;
    }), { timeout: 15000 }).toBeGreaterThan(9);
    await expect(page.locator(".nc-arena [data-contact]").first()).toBeVisible();
    await capture("battle");
    const review = button(/Review run rewards/);
    await expect(review).toBeVisible({ timeout: 100_000 });
    await press(review);
    await press(button("End run & collect"));
    await expect(page.getByText("Rewards saved", { exact: true })).toBeVisible();
    await capture("rewards");
    await press(button("Run details"));
    const report = page.getByRole("dialog", { name: "Run details" });
    await expect(report.getByRole("listitem").first()).toContainText("Pulse cannon");
    await expect(report.getByRole("heading", { name: "Energy" })).toBeVisible();
    await capture("weapon-report");
    await press(report.getByRole("button", { name: "Done" }));
    await press(page.getByRole("link", { name: "Unlock Repulsor ring" }));
    await press(button("Unlock Repulsor ring for 6 credits"));
    await press(page.getByRole("dialog").getByRole("button", { name: "Equip Repulsor ring" }));
    await expect(button("Unequip Repulsor ring")).toBeEnabled();
    await capture("fitted");
    await press(button("Deploy"));
    await expect(page.getByRole("tab", { name: "Quick" })).toBeVisible();
    await go("/nexus/battle/endless");
    await expect(button("Resume defense")).toBeVisible();
    await press(button("Resume defense"));
    await press(page.getByRole("tab", { name: "Weapons", exact: true }));
    await expect(button(/Repulsor ring, level 1/)).toBeVisible();
    const stats = await page.evaluate(() => ({
      waves: window.nexusQa.profile.total_waves, unlocks: window.nexusQa.profile.unlocks,
      debits: window.nexusQa.logs.filter(row => row.kind === "unlock").map(row => row.delta),
      awards: window.nexusQa.logs.filter(row => row.kind === "run").length,
      tickets: Object.values(window.nexusQa.tickets).map(ticket => ticket.balance_version),
      overflow: document.documentElement.scrollWidth > innerWidth + 1,
    }));
    assert.ok(stats.waves >= 2);
    assert.deepEqual(stats.unlocks, ["repulsor"]);
    assert.deepEqual(stats.debits, [-6]);
    assert.deepEqual(stats.tickets, [7, 7]);
    assert.equal(stats.awards, 1);
    assert.equal(stats.overflow, false);
    assert.deepEqual(errors, []);
    console.log("PASS", width, height, "first run, purchase, reward, unlock, equip, redeploy, reload");
  } catch (error) {
    console.error(width, (await page.locator("body").innerText().catch(() => "")).slice(-1700));
    await capture("failure").catch(() => {});
    throw error;
  } finally {
    await context.close();
  }
}
try {
  await check(320, 568, true);
  await check(1440, 900, false);
} finally {
  console.log("Screenshots:", output);
  await browser.close();
}
