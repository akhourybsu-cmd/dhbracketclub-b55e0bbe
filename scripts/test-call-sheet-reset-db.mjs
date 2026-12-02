// Run the real release against teams on either side of enrollment, sheet lock and kickoff.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createLeagueTestDb } from "./lib/call-sheet-test-db.mjs";
import { defaultPlan, generateRoster, starterBook } from "../supabase/functions/_shared/call-sheet/book.ts";
import { generatePlay } from "../src/lib/callSheet/playGenerator.ts";
import { generatePlayerPreview, scoutVacancies } from "../src/lib/callSheet/recruitment.ts";
import { drainQueue } from "../supabase/functions/call-sheet-worker/worker.ts";

const { db, club, users, asUser, action, state } = await createLeagueTestDb();
const otherClub = "00000000-0000-4000-8000-000000000002";
const thirdClub = "00000000-0000-4000-8000-000000000003";
const resetFile = "104000_csf_empty_franchises";
const emptyBook = { version: 1, plays: [] };
const owners = new Map();
const migrate = async (suffix) =>
  db.exec(
    await readFile(new URL("../supabase/migrations/20261203" + suffix + ".sql", import.meta.url), "utf8"),
  );
const rows = async (sql, args = []) => (await db.query(sql, args)).rows;
const first = async (sql, args = []) => (await rows(sql, args))[0];
const rpc = async (name, args) => {
  assert.match(name, /^csf_[a-z_]+$/);
  const entries = Object.entries(args);
  const parameters = entries.map(([key], i) => key + " => $" + (i + 1)).join(",");
  return (
    await first(
      "select " + name + "(" + parameters + ") result",
      entries.map(([, v]) => v),
    )
  ).result;
};
async function member(user, c, fn) {
  await asUser(user, c);
  await db.exec("set role authenticated");
  try {
    return await fn();
  } finally {
    await db.exec("reset role");
  }
}
const call = (user, c, name, data) => member(user, c, () => action(name, data, c));
const desk = (team, c, season) => member(owners.get(team), c, () => state(season, c));
async function installClub(newClub) {
  await db.query("insert into clubs values($1,'active')", [newClub]);
  await db.query(
    "insert into club_installed_assets select $1,asset_id,enabled,visible_to_members from club_installed_assets where club_id=$2",
    [newClub, club],
  );
  await db.query("insert into club_members select $1,user_id,role from club_members where club_id=$2", [
    newClub,
    club,
  ]);
}
async function join(c, seasonId, user, name, cpu = false) {
  const { teamId } = await call(user, c, cpu ? "cpu" : "join", {
    seasonId,
    city: "Harbor",
    name,
    abbr: name.slice(0, 3).toUpperCase(),
    color: "#345241",
    awayColor: "#eeeedd",
    crest: "shield",
    stadium: "Bay Field",
  });
  if (!cpu) owners.set(teamId, user);
  return teamId;
}
function roster(team, title) {
  return generateRoster(team).map((p, i) => ({ ...p, name: title + " " + p.position + " " + (i + 1) }));
}
async function author(team, c, seasonId, name, partial = false) {
  const current = await desk(team, c, seasonId);
  const plays = starterBook();
  plays.plays[0].name = name + " Sweep";
  const players = roster(team, name);
  await call(owners.get(team), c, "saveDesk", {
    seasonId,
    book: partial ? { version: 1, plays: plays.plays.slice(0, 1) } : plays,
    roster: partial ? players.slice(0, 1) : players,
    bookRevision: current.book.revision,
    rosterRevision: current.roster.revision,
  });
}
async function lock(team, c, seasonId, game) {
  const current = await desk(team, c, seasonId);
  return call(owners.get(team), c, "lock", {
    fixtureId: game,
    revision: current.plan.revision,
    bookRevision: current.book.revision,
    rosterRevision: current.roster.revision,
    data: defaultPlan(),
  });
}
async function play(fixture) {
  const fixtureRpc = (name, args) =>
    rpc(name, name === "csf_claim_job" ? { ...args, p_fixture_id: fixture } : args);
  for (let batch = 0; batch < 16; batch++) {
    const progress = await drainQueue(fixtureRpc, { chunks: 12 });
    assert.equal(progress.failed, 0);
    if (progress.completed) return;
    assert.ok(progress.written > 0);
  }
  assert.fail("Queued game did not reach a final");
}
const currentFixture = (s) =>
  s.fixtures.find((f) => f.week === s.season.week && (f.homeId === s.myTeamId || f.awayId === s.myTeamId));
const ledger = (team, c, season) =>
  member(owners.get(team), c, () =>
    rpc("csf_player_records", {
      p_club: c,
      p_season: season,
      p_team: team,
      p_career: true,
    }),
  );
async function claim(team, season, position) {
  const agent = await first(
    "select id from csf_free_agents where season_id=$1 and position=$2 order by id limit 1",
    [season, position],
  );
  const slot = roster(team, "Starter").find((p) => p.position === position);
  await member(owners.get(team), club, () =>
    rpc("csf_personnel_action", {
      p_club: club,
      p_season: season,
      p_action: "claim",
      p_data: { candidateId: agent.id, slotId: slot.id },
    }),
  );
  return agent.id;
}
async function archive(fixture) {
  return first(
    `select f.home_score,f.away_score,f.winner_id,f.summary,
    (select md5(string_agg(to_jsonb(p)::text,',' order by p.chunk)) from csf_film_chunks p where p.fixture_id=f.id) film,
    (select md5(string_agg(to_jsonb(r)::text,',' order by r.team_id)) from csf_reports r where r.fixture_id=f.id) reports,
    (select md5(string_agg(to_jsonb(t)::text,',' order by t.team_id)) from csf_training_ledger t where t.season_id=f.season_id and t.week=f.week) training
    from csf_fixtures f where f.id=$1`,
    [fixture],
  );
}
const snapshot = (fixture) => first("select snapshot,seed from csf_jobs where fixture_id=$1", [fixture]);
const entry = (season, team) =>
  first(
    "select identity,condition,public_depth,last_plan from csf_entries where season_id=$1 and team_id=$2",
    [season, team],
  );

try {
  await db.exec(`create schema cron;
    create function cron.schedule(text,text,text) returns bigint language sql as $$select 1::bigint$$;
    create table notification_preferences(user_id uuid primary key);
    create table notifications(id uuid default gen_random_uuid(),user_id uuid,club_id uuid,type text,title text,body text,url text);`);
  for (const file of [
    "091000_csf_personnel",
    "091500_csf_conditioning",
    "092000_csf_worker",
    "094000_csf_scouting",
    "095000_csf_record_book",
    "100000_csf_lock_revisions",
  ])
    await migrate(file);

  const [coach, rivalCoach] = users;
  const { seasonId } = await call(coach, club, "createSeason", { name: "Ongoing league" });
  const veteran = await join(club, seasonId, coach, "Seals");
  await installClub(thirdClub);
  const { seasonId: archiveSeason } = await call(coach, thirdClub, "createSeason", { name: "First season" });
  const archivedTeam = await join(thirdClub, archiveSeason, coach, "Falcons");
  await join(thirdClub, archiveSeason, coach, "Bears", true);
  assert.equal(
    (await first("select jsonb_array_length(roster) n from csf_franchises where id=$1", [veteran])).n,
    53,
  );
  for (const file of [
    "101000_csf_franchise_workshop",
    "102000_csf_fixture_rules_v2",
    "103000_csf_player_records",
  ])
    await migrate(file);
  // Keep a completed legacy season as evidence that archived desks keep their historical setup mode.
  await call(coach, thirdClub, "start", { seasonId: archiveSeason });
  for (let week = 1; week <= 12; week++) {
    const archiveDesk = await desk(archivedTeam, thirdClub, archiveSeason);
    if (archiveDesk.season.status === "archived") break;
    const game = currentFixture(archiveDesk);
    await lock(archivedTeam, thirdClub, archiveSeason, game.id);
    await play(game.id);
  }
  const oldArchive = await desk(archivedTeam, thirdClub, archiveSeason);
  assert.equal(oldArchive.season.status, "archived");
  assert.equal(oldArchive.manualSetup, false);
  const rival = await join(club, seasonId, rivalCoach, "Foxes");
  await author(rival, club, seasonId, "Original");
  await call(coach, club, "start", { seasonId });
  const weekOne = currentFixture(await desk(veteran, club, seasonId));
  const signedWaiver = await claim(veteran, seasonId, "QB");
  await lock(veteran, club, seasonId, weekOne.id);
  await lock(rival, club, seasonId, weekOne.id);
  await play(weekOne.id);
  const history = await archive(weekOne.id);
  assert.ok(history.film && history.reports && history.training);
  const firstRecords = await ledger(veteran, club, seasonId);
  assert.equal(firstRecords.length, 53);
  const weekTwo = currentFixture(await desk(veteran, club, seasonId));
  await claim(rival, seasonId, "WR");
  await lock(veteran, club, seasonId, weekTwo.id);
  await lock(rival, club, seasonId, weekTwo.id);
  const queued = await snapshot(weekTwo.id);
  assert.ok(queued.snapshot.home.roster.length && queued.snapshot.away.roster.length);
  const oldDesk = await desk(rival, club, seasonId);

  // A concurrent club is in its planning week, with one human half-locked and an automatic CPU sheet.
  await installClub(otherClub);
  const { seasonId: otherSeason } = await call(coach, otherClub, "createSeason", {
    name: "Planning",
    deadlineHours: 24,
  });
  const humans = [];
  for (const [i, name] of ["Herons", "Lynx", "Sharks"].entries())
    humans.push(await join(otherClub, otherSeason, users[i], name));
  const cpu = await join(otherClub, otherSeason, coach, "Owls", true);
  await call(coach, otherClub, "start", { seasonId: otherSeason });
  const openWeek = (await desk(humans[0], otherClub, otherSeason)).fixtures.filter((f) => f.week === 1);
  const partialLock = openWeek.find((f) => f.homeId !== cpu && f.awayId !== cpu);
  const partialRoster = humans.find((t) => t !== partialLock.homeId && t !== partialLock.awayId);
  await author(partialLock.homeId, otherClub, otherSeason, "Locked");
  await author(partialLock.awayId, otherClub, otherSeason, "Planning");
  await author(partialRoster, otherClub, otherSeason, "First recruit", true);
  await lock(partialLock.homeId, otherClub, otherSeason, partialLock.id);
  await call(owners.get(partialLock.awayId), otherClub, "savePlan", {
    fixtureId: partialLock.id,
    revision: 0,
    data: defaultPlan(),
  });
  const partialBefore = await desk(partialLock.homeId, otherClub, otherSeason);
  assert.equal(partialBefore.plan.locked, true);
  assert.deepEqual((await desk(partialRoster, otherClub, otherSeason)).roster.data.length, 1);
  const cpuRows = async () =>
    rows(
      "select fr.id,fr.owner_id,fr.book,fr.roster,fr.book_revision,fr.roster_revision,fr.identity,fr.manual_setup,to_jsonb(p) plan from csf_franchises fr join csf_plans p on p.team_id=fr.id where fr.id=$1 order by p.fixture_id",
      [cpu],
    );
  const cpuBefore = await cpuRows();
  await db.query("update csf_seasons set due_at=now()-interval '2 hours' where id=$1", [otherSeason]);

  await migrate(resetFile);
  for (const [team, c, season] of [
    [veteran, club, seasonId],
    [rival, club, seasonId],
    ...humans.map((t) => [t, otherClub, otherSeason]),
  ]) {
    const s = await desk(team, c, season);
    assert.equal(s.myTeamId, team);
    assert.equal(s.manualSetup, true);
    assert.deepEqual(s.book.data, emptyBook);
    assert.deepEqual(s.roster.data, []);
    const cleaned = await entry(season, team);
    assert.deepEqual(cleaned.condition, {});
    assert.deepEqual(cleaned.public_depth, []);
    assert.deepEqual(cleaned.last_plan, {});
  }
  assert.deepEqual(await cpuRows(), cpuBefore);
  const restoredArchive = await desk(archivedTeam, thirdClub, archiveSeason);
  for (const key of [
    "season",
    "manualSetup",
    "condition",
    "roster",
    "book",
    "reports",
    "digests",
    "standings",
  ])
    assert.deepEqual(restoredArchive[key], oldArchive[key], "Archived " + key);
  assert.equal(restoredArchive.franchiseResetAt, null);
  assert.ok(
    (
      await first(
        "select due_at between now()+interval '23 hours 59 minutes' and now()+interval '24 hours' as fresh from csf_seasons where id=$1",
        [otherSeason],
      )
    ).fresh,
  );
  assert.deepEqual(await archive(weekOne.id), history);
  assert.deepEqual(await snapshot(weekTwo.id), queued);
  assert.deepEqual(await ledger(veteran, club, seasonId), firstRecords);
  assert.equal((await first("select count(*)::int n from csf_claims where status='pending'")).n, 0);
  assert.equal(
    (await first("select status from csf_claims where candidate_id=$1", [signedWaiver])).status,
    "signed",
  );

  for (const team of [partialLock.homeId, partialLock.awayId]) {
    const s = await desk(team, otherClub, otherSeason);
    assert.equal(s.plan.locked, false);
    assert.deepEqual(s.plan.data, {});
    assert.ok(s.plan.revision > 0);
    assert.equal(
      (await first("select frozen from csf_plans where fixture_id=$1 and team_id=$2", [partialLock.id, team]))
        .frozen,
      null,
    );
    await assert.rejects(
      lock(team, otherClub, otherSeason, partialLock.id),
      /before kickoff|check your calls/i,
    );
  }
  for (const [name, payload] of [
    ["saveRoster", oldDesk.roster],
    ["saveBook", oldDesk.book],
  ]) {
    await assert.rejects(
      call(rivalCoach, club, name, { seasonId, revision: payload.revision, data: payload.data }),
      /another device|reload/i,
    );
  }
  // Repairing a frozen team has no effect on its queued game. Conditioning is earned only by its participants.
  await author(veteran, club, seasonId, "Rebuilt");
  await author(rival, club, seasonId, "Rebuilt");
  const rebuiltDesk = await desk(veteran, club, seasonId);
  await migrate(resetFile);
  const retriedDesk = await desk(veteran, club, seasonId);
  assert.deepEqual(retriedDesk.roster, rebuiltDesk.roster);
  assert.deepEqual(retriedDesk.book, rebuiltDesk.book);
  assert.deepEqual(retriedDesk.franchiseResetAt, rebuiltDesk.franchiseResetAt);
  await play(weekTwo.id);
  const afterQueued = await entry(seasonId, veteran);
  assert.ok(
    Object.values(afterQueued.condition).every(
      (x) => !x.unavailable && !x.workload && !x.development && !x.practiceXP,
    ),
  );
  assert.ok(afterQueued.public_depth.every((p) => p.name.startsWith("Rebuilt")));
  assert.deepEqual(await archive(weekOne.id), history);
  const weekThree = currentFixture(await desk(veteran, club, seasonId));
  await lock(veteran, club, seasonId, weekThree.id);
  await lock(rival, club, seasonId, weekThree.id);
  const fresh = (await snapshot(weekThree.id)).snapshot;
  const side = fresh.home.id === veteran ? "home" : "away";
  const athlete = fresh[side].roster.find((p) => p.id === veteran + "-0");
  assert.equal(athlete.name, "Rebuilt QB 1");
  assert.ok(athlete.athleteId && athlete.athleteId !== athlete.id && athlete.athleteId !== signedWaiver);
  await play(weekThree.id);
  const rebuilt = await ledger(veteran, club, seasonId);
  for (const id of [veteran + "-0", signedWaiver, athlete.athleteId])
    assert.equal(
      rebuilt.find((p) => p.id === id)?.regular.gamesOnRoster,
      1,
      "Each quarterback keeps its own game",
    );
  assert.deepEqual(await archive(weekOne.id), history);
  // New enrollments, repeat joins and reloads can never silently stock a franchise.
  const { seasonId: enrollment } = await call(coach, thirdClub, "createSeason", {});
  assert.equal((await call(coach, thirdClub, "join", { seasonId: enrollment })).teamId, archivedTeam);
  const returning = await desk(archivedTeam, thirdClub, enrollment);
  assert.deepEqual(returning.roster.data, []);
  assert.deepEqual(returning.book.data, emptyBook);
  const rookie = await join(thirdClub, enrollment, rivalCoach, "Wolves");
  const freshDesk = await desk(rookie, thirdClub, enrollment);
  assert.deepEqual(freshDesk.roster.data, []);
  assert.deepEqual(freshDesk.book.data, emptyBook);
  await author(rookie, thirdClub, enrollment, "New", true);
  await call(rivalCoach, thirdClub, "join", { seasonId: enrollment });
  await call(rivalCoach, thirdClub, "leaveEnrollment", { seasonId: enrollment });
  assert.equal((await call(rivalCoach, thirdClub, "join", { seasonId: enrollment })).teamId, rookie);
  const retained = await desk(rookie, thirdClub, enrollment);
  assert.equal(retained.roster.data.length, 1);
  assert.equal(retained.book.data.plays.length, 1);
  // Deterministic suggestions run through the same validators as a coach's signed desk.
  let seed = 291091;
  const draw = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 0x100000000;
  const suggested = Array.from({ length: 300 }, (_, index) =>
    generatePlay(["run", "pass", "coverage"][index % 3], "test-" + index, undefined, draw),
  );
  assert.equal(new Set(suggested.map((p) => p.templateId)).size, 28);
  const invalid = await rows(
    "select p->>'name' name from jsonb_array_elements($1::jsonb) p where not csf_valid_play(p)",
    [JSON.stringify(suggested)],
  );
  assert.deepEqual(invalid, []);
  const newRoster = [];
  for (const slot of scoutVacancies(archivedTeam, []))
    newRoster.push(generatePlayerPreview(slot, newRoster, "", draw));
  newRoster[0].name = "Edited quarterback";
  suggested[0].name = "Edited counter";
  await call(coach, thirdClub, "saveDesk", {
    seasonId: enrollment,
    bookRevision: returning.book.revision,
    rosterRevision: returning.roster.revision,
    book: { version: 1, plays: suggested.slice(0, 3) },
    roster: newRoster,
  });
  assert.ok((await first("select csf_ready_for_kickoff($1) ready", [archivedTeam])).ready);
  const confirmed = await desk(archivedTeam, thirdClub, enrollment);
  assert.deepEqual(confirmed.roster.data, newRoster);
  // JSON transmits the centerline as 0 on either side of a mirrored diagram.
  assert.deepEqual(confirmed.book.data.plays, JSON.parse(JSON.stringify(suggested.slice(0, 3))));
  console.log(
    "PASS one-time human franchise reset, blank enrollments, CPU preservation, scheduled and frozen games, old archives, stale edits, distinct careers, all 53 generated players and 300 generated calls across 28 concepts.",
  );
} finally {
  await db.close();
}
