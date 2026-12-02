import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createLeagueTestDb } from "./lib/call-sheet-test-db.mjs";
import {
  defaultPlan,
  generateRoster,
  playerBio,
  positionMinimums,
  starterBook,
  type Player,
} from "../supabase/functions/_shared/call-sheet/book.ts";
import { drainQueue, type Rpc } from "../supabase/functions/call-sheet-worker/worker.ts";

const { db, club, users, action, asUser, state } = await createLeagueTestDb();
const coaches = users.slice(0, 2);
let seasonId: string;
const migrate = async (suffix: string) =>
  db.exec(
    await readFile(new URL("../supabase/migrations/20261203" + suffix + ".sql", import.meta.url), "utf8"),
  );
async function member<T>(user: string, run: () => Promise<T>): Promise<T> {
  await asUser(user);
  await db.exec("set role authenticated");
  try {
    return await run();
  } finally {
    await db.exec("reset role");
  }
}
const desk = (coach: string) => member(coach, () => state(seasonId));
const call = (coach: string, name: string, data: Record<string, unknown>) =>
  member(coach, () => action(name, data));
async function save(coach: string, players: Player[]) {
  const { roster } = await desk(coach);
  return call(coach, "saveRoster", { seasonId, revision: roster.revision, data: players });
}
async function lock(coach: string) {
  const s = await desk(coach);
  return call(coach, "lock", {
    fixtureId: s.plan.fixtureId,
    revision: s.plan.revision,
    rosterRevision: s.roster.revision,
    bookRevision: s.book.revision,
    data: defaultPlan(),
  });
}
async function claim(coach: string, candidateId: string, slotId: string) {
  return member(coach, () =>
    db.query("select csf_personnel_action($1,$2,'claim',$3)", [club, seasonId, { candidateId, slotId }]),
  );
}
const rpc: Rpc = async <T,>(name: string, args: Record<string, unknown>) => {
  assert.match(name, /^csf_[a-z_]+$/);
  const entries = Object.entries(args);
  const bindings = entries.map(([key], i) => key + "=>$" + (i + 1));
  return (
    await db.query<{ result: T }>(
      "select " + name + "(" + bindings.join(",") + ") result",
      entries.map(([, value]) => value),
    )
  ).rows[0].result;
};
async function play() {
  await lock(coaches[0]);
  await lock(coaches[1]);
  for (let i = 0; i < 20; i++) {
    const run = await drainQueue(rpc, { chunks: 12 });
    assert.equal(run.failed, 0);
    if (run.completed) return;
    assert.ok(run.written);
  }
  assert.fail("Worker did not finish the game");
}
function update(players: Player[], id: string, changes: Partial<Player>) {
  return players.map((p) => (p.id === id ? { ...p, ...changes } : p));
}

try {
  await db.exec(`create schema cron;
    create function cron.schedule(text,text,text) returns bigint language sql as $$select 1::bigint$$;
    create table notification_preferences(user_id uuid primary key);
    create table notifications(id uuid default gen_random_uuid(),user_id uuid,club_id uuid,type text,title text,body text,url text);`);
  for (const suffix of [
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
    "105000_csf_competitive_readiness",
    "105500_csf_scout_rules",
    "105700_csf_report_links",
    "110000_csf_fixture_rules_v3",
  ])
    await migrate(suffix);
  ({ seasonId } = await call(coaches[0], "createSeason", { name: "Player careers", deadlineHours: 24 }));
  const teams: string[] = [];
  for (const [i, coach] of coaches.entries()) {
    const { teamId } = await call(coach, "join", {
      seasonId,
      name: ["Foxes", "Pilots"][i],
      city: "Harbor",
      abbr: ["FOX", "PIL"][i],
      color: "#345241",
      awayColor: "#eeeedd",
      crest: "shield",
      stadium: "Bay Field",
    });
    teams.push(teamId);
    const players = generateRoster(teamId).map((p, n) => ({ ...p, name: "Harbor Player " + n }));
    // Two names previously permitted by the old desk, including one active veteran.
    players[0].name = players[2].name = "Legacy Name";
    players[1].name = "\t"; // Prior validation trimmed only ASCII spaces.
    await call(coach, "saveDesk", {
      seasonId,
      rosterRevision: 0,
      bookRevision: 0,
      roster: players,
      book: starterBook(),
    });
  }
  await call(coaches[0], "start", { seasonId });
  await play();
  const before = await desk(coaches[0]);
  await migrate("111000_csf_roster_profiles");
  const s = await desk(coaches[0]);
  assert.deepEqual(before.roster.data, s.roster.data, "Migration must preserve authored players");
  const players: Player[] = s.roster.data;
  const played = players[0];
  const reserve = players[2];
  assert.equal(s.roster.profileLocks[played.id], "played");
  assert.equal(s.roster.profileLocks[reserve.id], undefined);
  const stranger = await desk(users[2]);
  assert.equal(stranger.roster, null);
  assert.ok(!JSON.stringify(stranger.teams).includes("profileLocks"));
  await assert.rejects(
    member(users[2], () => db.query("select * from csf_player_appearances")),
    /permission denied/,
  );
  await assert.rejects(
    member(coaches[0], () => db.query("select csf_roster_profile_locks($1)", [teams[1]])),
    /permission denied/,
  );
  const otherClub = "00000000-0000-4000-8000-000000000002";
  await assert.rejects(
    member(coaches[0], () => state(seasonId, otherClub)),
    /unavailable/i,
  );
  // The legacy reset reuses slot IDs but gives the new occupants new careers.
  // A later generation cannot inherit the long-departed occupant's snap.
  await db.exec("begin");
  try {
    await db.query(
      "update csf_franchises set roster_reset_at=roster_reset_at+interval '1 second' where id=$1",
      [teams[0]],
    );
    assert.deepEqual((await desk(coaches[0])).roster.profileLocks, {});
  } finally {
    await db.exec("rollback");
  }
  for (const changes of [
    { name: "Renamed Veteran" },
    { number: 99 },
    { archetype: "Renamed archetype" },
    { bio: { ...playerBio(played), heightIn: 84 } },
    { ratings: { ...played.ratings, power: 45 } },
    { position: "RB" as const },
    { athleteId: "invented" },
  ]) {
    await assert.rejects(save(coaches[0], update(players, played.id, changes)));
  }
  assert.equal((await desk(coaches[0])).roster.revision, s.roster.revision);
  await save(coaches[0], update(players, played.id, { role: "Holder" }));
  await assert.rejects(
    save(coaches[0], update(players, players[24].id, { name: "  lEgAcY\t nAmE  " })),
    /already on this roster/,
  );
  await assert.rejects(save(coaches[0], update(players, players[24].id, { name: "\t\u00a0" })), /name/);
  await save(coaches[0], update(players, reserve.id, { name: "New Reserve" }));

  // For all eleven rooms, preserve exactly 48 dressed and drop just this
  // position below its minimum. No surplus in other rooms can cover the gap.
  for (const [position, minimum] of Object.entries(positionMinimums)) {
    const lineup = players.map((p) => ({ ...p }));
    const room = lineup.filter((p) => p.position === position && p.active);
    const deactivate = room.slice(minimum - 1);
    const replacements = lineup
      .filter((p) => p.position !== position && !p.active)
      .slice(0, deactivate.length);
    assert.equal(replacements.length, deactivate.length);
    deactivate.forEach((p) => (p.active = false));
    replacements.forEach((p) => (p.active = true));
    const { rows } = await db.query<{ ok: boolean }>("select csf_valid_roster($1,$2,$3,true) ok", [
      JSON.stringify(lineup),
      teams[0],
      JSON.stringify(players),
    ]);
    assert.equal(rows[0].ok, false, position);
    if (position === "LS") {
      const current = (await desk(coaches[0])).roster.data as Player[];
      await save(
        coaches[0],
        lineup.map((p, i) => ({ ...current[i], active: p.active })),
      );
      await assert.rejects(lock(coaches[0]), /kickoff|dress/i);
      await save(coaches[0], current);
    }
  }
  // Bring in a reserve for the next week. Frozen game-day players are held
  // until kickoff or an explicit reopen; changing the desk cannot rewrite film.
  const current: Player[] = (await desk(coaches[0])).roster.data;
  const dressed = current.map((p) =>
    p.id === reserve.id
      ? { ...p, active: true, depth: 1, role: "Quarterback" }
      : p.id === played.id
        ? { ...p, active: false, depth: 3, role: "Holder" }
        : p,
  );
  await save(coaches[0], dressed);
  await lock(coaches[0]);
  const held = await desk(coaches[0]);
  assert.equal(held.roster.profileLocks[reserve.id], "frozen");
  await assert.rejects(
    save(coaches[0], update(dressed, reserve.id, { name: "Changed while locked" })),
    /locked game-day/,
  );
  await call(coaches[0], "reopen", { fixtureId: held.plan.fixtureId });
  assert.equal((await desk(coaches[0])).roster.profileLocks[reserve.id], undefined);
  await save(coaches[0], update(dressed, reserve.id, { name: "Reserve Starter" }));
  await play();
  assert.equal((await desk(coaches[0])).roster.profileLocks[reserve.id], "played");

  const [agent] = (
    await db.query<{ id: string; name: string }>(
      "select id,name from csf_free_agents where season_id=$1 and position='QB'",
      [seasonId],
    )
  ).rows;
  // Controlled candidate name also guards against any random seed coincidentally
  // selecting one of the editable test names.
  agent.name = "Toby Warehouse";
  await db.query("update csf_free_agents set name=$2 where id=$1", [agent.id, agent.name]);
  const frozenTeams = new Map(teams.map((t, i) => [t, coaches[i]]));
  const bidderOrder = (
    await db.query<{ team_id: string }>("select team_id from csf_rankings($1,2) order by rank desc", [
      seasonId,
    ])
  ).rows;
  const staleCoach = frozenTeams.get(bidderOrder[0].team_id)!;
  const eligibleCoach = frozenTeams.get(bidderOrder[1].team_id)!;
  const stale: Player[] = (await desk(staleCoach)).roster.data;
  const eligible: Player[] = (await desk(eligibleCoach)).roster.data;
  const released = eligible[0];
  const spare = stale[24]; // an unsigned, inactive OL
  await save(staleCoach, update(stale, spare.id, { name: agent.name }));
  await assert.rejects(claim(staleCoach, agent.id, stale[0].id), /already on the roster/);
  await save(staleCoach, stale);
  await claim(staleCoach, agent.id, stale[0].id);
  await claim(eligibleCoach, agent.id, released.id);
  await save(staleCoach, update(stale, spare.id, { name: agent.name }));
  await play();
  const awards = (
    await db.query<{ team_id: string; status: string }>(
      "select team_id,status from csf_claims where candidate_id=$1",
      [agent.id],
    )
  ).rows;
  // Standings are recomputed at settlement. If the eligible bid wins outright,
  // the other bid is outbid; if the stale bid has priority it is ineligible.
  assert.equal(awards.find((r) => r.team_id === bidderOrder[1].team_id)?.status, "signed");
  assert.ok(
    ["outbid", "ineligible"].includes(awards.find((r) => r.team_id === bidderOrder[0].team_id)!.status),
  );
  const replacement = await desk(eligibleCoach);
  assert.equal(replacement.roster.data.find((p: Player) => p.id === released.id).athleteId, agent.id);
  assert.equal(
    replacement.roster.profileLocks[released.id],
    undefined,
    "Replacement inherits no career lock from the departed player",
  );

  // With no rival bid on another candidate, reaching cutoff with a stale name
  // must still produce a terminal claim and leave the season signing available.
  const [another] = (
    await db.query<{ id: string; name: string }>(
      "select id,name from csf_free_agents where season_id=$1 and position='WR'",
      [seasonId],
    )
  ).rows;
  const remaining = (await desk(staleCoach)).roster.data as Player[];
  const target = remaining.find((p) => p.position === "WR")!;
  await claim(staleCoach, another.id, target.id);
  await save(staleCoach, update(remaining, spare.id, { name: another.name }));
  await play();
  assert.deepEqual(
    (
      await db.query(
        "select q.status,a.claimed_by from csf_claims q join csf_free_agents a on a.id=q.candidate_id where a.id=$1",
        [another.id],
      )
    ).rows,
    [{ status: "ineligible", claimed_by: null }],
  );

  // Active-season cut protection is inherited by every slot. In the next
  // enrollment ordinary cuts are permitted, but a played athlete cannot be
  // removed and reintroduced under another name or with a new rating budget.
  for (let i = 0; i < 8 && (await desk(coaches[0])).season.status !== "archived"; i++) await play();
  assert.equal((await desk(coaches[0])).season.status, "archived");
  ({ seasonId } = await call(coaches[0], "createSeason", { name: "Returning players", deadlineHours: 24 }));
  await call(coaches[0], "join", { seasonId });
  const next = await desk(coaches[0]);
  const veteran: Player = next.roster.data.find((p: Player) => next.roster.profileLocks[p.id] === "played");
  await assert.rejects(
    save(
      coaches[0],
      next.roster.data.filter((p: Player) => p.id !== veteran.id),
    ),
  );
  await assert.rejects(
    save(coaches[0], update(next.roster.data, veteran.id, { ratings: { ...veteran.ratings, power: 45 } })),
    /official game record/,
  );
  assert.equal((await desk(coaches[0])).roster.revision, next.roster.revision);
  console.log(
    "PASS played profiles, legacy credits and names, frozen/reopened sheets, true roster coverage, waivers, cross-season protection and private state.",
  );
} finally {
  await db.close();
}
