// Rotate the same touch session with a physical cutout and home indicator emulated in CSS env().
import { chromium, webkit, devices, expect } from "@playwright/test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { mkdir, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { installNexusFixture } from "./nexus-ui-fixture.mjs";

const base = process.env.NEXUS_QA_URL || "http://127.0.0.1:8080";
const output =
  process.env.NEXUS_QA_OUTPUT ||
  (await mkdtemp(join(tmpdir(), "nexus-cutout-")));
await mkdir(output, { recursive: true });
const safari = process.env.NEXUS_QA_BROWSER === "webkit";
const browser = safari
  ? await webkit.launch()
  : await chromium.launch({
      executablePath: existsSync("/usr/bin/chromium")
        ? "/usr/bin/chromium"
        : undefined,
      args: ["--no-sandbox"],
    });
try {
  const context = await browser.newContext({
    ...devices["iPhone 13"],
    isMobile: true,
    hasTouch: true,
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  const cdp = safari ? null : await context.newCDPSession(page);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await installNexusFixture(page);
  const portrait = {
    width: 375,
    height: 667,
    top: 24,
    left: 0,
    right: 0,
    bottom: 22,
  };
  const landscape = {
    width: 812,
    height: 375,
    top: 0,
    left: 44,
    right: 18,
    bottom: 21,
  };
  let frame;
  async function rotate(next) {
    const { width, height, ...insets } = next;
    await page.setViewportSize({ width, height });
    // WebKit supplies its own platform insets. Chromium can additionally exercise an asymmetric notch.
    if (cdp) await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets });
    frame = cdp
      ? next
      : { width, height, top: 0, left: 0, right: 0, bottom: 0 };
  }
  async function go(route) {
    await page.goto(
      base +
        "/scripts/fixtures/nexus-core.html?route=" +
        encodeURIComponent(route),
    );
  }
  async function inside(locator, label, hitTest = true) {
    await expect
      .poll(
        () =>
          locator.evaluate(
            (el, { frame: f, hitTest }) => {
              const b = el.getBoundingClientRect();
              const target = document.elementFromPoint(
                b.x + b.width / 2,
                b.y + b.height / 2,
              );
              return (
                b.width > 0 &&
                b.height > 0 &&
                b.left >= f.left - 1 &&
                b.top >= f.top - 1 &&
                b.right <= f.width - f.right + 1 &&
                b.bottom <= f.height - f.bottom + 1 &&
                (!hitTest || el.contains(target))
              );
            },
            { frame, hitTest },
          ),
        { message: label },
      )
      .toBe(true);
  }
  const button = (name) => page.getByRole("button", { name, exact: true });
  const tab = (name) => page.getByRole("tab", { name });
  const shot = (name) => page.screenshot({ path: join(output, name + ".png") });

  await rotate(portrait);
  await go("/nexus");
  await inside(button("PLAY"), "Play above the home indicator");
  await rotate(landscape);
  await inside(button("PLAY"), "Play after rotation");
  await page.getByRole("link", { name: "ARSENAL", exact: true }).tap();
  const deploy = button("Deploy");
  await inside(deploy, "Deploy dock within the landscape safe area");
  expect(
    await page
      .locator(".nc-menu-actionbar")
      .evaluate((el) => getComputedStyle(el, "::before").content),
  ).toBe("none");
  await inside(
    page.locator(".nc-selector-keys button").last(),
    "Last weapon selector clears cutout",
  );
  await tab("Inspect Repulsor ring").tap();
  await button("About Repulsor ring").tap();
  await inside(button("Done"), "Item sheet Done");
  await button("Done").tap();
  await expect(
    page.locator('[data-radix-dialog-overlay], [role="dialog"]'),
  ).toHaveCount(0);
  await inside(
    button("About Repulsor ring"),
    "Loadout refocus after dismissing details",
  );
  await expect(tab("Inspect Repulsor ring")).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await shot("landscape-loadout");

  await page.getByRole("link", { name: "Lab", exact: true }).tap();
  await tab(/^Research$/).tap();
  await tab("Inspect Reactor tuning").tap();
  await inside(button("Research Reactor tuning"), "Research price and action");
  await rotate(portrait);
  await expect(tab("Inspect Reactor tuning")).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await inside(button("Research Reactor tuning"), "Research after rotation");

  await page.evaluate(() =>
    sessionStorage.setItem(
      "nexus-qa-records",
      JSON.stringify(
        Array.from({ length: 36 }, (_, i) => ({
          user_id: String(i),
          display_name: "LongClubMemberName".repeat(5),
          score: 12000 - i,
          waves: 99 - i,
          scenario_id: "endless",
        })),
      ),
    ),
  );
  await page.getByRole("link", { name: "Records", exact: true }).tap();
  await button("Next records").tap();
  const first = await page.locator(".nc-record-rank").first().innerText();
  await rotate(landscape);
  const remembered = page
    .getByText(first, { exact: true })
    .and(page.locator(".nc-record-rank"));
  await inside(remembered, "Rotation keeps the current record in view");
  await inside(page.locator(".nc-record-score").last(), "Last wave total fits");
  await inside(button("Next records"), "Records navigation");
  await shot("landscape-records");
  await expect(page.locator(".nc-record-name strong").first()).toHaveCSS(
    "text-overflow",
    "ellipsis",
  );

  await go("/nexus");
  await page.evaluate(() => window.stageNexusBattle());
  await go("/nexus/battle/endless");
  await button("Resume defense").tap();
  await inside(button("Pause defense"), "Battle controls clear cutout");
  await inside(tab(/^Quick$/), "Quick upgrade control clears home indicator");
  await shot("landscape-battle");
  await rotate(portrait);
  await inside(button("Pause defense"), "Battle survives rotation");
  await button("Pause defense").tap();
  await inside(button("Save & exit"), "Save and exit on a notched phone");
  await page.evaluate(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (this === localStorage && key.startsWith("nexus_core_run_v2:")) {
        throw new DOMException("Storage full", "QuotaExceededError");
      }
      return write.call(this, key, value);
    };
    window.restoreNexusWrites = () => {
      Storage.prototype.setItem = write;
    };
  });
  await button("Save & exit").tap();
  await inside(
    button("Retry save & exit"),
    "A failed save keeps the paused battle open",
  );
  await page.evaluate(() => window.restoreNexusWrites());
  await button("Retry save & exit").tap();
  await expect(page.getByRole("button", { name: /^RESUME/ })).toBeVisible();

  await page.evaluate(() => window.setNexusProfile({ unlocks: ["repulsor"] }));
  await rotate({
    width: 320,
    height: 568,
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  });
  await go("/nexus/loadout/endless?item=repulsor");
  await button("Equip Repulsor ring").tap();
  await inside(
    button("Save & resume"),
    "Save the edited kit and return to the checkpoint",
  );
  await button("Save & resume").tap();
  await expect(button("Resume defense")).toBeVisible();
  expect(
    await page.evaluate(() => window.nexusQa.profile.loadout.weapons),
  ).toEqual(["repulsor"]);
  expect(
    await page.evaluate(
      () =>
        JSON.parse(localStorage.getItem("nexus_core_run_v2:member:club"))
          .loadout.weapons,
    ),
  ).toEqual(["arc", "mortar"]);
  await button("Save & exit").tap();
  await expect(page.getByRole("button", { name: /^RESUME/ })).toBeVisible();

  await page.evaluate(() => {
    window.stageNexusResult();
    sessionStorage.setItem("nexus-qa-fail", "1");
  });
  await go("/nexus/results/endless");
  await rotate(landscape);
  await inside(button("Retry sync"), "Offline retry stays reachable");
  await inside(
    button("Run details"),
    "Offline receipt and details have separate touch targets",
  );
  await expect(page.getByRole("alert")).toContainText("Offline");
  await page.evaluate(() => {
    window.nexusQa.failClaims = false;
    sessionStorage.removeItem("nexus-qa-fail");
  });
  await button("Retry sync").tap();
  await expect(page.getByText("Rewards saved", { exact: true })).toBeVisible();
  // The profile is available, but the settlement service is offline again.
  // Reopening a banked reward should only read its confirmed local receipt.
  await page.evaluate(() => sessionStorage.setItem("nexus-qa-fail", "1"));
  await page.reload();
  await expect(page.getByText("Rewards saved", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => window.nexusQa.claims)).toBe(0);
  await expect(page.locator(".nc-reward-currency")).toContainText("97");
  expect(
    await page
      .locator(".nc-result-grid strong")
      .first()
      .evaluate(
        (el) =>
          getComputedStyle(el).fontSize ===
          getComputedStyle(el.firstElementChild).fontSize,
      ),
  ).toBe(true);
  await inside(button("Run details"), "Reward detail action");
  await button("Run details").tap();
  await inside(button("Done"), "Reward sheet Done");
  await button("Done").tap();
  await expect(page.locator('[role="dialog"]')).toHaveCount(0);
  await inside(button("Run details"), "Receipt after dismissing details");
  await shot("landscape-rewards");
  expect(errors).toEqual([]);
  console.log(
    "PASS touch navigation, rotation and record pagination.",
    cdp ? "Chromium with cutout." : "WebKit.",
    output,
  );
} finally {
  await browser.close();
}
