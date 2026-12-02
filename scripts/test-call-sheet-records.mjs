// Read projections and private/share boundaries over the real PostgreSQL schema.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createLeagueTestDb } from "./lib/call-sheet-test-db.mjs";
const { db, club, users, asUser, action, state } = await createLeagueTestDb();
const apply = async (file) =>
  db.exec(await readFile(new URL("../supabase/migrations/" + file, import.meta.url), "utf8"));
const data = async (sql, args = []) => (await db.query(sql, args)).rows[0]?.result;
try {
  await db.exec(`create schema cron;create function cron.schedule(text,text,text) returns bigint language sql as $$select 1::bigint$$;
    create table notification_preferences(user_id uuid primary key);create table notifications(id uuid default gen_random_uuid(),user_id uuid,club_id uuid,type text,title text,body text,url text);`);
  for (const name of [
    "091000_csf_personnel",
    "091500_csf_conditioning",
    "092000_csf_worker",
    "094000_csf_scouting",
    "095000_csf_record_book",
    "100000_csf_lock_revisions",
    "103000_csf_player_records",
    "105500_csf_scout_rules",
  ])
    await apply("20261203" + name + ".sql");
  const scoutPlan = {
    version: 1, rules: [], openingScript: [], fieldGoalRange: 50, puntDirection: "middle",
    runRate: 50, pressureRate: 50, tempo: 50, aggression: 50, returnRisk: 50,
    practice: { offense: 2, defense: 2, special: 1, recovery: 1 },
  };
  const acceptsRules = (rules) => data("select csf_valid_plan($1, $2) result", [
    JSON.stringify({ ...scoutPlan, rules }), JSON.stringify({ plays: [
      { id: "six-help", unit: "offense" }, { id: "run-front", unit: "defense" },
    ] }),
  ]);
  const scoutRules = [
    { playId: "run-front", unit: "defense", situation: "firstDownClose" },
    { playId: "six-help", unit: "offense", situation: "thirdMediumClose" },
  ];
  assert.equal(await acceptsRules(scoutRules), true);
  assert.equal(await acceptsRules(scoutRules.map(r => ({ ...r, situation: "thirdMedium" }))), true);
  assert.equal(await acceptsRules([{ ...scoutRules[0], situation: "unknownWindow" }]), false);
  assert.equal(await acceptsRules([{ ...scoutRules[0], unit: "offense" }]), false);
  const { seasonId } = await action("createSeason", { name: "Film Study" });
  const teams = [];
  for (const [i, u] of users.slice(0, 2).entries()) {
    await asUser(u);
    teams.push(
      (
        await action("join", {
          seasonId,
          name: i ? "Owls" : "Foxes",
          city: "Harbor",
          abbr: i ? "OWL" : "FOX",
          color: "#234537",
          awayColor: "#fafafa",
          stadium: "County Field",
          crest: "shield",
        })
      ).teamId,
    );
  }
  await asUser(users[0]);
  await action("start", { seasonId });
  const f = (await state()).fixtures.find((g) => g.week === 1);
  await action("lock", { fixtureId: f.id, revision: 0, data: {} });
  await asUser(users[1]);
  await action("lock", { fixtureId: f.id, revision: 0, data: {} });
  const qb = f.homeId + "-0";
  const play = {
    seq: 1,
    actors: [{ id: qb, side: "home" }],
    ball: { path: [] },
    evidence: ["A clean pocket"],
    credits: [{ player: qb, side: "home", stat: "passYards", value: 16 }],
  };
  await db.query(
    `insert into csf_film_chunks(fixture_id,chunk,first_seq,last_seq,events,home_trace,away_trace) values($1,0,1,1,$2,'[]','[]')`,
    [f.id, JSON.stringify([play])],
  );
  await db.query("update csf_jobs set film_names=$2 where fixture_id=$1", [
    f.id,
    JSON.stringify({ home: { [qb]: "A. Field" }, away: {} }),
  ]);
  const cuts = (seq = null, caption = null) =>
    data("select csf_cuts($1,$2,$3,$4,$5) result", [club, seasonId, f.id, seq, caption]);
  const scout = () => data("select csf_scout_week($1,$2,1) result", [club, seasonId]);
  const records = () => data("select csf_record_book($1,$2) result", [club, seasonId]);
  const players = (team = f.homeId, career = false) =>
    data("select csf_player_records($1,$2,$3,$4) result", [club, seasonId, team, career]);
  await asUser(users[0]);
  assert.equal((await cuts(1))[0].own, true);
  await assert.rejects(cuts(1, "Private call should stay private"), /private/);
  await assert.rejects(cuts(2), /unavailable/);
  await asUser(users[2]);
  assert.deepEqual(await cuts(), []);
  await assert.rejects(cuts(1), /private/);
  await assert.rejects(scout(), /published/);
  assert.deepEqual(await records(), { awards: [], rivalries: [] });
  assert.deepEqual(await players(), []);
  await db.query(
    "update csf_fixtures set status='final',home_score=7,away_score=3,winner_id=home_id,summary=$2 where id=$1",
    [f.id, JSON.stringify({ players: { [qb]: { passYards: 16, snaps: 1 } } })],
  );
  assert.deepEqual(await players(), [], "an unannounced final remains private until week settlement");
  await db.query("update csf_seasons set week=2 where id=$1", [seasonId]);
  await asUser(users[0]);
  await cuts(1, "Watch the pocket");
  await cuts(1, "Watch the pocket");
  await asUser(users[2]);
  assert.equal((await cuts()).length, 1);
  assert.equal((await cuts())[0].own, false);
  const [game] = await scout();
  assert.equal(game.events[0].seq, 1);
  assert.equal(game.events[0].actors, undefined);
  assert.equal(game.events[0].privateTrace, undefined);
  const book = await records();
  assert.equal(book.awards[0].name, "A. Field");
  assert.equal(book.awards[0].sequence, 1);
  assert.equal(book.awards[0].best, 16);
  assert.equal(book.rivalries[0].homeWins + book.rivalries[0].awayWins, 1);
  // A player on the active list can already be unavailable when the team locks.
  await db.query(
    "update csf_jobs set snapshot=jsonb_set(snapshot,'{home,condition}',$2) where fixture_id=$1",
    [f.id, JSON.stringify({ [f.homeId + "-1"]: { unavailable: true } })],
  );
  const lines = await players();
  assert.equal(lines.length, 53);
  const starter = lines.find((p) => p.id === qb);
  assert.equal(starter.name, "A. Field");
  assert.equal(starter.position, "QB");
  assert.equal(starter.regular.gamesDressed, 1);
  assert.equal(starter.regular.gamesPlayed, 1);
  assert.equal(starter.regular.detailedGames, 0);
  assert.equal(starter.regular.stats.passYards, 16);
  assert.equal(starter.postseason.gamesOnRoster, 0);
  const unavailable = lines.find((p) => p.id === f.homeId + "-1");
  assert.equal(unavailable.regular.gamesDressed, 0);
  assert.equal(unavailable.regular.gamesPlayed, 0);
  const reserve = lines.find((p) => p.id === f.homeId + "-2");
  assert.equal(reserve.regular.gamesOnRoster, 1);
  assert.equal(reserve.regular.gamesDressed, 0);
  assert.equal(reserve.regular.gamesPlayed, 0);
  assert.deepEqual(reserve.regular.stats, {});
  assert.deepEqual(await players(f.homeId, true), lines);
  assert.deepEqual(await players(), lines, "reopening records cannot add credit");
  assert.ok((await players(f.awayId)).every((p) => p.id !== qb));
  assert.ok(lines.every((p) => !("ratings" in p) && !("active" in p) && !("condition" in p)));
  await db.query("update csf_fixtures set forfeit=true where id=$1", [f.id]);
  assert.deepEqual(await players(), [], "an administrative result contributes no player statistics");
  await assert.rejects(players("00000000-0000-4000-8000-000000000099"), /Franchise unavailable/);
  await db.exec("set role authenticated");
  await assert.rejects(db.query("select * from public.csf_saved_clips"), /permission/);
  await asUser(users[2], "00000000-0000-4000-8000-000000000002");
  await assert.rejects(records(), /unavailable/);
  await assert.rejects(players(), /unavailable/);
  await assert.rejects(cuts(), /unavailable/);
  console.log(
    "Passed public scout windows, record credits, rivalry, private clips, publication, retries, table grants and cross-club denial.",
  );
} finally {
  await db.close();
}
