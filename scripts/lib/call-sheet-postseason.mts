import assert from "node:assert/strict";
import type { LeagueState } from "../../src/lib/callSheet/api";
import { defaultPlan, generateRoster, starterBook } from "../../supabase/functions/_shared/call-sheet/book.ts";
import { drainQueue, type Rpc } from "../../supabase/functions/call-sheet-worker/worker.ts";
import type { createLeagueTestDb } from "./call-sheet-test-db.mjs";

export async function verifyFourTeamSeason(
  env: Awaited<ReturnType<typeof createLeagueTestDb>>,
  rpc: Rpc,
  rulesVersion = 1,
) {
  const { club, users, asUser, action, state } = env;
  await asUser(users[0]);
  const { seasonId } = await action("createSeason", { name: "Four Rivers League" });
  const coaches = new Map<string, string>();
  for (const [index, name] of ["Herons", "Bears", "Rooks", "Owls"].entries()) {
    const coach = users[index + 3];
    await asUser(coach);
    const { teamId } = await action("join", {
      seasonId,
      name,
      city: "Riverside",
      abbr: name.slice(0, 3).toUpperCase(),
      color: "#254b39",
      awayColor: "#edece3",
      crest: "shield",
      stadium: name + " Field",
    });
    coaches.set(teamId, coach);
    if (rulesVersion > 1) {
      await action("saveRoster", { seasonId, revision: 0, data: generateRoster(teamId) });
      await action("saveBook", { seasonId, revision: 0, data: starterBook() });
    }
  }
  await asUser(users[0]);
  await action("start", { seasonId });
  let games = 0;
  const homeAwayPairs = new Set<string>();
  for (let week = 1; week <= 7; week++) {
    await asUser(users[0]);
    const snapshot: LeagueState = await state(seasonId);
    assert.equal(snapshot.season?.week, week);
    const schedule = snapshot.fixtures.filter((game) => game.week === week);
    assert.equal(schedule.length, week === 7 ? 1 : 2);
    for (const [index, game] of schedule.entries()) {
      assert.equal(game.stage, week === 7 ? "final" : "regular");
      if (game.stage === "final") {
        assert.deepEqual(
          new Set([game.homeId, game.awayId]),
          new Set(snapshot.standings.slice(0, 2).map((row) => row.teamId)),
        );
      } else {
        const pairing = game.homeId + ":" + game.awayId;
        assert.ok(!homeAwayPairs.has(pairing), "each opponent must visit once");
        homeAwayPairs.add(pairing);
      }
      for (const team of [game.homeId, game.awayId]) {
        const coach = coaches.get(team);
        assert.ok(coach);
        await asUser(coach);
        const desk: LeagueState = await state(seasonId);
        assert.equal(desk.myTeamId, team);
        assert.ok(desk.plan && desk.book && desk.roster);
        assert.ok("fixtureId" in desk.plan && desk.plan.fixtureId === game.id);
        await action("lock", {
          fixtureId: game.id,
          data: defaultPlan(),
          revision: desk.plan.revision,
          bookRevision: desk.book.revision,
          rosterRevision: desk.roster.revision,
        });
      }
      let completed = 0;
      for (let pass = 0; pass < 16 && !completed; pass++) {
        const batch = await drainQueue(rpc);
        assert.equal(batch.failed, 0);
        assert.ok(batch.written > 0, "a queued fixture must make progress");
        completed += batch.completed;
      }
      assert.equal(completed, 1);
      games++;
      if (index < schedule.length - 1) {
        await asUser(users[0]);
        const partial: LeagueState = await state(seasonId);
        assert.equal(partial.season?.week, week, "one final cannot open next week");
        assert.equal(partial.fixtures.find((f) => f.id === game.id)?.status, "final");
        assert.equal(partial.fixtures.find((f) => f.id === game.id)?.homeScore, null);
        await assert.rejects(
          () => rpc("csf_film", { p_club: club, p_fixture: game.id, p_chunk: 0 }),
          /settlement/,
        );
      }
    }
  }
  await asUser(users[0]);
  const archive: LeagueState = await state(seasonId);
  const final = archive.fixtures.find((f) => f.stage === "final");
  assert.ok(final && final.homeScore !== null && final.awayScore !== null);
  assert.notEqual(final.homeScore, final.awayScore, "the championship must have a winner");
  const finalReceipts = await env.db.query<{team_id: string; fixture_id: string | null}>(
    "select team_id,fixture_id from csf_notice_outbox where season_id=$1 and week=$2 and kind='report'",
    [seasonId, final.week],
  );
  assert.deepEqual(new Set(finalReceipts.rows.map((r) => r.team_id)), new Set([final.homeId, final.awayId]));
  assert.ok(finalReceipts.rows.every((r) => r.fixture_id === final.id), "eliminated teams receive no playoff bye");
  // Older releases queued bye notices for eliminated teams. Pending notices from those releases
  // can still drain after this migration, when only the actual finalists have packets.
  const eliminated = [...coaches.keys()].find((id) => id !== final.homeId && id !== final.awayId)!;
  await env.db.query("insert into csf_notice_outbox(season_id,week,team_id,kind,recipient) values($1,$2,$3,'report',$4)",
    [seasonId, final.week, eliminated, coaches.get(eliminated)]);
  await rpc("csf_deliver_notices", {});
  const falseBye = await env.db.query("select 1 from notifications where user_id=$1 and title=$2 and url like $3",
    [coaches.get(eliminated), "Week " + final.week + " report", "%season=" + seasonId + "&%"]);
  assert.equal(falseBye.rows.length, 0);
  const winner = final.homeScore > final.awayScore ? final.homeId : final.awayId;
  assert.equal(archive.season?.status, "archived");
  assert.equal(archive.season.championId, winner);
  assert.equal(archive.digests?.length, 7);
  assert.equal(homeAwayPairs.size, 12);
  assert.equal(archive.fixtures.filter((f) => f.status === "final" && !f.forfeit).length, 13);
  for (const team of [final.homeId, final.awayId]) {
    await asUser(coaches.get(team));
    const coachArchive: LeagueState = await state(seasonId);
    assert.ok(coachArchive.reports?.some((p) => p.teamId === team && p.fixtureId === final.id));
  }
  await asUser(users[0]);
  const args = { p_club: club, p_fixture: final.id, p_chunk: 0 };
  const broadcast = await rpc<{ rulesVersion?: number; published: boolean; chunks: number; events: unknown[] }>("csf_film", args);
  assert.equal(broadcast.rulesVersion ?? 1, rulesVersion);
  assert.ok(broadcast.published && broadcast.chunks > 1 && broadcast.events.length);
  const next = await action("createSeason", { name: "Four Rivers League II" });
  assert.notEqual(next.seasonId, seasonId);
  await asUser(coaches.get(winner));
  assert.equal((await action("join", { seasonId: next.seasonId })).teamId, winner);
  const nextDesk: LeagueState = await state();
  assert.equal(nextDesk.season?.status, "enrollment");
  assert.equal(nextDesk.season.id, next.seasonId);
  await asUser(users[0]);
  const previous: LeagueState = await state(seasonId);
  assert.deepEqual(previous.season, archive.season);
  assert.deepEqual(previous.fixtures, archive.fixtures);
  assert.deepEqual(await rpc("csf_film", args), broadcast);
  console.log(
    `PASS v${rulesVersion} four franchises: ${games} official games, six doubleheaders, two finalists, seven settled weeks, an archived champion and reenrollment with preserved scorebooks and championship film.`,
  );
}
