// Production page, SQL migrations and simulation. Only identity, network and
// the scheduler transport are substituted. No connection to a production club.
import { chromium, webkit, expect, type Page } from "@playwright/test";
import assert from "node:assert/strict";
import { mkdtemp, readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createLeagueTestDb } from "./lib/call-sheet-test-db.mjs";
import { installHomeFixture } from "./dh-home-fixture.mjs";
import { drainQueue } from "../supabase/functions/call-sheet-worker/worker.ts";
import { coachFirstSeason } from "./lib/call-sheet-browser-entry.mts";

const env = await createLeagueTestDb(),
  { db, club, users, asUser, action, state } = env;
const directory = await mkdtemp(join(tmpdir(), "football-browser-"));
const errors: string[] = [];
const browser =
  process.env.CSF_BROWSER === "webkit"
    ? await webkit.launch()
    : await chromium.launch({
        executablePath:
          process.env.CHROME_BIN || (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined),
        args: ["--no-sandbox"],
      });
const migration = async (file) =>
  db.exec(await readFile(new URL("../supabase/migrations/" + file, import.meta.url), "utf8"));
const query = async (name: string, args: Record<string, unknown>, connection = db) => {
  assert.match(name, /^csf_[a-z_]+$/);
  const entries = Object.entries(args).filter(([, v]) => v !== undefined);
  const bindings = entries.map(([k], i) => {
    assert.match(k, /^p_[a-z_]+$/);
    return k + "=> $" + (i + 1);
  });
  return (
    await connection.query(
      "select public." + name + "(" + bindings.join(",") + ") as result",
      entries.map(([, v]) => (v && typeof v === "object" ? JSON.stringify(v) : v)),
    )
  ).rows[0].result;
};
const base = process.env.CSF_QA_URL || "http://127.0.0.1:8187";
const fixtureUrl = base + "/scripts/fixtures/call-sheet.html";

async function memberRequest(user: string, name: string, args: Record<string, unknown>) {
  return db.transaction(async (tx) => {
    await tx.query("select set_config('test.uid',$1,true),set_config('test.club',$2,true)", [user, club]);
    return query(name, args, tx);
  });
}

async function prepare(p: Page, user: string) {
  p.on("pageerror", (e) => errors.push(e.message));
  await installHomeFixture(p, {
    pocket: { clubId: club, userId: user, admin: user === users[0], installedSlugs: ["call-sheet-football"] },
  });
  const allowed = new Set([
    "csf_state",
    "csf_action",
    "csf_scout_week",
    "csf_film",
    "csf_cuts",
    "csf_personnel",
    "csf_personnel_action",
    "csf_recover",
    "csf_record_book",
  ]);
  await p.exposeFunction("footballTransport", async (name, args) => {
    assert.ok(allowed.has(name));
    try {
      const data = await memberRequest(user, name, args);
      return { data, error: null };
    } catch (e) {
      return { data: null, error: { message: e.message } };
    }
  });
  await p.route("**/src/integrations/supabase/client.ts*", (r) =>
    r.fulfill({
      contentType: "text/javascript",
      body: `export const supabase={rpc:(name,args)=>{const p=window.footballTransport(name,args);p.abortSignal=()=>p;return p;}};`,
    }),
  );
}
try {
  await db.exec(`create schema cron;create table cron.job(jobname text,schedule text,command text);
    create function cron.schedule(text,text,text) returns bigint language sql as $$ select 1::bigint $$;
    create schema vault;create table vault.decrypted_secrets(name text,decrypted_secret text);
    create schema net;create table notification_preferences(user_id uuid primary key);
    create table notifications(id uuid default gen_random_uuid(),user_id uuid,club_id uuid,type text,title text,body text,url text);`);
  await migration("20261203091000_csf_personnel.sql");
  await migration("20261203091500_csf_conditioning.sql");
  await migration("20261203092000_csf_worker.sql");
  await migration("20261203094000_csf_scouting.sql");
  await migration("20261203095000_csf_record_book.sql");
  await migration("20261203100000_csf_lock_revisions.sql");
  await migration("20261203101000_csf_franchise_workshop.sql");
  await coachFirstSeason(browser, {
    fixtureUrl,
    prepare,
    users,
    directory,
    readFranchise: (user) => memberRequest(user, "csf_state", { p_club: club, p_season: null }),
  });
  await asUser(users[0]);
  const first = await state();
  assert.equal(first.season.week, 1);
  assert.equal(first.teams.length, 2);
  const seasonId = first.season.id;
  const fixture = first.fixtures.find((f) => f.week === 1).id;
  assert.equal(first.fixtures.find((f) => f.id === fixture).status, "queued");
  let final = false;
  for (let i = 0; i < 12 && !final; i++) {
    const drained = await drainQueue(query, { chunks: 25, budgetMs: 20000 });
    assert.equal(drained.failed, 0);
    final = drained.completed > 0;
  }
  assert.ok(final, "Fixture must reach the final whistle");
  assert.equal((await state()).season.week, 2);
  await asUser(users[0]);
  for (const [width, height, theme] of [
    [360, 740, "light"],
    [393, 873, "dark"],
    [1366, 850, "light"],
  ] as const) {
    const context = await browser.newContext({
      viewport: { width, height },
      hasTouch: width < 500,
      reducedMotion: width === 393 ? "reduce" : "no-preference",
    });
    const p = await context.newPage();
    await prepare(p, users[0]);
    const url = fixtureUrl + "?theme=" + theme;
    await p.goto(url);
    await expect(p.getByRole("heading", { name: "Call Sheet Football" })).toBeVisible();
    await expect(p.getByText(/Prepare for/i).first()).toBeVisible({ timeout: 15000 });
    const within = async () =>
      assert.ok(
        await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        "Horizontal overflow at " + width,
      );
    const dock = p.locator(".csf-stations");
    const station = (name: string) => dock.getByRole("button", { name, exact: true });
    const capture = (name: string) => p.screenshot({ path: join(directory, width + "-" + name + ".png") });
    await expect(station("League office")).toHaveAttribute("aria-current", "page");
    assert.equal(
      await p.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches),
      width === 393,
    );
    const glide = await dock.evaluate((element) =>
      Number.parseFloat(getComputedStyle(element, "::before").transitionDuration),
    );
    if (width === 393) expect(glide).toBeLessThan(0.001);
    else expect(glide).toBeGreaterThan(0.05);
    if (width < 500) {
      expect(await dock.evaluate((el) => getComputedStyle(el).position)).toBe("fixed");
      const bounds = await dock.boundingBox();
      assert.ok(
        bounds && bounds.y + bounds.height <= height + 1 && bounds.y + bounds.height >= height - 2,
        "phone dock stays within safe viewport",
      );
      for (const control of await dock.getByRole("button").all()) {
        const box = await control.boundingBox();
        assert.ok(
          box && box.width >= 44 && box.height >= 44 && box.x >= 0 && box.x + box.width <= width + 1,
          "dock destination fits a thumb",
        );
      }
    }
    const art = await p.evaluate(async () => {
      const image = new Image();
      image.src = "/games/call-sheet/sideline.webp";
      await image.decode();
      return [image.naturalWidth, image.naturalHeight];
    });
    assert.ok(art[0] >= 500 && art[1] > 0, "the sideline illustration decodes at game resolution");
    const press = async (locator) => (width < 500 ? locator.tap() : locator.click());
    await within();
    await p.screenshot({ path: join(directory, width + "-office.png") });
    await press(p.getByRole("button", { name: "Coach desk", exact: true }).first());
    await expect(p.getByRole("button", { name: "Lock sheet", exact: true })).toBeVisible();
    await within();
    await press(p.getByRole("button", { name: "Playbook", exact: true }));
    await expect(station("Coach desk")).toHaveAttribute("aria-current", "page");
    await press(p.getByRole("button", { name: "Browse plays" }));
    const plays = p.getByRole("dialog");
    await expect(plays).toBeVisible();
    // A portal can inherit the club dialog surface while retaining the game's heading ink.
    const colors = await plays.evaluate((surface) => [
      getComputedStyle(surface.querySelector("h2")!).color,
      getComputedStyle(surface).backgroundColor,
    ]);
    const [ink, paper] = colors.map((color) => {
      const channels = color
        .match(/[\d.]+/g)!
        .slice(0, 3)
        .map((value) => {
          const s = Number(value) / 255;
          return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
        });
      return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
    });
    const contrast = (Math.max(ink, paper) + 0.05) / (Math.min(ink, paper) + 0.05);
    expect(contrast).toBeGreaterThanOrEqual(4.5);
    const filter = plays.getByRole("button", { name: "Pass", exact: true });
    await press(filter);
    await expect(filter).toHaveAttribute("aria-pressed", "true");
    await within();
    await capture("selector");
    const selected = plays.getByRole("button", { name: "Select Quick outs", exact: true });
    if (width < 500) await selected.tap();
    else {
      await selected.focus();
      await p.keyboard.press("Enter");
    }
    await expect(plays).not.toBeVisible();
    await expect(p.getByLabel("Play name", { exact: true })).toHaveValue("Quick outs");
    const advanced = p.locator("summary").filter({ hasText: "Advanced settings" });
    const protection = p.getByLabel("Protection", { exact: true });
    await expect(protection).toBeHidden();
    if (width > 500) {
      await advanced.focus();
      await p.keyboard.press("Enter");
    } else await advanced.tap();
    await expect(protection).toBeVisible();
    await advanced.click();
    await expect(protection).toBeHidden();
    await capture("book");
    await press(p.getByRole("button", { name: "Duplicate", exact: true }));
    const playName = "Boundary relay " + width;
    await p.getByLabel("Play name", { exact: true }).fill(playName);
    const flip = p.getByRole("button", { name: "Flip field", exact: true });
    if (width > 500) {
      await flip.focus();
      await p.keyboard.press("Enter");
    } else await flip.tap();
    const save = p.getByRole("button", { name: "Save now", exact: true });
    if (await save.isVisible()) await press(save);
    await expect
      .poll(
        async () =>
          Boolean(
            (await state(seasonId)).book.data.plays?.some(
              (play) => play.name === playName && play.direction === -1,
            ),
          ),
        { timeout: 10000 },
      )
      .toBe(true);

    await within();
    await press(p.getByRole("button", { name: "Scouting", exact: true }));
    await press(p.getByRole("button", { name: "Reveal results", exact: true }));
    await expect(p.getByRole("heading", { name: "Scout packet" })).toBeVisible({ timeout: 20000 });
    await within();
    await press(p.getByRole("button", { name: "Film room", exact: true }));
    await press(
      p
        .getByRole("button")
        .filter({ hasText: /WK 1.*Watch film/ })
        .first(),
    );
    await expect(p.locator("svg.csf-field")).toBeVisible({ timeout: 30000 });
    await expect(station("Film room")).toHaveAttribute("aria-current", "page");
    const film = p.getByRole("region", { name: "Game film" });
    const camera = film.getByRole("button", { name: "Camera" });
    await press(camera);
    await expect(camera).toHaveAttribute("aria-pressed", "true");
    await expect(film.locator("svg.csf-field")).toHaveAttribute("aria-label", /^All-22/);
    const play = film.getByRole("button", { name: "Play", exact: true }),
      pause = film.getByRole("button", { name: "Pause", exact: true });
    const scrub = film.getByRole("slider", { name: "Scrub this snap" });
    await press(play);
    await expect(pause).toBeVisible();
    await expect.poll(async () => Number(await scrub.inputValue())).toBeGreaterThan(0);
    await press(pause);
    await expect(play).toBeVisible();
    const pausedAt = await scrub.inputValue();
    await p.waitForTimeout(160);
    expect(await scrub.inputValue()).toBe(pausedAt);
    const snapLabel = film.locator(".csf-snap-counter");
    const playingSnap = await snapLabel.textContent();
    await press(film.getByRole("button", { name: "Next snap" }));
    await expect(snapLabel).not.toHaveText(playingSnap!);
    await press(film.getByRole("button", { name: "Previous snap" }));
    await expect(snapLabel).toHaveText(playingSnap!);
    await film.locator("svg.csf-field").scrollIntoViewIfNeeded();
    await capture("film");
    await within();
    // Return to a consistent play for the same coach across all three device sessions.
    await p.goto(url + "&view=film&fixture=" + fixture + "&snap=1");
    await expect(p.getByText(/SNAP 1 ·/)).toBeVisible();
    const cutControl = p.getByRole("button", { name: /^(Save clip|Saved)$/ });
    await expect(cutControl).toBeVisible();
    if (width === 360) await press(cutControl);
    else await expect(cutControl).toHaveText("Saved");
    await expect(p.getByText("Saved & shared cuts · 1")).toBeVisible();
    await p.goto(url + "&view=film&fixture=" + fixture + "&snap=3");
    await expect(p.locator("svg.csf-field")).toBeVisible();
    await expect(p.getByText(/SNAP 3 ·/)).toBeVisible();
    await press(p.getByRole("button", { name: "Coach desk", exact: true }).first());
    await press(p.getByRole("button", { name: "Lock sheet", exact: true }));
    if (width === 360) {
      // Another device saves a new playbook version after this coach reviewed it.
      const remote = await state(seasonId),
        changed = structuredClone(remote.book.data);
      changed.plays[0].favorite = !changed.plays[0].favorite;
      await action("saveBook", { seasonId, revision: remote.book.revision, data: changed });
      await press(p.getByRole("button", { name: "Confirm lock", exact: true }));
      await expect(p.getByText(/playbook or roster changed/i)).toBeVisible();
      assert.equal((await state(seasonId)).plan.locked, false);
      await expect(p.getByRole("button", { name: "Confirm lock", exact: true })).toHaveCount(0);
      await press(p.getByRole("button", { name: "Lock sheet", exact: true }));
    }
    await press(p.getByRole("button", { name: "Confirm lock", exact: true }));
    await expect(p.getByRole("button", { name: "Reopen", exact: true })).toBeVisible();
    const locked = (await state(seasonId)).plan;
    assert.equal(locked.locked, true, "phone lock must reach the actual database");
    await press(p.getByRole("button", { name: "Reopen", exact: true }));
    await expect(p.getByRole("button", { name: "Lock sheet", exact: true })).toBeVisible();
    await p.getByRole("link", { name: "Return to DH Games" }).focus();
    await p.keyboard.press("Enter");
    await expect(p.getByRole("heading", { name: "DH Games" })).toBeVisible();
    await context.close();
  }
  assert.deepEqual(errors, []);
  console.log(
    "Passed first-season entry, team creation, guided kickoff, office, dock, illustrations, play selector, scrolling, scouting, film playback/pause/camera, cut, deep link, stale confirmation, lock/reopen and return at 360, 393 and 1366 CSS pixels. Screens:",
    directory,
  );
} finally {
  await browser.close();
  await db.close();
}
