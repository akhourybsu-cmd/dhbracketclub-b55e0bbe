// Real UI/engine with an isolated account backend; no live account writes.
import { installNexusFixture } from "./nexus-ui-fixture.mjs";
import { chromium, expect } from "@playwright/test";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
const base = process.env.NEXUS_QA_URL || "http://127.0.0.1:8080";
const output = await mkdtemp(join(tmpdir(), "nexus-endless-ui-"));
console.log("Screenshots:", output);
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  headless: true,
  args: ["--no-sandbox"],
});
const errors = [];
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(10000);
  page.on("pageerror", (e) => errors.push(e.message));
  await installNexusFixture(page);
  const inspect = (name) =>
    page.getByRole("tab", { name: `Inspect ${name}`, exact: true }).click();
  const go = (route = "/nexus") =>
    page.goto(
      `${base}/scripts/fixtures/nexus-core.html?route=${encodeURIComponent(route)}`,
      { waitUntil: "networkidle" },
    );
  const noOverflow = async () =>
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      "No horizontal overflow",
    );
  for (const [width, height] of [
    [320, 740],
    [390, 844],
    [768, 1024],
    [1440, 1000],
  ])
    for (const theme of ["light", "dark"]) {
      await page.setViewportSize({ width, height });
      await go();
      await page.evaluate(
        (theme) => (document.documentElement.className = theme),
        theme,
      );
      await expect(
        page.getByRole("heading", { name: "NEXUS DEFENSE" }),
      ).toBeVisible();
      await noOverflow();
      await page.screenshot({
        path: join(output, `${width}-${theme}-home.png`),
        fullPage: false,
      });
      await go("/nexus/missions");
      await expect(
        page.getByRole("heading", { name: "Loadout" }),
      ).toBeVisible();
      await noOverflow();
      await expect(
        page.getByRole("button", { name: "Unlock Repulsor ring for 6 credits", exact: true }),
      ).toBeDisabled();
      await page.screenshot({
        path: join(output, `${width}-${theme}-loadout.png`),
        fullPage: false,
      });
      await go("/nexus/research");
      await expect(
        page.getByRole("heading", { name: "Core lab" }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", {
          name: "Unlock Repulsor ring",
          exact: true,
        }),
      ).toBeDisabled();
      await noOverflow();
      await page.screenshot({
        path: join(output, `${width}-${theme}-armory.png`),
        fullPage: false,
      });
      await page.getByRole("tab", { name: "Research", exact: true }).click();
      await expect(
        page.getByRole("button", {
          name: "Research Weapon amplifier",
          exact: true,
        }),
      ).toBeDisabled();
      await noOverflow();
    }
  console.log(
    "PASS starter state, endless redirects, responsive layouts and both themes",
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await go();
  await page.evaluate(() => {
    window.stageNexusResult();
    sessionStorage.setItem("nexus-qa-fail", "1");
  });
  await go("/nexus/results/endless");
  await expect(page.getByRole("alert")).toContainText("Offline");
  assert.equal(await page.evaluate(() => window.nexusQa.profile.credits), 0);
  await page.evaluate(() => {
    window.nexusQa.failClaims = false;
    sessionStorage.removeItem("nexus-qa-fail");
  });
  await page.getByRole("button", { name: "Retry sync" }).click();
  await expect(page.getByText("Rewards saved")).toBeVisible();
  assert.equal(await page.evaluate(() => window.nexusQa.profile.credits), 97);
  assert.equal(
    await page.evaluate(() => window.nexusQa.profile.total_waves),
    10,
  );
  await go("/nexus/results/endless");
  await expect(page.getByText("Rewards saved")).toBeVisible();
  assert.equal(await page.evaluate(() => window.nexusQa.profile.credits), 97);
  await page.evaluate(() => window.stageNexusResult());
  await go("/nexus/results/endless");
  await expect(page.getByText("Rewards saved")).toBeVisible();
  assert.equal(await page.evaluate(() => window.nexusQa.profile.credits), 139);
  await page.screenshot({
    path: join(output, "390-results.png"),
    fullPage: false,
  });
  await go("/nexus/research");
  await inspect("Orbital blades");
  const unlock = page.getByRole("button", {
    name: "Unlock Orbital blades",
    exact: true,
  });
  await expect(unlock).toBeEnabled();
  await unlock.click();
  await expect(
    page.getByRole("dialog", { name: "Orbital blades", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(unlock).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Equip", exact: true })).toBeVisible();
  assert.deepEqual(await page.evaluate(() => window.nexusQa.profile.unlocks), [
    "orbit",
  ]);
  assert.equal(await page.evaluate(() => window.nexusQa.profile.credits), 49);
  await go("/nexus/loadout/endless");
  await inspect("Orbital blades");
  await page
    .getByRole("button", { name: "Equip Orbital blades", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Unequip Orbital blades", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Save loadout", exact: true }).click();
  await expect(page.getByText("LOADOUT SAVED", { exact: true })).toBeVisible();
  await go("/nexus/loadout/endless");
  await expect(
    page.getByRole("button", { name: "Unequip Orbital blades", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Deploy", exact: true }).click();
  await expect(
    page.getByRole("main", { name: "Nexus Defense battle" }),
  ).toBeVisible();
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  const save = () =>
    page.evaluate(() =>
      JSON.parse(localStorage.getItem("nexus_core_run_v2:member:club")),
    );
  assert.deepEqual((await save()).upgrades, { orbit: 1 });
  assert.equal((await save()).metrics.energySpent, 0);
  await page.getByRole("tab", { name: "Weapons", exact: true }).click();
  await expect(
    page.getByRole("button", { name: /Orbital blades, level 1/ }),
  ).toBeVisible();
  assert.equal(await page.locator(".nc-upgrade").count(), 1);
  await page.getByRole("tab", { name: "Utility", exact: true }).click();
  await expect(page.getByText(/No support equipped/)).toBeVisible();
  await page.getByRole("button", { name: "Open weapon systems" }).click();
  await expect(
    page.getByRole("dialog", { name: "Weapon systems", exact: true }),
  ).toBeVisible();
  const online = page.getByRole("dialog", { name: "Weapon systems" });
  await expect(online.locator(".nc-system")).toHaveCount(2);
  await expect(online.locator('[data-weapon="pulse"]')).toContainText("Pulse cannon");
  await expect(online.locator('[data-weapon="orbit"]')).toContainText("Orbital blades");
  await page.getByRole("button", { name: "Return to defense" }).click();
  await page.getByRole("button", { name: "Pause defense" }).click();
  await page
    .getByRole("button", { name: "End run & collect", exact: true })
    .click();
  await expect(page.getByText("Rewards saved")).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "RUN COMPLETE", exact: true }),
  ).toBeVisible();
  assert.equal(await page.evaluate(() => window.nexusQa.profile.credits), 49);
  console.log(
    "PASS offline reward retry, milestone idempotency, repeat income, unlock debit, saved loadout, online weapon and cash out",
  );
  await page.evaluate(() =>
    window.setNexusProfile({
      credits: 1500,
      total_waves: 100,
      unlocks: ["orbit", "arc", "rail", "mortar", "repair", "siphon", "stasis"],
    }),
  );
  await go("/nexus/loadout/endless");
  await inspect("Rail lance");
  await page
    .getByRole("button", { name: "Equip Rail lance", exact: true })
    .click();
  await expect(page.getByLabel("4 of 4 power used")).toBeVisible();
  await inspect("Chain arc");
  await page.getByRole("button", { name: "Choose hardpoint for Chain arc" }).click();
  const swapArc = page.getByRole("dialog", { name: "Equip Chain arc" });
  await expect(swapArc.getByRole("button", { name: /Replace Orbital blades/ })).toHaveCount(0);
  await swapArc.getByRole("button", { name: /Replace Rail lance/ }).click();
  await expect(page.getByLabel("3 of 4 power used")).toBeVisible();
  await inspect("Siege mortar");
  await page.getByRole("button", { name: "Choose hardpoint for Siege mortar" }).click();
  await page.getByRole("dialog", { name: "Equip Siege mortar" })
    .getByRole("button", { name: /Replace Orbital blades/ }).click();
  await expect(page.getByLabel("4 of 4 power used")).toBeVisible();
  await page.getByRole("tab", { name: /Support/ }).click();
  await inspect("Stasis field");
  await page
    .getByRole("button", { name: "Equip Stasis field", exact: true })
    .click();
  await inspect("Repair nanites");
  await page
    .getByRole("button", { name: "Equip Repair nanites", exact: true })
    .click();
  await inspect("Stasis field");
  await expect(
    page.getByRole("button", { name: "Equip Stasis field", exact: true }),
  ).toHaveAttribute("aria-pressed", "false");
  await page.getByRole("button", { name: "Save loadout", exact: true }).click();
  await expect(page.getByText("LOADOUT SAVED", { exact: true })).toBeVisible();
  assert.deepEqual(await page.evaluate(() => window.nexusQa.profile.loadout), {
    weapons: ["mortar", "arc"],
    module: "repair",
  });
  await go("/nexus/loadout/endless");
  await page.screenshot({
    path: join(output, "390-equipped-loadout.png"),
    fullPage: false,
  });
  await go("/nexus/research");
  await page.getByRole("tab", { name: "Research", exact: true }).click();
  await page
    .getByRole("button", { name: "Research Weapon amplifier", exact: true })
    .click();
  await expect(
    page.getByLabel("Weapon amplifier level 1 of 30", { exact: true }),
  ).toBeVisible();
  assert.equal(
    await page.evaluate(() => window.nexusQa.profile.research.weapons),
    1,
  );
  await page
    .getByRole("button", { name: "Credit history", exact: true })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Credit history", exact: true }),
  ).toContainText("Unlocked · Orbital blades");
  await go();
  await page.evaluate(() => window.stageNexusBattle());
  await go("/nexus/battle/endless");
  await page
    .getByRole("button", { name: "Resume defense", exact: true })
    .click();
  await page.waitForTimeout(1600);
  await page.getByRole("button", { name: "Pause defense" }).click();
  const battle = await save();
  assert.ok(battle.metrics.damage.pulse > 0);
  assert.ok(battle.metrics.damage.arc > 0);
  assert.ok(battle.metrics.damage.mortar > 0);
  await page
    .getByRole("button", { name: "Resume defense", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Nova burst ready", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: /Nova burst ready in/ }),
  ).toBeDisabled();
  await page
    .getByRole("button", { name: "Overdrive ready", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: /Overdrive ready in/ }),
  ).toBeDisabled();
  await page
    .getByRole("button", { name: "Battle speed 1 times. Change speed." })
    .click();
  await expect(
    page.getByRole("button", { name: "Battle speed 2 times. Change speed." }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Open weapon systems" }).click();
  await page.screenshot({ path: join(output, "390-weapon-systems.png") });
  await page.getByRole("button", { name: "Return to defense" }).click();
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await expect(page.getByRole("alertdialog")).toBeVisible();
  await page.getByRole("button", { name: "Save & exit", exact: true }).click();
  await go("/nexus/codex");
  await expect(
    page.getByRole("heading", { name: "Hold the core." }),
  ).toBeVisible();
  await page.getByText("Weapons & support", { exact: true }).click();
  await expect(page.getByText("Siege mortar", { exact: true })).toBeVisible();
  await go("/nexus/leaderboard");
  await expect(
    page.getByRole("heading", { name: "No records yet" }),
  ).toBeVisible();
  assert.deepEqual(errors, []);
  console.log(
    "PASS power limit, exclusive support, research, ledger, mortar damage, abilities, 2× speed, blur pause, guide and endless records",
  );
} finally {
  await browser.close();
}
