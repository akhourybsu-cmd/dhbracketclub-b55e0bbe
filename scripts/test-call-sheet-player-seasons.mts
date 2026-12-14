// Exercise the saved roster register with real franchise writes and historical
// fixtures. The separate full-season ledger suite compares every credit to film.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createLeagueTestDb } from "./lib/call-sheet-test-db.mjs";
import { defaultPlan, generateRoster, starterBook, type Player } from "../supabase/functions/_shared/call-sheet/book.ts";
import { simulateGame } from "../supabase/functions/_shared/call-sheet/engine.ts";
import { scorebook } from "../supabase/functions/_shared/call-sheet/scorebook.ts";
import type { PlayerRecord } from "../src/lib/callSheet/api.ts";
import { aggregateGames, type PlayerHistory } from "../src/lib/callSheet/playerHistory.ts";

const { db, club, users, asUser, action } = await createLeagueTestDb();
const migrate = async (file: string) => db.exec(
  await readFile(new URL("../supabase/migrations/20261203" + file + ".sql", import.meta.url), "utf8"),
);
async function records(season: string, team: string, career = false) {
  return (await db.query<{ players: PlayerRecord[] }>(
    "select public.csf_player_records($1,$2,$3,$4) as players", [club, season, team, career],
  )).rows[0].players;
}
async function history(season: string, team: string, athlete: string | null, slot: string | null = null) {
  return (await db.query<{ history: PlayerHistory }>(
    "select public.csf_player_history($1,$2,$3,$4,$5) as history", [club, season, team, athlete, slot],
  )).rows[0].history;
}
const undisclosed = { athleteId: null, seasons: [] };
async function join(seasonId: string, coach: number) {
  await asUser(users[coach]);
  return (await action("join", {
    seasonId, name: coach ? "Pilots" : "Foxes", city: "Harbor", abbr: coach ? "PIL" : "FOX",
    color: "#345241", awayColor: "#eeeedd", crest: "shield", stadium: "Bay Field",
  })).teamId as string;
}
async function newSeason(name: string) {
  await asUser(users[0]);
  return (await action("createSeason", { name, deadlineHours: 24 })).seasonId as string;
}
async function archive(season: string, at = new Date()) {
  await db.query("update csf_seasons set status='archived',archived_at=$2 where id=$1", [season, at]);
}
async function writeRoster(seasonId: string, revision: number, data: Player[]) {
  return action("saveRoster", { seasonId, revision, data });
}
const emptyLine = { gamesOnRoster: 0, creditedGames: 0, gamesDressed: 0, gamesPlayed: 0, detailedGames: 0, stats: {} };
try {
  await db.exec(`create schema cron;
    create function cron.schedule(text,text,text) returns bigint language sql as $$select 1::bigint$$;
    create table notification_preferences(user_id uuid primary key);
    create table notifications(id uuid default gen_random_uuid(),user_id uuid,club_id uuid,type text,title text,body text,url text)`);
  for (const migration of ["091000_csf_personnel","091500_csf_conditioning","092000_csf_worker","094000_csf_scouting",
    "095000_csf_record_book","100000_csf_lock_revisions","101000_csf_franchise_workshop","102000_csf_fixture_rules_v2",
    "103000_csf_player_records","104000_csf_empty_franchises","105000_csf_competitive_readiness","105500_csf_scout_rules",
    "105700_csf_report_links","110000_csf_fixture_rules_v3","111000_csf_roster_profiles","112000_csf_fixture_rules_v4","114000_csf_team_statistics"]) {
    await migrate(migration);
  }
  const past = await newSeason("Old season");
  const home = await join(past, 0);
  const away = await join(past, 1);
  const lineup = generateRoster(home).map((p, i) => ({ ...p, name: "Season Player " + i }));
  const archiveRoster = [0,1,2].map((i) => ({ ...lineup[i], name: "Historical Player " + i }));
  await db.query("update csf_entries set archived_desk=$3 where season_id=$1 and team_id=$2",
    [past, home, { roster: { data: archiveRoster, revision: 1 } }]);
  const oldFixture = (await db.query<{ id: string }>(
    "insert into csf_fixtures(season_id,week,stage,home_id,away_id,status,summary) values($1,1,'regular',$2,$3,'final',$4) returning id",
    [past, home, away, { players: { [lineup[0].id]: { snaps: 9, passAttempts: 5, passYards: 40 } } }],
  )).rows[0].id;
  await db.query("insert into csf_jobs(fixture_id,seed,snapshot) values($1,'old-film',$2)",
    [oldFixture, { rulesVersion: 2, home: { roster: archiveRoster.slice(0, 2) }, away: { manualSetup: true, roster: [] } }]);
  // One old postseason game lost its player box, but the complete official tape
  // survives. A different game lost a middle chunk. Do not count its credits.
  let completeTape = "";
  for (const [i, missingMiddle] of [false, true].entries()) {
    const legacy = (await db.query<{id: string}>(
      "insert into csf_fixtures(season_id,week,stage,home_id,away_id,status,summary) values($1,$2,'final',$3,$4,'final',$5) returning id",
      [past, i + 2, away, home, i ? { players: {} } : {}],
    )).rows[0].id;
    await db.query("insert into csf_jobs(fixture_id,seed,snapshot) values($1,'archive',$2)", [
      legacy, { rulesVersion: 2, away: { roster: archiveRoster.slice(0,2) }, home: { manualSetup: true, roster: [] } },
    ]);
    const credits = [
      { side: "away", player: lineup[0].id, stat: "snaps", value: 1 },
      { side: "away", player: lineup[0].id, stat: "routesRun", value: 1 },
      { side: "away", player: null, stat: "teamOnly", value: 1 },
    ];
    if (!missingMiddle) completeTape = legacy;
    const last = missingMiddle ? 3 : 2;
    for (const seq of [1,last]) {
      await db.query("insert into csf_film_chunks values($1,$2,$3,$3,$4,'[]','[]')",
        [legacy, seq - 1, seq, [{ seq, after: { phase: seq === last ? "final" : "scrimmage" }, credits }]]);
    }
  }
  await archive(past, new Date("2000-01-01T00:00:00Z")); // This archive uses pre-reset slot IDs.

  const current = await newSeason("First recorded season");
  assert.equal(await join(current, 0), home);
  assert.equal(await join(current, 1), away);
  await asUser(users[0]);
  await writeRoster(current, 0, lineup.slice(0, 1));
  await migrate("115000_csf_player_season_register");
  await db.exec(await readFile(new URL("../supabase/migrations/20261214050000_csf_player_history.sql", import.meta.url), "utf8"));
  await db.exec("set role anon");
  await assert.rejects(history(past, home, lineup[0].id), /permission denied/);
  await db.exec("reset role");
  await db.exec("set role authenticated");
  const old = await records(past, home);
  assert.equal(old.length, 3);
  const scorer = old.find((p) => p.id === lineup[0].id)!;
  assert.deepEqual(scorer.regular, { gamesOnRoster: 1, creditedGames: 1, gamesDressed: 1, gamesPlayed: 1, detailedGames: 1,
    stats: { snaps: 9, passAttempts: 5, passYards: 40 } });
  assert.equal(old.find((p) => p.id === lineup[1].id)?.regular.gamesPlayed, 0);
  assert.deepEqual(scorer.postseason, { gamesOnRoster: 2, gamesDressed: 2, gamesPlayed: 1,
    creditedGames: 1, detailedGames: 1, stats: { snaps: 2, routesRun: 2 } });
  const bench = old.find((p) => p.id === lineup[1].id)!;
  assert.equal(bench.postseason.creditedGames, 1);
  assert.equal(bench.postseason.gamesPlayed, 0);
  const firstHistory = await history(past, home, scorer.id);
  assert.deepEqual(await history(past, home, null, lineup[0].id), firstHistory);
  assert.equal(firstHistory.athleteId, scorer.id);
  assert.equal(firstHistory.seasons.length, 1);
  const [year] = firstHistory.seasons;
  assert.equal(year.id, past);
  assert.equal(year.name, "Old season");
  assert.equal(year.number, 1);
  assert.deepEqual(year.games.map((g) => g.week), [1, 2, 3]);
  assert.deepEqual(year.games[0], {
    fixtureId: oldFixture, week: 1, stage: "regular", home: true, opponentId: away, opponent: "PIL",
    pointsFor: null, pointsAgainst: null, dressed: true, credited: true, detailed: true, stats: scorer.regular.stats,
  });
  assert.deepEqual(year.games[1], {
    fixtureId: completeTape, week: 2, stage: "final", home: false, opponentId: away, opponent: "PIL",
    pointsFor: null, pointsAgainst: null, dressed: true, credited: true, detailed: true, stats: { snaps: 2, routesRun: 2 },
  });
  assert.equal(year.games[2].credited, false);
  assert.equal(year.games[2].detailed, false);
  assert.deepEqual(year.games[2].stats, {});
  assert.deepEqual(aggregateGames(year.games.slice(1)), scorer.postseason);
  const benchYear = (await history(past, home, bench.id)).seasons[0];
  assert.deepEqual(aggregateGames(benchYear.games.slice(1)), bench.postseason, "Known zero differs from missing film");
  assert.deepEqual((await history(past, home, lineup[2].id)).seasons, [{ ...year, games: [] }]);
  await db.exec("reset role");
  const original = (await db.query<{events: {seq: number; after: unknown; credits: unknown[]}[]}>(
    "select events from csf_film_chunks where fixture_id=$1 and chunk=0", [completeTape],
  )).rows[0].events;
  for (const [event, expectedCoverage] of [
    [{...original[0],seq: 2},0], // Sequence marker contradicts otherwise contiguous chunk bounds.
    [{seq: 1,after: original[0].after},0], // A missing credit array cannot be treated as an empty array.
    [{...original[0],credits: []},1], // A dead-ball event can legitimately issue no credits.
  ] as const) {
    await db.query("update csf_film_chunks set events=$2 where fixture_id=$1 and chunk=0", [completeTape,[event]]);
    const repaired = (await records(past, home)).find((p) => p.id === lineup[0].id)!;
    assert.equal(repaired.postseason.creditedGames, expectedCoverage);
    assert.equal((await history(past, home, scorer.id)).seasons[0].games[1].credited, expectedCoverage > 0);
  }
  await db.query("update csf_film_chunks set events=$2 where fixture_id=$1 and chunk=0", [completeTape,original]);
  await db.exec("set role authenticated");
  assert.deepEqual(old.find((p) => p.id === lineup[2].id)?.regular, emptyLine);
  assert.deepEqual(await records(past, away), [], "An empty manual snapshot does not create founding players");
  const initial = await records(current, home);
  assert.equal(initial.length, 1);
  assert.notEqual(initial[0].id, scorer.id, "A new franchise generation doesn't inherit the previous QB's career");
  assert.deepEqual(initial[0].regular, emptyLine);
  const newGeneration = await history(current, home, null, lineup[0].id);
  assert.deepEqual(newGeneration, {
    athleteId: initial[0].id, seasons: [{ id: current, number: 2, name: "First recorded season", games: [] }],
  });
  assert.deepEqual(await history(current, home, scorer.id), firstHistory, "Reused roster slots are separate careers");
  assert.deepEqual(await history(current, home, null, lineup[1].id), undisclosed);
  await assert.rejects(history(current, home, scorer.id, lineup[0].id), /Choose one/);
  await assert.rejects(history(current, home, null), /Choose one/);
  await assert.rejects(history(current, users[0], scorer.id), /Franchise unavailable/);

  // An official save before the first kickoff must be immediately visible to the
  // coach. Re-saving the same desk and editing a name are not new signings.
  const signed = lineup.slice(0, 3);
  const revision = await writeRoster(current, 1, signed);
  await writeRoster(current, revision.revision, signed);
  signed[0] = { ...signed[0], name: "Riley North" };
  await writeRoster(current, revision.revision, signed);
  const currentBook = await records(current, home);
  assert.equal(currentBook.length, signed.length);
  assert.equal(currentBook.find((p) => p.id === initial[0].id)?.name, "Riley North");
  assert.ok(currentBook.every((p) => p.regular.gamesPlayed === 0));
  assert.equal((await records(current, home, true)).length, 6);
  assert.deepEqual(await records(past, home, true), old, "A later roster edit cannot rewrite an earlier archive");

  await asUser(users[1]);
  assert.deepEqual(await records(current, home), [], "An unpublished opponent roster stays private");
  assert.equal((await records(past, home)).length, 2, "Only official published game rosters are visible to club peers");
  assert.deepEqual(await history(current, home, initial[0].id), undisclosed);
  assert.deepEqual(await history(past, home, lineup[2].id), undisclosed);
  assert.deepEqual(await history(current, home, scorer.id), firstHistory);
  await assert.rejects(history(past, home, null, lineup[0].id), /Only the coach/);
  await assert.rejects(db.query("select * from csf_season_players"), /permission denied/);
  await assert.rejects(db.query("select * from csf_complete_film_credits($1)", [oldFixture]), /permission denied/);
  await assert.rejects(db.query("select csf_register_season_roster($1,$2,'[]',null)", [current, home]), /permission denied/);
  await asUser(users[0], "99999999-0000-4000-8000-000000000002");
  await assert.rejects(records(current, home), /League unavailable/);
  await assert.rejects(history(current, home, initial[0].id), /League unavailable/);
  await asUser(users[0]);
  await db.exec("reset role");
  // An official waiver award reuses the slot, not the released athlete's ID.
  const replacement = (await db.query<{id: string; name: string}>(
    "select id,name from csf_free_agents where season_id=$1 and position=$2", [current, signed[0].position],
  )).rows[0];
  await db.query("insert into csf_claims(season_id,week,candidate_id,team_id,slot_id,status) values($1,1,$2,$3,$4,'signed')",
    [current,replacement.id,home,signed[0].id]);
  await db.query(`update csf_franchises set roster=jsonb_set(roster,'{0}',(roster->0)||jsonb_build_object('name',$2::text,'athleteId',$3::text))
    where id=$1`, [home,replacement.name,replacement.id]);
  const afterWaiver = await records(current, home);
  assert.equal(afterWaiver.length, 4);
  assert.deepEqual(afterWaiver.find((p) => p.id === initial[0].id)?.regular, emptyLine);
  assert.deepEqual(afterWaiver.find((p) => p.id === replacement.id)?.regular, emptyLine);
  assert.equal((await history(current, home, null, signed[0].id)).athleteId, replacement.id);
  assert.deepEqual(await history(current, home, initial[0].id), newGeneration);
  await archive(current);
  const next = await newSeason("Returning athletes");
  assert.equal(await join(next, 0), home);
  assert.equal((await records(next, home)).length, 3, "A returning desk includes only the carried athletes");
  assert.equal((await records(next, home, true)).length, 7, "A returning athlete keeps a single career identity");
  assert.deepEqual(await records(current, home), afterWaiver);
  assert.deepEqual(await history(current, home, null, signed[0].id), undisclosed,
    "Missing archive cannot look up a slot in a later desk");
  assert.equal(await join(next, 1), away);
  await asUser(users[0]);
  await db.query("update csf_seasons set status='active',week=4 where id=$1", [next]);
  await db.query("update csf_entries set identity=identity||'{\"abbr\":\"JET\"}' where team_id=$1 and season_id=$2", [away,next]);
  const played: string[] = [];
  const backup = currentBook.find((p) => p.name === signed[1].name)!;
  for (const [season, week, status, forfeit] of [
    [current, 1, "final", false], [next, 1, "final", false], [next, 2, "final", true],
    [next, 3, "queued", false], [next, 4, "final", false],
  ] as const) {
    const fixture = (await db.query<{ id: string }>(
      `insert into csf_fixtures(season_id,week,stage,home_id,away_id,status,forfeit,home_score,away_score,summary)
        values($1,$2,'regular',$3,$4,$5,$6,3,14,$7) returning id`,
      [season, week, away, home, status, forfeit, { players: {
        [replacement.id]: { snaps: 6, passYards: 25, note: "private" }, [signed[0].id]: { snaps: 420 },
      } }],
    )).rows[0].id;
    played.push(fixture);
    await db.query("insert into csf_jobs(fixture_id,seed,snapshot) values($1,'recent',$2)", [fixture, {
      rulesVersion: season === current ? 1 : 4,
      away: {
        roster: [{ ...signed[0], athleteId: replacement.id }, { ...signed[1], athleteId: backup.id }],
        condition: { [signed[1].id]: { unavailable: true } },
      },
    }]);
  }
  await db.exec("set role authenticated");
  const carried = await history(next, home, null, signed[0].id);
  assert.equal(carried.athleteId, replacement.id);
  assert.deepEqual(carried.seasons.map((s) => s.id), [next, current]);
  assert.deepEqual(carried.seasons.flatMap((s) => s.games.map((g) => g.fixtureId)), [played[1],played[0]],
    "Exclude forfeits, queued games and finals before the week closes");
  assert.deepEqual(carried.seasons[0].games[0], {
    fixtureId: played[1], week: 1, stage: "regular", home: false, opponentId: away, opponent: "JET",
    pointsFor: 14, pointsAgainst: 3, dressed: true, credited: true, detailed: true, stats: { snaps: 6, passYards: 25 },
  });
  assert.equal(carried.seasons[1].games[0].opponent, "PIL");
  assert.equal(carried.seasons[1].games[0].detailed, false);
  assert.deepEqual((await history(current, home, replacement.id)).seasons, carried.seasons.slice(1));
  assert.deepEqual(await history(next, home, initial[0].id), newGeneration, "A waived athlete never receives a replacement's snaps");
  const career = (await records(next, home, true)).find((p) => p.id === replacement.id)!;
  assert.deepEqual(aggregateGames(carried.seasons.flatMap((s) => s.games)), career.regular);
  assert.equal((await history(next, home, null, signed[1].id)).seasons[0].games[0].dressed, false);
  await asUser(users[1]);
  assert.deepEqual(await history(next, home, replacement.id), carried);

  // Before manual setup, an empty desk used the deterministic founding lineup.
  // Only use that fallback for a matching historical franchise generation.
  await db.exec("reset role");
  await db.query("update csf_franchises set legacy_desk_before_reset=true where id=$1", [away]);
  await db.query(`update csf_entries set archived_desk='{"roster":{"data":[]}}' where season_id=$1 and team_id=$2`, [past,away]);
  await db.query(`update csf_jobs set snapshot=jsonb_set(snapshot,'{away,manualSetup}','false') where fixture_id=$1`, [oldFixture]);
  const founder = generateRoster(away)[0];
  await db.exec("set role authenticated");
  const founding = await history(past, away, null, founder.id);
  assert.equal(founding.athleteId, founder.id);
  assert.deepEqual(founding.seasons[0].games.map((game) => game.fixtureId), [oldFixture]);
  assert.deepEqual(await history(next, away, null, founder.id), undisclosed);

  // Exercise the real scoring path for every position, including inactive reserves.
  await db.exec("reset role");
  const team = (id: string) => ({ id, name: id, roster: generateRoster(id), plan: defaultPlan(), book: starterBook() });
  const snapshot = { home: team(home), away: team(away), rulesVersion: 4 as const };
  const game = simulateGame({ gameId: "decider", seed: "history", ...snapshot }, false);
  const summary = scorebook(game.events, [...snapshot.home.roster, ...snapshot.away.roster].map((p) => p.id));
  const decider = (await db.query<{ id: string }>(
    `insert into csf_fixtures(season_id,week,stage,home_id,away_id,status,home_score,away_score,summary)
      values($1,4,'decider',$2,$3,'final',$4,$5,$6) returning id`,
    [past, home, away, summary.score.home, summary.score.away, summary],
  )).rows[0].id;
  await db.query("insert into csf_jobs(fixture_id,seed,snapshot) values($1,'history',$2)", [decider, snapshot]);
  await db.exec("set role authenticated");
  for (const side of [snapshot.home, snapshot.away]) {
    const book = await records(past, side.id);
    for (const player of side.roster) {
      const games = (await history(past, side.id, player.id)).seasons[0].games;
      assert.equal(games.at(-1)?.fixtureId, decider);
      assert.deepEqual(games.at(-1)?.stats, summary.players[player.id]);
      assert.deepEqual(aggregateGames(games.filter((g) => g.stage !== "regular")), book.find((p) => p.id === player.id)!.postseason);
    }
  }
  await db.exec("reset role");
  await db.query("update club_installed_assets set enabled=false where club_id=$1", [club]);
  await db.exec("set role authenticated");
  await assert.rejects(history(past, away, founder.id), /League unavailable/);
  console.log("Player history passed: score and film recovery, participation, era, weekly embargo, waiver identity, slot lookup and authorization.");
  console.log("Player season register passed: archive migration, generation identity, signing, editing, waivers, eligibility, privacy and career carryover.");
} finally {
  await db.close();
}
