// In-memory PostgreSQL only. Apply the same Landfall migrations as the DH app,
// then verify the release lock before enabling this isolated fixture.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const db = new PGlite();
const [club, a, b, c, other] = Array.from({ length: 5 }, () => crypto.randomUUID());
const sql = async (query, params = []) => (await db.query(query, params)).rows[0];
const q = (text, ...args) => sql(text, args);

await db.exec(`
create role anon; create role authenticated; create role service_role bypassrls;
create schema auth;
create publication supabase_realtime;
create function auth.uid() returns uuid language sql stable as $$ select current_setting('test.member')::uuid $$;
create table clubs(id uuid primary key,status text);
create table platform_assets(id uuid primary key default gen_random_uuid(),slug text unique,name text,category text,placement_area text,short_description text,full_description text,icon_name text,is_active boolean,is_premium boolean,requires_configuration boolean,default_configuration_json jsonb,sort_order int);
create table club_members(user_id uuid unique,club_id uuid);
create table club_installed_assets(club_id uuid,asset_id uuid,enabled boolean,visible_to_members boolean,unique(club_id,asset_id));
create table dh_private_accounts(user_id uuid,workspace_id uuid);
create function public.current_user_club_id() returns uuid language sql stable as $$ select club_id from public.club_members where user_id=auth.uid() limit 1 $$;
create function public.dh_visible_member(uuid) returns boolean language sql stable as $$ select $1=auth.uid() or not exists(select 1 from dh_private_accounts where user_id=$1) $$;
create function public.dh_visible_club(uuid) returns boolean language sql stable as $$ select not exists(select 1 from dh_private_accounts where workspace_id=$1) or exists(select 1 from dh_private_accounts where workspace_id=$1 and user_id=auth.uid()) $$;
grant select,update on clubs,club_members,platform_assets,club_installed_assets to service_role;
grant select on dh_private_accounts to service_role;
insert into clubs values('${club}','active'),('${other}','active');
insert into club_members values('${a}','${club}'),('${b}','${club}'),('${c}','${other}');
insert into platform_assets(slug,category,placement_area,sort_order,is_active) values('vacancy','games','games',95,true);`);

for (const file of [
  '20261213183000_landfall.sql',
  '20261213183100_landfall_access.sql',
  '20261213183200_landfall_live.sql',
]) {
  const path = new URL('../../supabase/migrations/' + file, import.meta.url);
  await db.exec(readFileSync(path, 'utf8'));
}

async function asMember(id, query, params = []) {
  return db.transaction(async (tx) => {
    await tx.query("select set_config('test.member',$1,true)", [id]);
    await tx.exec('set local role authenticated');
    return (await tx.query(query, params)).rows[0];
  });
}

async function allowed(club, id) {
  return (await asMember(id, 'select landfall_access_v1($1) as ok', [club])).ok;
}

async function sync({ p_club, p_member, p_request, p_order, p_expected, p_next }) {
  // Always exercise the Edge Function's actual SQL role, even after auth checks.
  return db.transaction(async (tx) => {
    await tx.exec('set local role service_role');
    const result = await tx.query('select landfall_sync_v1($1,$2,$3,$4::jsonb,$5,$6::jsonb) as v', [
      p_club,
      p_member,
      p_request,
      p_order && JSON.stringify(p_order),
      p_expected ?? null,
      p_next && JSON.stringify(p_next),
    ]);
    return result.rows[0].v;
  });
}

assert.equal((await q("select is_active from platform_assets where slug='landfall'")).is_active, false);
assert.equal((await q('select count(*)::int as n from club_installed_assets')).n, 0);
assert.equal((await q("select is_active from platform_assets where slug='vacancy'")).is_active, true);
const roles = await q(`select
  has_table_privilege('authenticated','landfall_worlds','update') as write,
  has_table_privilege('anon','landfall_worlds','select') as read,
  has_table_privilege('authenticated','landfall_worlds','select') as view,
  has_table_privilege('authenticated','landfall_receipts','select') as receipts,
  has_table_privilege('authenticated','landfall_receipts','insert') as forge,
  has_function_privilege('anon','landfall_access_v1(uuid)','execute') as probe,
  has_function_privilege('authenticated','landfall_sync_v1(uuid,uuid,uuid,jsonb,bigint,jsonb)','execute') as commit`);
assert.deepEqual(roles, {
  write: false,
  read: false,
  view: false,
  receipts: false,
  forge: false,
  probe: false,
  commit: false,
});
assert.deepEqual(
  (await db.query("select tablename from pg_publication_tables where pubname='supabase_realtime'")).rows,
  [{ tablename: 'landfall_signals' }],
);

// Even an accidental club installation cannot open the game during the hold.
await db.exec(
  `insert into club_installed_assets select '${club}',id,true,true from platform_assets where slug='landfall';`,
);
assert.equal(await allowed(club, a), false);
const request = { p_club: club, p_member: a, p_request: null, p_order: null };
assert.deepEqual(await sync(request), { denied: true });
assert.deepEqual(await sync({ ...request, p_expected: 0, p_next: {} }), { denied: true });
assert.equal((await q('select count(*)::int as n from landfall_worlds')).n, 0);
await db.exec("update platform_assets set is_active=true where slug='landfall'");
assert.equal(await allowed(club, a), true);
assert.equal(await allowed(other, c), false);

const time = 1234567;
export { db, club, a, b, c, other, sql, q, sync, allowed, asMember, time };
