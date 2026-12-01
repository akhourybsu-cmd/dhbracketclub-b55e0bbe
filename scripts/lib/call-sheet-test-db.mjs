import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";

export async function createLeagueTestDb() {
  const db = new PGlite();
  const club = "00000000-0000-4000-8000-000000000001";
  const users = Array.from(
    { length: 40 },
    (_, i) => "11111111-0000-4000-8000-" + String(i + 1).padStart(12, "0"),
  );
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema auth;create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
    create table public.profiles(id uuid primary key,display_name text);
    create table public.clubs(id uuid primary key,status text);
    create table public.club_members(club_id uuid,user_id uuid,role text);
    create table public.platform_assets(id uuid primary key default gen_random_uuid(),name text,slug text unique,category text,short_description text,
     full_description text,icon_name text,placement_area text,requires_configuration boolean,is_premium boolean,default_configuration_json jsonb,
     sort_order int,is_active bool default true,updated_at timestamptz);
    create table public.club_installed_assets(club_id uuid,asset_id uuid,enabled bool,visible_to_members bool);
    create function public.is_club_manager(u uuid,c uuid) returns boolean language sql stable as $$select exists(select 1 from club_members where user_id=u and club_id=c and role in('owner','admin'))$$;
    create function public.current_user_club_id() returns uuid language sql stable as $$select nullif(current_setting('test.club',true),'')::uuid$$;
    create function public.dh_visible_club(uuid) returns boolean language sql stable as $$select true$$;
    create function public.dh_visible_member(uuid) returns boolean language sql stable as $$select true$$;
    create function public.dh_public_member(uuid) returns boolean language sql stable as $$select true$$;
  `);
  await db.exec(
    await readFile(
      new URL(
        "../../supabase/migrations/20261203090000_csf_league.sql",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  await db.query("insert into clubs values($1,'active')", [club]);
  await db.query(
    "insert into club_installed_assets select $1,id,true,true from platform_assets",
    [club],
  );
  for (const [i, u] of users.entries()) {
    await db.query("insert into profiles values($1,$2)", [u, "Coach " + i]);
    await db.query("insert into club_members values($1,$2,$3)", [
      club,
      u,
      i === 0 ? "owner" : "member",
    ]);
  }
  const asUser = async (u = users[0], c = club) => {
    await db.query(
      "select set_config('test.uid',$1,false),set_config('test.club',$2,false)",
      [u, c],
    );
  };
  const action = async (name, data, c = club) =>
    (
      await db.query("select public.csf_action($1,$2,$3) result", [
        c,
        name,
        JSON.stringify(data),
      ])
    ).rows[0].result;
  const state = async (s = null, c = club) =>
    (await db.query("select public.csf_state($1,$2) result", [c, s])).rows[0]
      .result;
  await asUser();
  return { db, club, users, asUser, action, state };
}
