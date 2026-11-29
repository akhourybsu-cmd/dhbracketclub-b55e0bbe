// Disposable PostgreSQL base shared by the arcade SQL and assembled browser tests.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

export function readMigration(file) {
  return readFile(new URL('../../supabase/migrations/' + file, import.meta.url), 'utf8');
}

export async function initializeArcadeDb(db) {
  await db.exec(`
    create role anon; create role authenticated; create role service_role; create schema auth;
    grant usage on schema public,auth to anon,authenticated,service_role;
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid',true),'')::uuid $$;
    create table auth.users(id uuid primary key);
    create table public.profiles(id uuid primary key references auth.users, display_name text, avatar_url text, email text);
    create table public.clubs(id uuid primary key,status text default 'active',owner_admin_id uuid);
    create table public.club_members(user_id uuid not null,club_id uuid not null,role text default 'member',unique(user_id,club_id));
    create table public.dh_private_accounts(user_id uuid, workspace_id uuid);
    create table public.platform_assets(id uuid primary key default gen_random_uuid(),slug text unique,name text,
      category text,short_description text,full_description text,icon_name text,placement_area text,sort_order int,is_active boolean default true,
      requires_configuration boolean, is_premium boolean, default_configuration_json jsonb, updated_at timestamptz);
    create table public.club_installed_assets(club_id uuid,asset_id uuid references public.platform_assets on delete cascade,
      enabled boolean default true,visible_to_members boolean default true);
    create function public.is_club_admin(uid uuid,cid uuid) returns boolean language sql stable as $$
      select exists(select 1 from club_members where user_id=uid and club_id=cid and role='admin') $$;
    create function public.set_updated_at() returns trigger language plpgsql as $$begin new.updated_at=now();return new;end$$;
  `);
  async function loadHelper(file, name) {
    const source = await readMigration(file);
    const start = source.indexOf('create or replace function public.' + name + '(');
    const end = source.indexOf('$$;', start);
    assert.ok(start >= 0 && end > start);
    await db.exec(source.slice(start, end + 3));
  }
  for (const helper of ['dh_public_member', 'dh_visible_member', 'dh_visible_club']) {
    await loadHelper('20261029060000_private_sessions.sql', helper);
  }
  await loadHelper('20261101010000_showdown_foundation.sql', 'showdown_member_valid');
  await db.exec(await readMigration('20261128180000_arcade_scores.sql'));
}

export async function arcadeRpc(db, role, userId, name, namedArgs) {
  assert.ok(['authenticated', 'service_role', 'anon'].includes(role));
  const entries = Object.entries(namedArgs);
  const identifier = /^[a-z_][a-z0-9_]*$/;
  assert.ok(identifier.test(name) && entries.every(([key]) => identifier.test(key)));
  const bindings = entries.map(([key], index) => key + ' => $' + (index + 1));
  const values = entries.map(([, value]) =>
    value && typeof value === 'object' ? JSON.stringify(value) : value,
  );
  return db.transaction(async (tx) => {
    await tx.exec('set local role ' + role);
    await tx.query("select set_config('test.uid', $1, true)", [userId ?? '']);
    const { rows } = await tx.query(
      'select public.' + name + '(' + bindings.join(',') + ') as result',
      values,
    );
    return rows[0].result;
  });
}
