import { chromium, expect, webkit } from "@playwright/test";
import { mkdtemp } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";
import { installHomeFixture } from "./dh-home-fixture.mjs";
const baseUrl = process.env.HOME_QA_URL || "http://127.0.0.1:8080";
const engine = process.env.HOME_QA_BROWSER || "chromium";
assert.ok(engine === "chromium" || engine === "webkit", "HOME_QA_BROWSER must be chromium or webkit");
const output = await mkdtemp(join(tmpdir(), "dh-home-"));
console.log("Screenshots:", output);
const browser = engine === "webkit"
  ? await webkit.launch({ headless: true })
  : await chromium.launch({ executablePath: "/usr/bin/chromium", headless: true, args: ["--no-sandbox"] });
const errors = [];
const go = (page, theme = "dark", scenario = "full") =>
  page.goto(
    baseUrl + "/scripts/fixtures/dh-home.html?theme=" +
      theme +
      "&scenario=" +
      scenario,
    { waitUntil: "networkidle" },
  );
const noOverflow = async (page) =>
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    "No horizontal overflow",
  );
const settle = (page) =>
  page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
        .map((a) => a.finished.catch(() => {})),
    );
  });

async function expectEditorFits(editor) {
  const geometry = await editor.evaluate(el => {
    const box = el.getBoundingClientRect();
    const list = el.querySelector(".home-sheet-scroll");
    const footer = el.querySelector(".home-sheet-actions").getBoundingClientRect();
    return {
      withinViewport: box.left >= -1 && box.right <= innerWidth + 1 && box.top >= -1 && box.bottom <= innerHeight + 1,
      horizontalOverflow: Math.max(el.scrollWidth - el.clientWidth, list.scrollWidth - list.clientWidth),
      footerOverlap: list.getBoundingClientRect().bottom - footer.top,
      listHeight: list.clientHeight,
    };
  });
  assert.ok(geometry.withinViewport && geometry.horizontalOverflow <= 1 &&
    geometry.footerOverlap <= 1 && geometry.listHeight >= 44,
    "Home editor fits with no overlap above Done " + JSON.stringify(geometry));
  await expect(editor.getByRole("button", { name: "Done", exact: true })).toBeInViewport();
}

const extrasButton = (page) =>
  page.locator(".home-experience").getByRole("button", { name: "Club extras", exact: true });

async function openLayoutEditor(page, { keyboard = false, screenshot } = {}) {
  const home = page.locator(".home-experience");
  const customize = { name: "Customize home", exact: true };
  await expect(home.getByRole("button", customize)).toHaveCount(0);
  await expect(home.locator(".home-masthead")).not.toContainText(/customize/i);
  const trigger = extrasButton(page);
  const extras = page.getByRole("dialog", { name: "More from your club", exact: true });
  if (keyboard) await trigger.press("Enter");
  else await trigger.click();
  await expect(extras).toBeVisible();
  const entry = extras.getByRole("button", customize);
  await settle(page);
  await expect(entry).toBeInViewport();
  if (screenshot) await page.screenshot({ path: join(output, screenshot) });
  if (keyboard) await entry.press("Enter");
  else await entry.click();
  const editor = page.getByRole("dialog", customize);
  await expect(editor).toBeVisible();
  await expect(extras).toHaveCount(0);
  await settle(page);
  await expectEditorFits(editor);
}

async function checkPersonalHome(page) {
  const home = page.locator(".home-experience");
  const score = home.getByRole("region", { name: "Your DH progress" });
  const layout = page.getByRole("dialog", { name: "Customize home", exact: true });
  const button = name => page.getByRole("button", { name, exact: true });
  const metadata = () => page.evaluate(() => window.homeQa.user.user_metadata);
  const changed = async () => {
    await expect(home).toHaveAttribute("data-compact", "true");
    await expect(score).toHaveCount(0);
    const apps = home.getByRole("region", { name: "Your shortcuts" });
    await expect(apps).toBeVisible();
    await expect(apps.getByRole("link").first()).toHaveText("Draft Arena");
    await expect(home.getByRole("link", { name: "Launch DH Pocket" })).toHaveCount(0);
    await expect(home.getByRole("tab", { name: "Upcoming" })).toHaveAttribute("aria-selected", "true");
    const cards = home.getByRole("region", { name: "In focus" });
    await expect(cards.getByRole("heading", { name: "The Drop" })).toHaveCount(0);
    await expect(cards.getByRole("heading", { name: "Draft Arena" })).toBeVisible();
    const first = await home.getByRole("region").first().getAttribute("aria-label");
    assert.equal(first, "Your shortcuts", "Moving shortcuts first also changes reading order");
  };
  await go(page);
  await expect(score).toBeVisible();
  await openLayoutEditor(page, { keyboard: true, screenshot: "extras-phone-dark.png" });
  await page.screenshot({ path: join(output, "editor-phone-dark.png") });
  await button("Hide DH Score").click();
  await page.keyboard.press("Escape");
  await expect(layout).toHaveCount(0);
  await expect(extrasButton(page)).toBeFocused();
  await expect(score).toBeVisible();
  assert.equal((await metadata()).dh_home_v2_club, undefined, "Cancel leaves member preferences untouched");
  await openLayoutEditor(page);
  await button("Compact").click();
  await button("Move Your apps up").click();
  await button("Hide DH Score").click();
  await settle(page);
  await page.screenshot({ path: join(output, "personal-layout.png") });
  await layout.getByRole("switch", { name: "DH Pocket launcher" }).click();
  await button("Upcoming").click();
  await button("Shortcuts").click();
  await button("Move Draft Arena up").click();
  await button("In focus").click();
  await button("The Drop").click();
  await button("Draft Arena").click();
  await settle(page);
  await expectEditorFits(layout);
  await page.screenshot({ path: join(output, "personal-focus.png") });
  await page.evaluate(() => { window.homeQa.failSave = true; });
  await button("Done").click();
  await expect(layout.getByRole("alert")).toBeVisible();
  assert.equal((await metadata()).dh_home_v2_club, undefined, "Failed save must not commit preferences");
  await page.evaluate(() => { window.homeQa.failSave = false; });
  await button("Done").click();
  await expect(layout).toHaveCount(0);
  await changed();
  const saved = await metadata();
  assert.equal(saved.dh_home_v2_club.compact, true);
  assert.equal(saved.dh_home_v2_club.order[0], "apps");
  assert.deepEqual(saved.dh_home_v2_club.hidden, ["score"]);
  assert.equal(saved.display_name, "Alex");
  assert.deepEqual(saved.dh_home_v2_other, { compact: true });
  assert.deepEqual(await page.evaluate(() => window.homeQa.writes), ["auth.updateUser"]);
  // A fresh device starts without the old quick bar in local storage.
  await page.evaluate(() => localStorage.clear());
  await page.setViewportSize({ width: 1440, height: 900 });
  await go(page, "light");
  await changed();
  await noOverflow(page);
  await page.screenshot({ path: join(output, "personal-desktop.png") });
  await openLayoutEditor(page, { screenshot: "extras-desktop-light.png" });
  await page.screenshot({ path: join(output, "editor-desktop-light.png") });
  await button("Reset layout").click();
  await button("Done").click();
  await expect(layout).toHaveCount(0);
  await expect(score).toBeVisible();
  await expect(home).not.toHaveAttribute("data-compact", "true");
  await expect(home.getByRole("link", { name: "Launch DH Pocket" })).toBeVisible();
  await expect(home.getByRole("tab", { name: "Latest" })).toHaveAttribute("aria-selected", "true");
}

async function checkHomeTemplates(page) {
  const home = page.locator(".home-experience");
  const editor = page.getByRole("dialog", { name: "Customize home", exact: true });
  const select = async name => editor.getByRole("button", { name, exact: true }).click();
  const save = async () => {
    await select("Done");
    await expect(editor).toHaveCount(0);
    await settle(page);
  };
  const state = () => page.evaluate(() => window.homeQa.user.user_metadata.dh_home_v2_club);
  const before = await state();
  const checkGeometry = async (root, columns) => {
    await noOverflow(page);
    const geometry = await root.evaluate(el => {
      const boxes = [...el.querySelectorAll(".home-sections > section")].map(section => section.getBoundingClientRect());
      return {
        columns: new Set(boxes.map(box => Math.round(box.left))).size,
        outside: boxes.some(box => box.left < -1 || box.right > innerWidth + 1),
        clipped: [...el.querySelectorAll(".home-shortcut")].some(link => link.scrollWidth > link.clientWidth + 1),
      };
    });
    const wideSplit = page.viewportSize().width >= 1280 && columns !== "single";
    assert.deepEqual(geometry, { columns: wideSplit ? 2 : 1, outside: false, clipped: false },
      "The rendered sections respect the viewport and the selected layout");
  };
  const check = async (first, header, columns, shortcuts, limit) => {
    await expect(home.getByRole("region").first()).toHaveAttribute("aria-label", first);
    await expect(home).toHaveAttribute("data-columns", columns);
    await expect(home).toHaveAttribute("data-shortcuts", shortcuts);
    await expect(home).toHaveAttribute("data-activity-limit", String(limit));
    for (const style of ["minimal", "compact"]) {
      const attr = "data-" + style;
      if (header === style) await expect(home).toHaveAttribute(attr, "true");
      else await expect(home).not.toHaveAttribute(attr, "true");
    }
    const apps = home.getByRole("region", { name: "Your shortcuts" });
    await expect(apps.getByRole("link").first()).toHaveText("Draft Arena");
    await expect(apps.getByRole("link", { name: "Chat", exact: true })).toBeVisible();
    await checkGeometry(home, columns);
  };
  const mobile = { width: 320, height: 568 };
  const desktop = { width: 1440, height: 900 };
  const classic = ["For you", "clubhouse", "auto", "tiles", 5];
  for (const [name, ...expected] of [
    ["Launcher", "Your shortcuts", "minimal", "split", "rows", 3],
    ["Social", "Club activity", "compact", "single", "tiles", 8],
    ["Scoreboard", "Your DH progress", "clubhouse", "split", "list", 3],
    ["Classic", ...classic],
  ]) {
    await page.setViewportSize(mobile);
    await openLayoutEditor(page);
    await select(name);
    await save();
    for (const size of [mobile, desktop]) {
      await page.setViewportSize(size);
      await settle(page);
      await check(...expected);
      await page.screenshot({ path: join(output, `template-${name}-${size.width}.png`) });
    }
    const saved = await state();
    assert.deepEqual(saved.pins, before.pins, "Templates preserve the member's shortcut choices");
    assert.deepEqual(saved.focus, before.focus, "Templates preserve the member's focus cards");
  }
  // Verify manual settings override templates, support cancellation, and survive reload.
  const unchanged = await state();
  await openLayoutEditor(page);
  await select("Minimal");
  await select("Display");
  await expectEditorFits(editor);
  for (const option of ["Auto", "Rows", "8 updates", "Split", "List", "3 updates"]) await select(option);
  await page.keyboard.press("Escape");
  await expect(editor).toHaveCount(0);
  await expect(extrasButton(page)).toBeFocused();
  await check(...classic);
  assert.deepEqual(await state(), unchanged, "Cancelling discards every display change");
  await page.setViewportSize(mobile);
  await openLayoutEditor(page);
  await select("Minimal");
  await select("Display");
  await expectEditorFits(editor);
  for (const option of ["Single", "Tiles", "List", "5 updates", "8 updates"]) await select(option);
  await settle(page);
  await page.screenshot({ path: join(output, "display-mobile.png") });
  await select("Preview");
  const preview = page.getByRole("dialog", { name: "Home preview", exact: true });
  const sample = preview.locator(".home-layout-preview .home-experience");
  await expect(sample).toBeVisible();
  await expect(sample).toHaveAttribute("data-minimal", "true");
  await expect(sample).toHaveAttribute("data-columns", "single");
  await expect(sample).toHaveAttribute("data-shortcuts", "list");
  await expect(sample).toHaveAttribute("data-activity-limit", "8");
  await expect(sample.locator(".home-shortcut").first()).toHaveText("Draft Arena");
  await expect(sample.getByRole("link")).toHaveCount(0);
  await settle(page);
  await checkGeometry(sample, "single");
  await page.screenshot({ path: join(output, "preview-mobile.png") });
  await preview.getByRole("button", { name: "Back to editing", exact: true }).click();
  await expect(editor).toBeVisible();
  assert.deepEqual(await state(), unchanged, "Preview leaves the saved layout untouched");
  await save();
  const custom = ["For you", "minimal", "single", "list", 8];
  await check(...custom);
  await page.setViewportSize(desktop);
  await go(page, "dark");
  await check(...custom);
  await openLayoutEditor(page);
  await select("Clubhouse");
  await select("Display");
  await expectEditorFits(editor);
  await page.screenshot({ path: join(output, "display-desktop.png") });
  await select("Layout");
  await select("Reset layout");
  await select("Preview");
  await expect(sample).toHaveAttribute("data-columns", "auto");
  await expect(sample).toHaveAttribute("data-shortcuts", "tiles");
  await expect(sample).toHaveAttribute("data-activity-limit", "5");
  await settle(page);
  await checkGeometry(sample, "auto");
  await page.screenshot({ path: join(output, "preview-desktop.png") });
  await preview.getByRole("button", { name: "Done", exact: true }).click();
  await expect(preview).toHaveCount(0);
  await check(...classic);
  console.log("PASS Four templates on phone and desktop, display overrides, preview, cancel, reload, reset and shortcut visibility");
}

async function checkDisabledApps(page) {
  const home = page.locator(".home-experience");
  const button = name => page.getByRole("button", { name, exact: true });
  const unavailable = /Draft Arena|Your draft pick|All-time movie villains|The Drop|Saturday plans|Portfolio Wars|FORGE|DH Pocket|DH Games|Nexus Defense|Everlist|NFL Game Center|In progress/i;
  const check = async () => {
    await expect(page.locator("body")).not.toContainText(unavailable, { useInnerText: true });
    await expect(page.locator(
      'a:is([href^="/drafts"],[href^="/portfolio-wars"],[href^="/dh-pocket"],[href^="/dh-games"],[href^="/workouts"],[href^="/nexus"],[href^="/finds"],[href^="/media-lists"],[href^="/nfl"])',
    )).toHaveCount(0);
  };
  // Previous club settings are deliberately still present on both device and account.
  await page.evaluate(() => {
    const qa = window.homeQa;
    const pins = ["draft-arena", "daily-find", "portfolio-wars", "dh-pocket", "dh-games", "chat"];
    localStorage.setItem("dh_home_quickbar_v1:member:club", JSON.stringify(pins));
    const prefs = { pins, activity: "playing", focus: ["draft-arena", "daily-find", "portfolio-wars"],
      minimal: true, columns: "split", shortcutStyle: "list", activityLimit: 3 };
    sessionStorage.setItem(qa.metadataKey, JSON.stringify({ ...qa.user.user_metadata, dh_home_v2_club: prefs }));
  });
  await go(page, "light", "disabled");
  await expect(home.getByRole("heading", { name: "Hey, Alex." })).toBeVisible();
  await expect(home.getByRole("region", { name: "Your shortcuts" }).getByRole("link", { name: "Chat" })).toBeVisible();
  await expect(home.getByRole("link", { name: "View goal: Club Regular" })).toBeVisible();
  await expect(home.getByRole("tab", { name: "Latest" })).toHaveAttribute("aria-selected", "true");
  await expect(home.getByRole("tab", { name: "Upcoming" })).toBeVisible();
  await check();
  const queries = await page.evaluate(() => window.homeQa.queries);
  assert.ok(!queries.some(q => ["drafts", "daily_finds", "pw_portfolios", "workout_log_sessions"].includes(q.table)));
  assert.ok(queries.some(q => q.table === "activity_feed" &&
    q.filters.some(f => f.key === "event_type" && f.value.includes("post_created") && !f.value.includes("draft_created"))));
  // The member leaves the calendar tab open while another device changes the club settings.
  await home.getByRole("tab", { name: "Upcoming" }).click();
  await expect(home.getByText("Sunday watch party", { exact: true })).toBeVisible();
  await page.evaluate(() => {
    window.homeQa.assets = window.homeQa.assets.map(row =>
      row.asset.slug === "events" ? { ...row, enabled: false } : row);
    window.dispatchEvent(new Event("focus"));
  });
  await expect(home.getByRole("tab", { name: "Upcoming" })).toHaveCount(0);
  await expect(home.getByText("Sunday watch party", { exact: true })).toHaveCount(0);
  await expect(page.locator('a[href^="/events"]')).toHaveCount(0);
  await page.setViewportSize({ width: 320, height: 568 });
  for (const name of ["Club extras", "Customize home", "Customize shortcuts", "Open navigation menu"]) {
    if (name === "Customize home") await openLayoutEditor(page);
    else await button(name).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await check();
    if (name === "Customize home") {
      await button("Display").click();
      await expectEditorFits(page.getByRole("dialog"));
      await check();
    }
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }
  await noOverflow(page);
}

async function checkDashboard() {
  for (const [width, height] of [
    [320, 568],
    [360, 740],
    [390, 844],
    [430, 932],
    [768, 1024],
    [844, 390],
    [1280, 900],
    [1440, 900],
    [1920, 1080],
  ])
    for (const theme of ["light", "dark"]) {
      console.log(`Checking ${width}×${height} ${theme}`);
      const context = await browser.newContext({
          viewport: { width, height },
          isMobile: width < 1000,
          hasTouch: true,
          reducedMotion: "reduce",
        }),
        page = await context.newPage();
      page.on("pageerror", (e) => errors.push(e.message));
      await installHomeFixture(page, { homeBranding: true, includePocket: true });
      await go(page, theme);
      await expect(
        page.getByRole("heading", { name: "Hey, Alex.", exact: true }),
      ).toBeVisible();
      await expect(
        page.getByText("1,240", { exact: false }).first(),
      ).toBeVisible();
      await expect(
        page.getByRole("heading", {
          name: "Your draft pick is up",
          exact: true,
        }),
      ).toBeVisible();
      await settle(page);
      await noOverflow(page);
      const masthead = page.locator(".home-masthead");
      await expect(masthead.getByText("Dry My Horse", { exact: true })).toBeVisible();
      await expect(masthead.getByRole("link", { name: "Launch DH Pocket" })).toHaveAttribute("href", "/dh-pocket");
      for (const picture of [masthead.locator(".home-club-identity img"), masthead.locator(".home-masthead-art")]) {
        assert.ok(await picture.evaluate(async image => {
          await image.decode();
          return image.naturalWidth > 0 && image.getBoundingClientRect().width > 0;
        }), "Club mark and masthead artwork load and render");
      }
      const primary = page.getByRole("region", { name: "For you", exact: true });
      await expect(primary.getByRole("link").first()).toHaveAttribute("href", "/drafts/draft");
      const [priorityBox, shortcutsBox, scoreBox] = await Promise.all([
        primary.boundingBox(),
        page.getByRole("region", { name: "Your shortcuts" }).boundingBox(),
        page.getByRole("region", { name: "Your DH progress" }).boundingBox(),
      ]);
      if (width <= 430) {
        assert.ok(priorityBox.y + priorityBox.height <= shortcutsBox.y + 1 && shortcutsBox.y + shortcutsBox.height <= scoreBox.y + 1,
          "Phone places the member's next action and shortcuts above the score");
      } else if (width >= 1280) {
        assert.ok(priorityBox.x + priorityBox.width <= scoreBox.x + 1 && Math.abs(priorityBox.y - scoreBox.y) < 2,
          "Desktop puts the action and progress next to each other");
      }
      const contrast = await page
        .locator(
          '.home-text-link,.home-score-rank,.member-scorecard-facts,.home-feature-detail,.home-feature-footer,.home-tab[aria-selected="true"]',
        )
        .evaluateAll((elements) =>
          elements.map((el) => {
            const rgba = (value) => {
              const n = value.match(/[\d.]+/g)?.map(Number) || [0, 0, 0, 0];
              return [n[0], n[1], n[2], n[3] ?? 1];
            };
            const mix = (front, back) =>
              front
                .slice(0, 3)
                .map((v, i) => v * front[3] + back[i] * (1 - front[3]));
            const layers = [];
            for (let node = el; node; node = node.parentElement)
              layers.push(rgba(getComputedStyle(node).backgroundColor));
            let background = [255, 255, 255];
            for (const color of layers.reverse())
              background = mix(color, background);
            const ink = mix(rgba(getComputedStyle(el).color), background);
            const luminance = (rgb) =>
              rgb
                .map((v) => v / 255)
                .map((v) =>
                  v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4,
                )
                .reduce(
                  (sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i],
                  0,
                );
            const a = luminance(ink),
              b = luminance(background);
            return {
              text: el.textContent.slice(0, 45),
              ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05),
            };
          }),
        );
      assert.ok(
        contrast.every((c) => c.ratio >= 4.5),
        `Readable secondary text in ${theme}: ${JSON.stringify(contrast.filter((c) => c.ratio < 4.5))}`,
      );
      assert.equal(await page.locator(".home-experience").count(), 1);
      assert.equal(
        await page
          .getByRole("button", { name: /^Notifications(?: \(|$)/ })
          .count(),
        1,
      );
      assert.equal(
        await page.evaluate(() => window.homeQa.widgetsMounted),
        0,
        "Heavy widgets stay unmounted until requested",
      );
      await expect(page.getByText("$58,250", { exact: true })).toBeVisible();
      await expect(
        page.getByText("+16.5% this season", { exact: true }),
      ).toBeVisible();
      await expect(
        page.getByRole("img", { name: "Last 7 recorded portfolio values" }),
      ).toBeVisible();
      const own = await page.evaluate(() =>
        window.homeQa.queries.filter((q) =>
          ["pw_portfolios", "workout_log_sessions"].includes(q.table),
        ),
      );
      assert.deepEqual([...new Set(own.map(q => q.table))].sort(), ["pw_portfolios", "workout_log_sessions"]);
      assert.ok(
        own.every(
          (q) =>
            q.filters.some(
              (f) => f.key === "user_id" && f.value === "member",
            ) &&
            q.filters.some((f) => f.key === "club_id" && f.value === "club"),
        ),
        "Own data is scoped to member and club",
      );
      const roomReads = await page.evaluate(() => window.homeQa.queries.filter(q => q.table === "drafts"));
      assert.ok(roomReads.length > 0 && roomReads.every(q =>
        q.filters.some(f => f.key === "club_id" && f.value === "club") &&
        ["draft_participants(user_id,pick_order)", "draft_picks(count)", "draft_skips(count)"].every(field => q.columns.includes(field))),
      "Home reads the active club's draft roster and saved turn counts in the same request");
      assert.equal(
        (await page.evaluate(() => window.homeQa.writes)).length,
        0,
        "Home performs no feature-creation writes",
      );
      await page.evaluate(() => scrollTo(0, 0));
      await page.screenshot({
        path: join(output, `${width}-${theme}-top.png`),
      });
      await page.locator(".home-focus-section").scrollIntoViewIfNeeded();
      await page.screenshot({
        path: join(output, `${width}-${theme}-focus.png`),
      });
      await page.getByRole("tab", { name: "Upcoming", exact: true }).click();
      await expect(
        page
          .getByRole("tabpanel")
          .getByText("Sunday watch party", { exact: true }),
      ).toBeVisible();
      await page.getByRole("tab", { name: "In progress", exact: true }).focus();
      await page.keyboard.press("Home");
      await expect(
        page.getByRole("tab", { name: "Latest", exact: true }),
      ).toBeFocused();
      await page
        .getByRole("button", { name: "Customize shortcuts", exact: true })
        .click();
      await expect(
        page.getByRole("dialog", { name: "Your shortcuts", exact: true }),
      ).toBeVisible();
      await settle(page);
      await page.screenshot({ path: join(output, `${width}-${theme}-shortcuts.png`) });
      await expectEditorFits(page.getByRole("dialog", { name: "Your shortcuts" }));
      await page.getByRole("button", { name: "Done", exact: true }).click();
      await expect(page.getByRole("dialog", { name: "Your shortcuts" })).toHaveCount(0);
      await openLayoutEditor(page);
      const layout = page.getByRole("dialog", { name: "Customize home", exact: true });
      await page.screenshot({ path: join(output, `${width}-${theme}-layout.png`) });
      await page.keyboard.press("Escape");
      await expect(layout).toHaveCount(0);
      await expect(extrasButton(page)).toBeFocused();
      assert.deepEqual(await page.evaluate(() => window.homeQa.writes), [], "Unchanged settings do not trigger an account write");
      await extrasButton(page).click();
      await expect(
        page.getByRole("dialog", { name: "More from your club", exact: true }),
      ).toBeVisible();
      assert.ok((await page.evaluate(() => window.homeQa.widgetsMounted)) > 0);
      await page.keyboard.press("Escape");
      await context.close();
    }
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.on("pageerror", (e) => errors.push(e.message));
  await installHomeFixture(page, { homeBranding: true, includePocket: true });
  await go(page, "light");
  await expect(
    page.getByRole("heading", { name: "Hey, Alex.", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("link", { name: "View goal: Make the Drop", exact: true })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Make the Drop", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Next: 20", { exact: true })).toBeVisible();
  await go(page, "light");
  await page.getByRole("link", { name: "Add a Drop", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  assert.equal(
    (await page.evaluate(() => window.homeQa.writes)).length,
    0,
    "Opening the composer creates no post",
  );
  await go(page, "dark", "resume");
  await page.evaluate(() => window.stageHomeRun());
  await expect(
    page.getByRole("heading", { name: "Resume your run", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("region", { name: "For you", exact: true })
    .getByRole("link")
    .first()
    .click();
  await expect(
    page.getByText("/nexus/battle/endless", { exact: true }),
  ).toBeVisible();
  await go(page, "light", "limited");
  await expect(
    page.getByRole("heading", { name: "Hey, Alex.", exact: true }),
  ).toBeVisible();
  await noOverflow(page);
  await expect(page.getByRole("region", { name: "Explore your club" }).getByRole("link")).toHaveAttribute("href", "/chat");
  await expect(page.getByRole("link", { name: "Launch DH Pocket" })).toHaveCount(0);
  assert.equal(await page.locator(".home-feature-card").count(), 0);
  assert.ok(
    !(await page.evaluate(() => window.homeQa.queries)).some((q) =>
      [
        "daily_finds",
        "pw_portfolios",
        "workout_log_sessions",
        "nexus_core_profiles",
      ].includes(q.table),
    ),
    "Unavailable features do not query their signal tables",
  );
  await go(page, "dark", "empty");
  await expect(
    page.getByRole("heading", { name: "Hey, Alex.", exact: true }),
  ).toBeVisible();
  await noOverflow(page);
  await expect(page.getByRole("region", { name: "Explore your club" }).getByRole("link")).toHaveAttribute("href", "/feats");
  await expect(page.locator(".home-club-identity img")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Launch DH Pocket" })).toHaveCount(0);
  await expect(
    page.getByText("0 feats unlocked", { exact: true }),
  ).toBeVisible();
  await openLayoutEditor(page);
  await page.keyboard.press("Escape");
  await expect(extrasButton(page)).toBeFocused();
  await go(page, "light", "broken-logo");
  await expect(page.getByRole("heading", { name: "Hey, Alex." })).toBeVisible();
  await expect(page.locator(".home-club-identity img")).toHaveCount(0);
  await expect(page.locator(".home-club-identity")).toHaveText("Dry My Horse");
  await go(page, "dark");
  await expect(
    page.getByRole("heading", { name: "Hey, Alex.", exact: true }),
  ).toBeVisible();
  await page.evaluate(() => {
    window.homeQa.failTables = ["activity_feed"];
  });
  await page.getByRole("button", { name: "Refresh home", exact: true }).click();
  await expect(page.locator(".home-error")).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Hey, Alex.", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("$58,250", { exact: true })).toBeVisible();
  await page.getByRole("tab", { name: "Upcoming", exact: true }).click();
  await expect(
    page.getByRole("tabpanel").getByText("Sunday watch party", { exact: true }),
  ).toBeVisible();
  await page.evaluate(() => {
    window.homeQa.failTables = [];
  });
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(page.locator(".home-error")).not.toBeVisible();
  await page.evaluate(() => {
    window.homeQa.failProgress = true;
  });
  await page.getByRole("button", { name: "Refresh home", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Refresh your progress", exact: true }),
  ).toBeVisible();
  await page.evaluate(() => {
    window.homeQa.failProgress = false;
  });
  await page
    .getByRole("button", { name: "Refresh your progress", exact: true })
    .click();
  await expect(
    page.getByRole("link", { name: "View goal: Make the Drop", exact: true }),
  ).toBeVisible();
  await page.close();
  console.log("PASS Dashboard and shared shell across nine sizes and both themes, club branding, Pocket access, scoped reads, deep links, saved run and recovery");
}

try {
  if (!process.argv.includes("--layouts-only")) await checkDashboard();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
  page.on("pageerror", (e) => errors.push(e.message));
  await installHomeFixture(page, { homeBranding: true, includePocket: true });
  await checkPersonalHome(page);
  await checkHomeTemplates(page);
  await checkDisabledApps(page);
  assert.deepEqual(errors, []);
  console.log("PASS Home customization through Club extras, keyboard focus, personal layout save, recovery and disabled app filtering");
} finally {
  await browser.close();
}
