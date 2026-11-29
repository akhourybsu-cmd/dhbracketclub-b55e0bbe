// Run against the Vite development server. The fixture validates and persists real move replays.
import { strict as assert } from "node:assert";
import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium, expect, webkit } from "@playwright/test";
import { installRuneFixture } from "./rune-fixture.mjs";

const base = process.env.RUNE_QA_URL || "http://127.0.0.1:8080";
const output = process.env.RUNE_QA_OUTPUT;
const safari = process.env.RUNE_QA_BROWSER === "webkit";
const engine = safari ? "webkit" : "chromium";
if (output) await mkdir(output, { recursive: true });
const browser = safari
  ? await webkit.launch()
  : await chromium.launch({
      executablePath: process.env.RUNE_QA_CHROMIUM || (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined),
      args: ["--no-sandbox"],
    });

const first = "/rune-delve/chamber/ember-01";
const tile = (page, cell) => page.locator(`[data-puzzle-cell="${cell}"]`);
const playerAt = (page, cell) => expect(tile(page, cell)).toHaveAttribute("data-puzzle-player", "true");
async function go(page, route, params = {}) {
  await page.goto(`${base}/scripts/fixtures/rune.html?${new URLSearchParams({ route, ...params })}`, { waitUntil: "domcontentloaded" });
  await expect(page.locator("[data-qa-route]")).toHaveAttribute("data-qa-route", route);
}
async function inFrame(page, locator) {
  await expect(locator).toBeInViewport({ ratio: 0.99 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "Layout fits viewport width");
}
async function shot(page, name) {
  if (output) await page.screenshot({ path: join(output, `${engine}-${name}.png`) });
}

async function opening(page, touch) {
  const press = (cell) => touch ? tile(page, cell).tap() : tile(page, cell).click();
  await go(page, "/rune-delve");
  const home = page.getByTestId("puzzle-home");
  const launch = home.locator(`a[href="${first}"]`).first();
  await inFrame(page, launch);
  await shot(page, touch ? "home-phone" : "home-desktop");
  await home.locator('a[href="/rune-delve/legacy"]').click();
  await expect(page.locator('header[data-rune-edition="archive"]')).toContainText("Combat Archive");
  await page.getByRole("button", { name: "Return to puzzle journey" }).click();
  await launch.click();
  await playerAt(page, 7);
  const board = page.getByTestId("puzzle-board");
  const undo = page.getByRole("button", { name: "Undo last step" });
  await inFrame(page, board);
  await inFrame(page, undo);
  await shot(page, touch ? "chamber-phone" : "chamber-desktop");

  await press(14); // A distant stone cannot cause a push or spend a move.
  await playerAt(page, 7);
  await expect(tile(page, 14)).toHaveAttribute("data-puzzle-stone", "red");
  await expect(undo).toBeDisabled();

  // Interrupt immediately after the first committed step, independent of browser/CI frame speed.
  await board.evaluate((element) => {
    const observer = new MutationObserver(() => {
      if (!element.querySelector('[data-puzzle-player="true"]:not([data-puzzle-cell="7"])')) return;
      observer.disconnect();
      document.querySelector('button[aria-label="Undo last step"]').click();
    });
    observer.observe(element, { attributes: true, subtree: true, attributeFilter: ["data-puzzle-player"] });
  });
  await press(28);
  await expect(undo).toBeDisabled();
  // Wait past the entire planned walk to catch stale queued movement after Undo.
  await page.waitForTimeout(800);
  await playerAt(page, 7);

  await board.evaluate((element) => {
    window.walkTrace = [];
    const observer = new MutationObserver(() => {
      const player = element.querySelector('[data-puzzle-player="true"]');
      if (player) window.walkTrace.push(Number(player.dataset.puzzleCell));
      if (player?.dataset.puzzleCell === "28") observer.disconnect();
    });
    observer.observe(element, { attributes: true, subtree: true, attributeFilter: ["data-puzzle-player"] });
  });
  await press(28);
  await playerAt(page, 28);
  const path = await page.evaluate(() => window.walkTrace);
  assert.ok(path.length >= 6, "A long walk renders each step");
  let previous = 7;
  for (const cell of path) {
    assert.equal(Math.abs(cell % 6 - previous % 6) + Math.abs(Math.floor(cell / 6) - Math.floor(previous / 6)), 1);
    previous = cell;
  }
  assert.ok(!path.includes(21), "A walk around the treasure leaves it available");
  await expect(tile(page, 21)).toHaveAttribute("aria-label", /treasure/i);

  // The QA router keeps its URL in memory. Remount at the played location as a real reload would.
  await go(page, first);
  await playerAt(page, 28);
  await press(13);
  await playerAt(page, 13);
  if (touch) await press(14);
  else await page.keyboard.press("ArrowRight");
  await playerAt(page, 14);
  await expect(tile(page, 15)).toHaveAttribute("data-puzzle-stone", "red");
  for (const cell of [20, 21, 22]) await press(cell);
  await expect(page.getByRole("dialog", { name: /Chamber restored|Tutorial complete/ })).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.runeQa.tables.rune_puzzle_receipts.length)).toBe(1);
  const receipt = await page.evaluate(() => window.runeQa.tables.rune_puzzle_receipts[0]);
  assert.equal(receipt.room_id, "ember-01");
  assert.equal(receipt.result.stars, 3);
  assert.equal(receipt.result.pushes, 1);
  assert.equal(receipt.result.moves, receipt.actions.length);
  assert.ok(receipt.result.treasureCollected);
}

async function explore(page) {
  // This later adventure has a brass key in its second room and a matching lock in its first.
  await go(page, "/rune-delve/chamber/keep-01", { puzzleCompleted: "24" });
  await playerAt(page, 26);
  await inFrame(page, page.getByTestId("puzzle-board"));
  await inFrame(page, page.getByRole("button", { name: "Open chamber map" }));
  const keys = ["Left", "Left", "Right", "Down", "Up", "Left", "Right", "Up", "Up"];
  for (const key of keys) await page.keyboard.press(`Arrow${key}`);
  await playerAt(page, 49);
  const play = page.getByTestId("puzzle-play");
  await expect(play).toHaveAttribute("data-puzzle-keys", "gold");
  await page.getByRole("button", { name: "Open chamber map" }).click();
  const map = page.getByRole("dialog", { name: "Chamber map" });
  await inFrame(page, map);
  await expect(map.locator('[data-map-area][data-discovered="true"]')).toHaveCount(2);
  await shot(page, "expedition-map");
  await map.getByRole("button", { name: "Return to exploration" }).click();
  await playerAt(page, 49);
}

try {
  for (const mobile of [true, false]) {
    const context = await browser.newContext({
      viewport: mobile ? { width: 320, height: 568 } : { width: 1280, height: 800 },
      isMobile: mobile, hasTouch: mobile, reducedMotion: mobile ? "reduce" : "no-preference",
    });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await installRuneFixture(page);
    await opening(page, mobile);
    if (mobile) await page.setViewportSize({ width: 812, height: 375 });
    await explore(page);
    assert.deepEqual(errors, [], "No uncaught errors during the playthrough");
    console.log(`PASS ${engine} ${mobile ? "phone portrait + landscape" : "desktop"}: archive, walking, undo, reload, push, replay receipt, key and map`);
    await context.close();
  }
} finally {
  await browser.close();
}
