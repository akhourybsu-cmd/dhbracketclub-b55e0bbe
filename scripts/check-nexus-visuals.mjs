// Exercise actual production combat rendering with seeded checkpoints. The single-player
// engine creates every effect; the test clock holds the frame while we inspect it.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, expect } from "@playwright/test";
import { installNexusFixture } from "./nexus-ui-fixture.mjs";

const base = process.env.NEXUS_QA_URL || "http://127.0.0.1:8080";
const output = process.env.NEXUS_QA_OUTPUT || await mkdtemp(join(tmpdir(), "nexus-visuals-"));
const route = path => base + "/scripts/fixtures/nexus-core.html?route=" + encodeURIComponent(path);
await mkdir(output, { recursive: true });
const browser = await chromium.launch({
  executablePath: existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined,
  headless: true,
});

async function stageFrame(page, sample) {
  return page.evaluate(async ({ weapons, threat, impact, expected }) => {
    const { createRun, stepRun } = await import("/src/lib/nexus/core/engine.ts");
    const { ENDLESS, ENEMIES } = await import("/src/lib/nexus/core/catalog.ts");
    const { saveCoreRun, readCoreRun } = await import("/src/lib/nexus/core/persistence.ts");
    let run = createRun(ENDLESS, {}, "visual-regression", 34981, { weapons, module: null }, 7, threat);
    Object.assign(run, { registered: true, phase: "wave", wave: 10, cleared: 9, waveTime: 8, nextId: 100 });
    const formation = [
      ["boss", -164, -92], ["runner", 81, -21], ["swarm", 72, 8],
      ["tank", 155, 22], ["splitter", -82, 118], ["drone", -144, 54],
    ];
    run.enemies = formation.map(([kind, x, y], index) => {
      const { speed, damage, radius, bounty } = ENEMIES[kind];
      // Preserve distinctive movement, silhouettes and contact radii, with one
      // weakened target for the Finisher and a contact for the shield test.
      if (impact && kind === "drone") { x = 29; y = 0; }
      return { id: index + 1, kind, x, y, hp: kind === "tank" ? 260 : 1600, maxHp: 1600,
        speed, damage, radius, bounty, attackCd: 0, slowed: 0 };
    });
    for (let tick = 0; tick < 80; tick++) {
      run = stepRun(run, ENDLESS);
      const effects = run.effects.map(effect => effect.kind);
      if (!expected.every(kind => effects.includes(kind))) continue;
      if (!weapons.every(id => run.metrics.damage[id] > 0)) continue;
      if (impact && !run.metrics.shieldAbsorbed) continue;
      saveCoreRun(run, "member", "club");
      const restored = readCoreRun("member", "club");
      if (!restored || restored.id !== run.id) throw new Error("Visual checkpoint did not survive the save validator");
      return { effects, time: run.time, hull: run.hp, count: run.enemies.length };
    }
    throw new Error("Engine did not produce expected effects: " + expected.join(", "));
  }, sample);
}

const samples = [
  { name: "counterfire", weapons: ["repulsor", "finisher"], threat: 1, expected: ["repulsor", "finisher", "hit"] },
  { name: "siege", weapons: ["arc", "mortar"], threat: 4, impact: true, expected: ["mortar", "breach"] },
  { name: "intercept", weapons: ["flak", "venom"], threat: 2, expected: ["flak", "venom"] },
];

async function check(width, height, motion) {
  const context = await browser.newContext({ viewport: { width, height }, reducedMotion: motion,
    hasTouch: width < 600, isMobile: width < 600 });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  try {
    await installNexusFixture(page);
    for (const sample of samples) {
      await page.goto(route("/nexus"));
      await expect(page.getByRole("heading", { name: /NEXUS DEFENSE/ })).toBeVisible();
      const snapshot = await stageFrame(page, sample);
      await page.goto(route("/nexus/battle/endless"));
      const resume = page.getByRole("button", { name: "Resume defense" });
      await expect(resume).toBeVisible();
      // Stop virtual time only after React Query has returned the normal profile.
      // Post-resume the player sees exactly the frame that the engine produced.
      const time = new Date(Date.UTC(2030, 0, 1, 12));
      await page.clock.install({ time });
      await page.clock.pauseAt(new Date(time.getTime() + 1000));
      await resume.evaluate(button => button.click());
      const field = page.locator(".nc-field");
      await expect(page.getByRole("alertdialog")).toHaveCount(0);
      await expect(field.getByRole("img", { name: /Battlefield:/ })).toBeVisible();
      await expect(page.getByLabel(/Siege boss: .*percent hull/)).toBeVisible();
      const geometry = await field.boundingBox();
      assert.ok(geometry.width >= 235 && geometry.height >= 165 && geometry.y >= 0 && geometry.y + geometry.height <= height + 1);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      assert.equal(await page.locator(".nc-arena").evaluate(svg => /NaN|Infinity/.test(svg.innerHTML)), false);
      if (sample.impact) await expect(field.locator(".nc-impact-vignette")).toHaveCount(1);
      if (sample.name === "counterfire") {
        await expect(field.locator(".nc-repulsor-shot")).toBeVisible();
        await expect(field.locator('[data-shot="finisher"]')).toBeVisible();
      }
      await page.screenshot({ path: join(output, width + "-" + motion + "-" + sample.name + ".png") });
      console.log("PASS", width, height, motion, sample.name, "threat", sample.threat, "t", snapshot.time.toFixed(2));
      await page.clock.resume();
    }
    assert.deepEqual(errors, []);
  } catch (error) {
    await page.screenshot({ path: join(output, width + "-failure.png"), timeout: 3000 }).catch(() => {});
    throw error;
  } finally {
    await context.close();
  }
}

try {
  await check(320, 568, "reduce");
  await check(390, 844, "no-preference");
  await check(1440, 900, "no-preference");
} finally {
  console.log("Screenshots:", output);
  await browser.close();
}
