// Production page, SQL migrations and simulation. Only identity, network and
// the scheduler transport are substituted. No connection to a production club.
import { chromium, webkit, expect } from "@playwright/test";
import assert from "node:assert/strict";
import { mkdtemp, readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createLeagueTestDb } from "./lib/call-sheet-test-db.mjs";
import { installHomeFixture } from "./dh-home-fixture.mjs";
import { drainQueue } from "../supabase/functions/call-sheet-worker/worker.ts";
import { defaultPlan } from "../supabase/functions/_shared/call-sheet/book.ts";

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
const query = async (name: string, args: Record<string, unknown>) => {
  assert.match(name, /^csf_[a-z_]+$/);
  const entries = Object.entries(args).filter(([, v]) => v !== undefined);
  const bindings = entries.map(([k], i) => {
    assert.match(k, /^p_[a-z_]+$/);
    return k + "=> $" + (i + 1);
  });
  return (
    await db.query(
      "select public." + name + "(" + bindings.join(",") + ") as result",
      entries.map(([, v]) => (v && typeof v === "object" ? JSON.stringify(v) : v)),
    )
  ).rows[0].result;
};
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
  const { seasonId } = await action("createSeason", { name: "North County League" });
  const names = ["Pilots", "Foxes"];
  for (let i = 0; i < 2; i++) {
    await asUser(users[i]);
    await action("join", {
      seasonId,
      name: names[i],
      city: i ? "Grove" : "Harbor",
      abbr: i ? "FOX" : "HBR",
      color: i ? "#774530" : "#285447",
      awayColor: "#ece6d4",
      crest: "shield",
      stadium: "County Field",
    });
  }
  await asUser(users[0]);
  await action("start", { seasonId });
  const fixture = (await state()).fixtures[0].id;
  for (let i = 0; i < 2; i++) {
    await asUser(users[i]);
    await action("lock", { fixtureId: fixture, data: defaultPlan(), revision: 0 });
  }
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
      reducedMotion: "reduce",
    });
    const p = await context.newPage();
    p.on("pageerror", (e) => errors.push(e.message));
    await installHomeFixture(p, {
      pocket: { clubId: club, userId: users[0], admin: true, installedSlugs: ["call-sheet-football"] },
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
        return { data: await query(name, args), error: null };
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
    const base = process.env.CSF_QA_URL || "http://127.0.0.1:8187";
    const url = base + "/scripts/fixtures/call-sheet.html?theme=" + theme;
    await p.goto(url);
    await expect(p.getByRole("heading", { name: "Call Sheet Football" })).toBeVisible();
    await expect(p.getByText(/Prepare for/i).first()).toBeVisible({ timeout: 15000 });
    const within = async () =>
      assert.ok(
        await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        "Horizontal overflow at " + width,
      );
    const press = async (locator) => (width < 500 ? locator.tap() : locator.click());
    await within();
    await p.screenshot({ path: join(directory, width + "-office.png") });
    await press(p.getByRole("button", { name: "Coach desk", exact: true }).first());
    await expect(p.getByRole("button", { name: "Lock sheet", exact: true })).toBeVisible();
    await within();
    await press(p.getByRole("button", { name: "Playbook", exact: true }));
    await p.screenshot({ path: join(directory, width + "-book.png") });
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
    await p.screenshot({ path: join(directory, width + "-film.png") });
    await within();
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
    "Passed office, playbook, scouting, film, cut, deep link, lock/reopen and return at 360, 393 and 1366 CSS pixels. Screens:",
    directory,
  );
} finally {
  await browser.close();
  await db.close();
}
