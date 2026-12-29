// node --import tsx scripts/test-tiltworks-ranked.mjs
// Real Edge handler, migration, controls, PostgreSQL policies and settlement.
// The clock and authenticated transport use a disposable test club.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { arcadeRpc, initializeArcadeDb, readMigration } from "./fixtures/arcade-db.mjs";
import { handleArcadeRequest } from "../supabase/functions/arcade-run/handler.ts";
import { createGame, tickGame, skipBonus } from "../src/lib/tiltworks/game.ts";
import { CabinetTape, GAME_KEY, RULESET } from "../src/lib/tiltworks/replay.ts";

const db = new PGlite();
const [club,other,first,second,hidden] = Array.from({length:5}, () => randomUUID());
const scope = { clubId:club, gameKey:GAME_KEY, rulesetVersion:RULESET };
const params = { p_game_key:GAME_KEY,p_club_id:club,p_ruleset_version:RULESET };
const rpc = member => (name,args) => arcadeRpc(db,member ? "authenticated" : "service_role",member,name,args);
async function post(userId, body, status=200) {
  const req = new Request("https://fixture.invalid",{
    method:"POST",headers:{Authorization:"Bearer fixture"},body:JSON.stringify({...scope,...body}),
  });
  const response = await handleArcadeRequest(req, {
    authenticate: async () => ({userId,memberRpc:rpc(userId),trustedRpc:rpc(null)}),
  });
  const data=await response.json();
  assert.equal(response.status,status,JSON.stringify(data));
  return data;
}
function gameTape(power) {
  const tape = new CabinetTape(), game = createGame("standard");
  while(game.phase !== "results" && game.tick < 48000) {
    const c = { left:false,right:false,nudge:0,charge:0,launch:game.phase==="ready"?power:0 };
    tape.record(game.tick+1,c);
    tickGame(game,c);
    if (game.phase==="bonus") {
      tape.skip(game.tick);
      skipBonus(game);
    }
  }
  const result = tape.finish(game);
  assert.ok(result);
  return {inputEvents:result.events,clientSummary:result.summary};
}

try {
  await initializeArcadeDb(db);
  await db.exec(await readMigration("20261228100000_tiltworks_asset.sql"));
  const migration = await readMigration("20261229090000_tiltworks_club_scores.sql");
  // The full collector extension is exercised by test-dh-score-coverage-db.
  await db.exec(migration.split("insert into public.dh_feat_catalog")[0]+"commit;");
  for(const player of [first,second,hidden]) {
    await db.query("insert into auth.users values ($1)",[player]);
    await db.query("insert into profiles(id,display_name) values ($1,'Casey')",[player]);
  }
  await db.query("insert into clubs(id) values ($1),($2)",[club,other]);
  await db.query("insert into club_members(club_id,user_id) values ($1,$2),($1,$3),($1,$4)",[club,first,second,hidden]);
  await db.query("insert into dh_private_accounts values ($1,$2)",[hidden,randomUUID()]);
  const start = (id, status, override={}) => post(id, {action:"start",requestId:randomUUID(),clientBuild:"fixture",...override}, status);
  await start(first,403);
  await db.query("insert into club_installed_assets(club_id,asset_id) select $1,id from platform_assets where slug='dh-pinball'",[club]);
  await start(first,403,{clubId:other});
  await start(hidden,403);
  await start(first,400,{rulesetVersion:"old"});
  const board = (player,period="all_time")=>rpc(player)("arcade_leaderboard",{...params,p_period:period});
  const makeRun = async (user, power=1, age=true) => {
    const ticket = await start(user);
    if (age) await db.query("update arcade_run_sessions set started_at=now()-interval '4 minutes' where id=$1",[ticket.runId]);
    return {action:"submit",runId:ticket.runId,clientBuild:"fixture",replayEncodingVersion:1,...gameTape(power)};
  };
  const run=await makeRun(first);
  await post(second,run,403);
  await post(first,{...run,mode:"practice"},400);
  const firstResult=await post(first,run);
  assert.equal(firstResult.rank,1);
  assert.equal(firstResult.score,run.clientSummary.score);
  assert.equal((await post(first,run)).rank,1);
  assert.equal((await db.query("select count(*)::int n from arcade_scores")).rows[0].n,1);
  const cheat=await makeRun(second);
  cheat.clientSummary.score++;
  await post(second,cheat,422);
  await post(second,await makeRun(second,1,false),422);
  assert.equal((await board(first)).totalMembers,1);
  await post(second,await makeRun(second,.75));
  await post(first,await makeRun(first));
  for (const period of ["all_time","week","today"]) {
    const data=await board(first,period);
    assert.equal(data.totalMembers,2);
    assert.equal(data.entries.length,2);
    assert.equal(data.entries.filter(e=>e.isMe).length,1);
    assert.ok(data.entries[0].score>=data.entries[1].score);
  }
  await db.query("delete from club_members where user_id=$1",[second]);
  assert.equal((await board(first)).totalMembers,1);
  await db.exec("update club_installed_assets set visible_to_members=false");
  await start(first,403);
  await assert.rejects(board(first),{code:"42501"});
  console.log("PASS 240 Hz ranked play, receipt retries, tampering, clocks, private clubs, membership and three score periods");
} finally { await db.close(); }
