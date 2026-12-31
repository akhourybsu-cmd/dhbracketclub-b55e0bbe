// Run this against a disposable database. No club credentials or story text required.
import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const db = new PGlite();
const u = (n) => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const room = u(90);
const run = async (sql, ...args) => (await db.query(sql, args)).rows[0]?.result;
const get = (id) => run('select public.flamingo_access($1,$2) result', room, u(id));
const save = (who, rev, text) =>
  run('select public.flamingo_save($1,$2,$3,$4) result', room, who, rev, { text });
try {
  await db.exec(`
 create role anon; create role authenticated; create role service_role bypassrls;
 create schema auth;
 create function auth.uid() returns uuid language sql as $$select current_setting('test.actor',true)::uuid$$;
 create table public.profiles(id uuid primary key,display_name text);
 insert into public.profiles values('${u(3)}','West'),('${u(7)}','Elsewhere');
 create table public.club_members (user_id uuid,club_id uuid);
 create table public.narrative_campaigns(id uuid primary key,club_id uuid,gm_id uuid,created_by uuid,template_key text,status text);
 create table public.narrative_campaign_members(id uuid default gen_random_uuid(),user_id uuid,campaign_id uuid,role text,status text,invited_by uuid,joined_at timestamptz);
 create function public.narrative_is_club_admin(uuid,uuid) returns boolean language sql as $$select false$$;
 grant usage on schema auth, public to authenticated,anon,service_role;
 grant select on all tables in schema public to authenticated,service_role;
 grant update on public.narrative_campaigns to service_role;
 grant insert,update on public.narrative_campaign_members to authenticated;
 insert into public.narrative_campaigns values('${room}','${u(20)}','${u(1)}','${u(2)}','flamingo_protocol','active');
 `);
  for (const [id, role, state] of [
    [1, 'game_master', 'active'],
    [2, 'player', 'active'],
    [3, 'player', 'active'],
    [4, 'spectator', 'active'],
    [5, 'player', 'invited'],
    [6, 'player', 'removed'],
    [7, 'player', 'active'],
  ]) {
    await db.query('insert into club_members values($1,$2)', [u(id), u(id === 7 ? 21 : 20)]);
    await db.query(
      'insert into narrative_campaign_members(user_id,campaign_id,role,status,invited_by) values($1,$2,$3,$4,$5)',
      [u(id), room, role, state, u(1)],
    );
  }
  await db.exec(await readFile('supabase/migrations/20261231110000_flamingo_director.sql', 'utf8'));
  await db.exec('set role service_role');
  const gm = await get(1),
    player = await get(3);
  assert.equal(gm.role, 'gm');
  assert.equal((await get(2)).role, 'gm');
  assert.equal(player.role, 'player');
  assert.deepEqual(player.players, [u(3)]);
  assert.deepEqual(player.names, { [u(3)]: 'West' });
  assert.equal((await get(4)).role, 'reader');
  for (const id of [5, 6, 7, 8]) assert.equal(await get(id), null);
  await assert.rejects(save(player, 0, 'unauthorized'));
  assert.equal(await save(gm, 0, 'ready'), 1);
  assert.equal(await save(gm, 0, 'duplicate'), null);
  assert.equal(await save(player, 1, 'first'), 2);
  assert.equal(await save(player, 1, 'late'), null);
  await assert.rejects(save(await get(4), 2, 'spectator'));
  await db.exec(`reset role;set role authenticated;set test.actor='${u(5)}'`);
  await assert.rejects(db.query('select * from flamingo_rooms'));
  await assert.rejects(get(1));
  await assert.rejects(save(gm, 2, 'direct'));
  await assert.rejects(
    db.query("update narrative_campaign_members set role='game_master',status='active' where user_id=$1", [
      u(5),
    ]),
  );
  await db.query("update narrative_campaign_members set status='active',joined_at=now() where user_id=$1", [
    u(5),
  ]);
  await assert.rejects(
    db.query("update narrative_campaign_members set role='game_master' where user_id=$1", [u(5)]),
  );
  await assert.rejects(
    db.query(
      "insert into narrative_campaign_members(user_id,campaign_id,role,status) values($1,$2,'player','active')",
      [u(5), room],
    ),
  );
  await db.exec('reset role;set role service_role');
  assert.equal((await get(5)).role, 'player');
  await assert.rejects(save(player, 2, 'stale roster'));
  const fresh = await get(3);
  await db.exec("reset role;update narrative_campaigns set status='paused';set role service_role");
  assert.equal((await get(3)).active, false);
  await assert.rejects(save(fresh, 2, 'paused'));
  await assert.rejects(save(await get(3), 2, 'paused'));
  await db.exec('reset role;set role anon');
  await assert.rejects(db.query('select * from flamingo_rooms'));
  await assert.rejects(get(1));
  await db.exec('reset role');
  assert.equal(await run("select story->>'text' result from flamingo_rooms"), 'first');
  assert.equal(
    await run("select count(*)::integer result from pg_policies where tablename='flamingo_rooms'"),
    0,
  );
  console.log(
    'PASS Flamingo private storage, GM and creator, roster, invitations, cross-club exclusion, read-only campaigns and stale writes',
  );
} finally {
  await db.close();
}
