// Exercise the real RPC with isolated members on both sides of the migration.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { runDrive } from "../supabase/functions/call-sheet-worker/worker.ts";
import { createLeagueTestDb } from "./lib/call-sheet-test-db.mjs";
import { defaultPlan, generateRoster, starterBook } from "../supabase/functions/_shared/call-sheet/book.ts";

const { db, club: originalClub, users, asUser, action, state } = await createLeagueTestDb();
const [manager, visitor] = users;
const club = "00000000-0000-4000-8000-000000000002";
const migrate = async (file) =>
  db.exec(await readFile(new URL("../supabase/migrations/" + file, import.meta.url), "utf8"));
const call = (name, data) => action(name, data, club);
const read = (id) => state(id, club);
const identity = {
  city: "Harbor",
  name: "Herons",
  abbr: "HRN",
  color: "#264753",
  awayColor: "#fcfcfc",
  crest: "wing",
  stadium: "Bay Field",
};
async function actor(member, target = club) {
  await db.exec("set role authenticated");
  await asUser(member, target);
}
async function inspect(sql, values = []) {
  await db.exec("reset role");
  try {
    return (await db.query(sql, values)).rows;
  } finally {
    await db.exec("set role authenticated");
  }
}

try {
  await migrate("20261203091000_csf_personnel.sql");
  await migrate("20261203091500_csf_conditioning.sql");
  await migrate("20261203100000_csf_lock_revisions.sql");
  await actor(manager, originalClub);
  const { seasonId: oldSeason } = await action("createSeason", { name: "Returning franchises" });
  const { teamId: veteran } = await action("join", { seasonId: oldSeason, ...identity });
  await action("cpu", { seasonId: oldSeason, ...identity, name: "Jets", abbr: "JTS" });
  const oldBook = starterBook();
  oldBook.plays[0].name = "Veteran's first call";
  await action("saveBook", { seasonId: oldSeason, revision: 0, data: oldBook });
  // Some early installs stored implicit players together with a custom book.
  await inspect("update csf_franchises set roster='[]' where id=$1", [veteran]);
  await action("start", { seasonId: oldSeason });
  const old = await state(oldSeason);
  await action("lock", {
    fixtureId: old.fixtures[0].id,
    revision: 0,
    bookRevision: 1,
    rosterRevision: 0,
    data: {},
  });
  const snapshotSql = "select snapshot from csf_jobs where fixture_id=$1";
  const prepared = await inspect(snapshotSql, [old.fixtures[0].id]);
  assert.equal(prepared.length, 1);
  await db.exec("reset role");
  await migrate("20261203101000_csf_franchise_workshop.sql");
  await db.query("insert into clubs values($1,'active')", [club]);
  await db.query(
    "insert into club_installed_assets select $1,asset_id,enabled,visible_to_members from club_installed_assets where club_id=$2",
    [club, originalClub],
  );
  await db.query("insert into club_members select $1,user_id,role from club_members where club_id=$2", [
    club,
    originalClub,
  ]);
  await actor(manager, originalClub);
  const restored = await state(oldSeason);
  assert.equal(restored.manualSetup, false);
  assert.deepEqual(restored.book, old.book);
  assert.deepEqual(restored.roster, old.roster);
  assert.deepEqual(await inspect(snapshotSql, [old.fixtures[0].id]), prepared);

  await actor(manager);
  const { seasonId } = await call("createSeason", { name: "The workshop", deadlineHours: 24 });
  const { teamId } = await call("join", { seasonId, ...identity });
  const { teamId: cpu } = await call("cpu", { seasonId, ...identity, name: "Foxes", abbr: "FOX" });
  const blank = await read(seasonId);
  assert.equal(blank.manualSetup, true);
  assert.deepEqual(blank.roster, { revision: 0, data: [] });
  assert.deepEqual(blank.book, { revision: 0, data: { version: 1, plays: [] } });
  const cpuDesk = (
    await inspect("select manual_setup,book,roster from csf_franchises where id=$1", [cpu])
  )[0];
  assert.equal(cpuDesk.manual_setup, false);
  assert.equal(cpuDesk.roster.length, 53);
  assert.deepEqual(cpuDesk.book, {});

  const players = generateRoster(teamId);
  const custom = (kind, id, family, name) => ({
    ...starterBook().plays.find((p) => p.kind === kind),
    id: "coach-" + kind,
    templateId: id,
    family,
    name,
  });
  const plays = [
    custom("run", "custom-run", "custom run", "Harbor plunge"),
    custom("pass", "custom-pass", "custom pass", "Bay flood"),
    custom("coverage", "custom-defense", "custom coverage", "Beacon look"),
  ];
  const book = (calls) => ({ version: 1, plays: calls });
  const saveBook = (calls, revision) => call("saveBook", { seasonId, revision, data: book(calls) });
  const saveRoster = (data, revision) => call("saveRoster", { seasonId, revision, data });
  assert.deepEqual(await saveBook([plays[0]], 0), { revision: 1 });
  assert.deepEqual(await saveBook([plays[0]], 0), { revision: 1 });
  await assert.rejects(saveBook(plays, 0), /another device/i);
  await assert.rejects(saveBook([plays[0], plays[0]], 1), /illegal/i);
  await assert.rejects(saveBook([{ ...plays[0], assignments: [] }], 1), /illegal/i);
  await assert.rejects(
    saveBook(
      Array.from({ length: 65 }, (_, i) => ({ ...plays[0], id: "run-" + i })),
      1,
    ),
    /illegal|oversized/i,
  );
  await assert.rejects(call("saveBook", { seasonId, revision: 1, data: {} }), /illegal/i);
  await saveRoster([players[0]], 0);
  for (const invalid of [
    [players[0], players[0]],
    [{ ...players[0], id: veteran + "-0" }],
    [{ ...players[0], position: "WR" }],
    [players[0], { ...players[1], number: players[0].number }],
    [players[0], { ...players[1], depth: players[0].depth }],
    [{ ...players[0], ratings: { power: 95, speed: 95, technique: 95, vision: 95 } }],
  ])
    await assert.rejects(saveRoster(invalid, 1), /talent budget/i);
  await actor(visitor);
  assert.equal((await read(seasonId)).roster, null);
  await assert.rejects(saveRoster([], 1), /coach required/i);
  await assert.rejects(db.query("select csf_ready_for_kickoff($1)", [teamId]), /permission denied/i);
  await actor(manager);
  await call("leaveEnrollment", { seasonId });
  assert.equal((await call("join", { seasonId })).teamId, teamId);
  assert.deepEqual((await read(seasonId)).book.data, book([plays[0]]));
  assert.deepEqual((await read(seasonId)).roster.data, [players[0]]);
  await call("start", { seasonId });

  const opener = await read(seasonId);
  const game = opener.fixtures.find((f) => f.week === 1);
  const ownSide = game.homeId === teamId ? "home" : "away";
  assert.equal(game[ownSide === "home" ? "awayReady" : "homeReady"], true);
  const lock = (bookRevision, rosterRevision, data = {}) =>
    call("lock", { fixtureId: game.id, revision: 0, bookRevision, rosterRevision, data });
  await assert.rejects(lock(1, 1), /before kickoff/i);
  const defenders = await inspect("select id from csf_free_agents where season_id=$1 and position='DL'", [
    seasonId,
  ]);
  await assert.rejects(
    db.query("select csf_personnel_action($1,$2,'claim',$3)", [
      club,
      seasonId,
      JSON.stringify({ candidateId: defenders[0].id, slotId: players.find((p) => p.position === "DL").id }),
    ]),
    /same position/i,
  );
  await saveBook(plays, 1);
  await assert.rejects(lock(2, 1), /before kickoff/i);
  await assert.rejects(lock(2, 1, { ...defaultPlan(), openingScript: ["quick-outs"] }), /check your calls/i);
  await assert.rejects(saveRoster([], 1), /talent budget/i);

  const due = opener.season.dueAt;
  await inspect("update csf_seasons set due_at=now()-interval '1 minute' where id=$1", [seasonId]);
  assert.equal((await inspect("select csf_tick() as count"))[0].count, 0);
  const overdue = (await read(seasonId)).fixtures.find((f) => f.id === game.id);
  assert.equal(overdue[ownSide === "home" ? "canCaretakeHome" : "canCaretakeAway"], false);
  await assert.rejects(
    call("caretaker", { fixtureId: game.id, teamId, reason: "Deadline passed" }),
    /before kickoff/i,
  );
  assert.equal((await inspect(snapshotSql, [game.id])).length, 0);

  // New active-season slots retain their individual founding budget. Existing
  // signed players may change their number or name, but cannot mint new ratings.
  const lowered = [...players];
  lowered[1] = { ...players[1], ratings: { ...players[1].ratings, power: players[1].ratings.power - 1 } };
  await saveRoster(
    lowered.map((p) => ({ ...p, active: true })),
    1,
  );
  assert.equal((await inspect("select csf_tick() as count"))[0].count, 0);
  await assert.rejects(saveRoster(players, 2), /talent budget/i);
  await saveRoster(lowered, 2);
  await inspect("update csf_seasons set due_at=$2 where id=$1", [seasonId, due]);

  // Test explicit locking and then rewind only this isolated transaction to
  // exercise the scheduled path against exactly the same completed desk.
  await db.exec("begin");
  const confirmed = await lock(2, 3);
  assert.equal(confirmed.locked, true);
  assert.deepEqual(await lock(2, 3), confirmed);
  await db.exec("rollback");
  await inspect("update csf_seasons set due_at=now()-interval '1 minute' where id=$1", [seasonId]);
  assert.equal((await inspect("select csf_tick() as count"))[0].count, 1);
  assert.equal((await inspect("select csf_tick() as count"))[0].count, 0);
  const snapshot = (await inspect(snapshotSql, [game.id]))[0].snapshot;
  assert.equal(snapshot[ownSide].manualSetup, true);
  assert.deepEqual(snapshot[ownSide].plan, { ...defaultPlan(), openingScript: [] });
  assert.deepEqual(
    snapshot[ownSide].book.plays.map((p) => p.id),
    plays.map((p) => p.id),
  );
  assert.deepEqual(snapshot[ownSide].roster, lowered);
  assert.equal(snapshot[ownSide === "home" ? "away" : "home"].manualSetup, false);
  const owned = new Set(plays.map((play) => play.id));
  const observed = new Set();
  const lease = { fixtureId: game.id, input: snapshot, seed: snapshot.seed, state: null };
  for (let drive = 0; drive < 150 && lease.state?.phase !== "final"; drive++) {
    const packet = runDrive(lease);
    lease.state = packet.state;
    for (const snap of packet.events) {
      const call = snap.privateTrace[ownSide]?.callId;
      if (call) {
        assert.ok(owned.has(call), "Every recorded call must belong to the coach's book");
        observed.add(call);
      }
    }
  }
  assert.equal(lease.state.phase, "final");
  assert.ok(observed.has("coach-coverage") && (observed.has("coach-pass") || observed.has("coach-run")));
  console.log(
    "PASS franchise workshop: legacy and frozen teams, empty new desks, CPU setup, private partial saves, roster slots and budgets, authored calls, revisions, waivers, explicit locks and safe deadlines.",
  );
} finally {
  await db.close();
}
