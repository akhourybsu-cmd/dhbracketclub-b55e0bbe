// Regression for a previously published league and a new competitive enrollment.
// Both coaches read projections via the authenticated API. Only the test clock
// and the official worker operate with database-owner access.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createLeagueTestDb } from "./lib/call-sheet-test-db.mjs";
import { defaultPlan, generateRoster, starterBook } from "../supabase/functions/_shared/call-sheet/book.ts";
import { drainQueue } from "../supabase/functions/call-sheet-worker/worker.ts";

const { db, club, users, asUser, action, state } = await createLeagueTestDb();
const otherClub = "00000000-0000-4000-8000-000000000002";
const manager = users[0];
const owner = new Map<string, string>();
const newMigration = "105000_csf_competitive_readiness";
const emptyBook = { version: 1, plays: [] };
const migrate = async (suffix: string) =>
  db.exec(
    await readFile(new URL("../supabase/migrations/20261203" + suffix + ".sql", import.meta.url), "utf8"),
  );
async function member<T>(coach: string, league: string, fn: () => Promise<T>) {
  await asUser(coach, league);
  await db.exec("set role authenticated");
  try {
    return await fn();
  } finally {
    await db.exec("reset role");
  }
}
const call = (coach: string, league: string, name: string, data: object) =>
  member(coach, league, () => action(name, data, league));
const desk = (coach: string, league: string, season: string) =>
  member(coach, league, () => state(season, league));
const rows = async (sql: string, args: unknown[] = []) => (await db.query(sql, args)).rows;
async function join(coach: string, league: string, seasonId: string, name: string) {
  const { teamId } = await call(coach, league, "join", {
    seasonId,
    name,
    city: "Harbor",
    abbr: name.slice(0, 3).toUpperCase(),
    color: "#345241",
    awayColor: "#eeeedd",
    crest: "shield",
    stadium: "Bay Field",
  });
  owner.set(teamId, coach);
  return teamId;
}
async function save(team: string, league: string, seasonId: string, data: object) {
  const s = await desk(owner.get(team)!, league, seasonId);
  return call(owner.get(team)!, league, "saveDesk", {
    seasonId,
    rosterRevision: s.roster.revision,
    bookRevision: s.book.revision,
    ...data,
  });
}
async function lock(team: string, seasonId: string, fixtureId: string, league = club) {
  const s = await desk(owner.get(team)!, league, seasonId);
  return call(owner.get(team)!, league, "lock", {
    fixtureId,
    rosterRevision: s.roster.revision,
    bookRevision: s.book.revision,
    revision: s.plan.revision,
    data: defaultPlan(),
  });
}
const expire = (seasonId: string) =>
  db.query("update csf_seasons set due_at=now()-interval '1 second' where id=$1", [seasonId]);
async function playGame(fixture: string) {
  const rpc = async (name: string, data: Record<string, unknown>) => {
    assert.match(name, /^csf_[a-z_]+$/);
    const args = Object.entries(name === "csf_claim_job" ? { ...data, p_fixture_id: fixture } : data);
    const placeholders = args.map(([key], i) => key + "=>$" + (i + 1)).join(",");
    return (
      await rows(
        "select " + name + "(" + placeholders + ") result",
        args.map(([, v]) => v),
      )
    )[0].result;
  };
  for (let i = 0; i < 20; i++) {
    const run = await drainQueue(rpc, { chunks: 12 });
    assert.equal(run.failed, 0);
    if (run.completed) return;
    assert.ok(run.written);
  }
  assert.fail("First fixture failed to reach its final");
}
function announcedOnly(chart: Record<string, unknown>[]) {
  assert.ok(chart.length > 0);
  for (const p of chart)
    assert.deepEqual(Object.keys(p).sort(), [
      "available",
      "depth",
      "name",
      "number",
      "position",
      "role",
      "strength",
    ]);
}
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
    "101000_csf_franchise_workshop",
    "102000_csf_fixture_rules_v2",
    "103000_csf_player_records",
    "104000_csf_empty_franchises",
  ])
    await migrate(file);

  const { seasonId } = await call(manager, club, "createSeason", {
    name: "Published before upgrade",
    deadlineHours: 24,
  });
  for (const [i, name] of ["Pilots", "Foxes", "Bears", "Oaks"].entries())
    await join(users[i], club, seasonId, name);
  await call(manager, club, "start", { seasonId });
  const [played, stranded] = (await desk(manager, club, seasonId)).fixtures.filter((f) => f.week === 1);
  for (const team of [played.homeId, played.awayId]) {
    await save(team, club, seasonId, { roster: generateRoster(team), book: starterBook() });
    await lock(team, seasonId, played.id);
  }
  // On the previous release even a queued team still had an empty Week 1 guide.
  assert.deepEqual(
    (await desk(owner.get(stranded.homeId)!, club, seasonId)).teams.find((t) => t.id === played.homeId)
      .publicDepth,
    [],
  );
  await playGame(played.id);
  await migrate(newMigration);
  const fixed = await desk(owner.get(stranded.homeId)!, club, seasonId);
  assert.equal(fixed.season.week, 1);
  announcedOnly(fixed.teams.find((t) => t.id === played.homeId).publicDepth);
  assert.equal(fixed.fixtures.find((f) => f.id === stranded.id).canResolveDoubleAbsence, false);

  const requested = {
    seasonId,
    fixtureId: stranded.id,
    reason: "Neither staff submitted a playable team before the deadline.",
  };
  await assert.rejects(call(manager, club, "resolveDoubleAbsence", requested), /absent/);
  const visibleRoster = generateRoster(stranded.homeId);
  await save(stranded.homeId, club, seasonId, { roster: visibleRoster.slice(0, 2) });
  const opponent = owner.get(stranded.awayId)!;
  assert.deepEqual(
    (await desk(opponent, club, seasonId)).teams.find((t) => t.id === stranded.homeId).publicDepth,
    [],
  );
  await save(stranded.homeId, club, seasonId, { roster: visibleRoster });
  announcedOnly(
    (await desk(opponent, club, seasonId)).teams.find((t) => t.id === stranded.homeId).publicDepth,
  );

  await expire(seasonId);
  assert.equal((await rows("select csf_tick() n"))[0].n, 0);
  assert.equal(
    (await desk(manager, club, seasonId)).fixtures.find((f) => f.id === stranded.id).canResolveDoubleAbsence,
    true,
  );
  assert.equal(
    (await desk(users[1], club, seasonId)).fixtures.find((f) => f.id === stranded.id).canResolveDoubleAbsence,
    false,
  );
  await assert.rejects(call(users[1], club, "resolveDoubleAbsence", requested), /commissioner/);
  await assert.rejects(call(manager, otherClub, "resolveDoubleAbsence", requested), /unavailable/);
  await assert.rejects(call(manager, club, "resolveDoubleAbsence", { ...requested, reason: " " }), /reason/);
  await assert.rejects(
    call(manager, club, "resolveDoubleAbsence", { ...requested, fixtureId: played.id }),
    /absent/,
  );
  await call(manager, club, "resolveDoubleAbsence", requested);
  await call(manager, club, "resolveDoubleAbsence", requested);
  const next = await desk(manager, club, seasonId);
  assert.equal(next.season.week, 2);
  const resolved = next.fixtures.find((f) => f.id === stranded.id);
  assert.equal(resolved.doubleAbsence, true);
  const digestGame = next.digests
    .find((d) => d.week === 1)
    .data.games.find((game) => game.fixtureId === stranded.id);
  assert.equal(digestGame.doubleAbsence, true);
  assert.deepEqual([digestGame.winnerId, digestGame.homeScore, digestGame.awayScore], [null, null, null]);
  assert.deepEqual([resolved.winnerId, resolved.homeScore, resolved.awayScore], [null, null, null]);
  for (const team of [stranded.homeId, stranded.awayId]) {
    const row = next.standings.find((t) => t.teamId === team);
    assert.deepEqual([row.wins, row.losses, row.ties, row.pf, row.pa], [0, 0, 1, 0, 0]);
    assert.deepEqual(
      (await desk(owner.get(team)!, club, seasonId)).reports.find((r) => r.fixtureId === stranded.id).data,
      { kind: "doubleAbsence", forfeit: true, reason: requested.reason, ruling: "administrativeTie" },
    );
  }
  const receipt = await rows(
    "select fixture_id,actor,reason from csf_audit where action='resolveDoubleAbsence'",
  );
  assert.deepEqual(receipt, [{ fixture_id: stranded.id, actor: manager, reason: requested.reason }]);
  assert.equal(
    (await rows("select count(*)::int n from csf_weeks where season_id=$1 and week=1", [seasonId]))[0].n,
    1,
  );
  assert.equal(
    (await rows("select count(*)::int n from csf_jobs where fixture_id=$1", [stranded.id]))[0].n,
    0,
  );
  assert.equal(
    (await rows("select count(*)::int n from csf_film_chunks where fixture_id=$1", [stranded.id]))[0].n,
    0,
  );
  assert.equal(
    (await rows("select count(*)::int n from csf_reports where fixture_id=$1", [stranded.id]))[0].n,
    2,
  );
  const records = await member(
    opponent,
    club,
    async () =>
      (await rows("select csf_player_records($1,$2,$3,false) players", [club, seasonId, stranded.awayId]))[0]
        .players,
  );
  assert.deepEqual(records, []);

  // A fresh field must meet all quotas before publishing. A season can still
  // encounter a double absence later (for example, after both books were edited).
  await db.query("insert into clubs values($1,'active')", [otherClub]);
  await db.query(
    "insert into club_installed_assets select $1,asset_id,enabled,visible_to_members from club_installed_assets where club_id=$2",
    [otherClub, club],
  );
  await db.query("insert into club_members select $1,user_id,role from club_members where club_id=$2", [
    otherClub,
    club,
  ]);
  const second = (
    await call(manager, otherClub, "createSeason", { name: "New competitive league", deadlineHours: 24 })
  ).seasonId;
  const hosts = await join(manager, otherClub, second, "Ports");
  const guests = await join(users[1], otherClub, second, "Rails");
  await assert.rejects(call(manager, otherClub, "resolveDoubleAbsence", requested), /unavailable/i);
  const readiness = async (team: string) =>
    (await desk(manager, otherClub, second)).teams.find((t) => t.id === team).readiness;
  await assert.rejects(call(manager, otherClub, "start", { seasonId: second }), /kickoff-ready/);
  assert.deepEqual(await readiness(hosts), { ready: false, rosterReady: false, bookReady: false });
  await save(hosts, otherClub, second, { roster: generateRoster(hosts) });
  assert.deepEqual(await readiness(hosts), { ready: false, rosterReady: true, bookReady: false });
  await save(hosts, otherClub, second, { book: starterBook() });
  await save(guests, otherClub, second, { book: starterBook() });
  assert.deepEqual(await readiness(guests), { ready: false, rosterReady: false, bookReady: true });
  await assert.rejects(call(manager, otherClub, "start", { seasonId: second }), /kickoff-ready/);
  assert.equal((await rows("select count(*)::int n from csf_fixtures where season_id=$1", [second]))[0].n, 0);
  await save(guests, otherClub, second, { roster: generateRoster(guests) });
  await call(manager, otherClub, "start", { seasonId: second });
  const announced = async () =>
    (await desk(users[1], otherClub, second)).teams.find((t) => t.id === hosts).publicDepth;
  const beforeLock = await announced();
  announcedOnly(beforeLock);
  const openingFixture = (await desk(manager, otherClub, second)).fixtures.find((f) => f.week === 1);
  await lock(hosts, second, openingFixture.id, otherClub);
  const rosterBeforeKickoff = generateRoster(hosts);
  rosterBeforeKickoff.find((p) => p.position === "QB" && p.depth === 1)!.name = "Opening Starter";
  await save(hosts, otherClub, second, { roster: rosterBeforeKickoff });
  assert.deepEqual(await announced(), beforeLock);
  await call(manager, otherClub, "reopen", { fixtureId: openingFixture.id });
  assert.ok((await announced()).some((p) => p.name === "Opening Starter"));
  await save(hosts, otherClub, second, { book: emptyBook });
  await expire(second);
  await assert.rejects(
    call(manager, otherClub, "resolveDoubleAbsence", { fixtureId: openingFixture.id, reason: "Both absent" }),
    /absent/,
  );
  await save(guests, otherClub, second, { book: emptyBook });
  for (let week = 1; week <= 7; week++) {
    await expire(second);
    const s = await desk(manager, otherClub, second);
    assert.equal(s.season.week, week);
    const match = s.fixtures.find((f) => f.week === week);
    assert.equal(match.canResolveDoubleAbsence, true);
    if (week === 7) assert.equal(match.stage, "decider");
    await call(manager, otherClub, "resolveDoubleAbsence", {
      fixtureId: match.id,
      reason: "Both teams missed this deadline with unfinished playbooks.",
    });
  }
  const archive = await desk(manager, otherClub, second);
  assert.equal(archive.season.status, "archived");
  assert.equal(archive.season.championId, archive.standings[0].teamId);
  assert.equal(archive.fixtures.find((f) => f.week === 7).winnerId, archive.season.championId);
  assert.equal(archive.standings[0].ties, 6);
  assert.equal(
    (
      await rows(
        "select count(*)::int n from csf_jobs j join csf_fixtures f on f.id=j.fixture_id where f.season_id=$1",
        [second],
      )
    )[0].n,
    0,
  );
  // Six human seats exercise both seeded semifinals and the final through
  // real weekly settlement, starting with the same two returning franchises.
  const bracket = (
    await call(manager, otherClub, "createSeason", { name: "Six-team field", deadlineHours: 24 })
  ).seasonId;
  for (const [i, name] of ["Ports", "Rails", "Bays", "Spires", "Gulls", "Blues"].entries()) {
    const team = await join(users[i], otherClub, bracket, name);
    await save(team, otherClub, bracket, { roster: generateRoster(team), book: starterBook() });
  }
  await call(manager, otherClub, "start", { seasonId: bracket });
  const entrants = (await desk(manager, otherClub, bracket)).teams;
  for (const team of entrants) await save(team.id, otherClub, bracket, { book: emptyBook });
  const eliminated = new Set<string>();
  for (let week = 1; week <= 12; week++) {
    await expire(bracket);
    const field = await desk(manager, otherClub, bracket);
    assert.equal(field.season.week, week);
    const matches = field.fixtures.filter((f) => f.week === week);
    assert.equal(matches.length, week === 12 ? 1 : week === 11 ? 2 : 3);
    for (const game of matches) {
      assert.equal(game.stage, week === 12 ? "final" : week === 11 ? "semifinal" : "regular");
      assert.equal(game.canResolveDoubleAbsence, true);
      assert.equal(eliminated.has(game.awayId) || eliminated.has(game.homeId), false);
      await call(manager, otherClub, "resolveDoubleAbsence", {
        fixtureId: game.id,
        reason: "Neither team could field a playable roster and book at the deadline.",
      });
      if (week >= 11) {
        const { winner_id, home_score, away_score } = (
          await rows("select winner_id,home_score,away_score from csf_fixtures where id=$1", [game.id])
        )[0];
        const seeds = field.teams
          .filter((t) => t.id === game.homeId || t.id === game.awayId)
          .sort((a, b) => a.seed - b.seed);
        assert.deepEqual([winner_id, home_score, away_score], [seeds[0].id, null, null]);
        eliminated.add(seeds[1].id);
      }
    }
  }
  const trophy = await desk(manager, otherClub, bracket);
  assert.equal(trophy.season.status, "archived");
  assert.equal(trophy.season.championId, trophy.standings[0].teamId);
  assert.equal(eliminated.size, 3);
  console.log(
    "PASS enrollment readiness, four-coach double absence, access and retry safety, real played fixture, public Week 1 starters, empty administrative statistics, higher-seed semifinals, final and title decider.",
  );
} finally {
  await db.close();
}
