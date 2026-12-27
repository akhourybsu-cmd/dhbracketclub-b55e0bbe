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
import { checkBroadcast, checkLiveEdge, recordedSnaps } from "./lib/call-sheet-browser-film.mts";
import { checkSeasonStatistics, checkHistoricalSeason, returnForNextSeason } from "./lib/call-sheet-browser-statistics.mts";
import { checkCallCategories, checkRosterDirectory } from "./lib/call-sheet-browser-management.mts";

const rosterWrites = new WeakMap<Page, Promise<void>>();
function holdRosterWrite(page: Page) {
  let release!: () => void;
  const pendingWrite = new Promise<void>((resolve) => {
    release = resolve;
  });
  rosterWrites.set(page, pendingWrite);
  return () => {
    rosterWrites.delete(page);
    release();
  };
}

function contrastRatio(ink: string, paper: string) {
  const [a, b] = [ink, paper].map((color) => {
    const channels = color.match(/[\d.]+/g);
    assert.ok(channels && channels.length >= 3, "Expected computed RGB colors");
    const [r, g, b] = channels.slice(0, 3).map((v) => {
      const s = Number(v) / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return r * 0.2126 + g * 0.7152 + b * 0.0722;
  });
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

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
  // The worker deliberately collapses exceptions into a retry. In this
  // disposable league retain the failing stage and SQLSTATE, never a payload.
  if (name === "csf_retry_job") console.error("Call Sheet worker retry stage", args.p_code);
  try {
    return (
      await connection.query(
        "select public." + name + "(" + bindings.join(",") + ") as result",
        entries.map(([, v]) => (v && typeof v === "object" ? JSON.stringify(v) : v)),
      )
    ).rows[0].result;
  } catch (error) {
    if (name === "csf_store_chunk" || name === "csf_report_source") {
      const code = error instanceof Error && "code" in error ? error.code : "unknown";
      console.error("Call Sheet worker RPC failed", name, code, "packet", args.p_before);
    }
    throw error;
  }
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
    "csf_player_records",
    "csf_player_history",
    "csf_team_statistics",
  ]);
  await p.exposeFunction("footballTransport", async (name, args) => {
    assert.ok(allowed.has(name));
    try {
      if (name === "csf_action" && args.p_action === "saveDesk" && args.p_data?.roster)
        await rosterWrites.get(p);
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
  await migration("20261203102000_csf_fixture_rules_v2.sql");
  await migration("20261203103000_csf_player_records.sql");
  await migration("20261203104000_csf_empty_franchises.sql");
  await migration("20261203105000_csf_competitive_readiness.sql");
  await migration("20261203105500_csf_scout_rules.sql");
  await migration("20261203105700_csf_report_links.sql");
  await migration("20261203110000_csf_fixture_rules_v3.sql");
  await migration("20261203111000_csf_roster_profiles.sql");
  await migration("20261203112000_csf_fixture_rules_v4.sql");
  await migration("20261203114000_csf_team_statistics.sql");
  await migration("20261203115000_csf_player_season_register.sql");
  await migration("20261214050000_csf_player_history.sql");
  await migration("20261216040000_csf_fixture_rules_v5.sql");
  await coachFirstSeason(browser, {
    fixtureUrl,
    prepare,
    holdRosterWrite,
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
  const access = {
    browser,
    url: fixtureUrl + "?view=film&fixture=" + fixture,
    prepare,
    owner: users[0],
    spectator: users[2],
    read: (user: string, chunk: number) => memberRequest(user, "csf_film", {
      p_club: club, p_fixture: fixture, p_chunk: chunk,
    }),
  };
  await checkLiveEdge(access, async () => {
    const pass = await drainQueue(query, { chunks: 1, budgetMs: 20000 });
    assert.equal(pass.failed, 0);
  });
  let final = false;
  for (let i = 0; i < 12 && !final; i++) {
    const drained = await drainQueue(query, { chunks: 25, budgetMs: 20000 });
    assert.equal(drained.failed, 0);
    final = drained.completed > 0;
  }
  assert.ok(final, "Fixture must reach the final whistle");
  assert.equal((await state()).season.week, 2);
  const filmExamples = await recordedSnaps(access, first.myTeamId);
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
    for (const name of ["Scouting", "Film room", "League office", "Coach desk"]) {
      await press(station(name));
      await expect(dock.locator('[aria-current="page"]')).toHaveText(name);
    }
    await expect(p.getByRole("button", { name: "Lock sheet", exact: true })).toBeVisible();
    await within();
    const workspaces = p.getByRole("navigation", { name: "Coaching workspaces" });
    await press(workspaces.getByRole("button", { name: "Locker room", exact: true }));
    await checkRosterDirectory(p, () => state(seasonId), width, capture, contrastRatio);
    await within();
    await press(workspaces.getByRole("button", { name: "Call sheet", exact: true }));
    const beforeBrowse = (await state(seasonId)).plan;
    await checkCallCategories(p, width);
    await within();
    await capture("weekly-sheet");
    assert.deepEqual((await state(seasonId)).plan, beforeBrowse, "Browsing calls keeps the weekly sheet intact");
    await press(p.getByRole("button", { name: "Playbook", exact: true }));
    await expect(station("Coach desk")).toHaveAttribute("aria-current", "page");
    await checkCallCategories(p, width);
    await press(p.getByRole("button", { name: "Browse plays" }));
    const plays = p.getByRole("dialog");
    await expect(plays).toBeVisible();
    // A portal can inherit the club dialog surface while retaining the game's heading ink.
    const colors = await plays.evaluate((surface) => [
      getComputedStyle(surface.querySelector("h2")!).color,
      getComputedStyle(surface).backgroundColor,
    ]);
    expect(contrastRatio(colors[0], colors[1])).toBeGreaterThanOrEqual(4.5);
    const filter = plays.getByRole("button", { name: "Pass", exact: true });
    // Sample the first paint of the switch. Waiting for a screenshot or an assertion
    // first would miss the disappearing labels seen on phones during the transition.
    const filterGroup = plays.getByRole("group", { name: "Play filters" });
    await press(filterGroup.getByRole("button", { name: "All", exact: true }));
    await filterGroup.evaluate((group) => {
      const samples: string[][] = [];
      const afterSwitch = new MutationObserver(() => {
        for (const button of group.querySelectorAll("button")) {
          const style = getComputedStyle(button);
          samples.push([style.color, style.backgroundColor]);
        }
        group.setAttribute("data-qa-ink", JSON.stringify(samples));
        afterSwitch.disconnect();
      });
      afterSwitch.observe(group, { subtree: true, attributes: true, attributeFilter: ["aria-pressed"] });
    });
    await press(filter);
    await expect(filter).toHaveAttribute("aria-pressed", "true");
    const samples: [string, string][] = JSON.parse((await filterGroup.getAttribute("data-qa-ink"))!);
    expect(samples).toHaveLength(5);
    for (const [ink, paper] of samples) expect(contrastRatio(ink, paper)).toBeGreaterThanOrEqual(4.5);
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
    const diagram = p.getByRole("group", { name: "Quick outs assignments" });
    const trace = p.getByRole("button", { name: "Trace call", exact: true });
    await trace.scrollIntoViewIfNeeded();
    await trace.focus();
    const beforeTrace = await p.evaluate(() => window.scrollY);
    await trace.press("Enter");
    const firstTrace = await diagram.locator(".cs-drawing").elementHandle();
    assert.ok(firstTrace);
    await trace.press("Enter");
    expect(await firstTrace.evaluate((el) => el.isConnected)).toBe(false);
    await expect(trace).toBeFocused();
    await expect(diagram.locator(".cs-trace-landmark").first()).toBeVisible();
    if (width === 393) await expect(diagram.locator(".cs-trace-runner").first()).toBeHidden();
    else await expect(diagram.locator(".cs-trace-runner").first()).toBeAttached();
    expect(Math.abs((await p.evaluate(() => window.scrollY)) - beforeTrace)).toBeLessThanOrEqual(1);
    await press(p.getByRole("button", { name: "Previous play" }));
    await press(p.getByRole("button", { name: "Next play" }));
    await expect(diagram).toBeVisible();
    await expect(diagram.locator(".cs-drawing")).toHaveCount(0);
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
    const protectionKeys = p.getByRole("group", { name: "Pass protection" });
    const routeList = p.getByRole("list", { name: "Quarterback progression" });
    const receiverKeys = routeList.getByRole("button");
    const fullOrder = await receiverKeys.allTextContents();
    assert.equal(fullOrder.length, 5);
    await press(protectionKeys.getByRole("button", { name: /^7 protectors/ }));
    await expect(receiverKeys).toHaveCount(3);
    await within();
    await press(protectionKeys.getByRole("button", { name: /^5 protectors/ }));
    await expect(receiverKeys).toHaveCount(5);
    assert.deepEqual(await receiverKeys.allTextContents(), fullOrder);
    await press(receiverKeys.first());
    await expect(receiverKeys.first()).toHaveAttribute("aria-pressed", "true");
    await within();
    await capture("progression");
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
    await capture("scout");
    await within();
    await press(station("League office"));
    await checkSeasonStatistics(p, club, seasonId, first.myTeamId,
      (name, args) => memberRequest(users[0], name, args), capture);
    await within();
    await press(station("Stats"));
    await expect(station("Stats")).toHaveAttribute("aria-current", "page");
    const statistics = p.getByRole("region", { name: "Player statistics" });
    await expect(p.getByRole("heading", {name:"Franchise statistics",exact:true})).toBeInViewport();
    await expect(statistics.getByRole("list").getByRole("button")).toHaveCount(53);
    const sortBy = statistics.getByRole("combobox", {name:"Sort by",exact:true});
    const selectStyle = await sortBy.evaluate(el => {
      const style = getComputedStyle(el);
      return {ink:style.color, paper:style.backgroundColor, appearance:style.appearance, arrow:style.backgroundImage};
    });
    assert.equal(selectStyle.appearance,"none");
    assert.notEqual(selectStyle.arrow,"none");
    assert.ok(contrastRatio(selectStyle.ink,selectStyle.paper) >= 4.5);
    await sortBy.selectOption("passYards");
    await capture("stats");
    await statistics.getByRole("combobox", { name:"Position", exact:true }).selectOption("QB");
    await press(statistics.getByRole("list").getByRole("button").first());
    await press(statistics.getByRole("button", {name:"Advanced", exact:true}));
    await expect(statistics.getByText("Passer rating", {exact:true})).toBeVisible();
    await within();
    const desk = p.getByRole("region", { name: "Franchise statistics", exact: true });
    await press(desk.getByRole("button", { name: "League", exact: true }));
    const board = desk.getByRole("table", { name: "Regular season standings" });
    await expect(board).toBeVisible();
    await press(board.getByRole("button", { name: /team details$/ }).first());
    const rank = desk.getByRole("region", { name: /team details$/ });
    await expect(rank).toBeVisible();
    await expect(desk.getByRole("region", { name: "Regular season leaders" })).toBeVisible();
    await board.evaluate(el => el.closest("section")!.scrollIntoView({ block: "start", behavior: "instant" }));
    await capture("standings");
    await within();
    await desk.locator(".csf-honors").evaluate(el => el.scrollIntoView({ block: "start", behavior: "instant" }));
    await capture("honors");
    await press(rank.getByRole("button", { name: /View .+ stats/ }));
    const box = desk.getByRole("table", { name: "Team comparison", exact: true });
    await expect(box).toBeVisible();
    await desk.getByRole("region", { name: "Team statistics" }).evaluate(el =>
      el.scrollIntoView({ block: "start", behavior: "instant" }));
    await capture("team-comparison");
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
    // A kickoff touchback or a stoppage can legitimately have a stationary field.
    // Measure motion on a recorded, counted scrimmage call with both units on the field.
    await p.goto(access.url + "&snap=" + filmExamples.offense.seq);
    await expect(film.locator(".csf-snap-counter")).toHaveText("#" + filmExamples.offense.seq);
    const camera = film.getByRole("button", { name: "Camera" });
    const monitorHeight = () =>
      film.locator(".csf-film-monitor").evaluate((el) => el.getBoundingClientRect().height);
    const beforeCamera = await monitorHeight();
    await press(camera);
    await expect(camera).toHaveAttribute("aria-pressed", "true");
    await expect(film.locator("svg.csf-field")).toHaveAttribute("aria-label", /^All-22/);
    expect(Math.abs((await monitorHeight()) - beforeCamera)).toBeLessThanOrEqual(1);
    const play = film.getByRole("button", { name: "Play", exact: true }),
      pause = film.getByRole("button", { name: "Pause", exact: true });
    const scrub = film.getByRole("slider", { name: "Scrub this snap" });
    await press(play);
    await expect(pause).toBeVisible();
    await expect.poll(async () => Number(await scrub.inputValue())).toBeGreaterThan(0);
    if (width !== 393) {
      // Sample actual changes to player positions during a moving play. Runner
      // load varies, so the timing is diagnostic; a frozen field is a failure.
      const gaps = await film.locator("svg.csf-field").evaluate(
        (svg) =>
          new Promise<number[]>((resolve) => {
            const times: number[] = [];
            const observer = new MutationObserver(() => times.push(performance.now()));
            observer.observe(svg, { subtree: true, attributes: true, attributeFilter: ["transform"] });
            setTimeout(() => {
              observer.disconnect();
              resolve(
                times
                  .slice(1)
                  .map((stamp, i) => stamp - times[i])
                  .sort((a, b) => a - b),
              );
            }, 800);
          }),
      );
      expect(gaps.length).toBeGreaterThan(0);
      const percentile = (p: number) => Math.round(gaps[Math.floor((gaps.length - 1) * p)]);
      console.log(
        `Film motion at ${width}px: ${gaps.length + 1} updates, median ${percentile(0.5)}ms, p95 ${percentile(0.95)}ms`,
      );
    }
    await press(pause);
    await expect(play).toBeVisible();
    const pausedAt = await scrub.inputValue();
    await p.waitForTimeout(160);
    expect(await scrub.inputValue()).toBe(pausedAt);
    await press(play);
    await scrub.press("End");
    await expect(play).toBeVisible();
    await expect(scrub).toHaveValue("100");
    await scrub.press("ArrowLeft");
    await expect(scrub).toHaveValue("99");
    await expect(scrub).toBeFocused();
    const snapLabel = film.locator(".csf-snap-counter");
    const playingSnap = await snapLabel.textContent();
    await press(film.getByRole("button", { name: "Next snap" }));
    await expect(snapLabel).not.toHaveText(playingSnap!);
    await press(film.getByRole("button", { name: "Previous snap" }));
    await expect(snapLabel).toHaveText(playingSnap!);
    await film.locator("svg.csf-field").scrollIntoViewIfNeeded();
    await capture("film");
    await within();
    await checkBroadcast(p, access, filmExamples, width);
    // Return to a consistent play for the same coach across all three device sessions.
    await p.goto(url + "&view=film&fixture=" + fixture + "&snap=1");
    await expect(film.locator(".csf-snap-counter")).toHaveText("#1");
    const cutControl = p.getByRole("button", { name: /^(Save clip|Saved)$/ });
    await expect(cutControl).toBeVisible();
    if (width === 360) await press(cutControl);
    else await expect(cutControl).toHaveText("Saved");
    await expect(p.getByText("Saved & shared cuts · 1")).toBeVisible();
    await p.goto(url + "&view=film&fixture=" + fixture + "&snap=3");
    await expect(p.locator("svg.csf-field")).toBeVisible();
    await expect(film.locator(".csf-snap-counter")).toHaveText("#3");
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
    await expect(p.getByRole("link", { name: "Return to DH Games" })).toHaveCount(0);
    await press(station("Game menu"));
    await p.getByRole("link", { name: "Return to DH Games" }).focus();
    await p.keyboard.press("Enter");
    await expect(p.getByRole("heading", { name: "DH Games" })).toBeVisible();
    await context.close();
  }
  const nextSeason = await returnForNextSeason(seasonId, users.slice(0,2), club, memberRequest, async () => {
    for (let i = 0; i < 16; i++) {
      const batch = await drainQueue(query, { chunks: 24, budgetMs: 20000 });
      assert.equal(batch.failed, 0);
      if (batch.completed) return;
    }
    assert.fail("The second-season test requires a settled fixture");
  });
  const nextDevice = await browser.newContext({viewport:{width:360,height:740}, hasTouch:true, reducedMotion:"reduce"});
  try {
    const stats = await nextDevice.newPage();
    await prepare(stats, users[0]);
    await checkHistoricalSeason(stats, fixtureUrl, club, first.myTeamId, seasonId, nextSeason,
      (name,args) => memberRequest(users[0], name, args));
  } finally {
    await nextDevice.close();
  }
  assert.deepEqual(errors, []);
  console.log(
    "Passed franchise setup, name and position safeguards, roster directory, used and unused player profiles, weekly and playbook category browsing, play filter contrast, current and archived franchise and player statistics, live film follow and pause, coach and spectator calls, weekly training, measured reading windows, film controls, deep links and lock recovery at 360, 393 and 1366 CSS pixels. Screens:",
    directory,
  );
} finally {
  await browser.close();
  await db.close();
}
