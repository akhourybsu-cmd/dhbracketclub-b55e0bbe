// Compare the member-facing report against official snap credits in a disposable league.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createLeagueTestDb } from "./lib/call-sheet-test-db.mjs";
import { defaultPlan, generateRoster, starterBook } from "../supabase/functions/_shared/call-sheet/book.ts";
import { simulateGame } from "../supabase/functions/_shared/call-sheet/engine.ts";
import { scorebook } from "../supabase/functions/_shared/call-sheet/scorebook.ts";

const { db, club, users, asUser } = await createLeagueTestDb();
const rows = async (sql: string, args: unknown[] = []) => (await db.query(sql, args)).rows;
const one = async (sql: string, args: unknown[] = []) => (await rows(sql, args))[0];
const empty = {
  wins: 0,
  losses: 0,
  ties: 0,
  played: 0,
  forfeits: 0,
  boxScoreGames: 0,
  pointsFor: 0,
  pointsAgainst: 0,
  stats: {},
  opponentStats: {},
};
async function read(season: string, team: string, clubId = club) {
  await db.exec("set role authenticated");
  try {
    return (await one("select csf_team_statistics($1,$2,$3) as data", [clubId, season, team])).data;
  } finally {
    await db.exec("reset role");
  }
}
async function season(number: number, status: string, week: number, clubId = club) {
  return (
    await one(
      "insert into csf_seasons(club_id,number,name,status,week) values($1,$2,'Open Cup',$3,$4) returning id",
      [clubId, number, status, week],
    )
  ).id;
}
async function enter(s: string, id: string, coach: string) {
  await db.query(
    "insert into csf_entries(season_id,team_id,coach_id,identity,draw_no) values($1,$2,$3,jsonb_build_object('abbr',left($2::uuid::text,8)),'draw')",
    [s, id, coach],
  );
}
async function fixture(s: string, week: number, home: string, away: string, stage = "regular") {
  return (
    await one(
      "insert into csf_fixtures(season_id,week,home_id,away_id,stage) values($1,$2,$3,$4,$5) returning id",
      [s, week, home, away, stage],
    )
  ).id;
}
function combine(...lines: Record<string, number>[]) {
  const total: Record<string, number> = {};
  for (const line of lines) for (const [k, v] of Object.entries(line)) total[k] = (total[k] ?? 0) + v;
  return total;
}
async function play(f: string, h: string, a: string, legacy = false) {
  const team = (id: string) => ({
    id,
    name: id,
    roster: generateRoster(id),
    plan: defaultPlan(),
    book: starterBook(),
  });
  const game = simulateGame(
    { gameId: f, seed: "project-ledger", home: team(h), away: team(a), rulesVersion: 4 },
    false,
  );
  const summary = scorebook(game.events);
  const points = game.state.score;
  const winner = points.home === points.away ? null : points.home > points.away ? h : a;
  await db.query(
    "update csf_fixtures set status='final',home_score=$2,away_score=$3,winner_id=$4,summary=$5 where id=$1",
    [f, points.home, points.away, winner, JSON.stringify(legacy ? { score: points } : summary)],
  );
  const lines = { home: {} as Record<string, number>, away: {} as Record<string, number> };
  for (const event of game.events)
    for (const c of event.credits) lines[c.side][c.stat] = (lines[c.side][c.stat] ?? 0) + c.value;
  if (legacy) {
    for (let offset = 0; offset < game.events.length; offset += 16) {
      const events = game.events
        .slice(offset, offset + 16)
        .map(({ seq, after, credits }) => ({ seq, after, credits }));
      await db.query(
        "insert into csf_film_chunks(fixture_id,chunk,first_seq,last_seq,events,home_trace,away_trace) values($1,$2,$3,$4,$5,'[]','[]')",
        [f, offset / 16, events[0].seq, events.at(-1)!.seq, JSON.stringify(events)],
      );
    }
  }
  return { lines, points, winner, summary };
}

try {
  await db.exec(
    "create schema cron;create function cron.schedule(text,text,text) returns bigint language sql as $$select 1::bigint$$; create table notification_preferences(user_id uuid primary key); create table notifications(id uuid default gen_random_uuid(),user_id uuid,club_id uuid,type text,title text,body text,url text)",
  );
  for (const file of [
    "20261203091000_csf_personnel",
    "20261203091500_csf_conditioning",
    "20261203092000_csf_worker",
    "20261203114000_csf_team_statistics",
  ]) {
    await db.exec(
      await readFile(new URL("../supabase/migrations/" + file + ".sql", import.meta.url), "utf8"),
    );
  }
  const add = async (u: string) =>
    (
      await one("insert into csf_franchises(club_id,owner_id,identity) values($1,$2,'{}') returning id", [
        club,
        u,
      ])
    ).id;
  const t = await add(users[0]),
    o = await add(users[1]);
  const previous = await season(1, "archived", 1),
    current = await season(2, "active", 1);
  for (const s of [previous, current]) {
    await enter(s, t, users[0]);
    await enter(s, o, users[1]);
  }
  const historical = await fixture(previous, 1, o, t);
  await play(historical, o, t);
  const archive = await read(previous, t);
  assert.deepEqual(
    archive.games.map((g) => g.fixtureId),
    [historical],
  );
  const clean = await read(current, t);
  assert.deepEqual(clean, {
    seasonId: current,
    teamId: t,
    games: [],
    regular: empty,
    postseason: empty,
    byeWeeks: [],
  });
  const first = await fixture(current, 1, t, o),
    second = await fixture(current, 2, o, t);
  const oneGame = await play(first, t, o);
  const twoGame = await play(second, o, t, true);
  assert.deepEqual(await read(current, t), clean, "unsettled finals stay private");
  await db.query("update csf_seasons set week=3 where id=$1", [current]);
  await asUser(users[4]); // Authorized spectator, not a coach.
  const report = await read(current, t);
  assert.deepEqual(
    report.games.map((g) => g.fixtureId),
    [second, first],
  );
  for (const [i, g] of report.games.entries()) {
    const m = i === 0 ? twoGame : oneGame,
      unit = i === 0 ? "away" : "home",
      other = unit === "home" ? "away" : "home";
    assert.deepEqual(g.stats, m.lines[unit]);
    assert.deepEqual(g.opponentStats, m.lines[other]);
    assert.equal(g.hasBoxScore, true);
    assert.equal(g.home, unit === "home");
    assert.equal(g.opponentId, o);
    assert.equal(g.pointsFor, m.points[unit]);
    assert.equal(g.pointsAgainst, m.points[other]);
    assert.equal(g.result, m.winner === null ? "T" : m.winner === t ? "W" : "L");
  }
  assert.equal(report.regular.played, 2);
  assert.equal(report.regular.boxScoreGames, 2);
  assert.deepEqual(report.regular.stats, combine(oneGame.lines.home, twoGame.lines.away));
  assert.deepEqual(report.regular.opponentStats, combine(oneGame.lines.away, twoGame.lines.home));
  const mirrored = await read(current, o);
  assert.deepEqual(mirrored.regular.opponentStats, report.regular.stats);
  assert.equal(mirrored.regular.wins, report.regular.losses);
  assert.equal(mirrored.regular.ties, report.regular.ties);
  assert.equal(mirrored.regular.pointsFor, report.regular.pointsAgainst);
  assert.equal(report.regular.pointsFor, oneGame.points.home + twoGame.points.away);

  // A truncated historical tape cannot be summed as though it was a full game.
  await db.query("delete from csf_film_chunks where fixture_id=$1 and chunk=1", [second]);
  assert.equal((await read(current, t)).games[0].hasBoxScore, false);
  // A regenerated official scorebook supersedes fallback film immediately. Repeating
  // the repair, or polling from multiple devices, never adds a second contribution.
  for (let i = 0; i < 2; i++) {
    await db.query("update csf_fixtures set summary=$2 where id=$1", [
      second,
      JSON.stringify(twoGame.summary),
    ]);
    assert.deepEqual(await read(current, t), report);
  }

  const administrative = await fixture(current, 3, t, o);
  await db.query("update csf_fixtures set status='final',forfeit=true,summary=$2 where id=$1", [
    administrative,
    JSON.stringify({ kind: "doubleAbsence", teams: oneGame.lines }),
  ]);
  await db.query("insert into csf_weeks(season_id,week,digest) values ($1,4,'{}')", [current]);
  await db.query("insert into csf_bye_reports values ($1,4,$2,'{}')", [current, t]);
  const forfeit = await fixture(current, 5, t, o, "semifinal");
  await db.query("update csf_fixtures set status='final',forfeit=true,winner_id=home_id where id=$1", [
    forfeit,
  ]);
  const final = await fixture(current, 6, o, t, "final");
  const title = await play(final, o, t);
  await db.query("update csf_seasons set status='archived',week=6 where id=$1", [current]);
  const finals = await read(current, t);
  assert.deepEqual(finals.byeWeeks, [4]);
  assert.deepEqual(finals.regular, { ...report.regular, ties: report.regular.ties + 1, forfeits: 1 });
  assert.deepEqual(finals.games[2], {
    fixtureId: administrative,
    week: 3,
    stage: "regular",
    home: true,
    opponentId: o,
    result: "T",
    forfeit: true,
    doubleAbsence: true,
    pointsFor: null,
    pointsAgainst: null,
    hasBoxScore: false,
    stats: {},
    opponentStats: {},
  });
  assert.equal(finals.postseason.played, 1);
  assert.equal(finals.postseason.forfeits, 1);
  assert.deepEqual(finals.postseason.stats, title.lines.away);
  assert.equal(finals.postseason.pointsFor, title.points.away);
  assert.equal(finals.postseason.wins, 1 + Number(title.winner === t));
  assert.deepEqual(await read(previous, t), archive);
  assert.deepEqual(
    await one(
      "select has_function_privilege('anon','csf_team_statistics(uuid,uuid,uuid)','execute') as anon, has_function_privilege('authenticated','csf_team_statistics(uuid,uuid,uuid)','execute') as member",
    ),
    { anon: false, member: true },
  );
  const otherClub = "00000000-0000-4000-8000-000000000002";
  await db.query("insert into clubs values($1,'active')", [otherClub]);
  await db.query("insert into club_installed_assets select $1,id,true,true from platform_assets", [
    otherClub,
  ]);
  await db.query("insert into club_members values($1,$2,'member')", [otherClub, users[4]]);
  await asUser(users[4], otherClub);
  await assert.rejects(read(current, t), /League unavailable/);
  await assert.rejects(read(current, t, otherClub), /Team unavailable/);
  await asUser(users[4]);
  await assert.rejects(read(current, otherClub), /Team unavailable/);
  await db.query("update club_installed_assets set enabled=false where club_id=$1", [club]);
  await assert.rejects(read(current, t), /League unavailable/);
  console.log(
    "PASS season and per-game team/opponent statistics, tape recovery, incomplete film, repair retries, home/away, forfeits, administrative ties, byes, playoffs, archive and club boundaries.",
  );
} finally {
  await db.close();
}
