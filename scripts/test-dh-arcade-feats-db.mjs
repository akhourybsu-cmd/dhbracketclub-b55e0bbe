// Run with node scripts/test-dh-arcade-feats-db.mjs. No project credentials.
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { initializeArcadeDb, arcadeRpc, readMigration } from './fixtures/arcade-db.mjs';

const db = new PGlite();
const catalog = JSON.parse(await readFile(new URL('../src/lib/feats/arcadeCatalog.json', import.meta.url), 'utf8'));
const [owner, other, hidden, club, second, privateClub, sandbox] = Array.from({ length: 7 }, () => randomUUID());
const scalar = async (sql, values = []) => (await db.query(sql, values)).rows[0].v;
const metrics = (user = owner) => scalar('select dh_feat_arcade_metrics($1) v', [user]);
const days = (user = owner) => scalar('select array_agg(d::text order by d) v from dh_feat_arcade_days($1) d', [user]);
const dirty = () => scalar('select exists(select from dh_feat_accounts where user_id=$1 and dirty) v', [owner]);
const markClean = () => db.query('update dh_feat_accounts set dirty=false where user_id=$1', [owner]);
const blank = Object.fromEntries(catalog.map(({ key }) => [key, 0]));
const playVault = (moves) => arcadeRpc(db, 'authenticated', owner, 'lockbox_adventure_v1', {
  p_club: club, p_member: owner, p_level: 1, p_moves: [moves],
});

// Insert verifier fixtures for pinned days and identity boundaries. Ordinary
// clients cannot write these tables. Use the actual verifier RPC below too.
async function fixture(game, {
  group = club, user = owner, scoreUser = user, start = '2026-01-02T04:45Z', at = '2026-01-02T05:10Z',
  status = 'verified', score = 0, wave = 1, kills = 0, aces = 0, ticks = 60, clear = false,
}) {
  const golf = game === 'chain-rattle';
  const run = await scalar(`insert into arcade_run_sessions
      (user_id,club_id,game_key,ruleset_version,request_id,seed,started_at,expires_at)
      values ($1,$2,$3,$3||'-1.0.0',gen_random_uuid(),'1',$4,$4::timestamptz+interval '2 hours') returning id v`,
  [user, group, game, start]);
  await db.query(`insert into arcade_scores(run_id,club_id,user_id,game_key,ruleset_version,
    challenge_id,score,wave,kills,aces,simulation_ticks,achieved_at,summary)
    select id,club_id,$2,game_key,ruleset_version,challenge_id,$3,$4,$5,$6,$7,$8,$9
    from arcade_run_sessions where id=$1`,
  [run, scoreUser, score, golf ? null : wave, golf ? null : kills, golf ? aces : null,
    golf ? null : ticks, at, JSON.stringify({ clear })]);
  await db.query("update arcade_run_sessions set status=$2,verified_at=case when $2='verified' then now() end where id=$1",
    [run, status]);
}

try {
  await initializeArcadeDb(db);
  await db.exec(`
    alter table clubs add column settings jsonb;
    insert into auth.users values ('${owner}'),('${other}'),('${hidden}');
    insert into clubs(id,settings) values ('${club}',null),('${second}','{}'),('${privateClub}','{}'),
       ('${sandbox}','{"private_session":true}');
    insert into dh_private_accounts values ('${hidden}','${privateClub}');
    insert into club_members(user_id,club_id) values ('${owner}','${club}');
    insert into profiles(id,display_name) values ('${owner}','Test pilot');
    insert into club_installed_assets(club_id,asset_id) select '${club}',id from platform_assets;
    create function lockbox_enabled_v1(uuid) returns boolean language sql as $$select $1='${club}'::uuid$$;
    create table public.dh_feat_accounts(user_id uuid primary key references profiles,dirty boolean not null default true);
  `);
  for (const file of [
    '20261130120000_chain_rattle_asset.sql',
    '20261130121000_arcade_daily_courses.sql',
    '20261201100000_bellwake_cartridge.sql',
    '20261227110000_lockbox_adventure.sql',
    '20261228085000_dh_feat_member_flag.sql',
    '20261228091000_dh_feat_arcade_sources.sql',
  ]) await db.exec(await readMigration(file));

  assert.deepEqual(await metrics(), blank);
  assert.equal(await scalar(`select count(*)::int v from pg_proc p cross join (values ('anon'),('authenticated')) r(role)
    where p.proname like 'dh_feat_arcade_%' and has_function_privilege(r.role,p.oid,'execute')`), 0);
  for (const group of [privateClub, sandbox]) {
    await fixture('riftwatch', { group, score: 99000, kills: 2000, wave: 99 });
    await db.query('insert into lockbox_adventure_books(club_id,member_id,best,daily_count) values ($1,$2,array[3,3,3],99)', [group, owner]);
  }
  await fixture('chain-rattle', { user: hidden, score: 50, aces: 20 });
  await fixture('riftwatch', { status: 'rejected', score: 4000, kills: 100 });
  assert.equal(await scalar('select count(*)::int v from dh_feat_accounts'), 0);
  await fixture('bellwake', { user: other, scoreUser: owner, clear: true, wave: 20 });
  assert.deepEqual(await metrics(), blank);
  assert.deepEqual(await metrics(other), blank);
  assert.deepEqual(await metrics(hidden), blank);
  assert.equal(await days(), null);
  assert.equal(await days(hidden), null);

  const ticket = {
    p_club_id: club, p_game_key: 'riftwatch', p_ruleset_version: 'riftwatch-1.0.0',
  };
  const flight = await arcadeRpc(db, 'authenticated', owner, 'arcade_start_run', {
    ...ticket, p_client_build: 'feats-test', p_request_id: randomUUID(),
  });
  const work = { p_user_id: owner, p_club_id: club, p_run_id: flight.runId, p_replay_hash: 'a'.repeat(64) };
  await arcadeRpc(db, 'service_role', null, 'arcade_claim_run', { ...ticket, ...work, p_encoding_version: 1 });
  const finish = () => arcadeRpc(db, 'service_role', null, 'arcade_finish_run', {
    ...work, p_summary: { score: 3000, wave: 4, kills: 16, simulationTicks: 55 }, p_rejection_code: null,
  });
  assert.equal(await dirty(), false);
  await finish();
  assert.equal(await dirty(), true);
  await markClean();
  await finish();
  assert.equal(await dirty(), false);
  await db.query("update arcade_scores set achieved_at='2026-01-01T01:00Z' where run_id=$1", [flight.runId]);
  await fixture('riftwatch', { score: 2500, kills: 13, wave: 5 });
  await fixture('bellwake', { clear: true, ticks: 36000, wave: 16 });
  await fixture('bellwake', { clear: true, ticks: 36000, wave: 12 });
  await fixture('bellwake', { ticks: 1799, wave: 3 });
  await fixture('bellwake', { ticks: 1801, wave: 5 });
  await fixture('chain-rattle', { score: 7, aces: 2 });
  await fixture('chain-rattle', { score: 4, aces: 1 });
  await fixture('chain-rattle', { score: 1, start: '2026-01-02T05:01Z' });
  await fixture('chain-rattle', { start: '2026-01-03T22:00Z', at: '2026-01-03T22:01Z' });
  const progress = {
    ...blank, riftwatch_wave: 5, riftwatch_score: 3000, riftwatch_kills: 29, bellwake_minutes: 21,
    bellwake_level: 16, bellwake_dawns: 1, chain_rattle_days: 2, chain_rattle_baskets: 12, chain_rattle_aces: 3,
  };
  assert.deepEqual(await metrics(), progress);
  assert.deepEqual(await days(), ['2026-01-01', '2026-01-02']);

  const first = [0, 1, 1, 2, 2];
  await markClean();
  await assert.rejects(playVault([0]), /Unfinished/);
  assert.equal(await dirty(), false);
  await playVault([...Array(6).fill(0), ...first]);
  assert.deepEqual(await metrics(), { ...progress, vaultbound_levels: 1 });
  assert.equal(await dirty(), true);
  await markClean();
  await playVault(first);
  assert.equal(await dirty(), true);
  await markClean();
  await playVault(first);
  assert.equal(await dirty(), false);
  assert.deepEqual(await metrics(), { ...progress, vaultbound_levels: 1, vaultbound_three_star: 1 });
  await db.query('update lockbox_adventure_books set daily_count=5 where member_id=$1 and club_id=$2', [owner, club]);
  await db.query('insert into lockbox_adventure_books(club_id,member_id,best,daily_count) values ($1,$2,array[1,3],4)', [second, owner]);
  await db.exec('delete from club_installed_assets; delete from club_members');
  assert.deepEqual(await metrics(), { ...progress, vaultbound_levels: 2, vaultbound_three_star: 2, vaultbound_daily: 5 });
  assert.deepEqual(await days(), ['2026-01-01', '2026-01-02']);
  console.log('PASS verified Pocket and Vaultbound metrics, clocks, replay, cross-club limits, privacy and dirty triggers');
} finally {
  await db.close();
}
