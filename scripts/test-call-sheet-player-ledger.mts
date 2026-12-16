// Verify the published player ledger independently against the actual film, including a rules rollout midweek.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createLeagueTestDb } from "./lib/call-sheet-test-db.mjs";
import {
  generateRoster,
  setProtection,
  type Play,
  starterBook,
  defaultPlan,
  type Player,
} from "../supabase/functions/_shared/call-sheet/book.ts";
import type { PublicSnap, Side, StatBook } from "../supabase/functions/_shared/call-sheet/engineTypes.ts";
import { drainQueue, rebuildReports, type Rpc } from "../supabase/functions/call-sheet-worker/worker.ts";

const { db, club, users, action, state, asUser } = await createLeagueTestDb();
const migrate = async (suffix: string) =>
  db.exec(await readFile(new URL("../supabase/migrations/20261203" + suffix + ".sql", import.meta.url), "utf8"));
async function rows<T>(sql: string, args: unknown[] = []) {
  return (await db.query<T>(sql, args)).rows;
}
const rpc: Rpc = async <T,>(name: string, args: Record<string, unknown>) => {
  assert.match(name, /^csf_[a-z_]+$/);
  const entries = Object.entries(args);
  const query = entries.map(([key], i) => key + " => $" + (i + 1)).join(",");
  return (
    await rows<{ result: T }>(
      "select " + name + "(" + query + ") result",
      entries.map(([, value]) => value),
    )
  )[0].result;
};

type Line = {
  gamesOnRoster: number;
  gamesDressed: number;
  gamesPlayed: number;
  detailedGames: number;
  stats: Record<string, number>;
};
type Athlete = Pick<Player, "id" | "name" | "number" | "position"> & { regular: Line; postseason: Line };
type FrozenPlayer = Player & { athleteId?: string };
type Frozen = { id: string; roster: FrozenPlayer[]; condition?: Record<string, { unavailable?: boolean }> };
type Game = {
  season: string;
  postseason: boolean;
  version: number;
  sides: Frozen[];
  credits: Map<string, Record<string, number>>;
};
const games: Game[] = [];
const coaches = new Map<string, string>();
const emptyLine = (): Line => ({ gamesOnRoster: 0, gamesDressed: 0, gamesPlayed: 0, detailedGames: 0, stats: {} });
function add(statline: Record<string, number>, key: string, amount: number) {
  statline[key] = (statline[key] ?? 0) + amount;
}
// Zero credit and absent credit both represent zero in an eligible engine version.
const nonzero = (stats: Record<string, number>) =>
  Object.fromEntries(Object.entries(stats).filter(([, n]) => n !== 0));

async function ledger(team: string, season: string, career = false) {
  return rpc<Athlete[]>("csf_player_records", { p_club: club, p_season: season, p_team: team, p_career: career });
}
function expectedLedger(team: string, history: Game[]) {
  const athletes = new Map<string, Athlete>();
  for (const game of history) {
    const side = game.sides.find((s) => s.id === team);
    if (!side) continue;
    for (const p of side.roster) {
      const id = p.athleteId || p.id;
      const athlete = athletes.get(id) ?? {
        id,
        name: p.name,
        number: p.number,
        position: p.position,
        regular: emptyLine(),
        postseason: emptyLine(),
      };
      Object.assign(athlete, { name: p.name, number: p.number, position: p.position });
      const line = game.postseason ? athlete.postseason : athlete.regular;
      const stats = game.credits.get(id) ?? {};
      line.gamesOnRoster++;
      line.gamesDressed += Number(p.active && !side.condition?.[p.id]?.unavailable);
      line.gamesPlayed += Number((stats.snaps ?? 0) > 0);
      line.detailedGames += Number(game.version >= 2);
      for (const [key, value] of Object.entries(stats)) add(line.stats, key, value);
      athletes.set(id, athlete);
    }
  }
  return athletes;
}
async function verifyLedger(team: string, season: string, history: Game[], career = false) {
  const expected = expectedLedger(team, history),
    actual = await ledger(team, season, career);
  assert.equal(actual.length, expected.size, "Every frozen athlete has exactly one line");
  for (const player of actual) {
    const want = expected.get(player.id);
    assert.ok(want, "Wrong athlete or duplicate ID " + player.id);
    expected.delete(player.id);
    assert.deepEqual([player.name, player.number, player.position], [want.name, want.number, want.position]);
    for (const stage of ["regular", "postseason"] as const) {
      const got = player[stage],
        goal = want[stage];
      assert.deepEqual(
        [got.gamesOnRoster, got.gamesDressed, got.gamesPlayed, got.detailedGames],
        [goal.gamesOnRoster, goal.gamesDressed, goal.gamesPlayed, goal.detailedGames],
        player.name + " " + stage,
      );
      assert.deepEqual(nonzero(got.stats), nonzero(goal.stats), player.name + " " + stage + " credits");
    }
  }
}

type Scheduled = { id: string; homeId: string; awayId: string; stage: string; week: number };
async function rollOutV5() {
  const read = (path: string) => readFile(new URL("../" + path, import.meta.url), "utf8");
  const sql = await read("supabase/migrations/20261216040000_csf_fixture_rules_v5.sql");
  const managed = await read("drizzle/migrations/0014_csf_fixture_rules_v5.sql");
  assert.equal(managed, sql.replace("\nbegin;\n","\n").replace("\ncommit;\n","\n"));
  const versions = () => rows<{ id: string; week: number; version: number }>(
    "select id, week, rules_version as version from csf_fixtures order by week,id",
  );
  const before = await versions();
  assert.equal(before.filter((game) => game.week === 6 && game.version === 4).length, 2);
  await db.exec(sql);
  assert.deepEqual(await versions(), before.map((game) => game.week === 6 ? { ...game, version: 5 } : game));
  await assert.rejects(db.query("update csf_fixtures set rules_version=6 where week=6"), /rules_version_check/);
}

async function verifyProtection(seasonId: string) {
  const book = starterBook();
  const index = book.plays.findIndex((p) => p.id === "screen");
  const original = book.plays[index];
  original.motion = "B";
  const back = (p: Play) => p.assignments.find((a) => a.slot === "B")!;
  back(original).depth = 3;
  back(original).breakX = 10;
  const blocking = setProtection(original, 7);
  book.plays[index] = blocking;
  const revision = (await state(seasonId)).book.revision;
  const save = (play: Play) => action("saveBook", {
    seasonId, revision, data: { version: 1, plays: [play] },
  });
  for (const changes of [
    { read: 0 }, { read: 6 }, { motion: 1 }, { task: "carry" }, { depth: 33 },
    { breakX: -27 }, { privateNote: "Must not be shared" },
  ]) {
    const invalid = structuredClone(blocking);
    Object.assign(back(invalid).savedRoute!, changes);
    await assert.rejects(save(invalid), /illegal/);
  }
  const copy = structuredClone(blocking);
  const tightEnd = copy.assignments.find((a) => a.slot === "Y")!;
  tightEnd.savedRoute!.read = back(copy).savedRoute!.read;
  await assert.rejects(save(copy), /illegal/);
  await assert.rejects(save({ ...blocking, motion: "Z" }), /illegal/);
  const live = structuredClone(original);
  back(live).savedRoute = back(copy).savedRoute;
  await assert.rejects(save(live), /illegal/);
  Object.assign(back(blocking), { privateNote: "Coach only" });
  await action("saveBook", { seasonId, revision, data: book });
  const { templateId } = await rpc<{ templateId: string }>("csf_personnel_action", {
    p_club: club, p_season: seasonId, p_action: "publish", p_data: { playId: "screen", name: "Keep two in" },
  });
  const [{ play }] = await rows<{ play: Play }>("select play from csf_templates where id=$1", [templateId]);
  assert.equal("privateNote" in back(play), false);
  assert.deepEqual(back(play).savedRoute, back(blocking).savedRoute);
  const restored = setProtection(play, 5);
  assert.equal(restored.motion, "B");
  assert.deepEqual(restored.assignments, JSON.parse(JSON.stringify(original.assignments)));
}

async function lock(season: string, match: Scheduled, team: string) {
  await asUser(coaches.get(team)!);
  const desk = await state(season);
  await action("lock", {
    fixtureId: match.id,
    revision: desk.plan.revision,
    rosterRevision: desk.roster.revision,
    bookRevision: desk.book.revision,
    data: defaultPlan(),
  });
}
async function play(season: string, match: Scheduled, loseFinalAck = false) {
  let lost = false;
  const fixtureRpc: Rpc = async <T,>(name: string, args: Record<string, unknown>) => {
    const result = await rpc<T>(name, name === "csf_claim_job" ? { ...args, p_fixture_id: match.id } : args);
    if (name === "csf_store_chunk" && args.p_final && result && loseFinalAck && !lost) {
      lost = true;
      throw Error("The response was lost after the official result committed");
    }
    return result;
  };
  for (let batch = 0; batch < 12; batch++) {
    const done = await drainQueue(fixtureRpc, { chunks: 12 });
    if (lost || done.completed) break;
    assert.equal(done.failed, 0);
    assert.ok(done.written > 0, "An open fixture must advance");
  }
  assert.equal(lost, loseFinalAck);
  const [{ snapshot, summary, status, home_score, away_score }] = await rows<{
    snapshot: { home: Frozen; away: Frozen; rulesVersion: number };
    summary: StatBook;
    status: string;
    home_score: number;
    away_score: number;
  }>(
    "select j.snapshot,f.summary,f.status,f.home_score,f.away_score from csf_jobs j join csf_fixtures f on f.id=j.fixture_id where f.id=$1",
    [match.id],
  );
  assert.equal(status, "final");
  const chunks = await rows<{ events: PublicSnap[] }>(
    "select events from csf_film_chunks where fixture_id=$1 order by chunk",
    [match.id],
  );
  const events = chunks.flatMap((c) => c.events);
  assert.ok(events.length > 30);
  const stats = new Map<string, Record<string, number>>();
  const teams: Record<Side, Record<string, number>> = { home: {}, away: {} };
  const score = { home: 0, away: 0 };
  const rosterIds = { home: new Set<string>(), away: new Set<string>() };
  for (const side of ["home", "away"] as const) {
    for (const p of snapshot[side].roster) rosterIds[side].add(p.athleteId || p.id);
    assert.equal(rosterIds[side].size, 53);
  }
  for (const [i, event] of events.entries()) {
    assert.equal(event.seq, i + 1);
    assert.ok(!("privateTrace" in event));
    if (event.scoringSide) score[event.scoringSide] += event.points;
    for (const credit of event.credits) {
      assert.ok(Number.isFinite(credit.value));
      add(teams[credit.side], credit.stat, credit.value);
      if (credit.player === null) continue;
      assert.ok(
        rosterIds[credit.side].has(credit.player),
        "Credit is not in that side's locked lineup: " + credit.player,
      );
      const line = stats.get(credit.player) ?? {};
      add(line, credit.stat, credit.value);
      stats.set(credit.player, line);
    }
    if (snapshot.rulesVersion < 2) continue;
    const work = event.credits.filter((c) => c.stat === "snaps");
    const split = event.credits.filter((c) =>
      ["offensiveSnaps", "defensiveSnaps", "specialTeamsSnaps"].includes(c.stat),
    );
    if (!event.counted) {
      assert.equal(
        event.credits.filter((c) => c.player !== null).length,
        0,
        "A dead or nullified snap cannot add player statistics",
      );
      continue;
    }
    const actors = event.actors.map((a) => a.side + ":" + a.id).sort();
    assert.equal(new Set(actors).size, 22);
    for (const credits of [work, split]) {
      assert.ok(credits.every((c) => c.value === 1));
      assert.deepEqual(
        credits.map((c) => c.side + ":" + c.player).sort(),
        actors,
        "Participation must match the 22 athletes actually on film",
      );
    }
  }
  assert.deepEqual(score, { home: home_score, away: away_score });
  assert.deepEqual(summary.score, score);
  for (const side of ["home", "away"] as Side[]) {
    assert.deepEqual(nonzero(summary.teams[side]), nonzero(teams[side]));
    if (snapshot.rulesVersion >= 2) {
      const own = teams[side],
        other = teams[side === "home" ? "away" : "home"];
      assert.equal(own.pointsScored ?? 0, score[side]);
      assert.equal(own.completions ?? 0, own.receptions ?? 0);
      assert.equal(own.passYards ?? 0, own.receivingYards ?? 0);
      assert.equal(own.receivingYards ?? 0, (own.completedAirYards ?? 0) + (own.yac ?? 0));
      assert.equal(own.sacksTaken ?? 0, other.sacks ?? 0);
      assert.equal(own.interceptionsThrown ?? 0, other.interceptions ?? 0);
    }
    for (const id of rosterIds[side]) {
      const expected = stats.get(id) ?? {};
      if (snapshot.rulesVersion >= 2)
        assert.ok(Object.hasOwn(summary.players, id), "Unused roster member missing from box score");
      assert.deepEqual(nonzero(summary.players[id] ?? {}), nonzero(expected));
    }
  }
  if (snapshot.rulesVersion >= 2) {
    assert.deepEqual(new Set(Object.keys(summary.players)), new Set([...rosterIds.home, ...rosterIds.away]));
  }
  if (loseFinalAck) {
    assert.deepEqual(await drainQueue(fixtureRpc), { written: 0, completed: 0, failed: 0 });
    assert.ok(await rebuildReports(rpc, match.id));
    assert.ok(await rebuildReports(rpc, match.id));
    const [after] = await rows<{ summary: StatBook; packets: number }>(
      "select summary, (select count(*)::int from csf_film_chunks where fixture_id=$1) packets from csf_fixtures where id=$1",
      [match.id],
    );
    assert.deepEqual(after.summary, summary);
    assert.equal(after.packets, chunks.length);
  }
  games.push({
    season,
    postseason: match.stage !== "regular",
    version: snapshot.rulesVersion,
    sides: [snapshot.home, snapshot.away],
    credits: stats,
  });
}

try {
  await db.exec(`create schema cron; create function cron.schedule(text,text,text) returns bigint language sql as $$select 1::bigint$$;
    create table notification_preferences(user_id uuid primary key);
    create table notifications(id uuid default gen_random_uuid(),user_id uuid,club_id uuid,type text,title text,body text,url text);`);
  for (const name of [
    "091000_csf_personnel",
    "091500_csf_conditioning",
    "092000_csf_worker",
    "094000_csf_scouting",
    "095000_csf_record_book",
    "100000_csf_lock_revisions",
    "101000_csf_franchise_workshop",
  ])
    await migrate(name);
  const { seasonId: first } = await action("createSeason", { name: "Credit Cup" });
  for (const [i, name] of ["Seals", "Pilots", "Foxes", "Bears"].entries()) {
    const coach = users[i];
    await asUser(coach);
    const { teamId } = await action("join", {
      seasonId: first,
      city: "Harbor",
      name,
      abbr: name.slice(0, 3).toUpperCase(),
      color: "#345241",
      awayColor: "#eeeedd",
      crest: "shield",
      stadium: "Bay Field",
    });
    coaches.set(teamId, coach);
    await action("saveRoster", { seasonId: first, revision: 0, data: generateRoster(teamId) });
    const book = starterBook();
    if (i === 0) {
      const corner = book.plays.find((p) => p.id === "press-one")!.assignments.find((a) => a.slot === "CB1")!;
      Object.assign(corner, { customDuty: true, privateNote: "Coach only" });
    }
    await action("saveBook", { seasonId: first, revision: 0, data: book });
  }
  const [team, rival] = [...coaches.keys()];
  await asUser(users[0]);
  await action("start", { seasonId: first });
  const weekOne = (await state(first)).fixtures.filter((f: Scheduled) => f.week === 1);
  const legacy = weekOne.find((f: Scheduled) => f.homeId === team || f.awayId === team);
  await lock(first, legacy, legacy.homeId);
  await migrate("102000_csf_fixture_rules_v2");
  await migrate("103000_csf_player_records");
  const [permissions] = await rows<{ member: boolean; anonymous: boolean; raw_jobs: boolean }>(
    `select has_function_privilege('authenticated','csf_player_records(uuid,uuid,uuid,boolean)','execute') member,
     has_function_privilege('anon','csf_player_records(uuid,uuid,uuid,boolean)','execute') anonymous,
     has_table_privilege('authenticated','csf_jobs','select') raw_jobs`,
  );
  assert.deepEqual(permissions, { member: true, anonymous: false, raw_jobs: false });
  const departed = generateRoster(team).find((p) => p.position === "QB" && p.depth === 1)!;
  const [{ id: replacement }] = await rows<{ id: string }>(
    "select id from csf_free_agents where season_id=$1 and position='QB'",
    [first],
  );
  await asUser(coaches.get(team)!);
  await rpc("csf_personnel_action", {
    p_club: club,
    p_season: first,
    p_action: "claim",
    p_data: { candidateId: replacement, slotId: departed.id },
  });

  const alreadyLocked = new Map<string, Set<string>>([[legacy.id, new Set([legacy.homeId])]]);
  for (let week = 1; week <= 7; week++) {
    const fixtures: Scheduled[] = (await state(first)).fixtures.filter((f: Scheduled) => f.week === week);
    assert.equal(fixtures.length, week === 7 ? 1 : 2);
    const prior = [...games];
    if (week === 6) {
      await asUser(users[0]);
      await verifyProtection(first);
    }
    if (week === 2 || week === 4 || week === 5) {
      // One coach is still reviewing the first game. The second game has already
      // published a drive. Both need their original rules after the release.
      const [partial, streaming] = fixtures;
      await lock(first, partial, partial.homeId);
      alreadyLocked.set(partial.id, new Set([partial.homeId]));
      for (const team of [streaming.homeId, streaming.awayId]) await lock(first, streaming, team);
      alreadyLocked.set(streaming.id, new Set([streaming.homeId, streaming.awayId]));
      const firstDrive = await drainQueue(
        (name, args) => rpc(name, name === "csf_claim_job" ? { ...args, p_fixture_id: streaming.id } : args),
        { chunks: 1 },
      );
      assert.deepEqual(firstDrive, { written: 1, completed: 0, failed: 0 });
      const checkpoint = () => rows(
        "select rules_version,snapshot,checkpoint,next_chunk from csf_jobs j join csf_fixtures f on f.id=j.fixture_id where f.id=$1",
        [streaming.id],
      );
      const saved = await checkpoint();
      if (week === 5) await rollOutV5();
      else await migrate(week === 2 ? "110000_csf_fixture_rules_v3" : "112000_csf_fixture_rules_v4");
      assert.deepEqual(await checkpoint(), saved);
      if (week === 4) {
        await asUser(users[0]);
        const { templateId } = await rpc<{ templateId: string }>("csf_personnel_action", {
          p_club: club, p_season: first, p_action: "publish", p_data: { playId: "press-one", name: "Pinned corner" },
        });
        const [corner] = await rows<{ pinned: boolean; exposed: boolean }>(
          `select a->'customDuty'='true'::jsonb pinned, a ? 'privateNote' exposed
             from csf_templates t cross join jsonb_array_elements(t.play->'assignments') a
             where t.id=$1 and a->>'slot'='CB1'`, [templateId],
        );
        assert.deepEqual(corner, { pinned: true, exposed: false });
      }
    }
    for (const [i, f] of fixtures.entries()) {
      for (const side of [f.homeId, f.awayId]) {
        if (!alreadyLocked.get(f.id)?.has(side)) await lock(first, f, side);
      }
      await asUser(users[4]);
      for (const side of [f.homeId, f.awayId]) await verifyLedger(side, first, prior);
      await play(first, f, (week === 2 || week === 6) && i === 0);
      const expectedVersion = f.id === legacy.id ? 1 : week <= 2 ? 2 : week <= 4 ? 3 : week === 5 ? 4 : 5;
      assert.equal(games.at(-1)!.version, expectedVersion);
      if (i < fixtures.length - 1) await verifyLedger(f.homeId, first, prior); // Final result is still private this week.
    }
  }
  assert.equal(games.length, 13);
  assert.equal((await state(first)).season.status, "archived");
  for (const side of coaches.keys()) await verifyLedger(side, first, games);
  const archived = await ledger(team, first);
  const out = archived.find((p) => p.id === departed.id)!;
  const signed = archived.find((p) => p.id === replacement)!;
  assert.equal(out.regular.gamesOnRoster, 1);
  assert.equal(signed.regular.gamesOnRoster, 5);
  assert.equal(signed.number, out.number);
  assert.ok(
    archived.some(
      (p) => p.regular.gamesOnRoster === 6 && p.regular.gamesDressed === 0 && p.regular.gamesPlayed === 0,
    ),
  );
  await asUser(users[0]);
  const originalDesk = await state(first);
  assert.ok(originalDesk.roster?.data.length && originalDesk.book?.data.plays.length);
  // An established club can have many archived seasons that this franchise sat out.
  await db.query(
    `insert into csf_seasons(club_id,number,name,status,archived_at)
     select $1,n,'Harbor Cup ' || n,'archived',now() from generate_series(2,41) n`,
    [club],
  );
  const { seasonId: second } = await action("createSeason", { name: "Credit Cup II" });
  const enrollment = await state(second);
  assert.equal(enrollment.myTeamId, null);
  assert.equal(enrollment.returningTeam.id, team);
  assert.deepEqual(
    enrollment.seasons.map((s: { number: number }) => s.number),
    Array.from({ length: 42 }, (_, i) => 42 - i),
  );
  const oldest = enrollment.seasons.at(-1).id;
  assert.equal(oldest, first);
  for (const side of [team, rival]) {
    await asUser(coaches.get(side)!);
    const identity = side === team
      ? { city: "Harbor", name: "Lights", abbr: "LGT", color: "#345241", awayColor: "#eeeedd", crest: "star", stadium: "Bay Field" }
      : {};
    assert.equal((await action("join", { seasonId: second, ...identity })).teamId, side);
  }
  await asUser(users[0]);
  const rejoined = await state(second);
  assert.equal(rejoined.returningTeam.name, "Lights");
  assert.deepEqual(rejoined.roster.data, originalDesk.roster.data);
  assert.deepEqual(rejoined.book.data, originalDesk.book.data);
  const oldestDesk = await state(oldest);
  const originalTeam = oldestDesk.teams.find((t: { id: string }) => t.id === team);
  assert.equal(originalTeam.name, "Seals");
  assert.equal(originalTeam.crest, "shield");
  assert.deepEqual(oldestDesk.roster, originalDesk.roster);
  assert.deepEqual(oldestDesk.book, originalDesk.book);
  await action("start", { seasonId: second });
  const upcoming: Scheduled[] = (await state(second)).fixtures;
  const opener = upcoming.find((f) => f.week === 1)!;
  const injured = generateRoster(team).find((p) => p.active && p.depth === 1 && p.position === "WR")!;
  await db.query(
    "update csf_entries set condition=jsonb_set(condition,array[$3],$4::jsonb) where season_id=$1 and team_id=$2",
    [second, team, injured.id, JSON.stringify({ unavailable: true, stamina: 80, development: 0 })],
  );
  await lock(second, opener, team);
  await lock(second, opener, rival);
  await play(second, opener);
  assert.equal(games.at(-1)!.version, 5);
  await asUser(users[4]);
  await db.exec("set role authenticated");
  const injuredLine = (await ledger(team, second)).find((p) => p.id === injured.id)!.regular;
  assert.deepEqual([injuredLine.gamesOnRoster, injuredLine.gamesDressed, injuredLine.gamesPlayed], [1, 0, 0]);
  await verifyLedger(
    team,
    second,
    games.filter((g) => g.season === second),
  );
  await verifyLedger(team, second, games, true);
  await verifyLedger(
    team,
    first,
    games.filter((g) => g.season === first),
    true,
  );
  assert.deepEqual(await ledger(team, first), archived, "Playing another season cannot rewrite the archive");
  await db.exec("reset role");
  // A forfeit affects the standings without inventing appearances or credits.
  const next = (await state(second)).fixtures.find((f: Scheduled) => f.week === 2);
  await lock(second, next, team);
  await db.query("delete from club_members where club_id=$1 and user_id=$2", [club, coaches.get(rival)]);
  await asUser(users[0]);
  await action("forfeit", { seasonId: second, fixtureId: next.id, teamId: rival, reason: "Coach left the club" });
  await verifyLedger(rival, second, games, true);
  await asUser(coaches.get(rival)!);
  await assert.rejects(() => ledger(rival, second, true));
  await asUser(users[4], "00000000-0000-4000-8000-000000000002");
  await assert.rejects(() => ledger(team, first));
  await asUser(users[4]);
  await db.query("update club_installed_assets set enabled=false where club_id=$1", [club]);
  await assert.rejects(() => ledger(team, first));
  console.log(
    "PASS every player and team credit in 14 official games, 42-season archive navigation, renamed returning franchise, roster and playbook continuity, split workload, inactive athletes, a waiver replacement, v1–v5 live rules upgrades, saved routes, regular/postseason/career records, private weeks, forfeit, final-write retries, report repair and cross-club isolation.",
  );
} catch (error) {
  console.error(error instanceof Error ? error.stack : "Player ledger verification failed");
  process.exitCode = 1;
} finally {
  await db.close();
}
