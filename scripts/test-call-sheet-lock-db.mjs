// Exercise the published RPC as authenticated coaches in disposable PostgreSQL.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createLeagueTestDb } from "./lib/call-sheet-test-db.mjs";
import { starterBook } from "../supabase/functions/_shared/call-sheet/book.ts";

const { db, club, users, asUser, action, state } = await createLeagueTestDb();
const [a, b, spectator] = users;
const apply = async (name) =>
  db.exec(await readFile(new URL("../supabase/migrations/" + name, import.meta.url), "utf8"));
async function actor(id) {
  await db.exec("set role authenticated");
  await asUser(id);
}
async function inspect(sql, args) {
  await db.exec("reset role");
  try {
    return (await db.query(sql, args)).rows;
  } finally {
    await db.exec("set role authenticated");
  }
}
try {
  await apply("20261203091000_csf_personnel.sql");
  await actor(a);
  const { seasonId } = await action("createSeason", { name: "Confirmed Lineups" });
  const teams = [];
  for (const [index, coach] of [a, b].entries()) {
    await actor(coach);
    const { teamId } = await action("join", {
      seasonId,
      name: index ? "Vipers" : "Herons",
      city: "Lake",
      abbr: index ? "VIP" : "HRN",
      color: "#234537",
      awayColor: "#eeeeee",
      crest: "wing",
      stadium: "Landing Field",
    });
    teams.push(teamId);
  }
  await actor(a);
  await action("start", { seasonId });
  const fixtureId = (await state()).fixtures[0].id;
  const legacy = { fixtureId, revision: 0, data: {} };
  await actor(b);
  await action("lock", legacy);
  const readPlan = async (team) =>
    (
      await inspect("select revision,locked,frozen,data from csf_plans where fixture_id=$1 and team_id=$2", [
        fixtureId,
        team,
      ])
    )[0];
  const oldB = await readPlan(teams[1]);
  await db.exec("reset role");
  await apply("20261203100000_csf_lock_revisions.sql");
  await actor(b);
  const prior = await action("lock", legacy);
  assert.equal(prior.locked, true);
  assert.deepEqual(await readPlan(teams[1]), oldB);
  await action("reopen", { fixtureId });
  await actor(a);
  const first = await state();
  const reviewed = {
    fixtureId,
    revision: first.plan.revision,
    bookRevision: first.book.revision,
    rosterRevision: first.roster.revision,
    data: {},
  };
  const baseline = await readPlan(teams[0]);
  const book = starterBook();
  book.plays[0].name = "Device B power";
  await action("saveBook", { seasonId, revision: 0, data: book });
  await assert.rejects(action("lock", reviewed), /playbook or roster changed/i);
  await assert.rejects(action("lock", legacy), /playbook or roster changed/i);
  for (const invalid of [
    { bookRevision: 1 },
    { rosterRevision: 0 },
    { bookRevision: null, rosterRevision: 0 },
    { bookRevision: 1, rosterRevision: "0" },
    { bookRevision: 1.2, rosterRevision: 0 },
  ])
    await assert.rejects(action("lock", { ...legacy, ...invalid }), /both.*revisions/i);
  const roster = (await state()).roster.data;
  roster[0].name = "Second Device";
  await action("saveRoster", { seasonId, revision: 0, data: roster });
  await assert.rejects(action("lock", { ...reviewed, bookRevision: 1 }), /playbook or roster changed/i);
  assert.deepEqual(await readPlan(teams[0]), baseline);
  assert.equal(
    (await inspect("select count(*)::int n from csf_jobs where fixture_id=$1", [fixtureId]))[0].n,
    0,
  );
  const request = { ...reviewed, bookRevision: 1, rosterRevision: 1 };
  await actor(spectator);
  await assert.rejects(action("lock", request), /participating coach/i);
  await actor(a);
  await assert.rejects(action("lock", request, "00000000-0000-4000-8000-000000000099"), /unavailable/i);
  // Interleaved confirmations from two tabs share the same database lock and receipt.
  const [ack1, ack2] = await Promise.all([action("lock", request), action("lock", request)]);
  assert.deepEqual(ack1, ack2);
  assert.equal(ack1.revision, 1);
  const frozen = await readPlan(teams[0]);
  assert.equal(frozen.frozen.bookRevision, 1);
  assert.equal(frozen.frozen.rosterRevision, 1);
  assert.equal(frozen.frozen.planRevision, 1);
  assert.equal(frozen.frozen.book.plays[0].name, "Device B power");
  assert.equal(frozen.frozen.roster[0].name, "Second Device");
  book.plays[0].name = "Next week power";
  await action("saveBook", { seasonId, revision: 1, data: book });
  assert.deepEqual(await action("lock", request), ack1);
  await assert.rejects(action("lock", { ...request, bookRevision: 2 }), /locked with different revisions/i);
  await assert.rejects(action("lock", { ...request, revision: 8 }), /locked with different revisions/i);
  await actor(b);
  const bRevision = (await state()).plan.revision;
  await assert.rejects(action("lock", legacy), /call sheet changed/i);
  assert.equal((await action("lock", { ...legacy, revision: bRevision })).locked, true);
  await actor(a);
  assert.deepEqual(await action("lock", request), ack1);
  assert.deepEqual(await readPlan(teams[0]), frozen);
  const jobs = await inspect("select snapshot from csf_jobs where fixture_id=$1", [fixtureId]);
  assert.equal(jobs.length, 1);
  const committed = [jobs[0].snapshot.home, jobs[0].snapshot.away].find((team) => team.id === teams[0]);
  assert.deepEqual(committed, frozen.frozen);
  console.log(
    "PASSED: existing frozen locks, legacy default lineup, stale/malformed revisions, permissions, rollback, double lock, retry after future edits and kickoff, one immutable job.",
  );
} finally {
  await db.close();
}
