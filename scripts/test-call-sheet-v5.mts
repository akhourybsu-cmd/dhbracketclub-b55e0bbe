// Disposable PostgreSQL. Prove each independent migration guard before playing
// a fresh schedule on the same schema and worker used by newly enrolled clubs.
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { verifyFourTeamSeason } from "./lib/call-sheet-postseason.mts";
import { createLeagueTestDb } from "./lib/call-sheet-test-db.mjs";
import type { Rpc } from "../supabase/functions/call-sheet-worker/worker.ts";

const env = await createLeagueTestDb();
const { db, action, asUser, users } = env;
const rpc: Rpc = async <T,>(name: string, args: Record<string, unknown>) => {
  assert.match(name, /^csf_[a-z_]+$/);
  const entries = Object.entries(args);
  const params = entries.map(([key], i) => key + " => $" + (i + 1)).join(",");
  return (await db.query<{ result: T }>("select " + name + "(" + params + ") result", entries.map(([, v]) => v))).rows[0].result;
};
const migrations = new URL("../supabase/migrations/", import.meta.url);
const activate = "20261216040000_csf_fixture_rules_v5.sql";
try {
  // Crest uploads have their own storage integration suite.
  await db.exec(`create schema cron;
    create function cron.schedule(text,text,text) returns bigint language sql as $$select 1::bigint$$;
    create table notification_preferences(user_id uuid primary key);
    create table notifications(id uuid default gen_random_uuid(),user_id uuid,club_id uuid,type text,title text,body text,url text);`);
  for (const file of (await readdir(migrations)).sort()) {
    if (!file.includes("_csf_") || /_csf_(league|crests)\.sql$/.test(file) || file >= activate) continue;
    await db.exec(await readFile(new URL(file, migrations), "utf8"));
  }
  const { seasonId } = await action("createSeason", { name: "Upgrade Cup" });
  const teams = [];
  for (const [i, name] of ["Greys", "Reds"].entries()) {
    await asUser(users[i]);
    const { teamId } = await action("join", {
      seasonId, name, city: "Port", abbr: name.slice(0, 3).toUpperCase(), color: "#285f49",
      awayColor: "#efefef", crest: "shield", stadium: "Upgrade Stadium",
    });
    teams.push(teamId);
  }
  await db.query("update csf_seasons set status='active',week=2 where id=$1", [seasonId]);
  // Each condition appears alone, even where the normal scheduler sets several together.
  await db.query(
    `insert into csf_fixtures(season_id,week,stage,home_id,away_id,status)
     select $1,week,'regular',$2,$3,case week when 7 then 'queued' when 8 then 'final' else 'scheduled' end
     from generate_series(1,9) week`, [seasonId, ...teams],
  );
  await db.exec(`insert into csf_plans(fixture_id,team_id,locked,frozen)
       select id,away_id,week=3,case when week=4 then '{"name":"Frozen"}'::jsonb end
       from csf_fixtures where week between 2 and 4;
     insert into csf_jobs(fixture_id,seed,snapshot)
       select id,'old-seed','{"rulesVersion":4}' from csf_fixtures where week=5;
     insert into csf_film_chunks
       select id,0,1,1,'[{"seq":1}]','[]','[]' from csf_fixtures where week=6;`);
  await db.exec(await readFile(new URL(activate, migrations), "utf8"));
  // The managed journal checks the same defaults and snapshot versions as
  // the canonical deployment. Exercise the actual verification block here.
  const verify = await readFile(new URL("../drizzle/migrations/0015_csf_verify_rules_v5.sql", import.meta.url), "utf8");
  await db.exec(verify);
  const rows = await db.query<{ rules_version: number }>("select rules_version from csf_fixtures order by week");
  assert.deepEqual(rows.rows.map((row) => row.rules_version), [4, 5, 4, 4, 4, 4, 4, 4, 5]);
  await db.query("update csf_seasons set status='archived',archived_at=now() where id=$1", [seasonId]);
  await verifyFourTeamSeason(env, rpc, 5);
  const versions = await db.query<{ version: number; published: number }>(
    `select f.rules_version version, (j.snapshot->>'rulesVersion')::int published from csf_fixtures f
     join csf_jobs j on j.fixture_id=f.id where f.season_id<>$1`, [seasonId],
  );
  await db.exec(verify);
  assert.equal(versions.rows.length, 13);
  assert.ok(versions.rows.every(({ version, published }) => version === 5 && published === 5));
} finally {
  await db.close();
}
