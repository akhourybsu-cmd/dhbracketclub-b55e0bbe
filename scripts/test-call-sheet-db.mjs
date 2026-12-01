import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { createLeagueTestDb } from "./lib/call-sheet-test-db.mjs";
import {
  generateRoster,
  starterBook,
  defaultPlan,
} from "../supabase/functions/_shared/call-sheet/book.ts";
const { db, club, users, action, state, asUser } = await createLeagueTestDb();
const one = async (sql, args = []) => (await db.query(sql, args)).rows[0];
const personnel = async (seasonId) =>
  (await one("select csf_personnel($1,$2) p", [club, seasonId])).p;
const office = async (seasonId, cmd, data) =>
  (
    await one("select csf_personnel_action($1,$2,$3,$4) p", [
      club,
      seasonId,
      cmd,
      JSON.stringify(data),
    ])
  ).p;
const another = "00000000-0000-4000-8000-000000000002";
const identity = (i) => ({
  name: "Owls " + i,
  city: "Port",
  abbr: "O" + i,
  color: "#d0914a",
  awayColor: "#ffffff",
  crest: "wing",
  stadium: "The Landing",
});
try {
  for (const migration of [
    "20261203091000_csf_personnel.sql",
    "20261203091500_csf_conditioning.sql",
    "20261203100000_csf_lock_revisions.sql",
  ])
    await db.exec(
      await readFile(
        new URL("../supabase/migrations/" + migration, import.meta.url),
        "utf8",
      ),
    );
  await db.exec("set role authenticated");
  await assert.rejects(db.query("select * from csf_jobs"));
  await assert.rejects(db.query("select public.csf_tick()"));
  await assert.rejects(
    action("createSeason", { name: "Unauthorized" }, another),
  );
  await asUser(users[1]);
  await assert.rejects(action("createSeason", { name: "Unauthorized" }));
  await db.exec("reset role");
  let previousChamp = null;
  for (const count of [2, 3, 4, 7, 8, 12]) {
    await asUser();
    const { seasonId } = await action("createSeason", {
      name: "Class of " + count,
      deadlineHours: 24,
    });
    const teamUsers = new Map();
    for (let i = 0; i < count; i++) {
      await asUser(users[i]);
      const enroll =
        i < count - 1 && (await state()).returningTeam
          ? { seasonId }
          : { seasonId, ...identity(i) };
      const { teamId } = await action("join", enroll);
      teamUsers.set(teamId, users[i]);
      if (i === 0 && count === 2) {
        await assert.rejects(action("start", { seasonId }));
        const roster = generateRoster(teamId),
          book = starterBook();
        assert.deepEqual((await state()).roster.data, roster);
        assert.equal(
          (await one("select csf_valid_book($1) b", [JSON.stringify(book)])).b,
          true,
        );
        const broken = structuredClone(book);
        broken.plays[0].assignments[1].slot = "QB";
        await assert.rejects(
          action("saveBook", { seasonId, data: broken, revision: 0 }),
        );
        const enhanced = structuredClone(roster);
        enhanced[0].ratings.power = 95;
        await assert.rejects(
          action("saveRoster", { seasonId, revision: 0, data: enhanced }),
        );
        roster[0].name = "James Reader";
        await action("saveDesk", {
          seasonId,
          roster,
          book,
          rosterRevision: 0,
          bookRevision: 0,
        });
        await action("saveDesk", {
          seasonId,
          roster,
          book,
          rosterRevision: 0,
          bookRevision: 0,
        });
        await office(seasonId, "publish", {
          playId: "inside-zone",
          name: "Harbor run",
        });
        const shared = (await personnel(seasonId)).templates[0];
        assert.equal(shared.play.name, "Harbor run");
        assert.notEqual(shared.play.id, "inside-zone");
        const modified = structuredClone(book);
        modified.plays[0].name = "Uncommitted change";
        await assert.rejects(
          action("saveDesk", {
            seasonId,
            book: modified,
            bookRevision: 1,
            roster: enhanced,
            rosterRevision: 1,
          }),
        );
        assert.equal(
          (await state()).book.data.plays[0].name,
          book.plays[0].name,
        );
        await assert.rejects(
          action("saveRoster", {
            seasonId,
            revision: 0,
            data: generateRoster(teamId),
          }),
        );
      }
    }
    await asUser();
    const preview = (await state()).fixtures;
    await action("start", { seasonId });
    await action("start", { seasonId });
    const initial = await state();
    assert.deepEqual(
      initial.fixtures.map((f) => [f.week, f.homeId, f.awayId]),
      preview.map((f) => [f.week, f.homeId, f.awayId]),
    );
    assert.equal(
      initial.season.regularWeeks,
      count === 2
        ? 6
        : count <= 8
          ? (count % 2 ? count : count - 1) * 2
          : count - 1,
    );
    if (count === 4) {
      // A four-way tie separates into two pairs; each pair must return to its own mini-table.
      const ids = initial.teams.map((t) => t.id);
      const winners = [
        [0, 1],
        [0, 2],
        [3, 0],
        [1, 2],
        [1, 3],
        [2, 3],
      ];
      await db.exec("begin");
      for (const [w, l] of winners) {
        await db.query(
          "update csf_fixtures set status='final',winner_id=$1,home_score=21,away_score=14 where season_id=$3 and (home_id,away_id) in (($1,$2),($2,$1))",
          [ids[w], ids[l], seasonId],
        );
      }
      const cards = Object.fromEntries(
        ids.map((id, i) => [id, { diff: i * 12, sos: 0.5, draw: id }]),
      );
      const order = (
        await db.query(
          "select t,reason from csf_break_tie($1,50,$2::uuid[],$3,$4)",
          [seasonId, ids, JSON.stringify(cards), "Win percentage"],
        )
      ).rows;
      assert.deepEqual(
        order.map((r) => r.t),
        ids,
      );
      assert.ok(order.every((r) => r.reason === "Head-to-head mini-table"));
      await db.exec("rollback");
    }
    if (count === 2) {
      const fa = (await personnel(seasonId)).freeAgents.find(
        (p) => p.position === "QB",
      );
      for (const [t, u] of teamUsers) {
        await asUser(u);
        await assert.rejects(
          office(seasonId, "claim", { candidateId: fa.id, slotId: t + "-30" }),
        );
        await office(seasonId, "claim", {
          candidateId: fa.id,
          slotId: t + "-2",
        });
        await office(seasonId, "withdraw", { candidateId: fa.id });
        await office(seasonId, "claim", {
          candidateId: fa.id,
          slotId: t + "-2",
        });
      }
      await asUser();
    }
    if (previousChamp)
      assert.equal(
        (await state(previousChamp.id)).season.championId,
        previousChamp.championId,
      );
    const byTeam = new Map();
    for (const f of initial.fixtures) {
      for (const t of [f.homeId, f.awayId]) {
        const key = [t, f.week].join("/");
        assert.equal(byTeam.has(key), false);
        byTeam.set(key, true);
      }
    }
    for (const t of teamUsers.keys()) {
      const home = initial.fixtures.filter((f) => f.homeId === t).length,
        away = initial.fixtures.filter((f) => f.awayId === t).length;
      assert.ok(Math.abs(home - away) <= 1, `unbalanced ${home}/${away}`);
    }
    let moved = false;
    while (true) {
      const s = await state();
      if (s.season.status === "archived") {
        previousChamp = s.season;
        assert.ok(previousChamp.championId);
        break;
      }
      const fixtures = s.fixtures.filter((f) => f.week === s.season.week);
      for (const [j, f] of fixtures.entries()) {
        if (count === 2 && s.season.week === 2 && j === 0) {
          const signings = await one(
            "select count(*) filter(where status='signed') a,count(*) filter(where status='outbid') b from csf_claims where season_id=$1",
            [seasonId],
          );
          assert.equal(signings.a, 1);
          assert.equal(signings.b, 1);
          const signed = await one(
            "select team_id,candidate_id,slot_id from csf_claims where season_id=$1 and status='signed'",
            [seasonId],
          );
          await asUser(teamUsers.get(signed.team_id));
          const roster = (await state()).roster;
          const player = roster.data.find((x) => x.id === signed.slot_id);
          assert.equal(player.athleteId, signed.candidate_id);
          assert.equal((await personnel(seasonId)).allowance, 0);
          delete player.athleteId;
          await assert.rejects(
            action("saveRoster", {
              seasonId,
              revision: roster.revision,
              data: roster.data,
            }),
          );
        }
        if (count === 3 && s.season.week === 1 && j === 0) {
          // Removed coach loses access. A commissioner can activate only an actually absent seat.
          const former = teamUsers.get(f.homeId);
          await db.query(
            "delete from club_members where club_id=$1 and user_id=$2",
            [club, former],
          );
          await asUser(former);
          await assert.rejects(state());
          const otherManager = former === users[0] ? users[2] : users[0];
          await db.query(
            "update club_members set role='admin' where user_id=$1",
            [otherManager],
          );
          await asUser(otherManager);
          await action("delegate", {
            seasonId,
            teamId: f.homeId,
            userId: users[15],
            reason: "Previous coach left the club.",
          });
          teamUsers.set(f.homeId, users[15]);
          await db.query("insert into club_members values($1,$2,$3)", [
            club,
            former,
            former === users[0] ? "owner" : "member",
          ]);
        }
        if (count === 4 && s.season.week === 2 && j === 0) {
          const former = teamUsers.get(f.homeId);
          await db.query(
            "delete from club_members where club_id=$1 and user_id=$2",
            [club, former],
          );
          const manager = former === users[0] ? users[2] : users[0];
          await db.query(
            "update club_members set role='admin' where user_id=$1",
            [manager],
          );
          await asUser(manager);
          await action("caretaker", {
            fixtureId: f.id,
            teamId: f.homeId,
            reason: "Coach has left the club.",
          });
          assert.equal(
            (await state()).fixtures.find((x) => x.id === f.id).homeReady,
            true,
          );
          await action("delegate", {
            seasonId,
            teamId: f.homeId,
            userId: users[16],
            reason: "Replacement appointed.",
          });
          teamUsers.set(f.homeId, users[16]);
          await db.query("insert into club_members values($1,$2,$3)", [
            club,
            former,
            former === users[0] ? "owner" : "member",
          ]);
        }
        if (count === 7 && s.season.week === 1 && j === 0) {
          await asUser();
          await assert.rejects(
            action("forfeit", {
              fixtureId: f.id,
              teamId: f.homeId,
              reason: "Too soon",
            }),
          );
          await asUser(teamUsers.get(f.awayId));
          {
            const reviewed = await state();
            await action("lock", {
              fixtureId: f.id,
              revision: reviewed.plan.revision,
              bookRevision: reviewed.book.revision,
              rosterRevision: reviewed.roster.revision,
              data: {},
            });
          }
          await asUser();
          await db.query(
            "update csf_seasons set due_at=now()-interval '1 minute' where id=$1",
            [seasonId],
          );
          await action("forfeit", {
            fixtureId: f.id,
            teamId: f.homeId,
            reason: "Absent after the published deadline.",
          });
          await one("select csf_tick()");
          continue;
        }
        if (
          (await one("select status from csf_fixtures where id=$1", [f.id]))
            .status === "scheduled"
        ) {
          for (const [k, t] of [f.homeId, f.awayId].entries()) {
            await asUser(teamUsers.get(t));
            const p = (await state()).plan;
            if (p.locked) continue;
            const data =
              count === 2 && s.season.week === 1 ? defaultPlan() : {};
            if (k === 0 && count === 2 && s.season.week === 1) {
              const desk = await state();
              const book = desk.book.data.plays
                ? desk.book.data
                : starterBook();
              book.plays[0].name = "Game day inside run";
              data.openingScript = [book.plays[0].id];
              desk.roster.data[0].name = "Game Day Captain";
              await action("saveDesk", {
                seasonId,
                fixtureId: f.id,
                bookRevision: desk.book.revision,
                planRevision: p.revision,
                rosterRevision: desk.roster.revision,
                book,
                plan: data,
                roster: desk.roster.data,
              });

              await assert.rejects(
                action("lock", { fixtureId: f.id, revision: 0, data }),
              );
            }
            const fresh = await state();
            await action("lock", {
              fixtureId: f.id,
              revision: fresh.plan.revision,
              rosterRevision: fresh.roster.revision,
              bookRevision: fresh.book.revision,
              data,
            });
            await action("lock", {
              fixtureId: f.id,
              revision: fresh.plan.revision,
              rosterRevision: fresh.roster.revision,
              bookRevision: fresh.book.revision,
              data,
            });
            if (k === 0 && count === 2 && s.season.week === 1) {
              const desk = await state();
              const book = desk.book.data;
              book.plays[0].name = "Next week inside run";
              const roster = desk.roster.data;
              roster[0].name = "Next Week Captain";
              await action("saveDesk", {
                seasonId,
                bookRevision: desk.book.revision,
                rosterRevision: desk.roster.revision,
                book,
                roster,
              });
            }
          }
        }
        const queued = await one(
          "select snapshot from csf_jobs where fixture_id=$1",
          [f.id],
        );
        assert.equal(queued.snapshot.home.id, f.homeId);
        if (count === 2 && s.season.week === 1) {
          assert.equal(
            queued.snapshot.home.book.plays[0].name,
            "Game day inside run",
          );
          assert.equal(queued.snapshot.home.roster[0].name, "Game Day Captain");
          assert.deepEqual(queued.snapshot.home.plan.openingScript, [
            queued.snapshot.home.book.plays[0].id,
          ]);
          assert.equal(queued.snapshot.wind, f.wind);
          await assert.rejects(action("reopen", { fixtureId: f.id }));
        }
        // Simulated official result handed off by the job worker. Both-team lock and publication are real SQL.
        const args = [
          f.id,
          21,
          f.stage === "regular" && count === 2 ? 21 : 14,
          "{}",
          '{"side":"home"}',
          '{"side":"away"}',
        ];
        await one("select csf_finalize($1,$2,$3,$4,$5,$6)", args);
        await one("select csf_finalize($1,$2,$3,$4,$5,$6)", args);
        if (j < fixtures.length - 1) {
          await asUser(users[38]);
          const spectator = await state();
          assert.equal(spectator.season.week, s.season.week);
          assert.equal(
            spectator.fixtures.find((x) => x.id === f.id).homeScore,
            null,
          );
          assert.equal(spectator.reports.length, 0);
        }
      }
      await asUser();
      moved = true;
    }
    assert.ok(moved);
    const archived = await state();
    assert.equal(archived.digests.length, archived.season.week);
    const saved = archived.digests;
    await one("select csf_rebuild_digest($1,1)", [seasonId]);
    assert.deepEqual((await state()).digests, saved);
    assert.equal(
      archived.fixtures.filter((f) => f.stage === "decider").length,
      count === 2 ? 1 : 0,
    );
    assert.equal(
      archived.fixtures.filter((f) => f.stage === "semifinal").length,
      count >= 6 ? 2 : 0,
    );
    if (count % 2 === 1)
      assert.ok(
        Number(
          (
            await one(
              "select count(*) n from csf_bye_reports where season_id=$1",
              [seasonId],
            )
          ).n,
        ) > 0,
      );
    console.log(
      `${count} teams: archived ${archived.season.week} weeks, ${archived.fixtures.length} fixtures.`,
    );
  }
  await asUser();
  const cpuSeason = (
    await action("createSeason", { name: "Human vs computer" })
  ).seasonId;
  const oldTeam = await action("join", { seasonId: cpuSeason });
  await action("leaveEnrollment", { seasonId: cpuSeason });
  assert.equal((await state()).myTeamId, null);
  assert.equal(
    (await action("join", { seasonId: cpuSeason })).teamId,
    oldTeam.teamId,
  );
  await asUser(users[1]);
  await assert.rejects(action("cpu", { seasonId: cpuSeason, ...identity(35) }));
  await asUser();
  await action("cpu", { seasonId: cpuSeason, ...identity(35) });
  await action("removeCpu", { seasonId: cpuSeason });
  await assert.rejects(action("start", { seasonId: cpuSeason }));
  await action("cpu", { seasonId: cpuSeason, ...identity(35) });
  await action("start", { seasonId: cpuSeason });
  await assert.rejects(action("leaveEnrollment", { seasonId: cpuSeason }));
  let testState = await state();
  assert.equal(testState.teams.filter((t) => t.cpu).length, 1);
  const first = testState.fixtures[0];
  assert.ok(first.homeReady !== first.awayReady);
  const own = testState.myTeamId;
  {
    const reviewed = await state();
    await action("lock", {
      fixtureId: first.id,
      revision: reviewed.plan.revision,
      bookRevision: reviewed.book.revision,
      rosterRevision: reviewed.roster.revision,
      data: {},
    });
  }
  const side = own === first.homeId ? "home" : "away",
    pId = own + "-0",
    other = side === "away" ? "home" : "away";
  const packet = { players: { [pId]: { snaps: 72 } } };
  await db.query("update csf_jobs set checkpoint=$2 where fixture_id=$1", [
    first.id,
    JSON.stringify({ injuries: { [pId]: 2 } }),
  ]);
  await one("select csf_finalize($1,28,21,$2,'{}','{}')", [
    first.id,
    JSON.stringify(packet),
  ]);
  testState = await state();
  assert.deepEqual(testState.condition[pId], {
    week: 1,
    stamina: 86,
    development: 0,
    workload: 72,
    practiceXP: 2,
    unavailable: true,
    source: "game",
  });
  assert.ok(
    testState.teams
      .find((t) => t.id === own)
      .publicDepth.some(
        (p) => p.name === testState.roster.data[0].name && !p.available,
      ),
  );
  const second = testState.fixtures.find((f) => f.week === 2);
  {
    const reviewed = await state();
    await action("lock", {
      fixtureId: second.id,
      revision: reviewed.plan.revision,
      bookRevision: reviewed.book.revision,
      rosterRevision: reviewed.roster.revision,
      data: {},
    });
  }
  const frozen = await one(
    "select snapshot from csf_jobs where fixture_id=$1",
    [second.id],
  );
  assert.equal(frozen.snapshot[other].condition[pId].stamina, 86);
  console.log("CPU kickoff and frozen player conditioning passed.");
  await db.exec("update club_installed_assets set enabled=false");
  await assert.rejects(state());
  await assert.rejects(action("createSeason", { name: "Paused" }));
  await db.exec("update club_installed_assets set enabled=true");
  assert.equal((await state()).season.id, cpuSeason);
  await db.exec("update club_installed_assets set visible_to_members=false");
  await assert.rejects(state());
  await db.exec("update club_installed_assets set visible_to_members=true");
  await db.query("insert into clubs values($1,'active')", [another]);
  await db.query("insert into club_members values($1,$2,'owner')", [
    another,
    users[0],
  ]);
  await asUser(users[0], another);
  await assert.rejects(state(cpuSeason, another));
  await assert.rejects(state(cpuSeason, club));
  await db.query(
    "insert into club_installed_assets select $1,id,true,true from platform_assets",
    [another],
  );
  const otherSeason = await action(
    "createSeason",
    { name: "Different club" },
    another,
  );
  assert.equal((await state(null, another)).myTeamId, null);
  assert.notEqual((await state(null, another)).season.id, cpuSeason);
  await assert.rejects(
    action(
      "bookmark",
      { fixtureId: first.id, sequence: 1, spoilerSafe: true },
      another,
    ),
  );
  assert.equal((await state(otherSeason.seasonId, another)).book, null);
  console.log("League SQL checks passed.");
} catch (e) {
  console.error(
    e.message,
    e.where || "",
    e.stack?.split("\n").slice(1, 4).join("\n"),
  );
  process.exitCode = 1;
} finally {
  await db.close();
}
