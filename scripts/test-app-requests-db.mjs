// Run the shipping request RPCs against a disposable PostgreSQL database.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

const migration = await readFile(new URL("../supabase/migrations/20261214030000_app_change_requests.sql", import.meta.url), "utf8");
const db = new PGlite();
const uuid = n => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const [alice, bob, manager, visitor, platformAdmin, owner, removed] = [1,2,3,4,5,6,7].map(uuid);
const [home, away] = [10,11].map(uuid);
const [idea, issue, foreign] = [30,31,32].map(uuid);

async function login(user, role = "authenticated") {
  await db.exec("reset role");
  await db.query("select set_config('fixture.uid',$1,false)", [user ?? ""]);
  await db.exec(role === "anon" ? "set role anon" : "set role authenticated");
}
async function rpc(query, args) {
  return (await db.query(`select public.${query} as result`, args)).rows[0].result;
}
const submit = (id, slug = "chat", category = "feature", details = "Add bookmarks", club = home) =>
  rpc("submit_app_request_v1($1,$2,$3,$4,$5)", [club, id, slug, category, details]);
const list = (scope, club = home, { app, category, status, before } = {}) =>
  rpc("list_app_requests_v1($1,$2,$3,$4,$5,$6)", [club, scope, app ?? null, category ?? null, status ?? null, before ?? null]);
const review = (id, expected, next) => rpc("review_app_request_v1($1,$2,$3)", [id, expected, next]);
const ids = page => page.items.map(item => item.id);
const denied = operation => assert.rejects(operation, { code: "42501" });
const invalid = operation => assert.rejects(operation, { code: "22023" });

try {
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create schema auth;
    grant usage on schema auth to authenticated, anon;
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('fixture.uid',true),'')::uuid
    $$;
    create table auth.users(id uuid primary key);
    create table public.profiles(id uuid primary key references auth.users, display_name text);
    create table public.clubs(id uuid primary key, name text, status text default 'active');
    create table public.club_members(user_id uuid primary key, club_id uuid, role text default 'member');
    create table public.platform_assets(id uuid primary key, slug text unique, name text, is_active boolean default true);
    create table public.club_installed_assets(
      club_id uuid, asset_id uuid, enabled boolean, visible_to_members boolean, primary key(club_id,asset_id)
    );
    create table public.dh_private_accounts(user_id uuid primary key, workspace_id uuid unique);
    create function public.current_user_club_id() returns uuid language sql stable as $$
      select club_id from public.club_members where user_id = auth.uid()
    $$;
    create function public.is_app_admin(uid uuid) returns boolean language sql stable as $$select uid='${platformAdmin}'::uuid$$;
    create function public.is_platform_owner(uid uuid) returns boolean language sql stable as $$select uid='${owner}'::uuid$$;
    create function public.dh_visible_member(uid uuid) returns boolean language sql stable as $$
      select uid=auth.uid() or not exists(select 1 from public.dh_private_accounts where user_id=uid)
    $$;
    create function public.dh_visible_club(cid uuid) returns boolean language sql stable as $$
      select not exists(select 1 from public.dh_private_accounts where workspace_id=cid and user_id<>auth.uid())
    $$;
    insert into public.clubs(id,name) values ('${home}','Home'), ('${away}','Away');
    insert into public.platform_assets values
      ('${uuid(20)}','chat','Chat',true), ('${uuid(21)}','mesomon','Mesomon',true),
      ('${uuid(22)}','disabled','Disabled',true), ('${uuid(23)}','hidden','Hidden',true),
      ('${uuid(24)}','retired','Retired',false), ('${uuid(25)}','missing','Not installed',true),
      ('${uuid(26)}','landfall','Landfall',true), ('${uuid(27)}','vacancy','Vacancy',true);
    insert into public.club_installed_assets
      select '${home}', id, slug <> 'disabled', slug not in ('hidden','landfall','vacancy')
      from public.platform_assets where slug <> 'missing';
    insert into public.club_installed_assets values ('${away}','${uuid(20)}',true,true);
  `);
  for (const [user, name, club] of [[alice, "Alice", home], [bob, "Bob", home], [manager, "Manager", home],
    [visitor, "Visitor", away], [platformAdmin, "Staff", away], [owner, "Owner", away], [removed, "Former member", home]]) {
    await db.query("insert into auth.users values ($1)", [user]);
    await db.query("insert into public.profiles values ($1,$2)", [user, name]);
    await db.query("insert into public.club_members values ($1,$2,$3)", [user, club, user === manager ? "admin" : "member"]);
  }
  await db.exec(migration);
  assert.equal((await db.query("select relrowsecurity from pg_class where oid='public.app_change_requests'::regclass")).rows[0].relrowsecurity, true);
  await login(null, "anon");
  await denied(submit(idea));
  await denied(list("mine"));
  await denied(review(idea, "new", "done"));
  await denied(db.exec("select * from public.app_change_requests"));
  await login(null);
  await denied(submit(idea));
  await login(alice);
  await denied(db.exec("select * from public.app_change_requests"));
  await denied(db.exec("insert into public.app_change_requests default values"));
  await denied(db.exec("update public.app_change_requests set status='done'"));
  await denied(db.exec("delete from public.app_change_requests"));
  for (const app of ["disabled", "hidden", "retired", "missing", "invented"]) await denied(submit(idea, app));
  await denied(submit(idea, "chat", "feature", "Wrong club", away));
  await invalid(submit(null));
  await invalid(submit(idea, "chat", null));
  await invalid(submit(idea, "chat", "bug", null));
  await invalid(submit(idea, "chat", "invalid"));
  await invalid(submit(idea, "chat", "bug", " \n\t "));
  await invalid(submit(idea, "chat", "bug", "a".repeat(3001)));
  assert.deepEqual(ids(await list("mine")), []);
  console.log("PASS restricted table access, membership, installation, visibility, category and text limits");

  assert.equal(await submit(idea, "chat", "feature", "  Add bookmarks  "), idea);
  assert.equal(await submit(idea), idea);
  await invalid(submit(idea, "chat", "feature", "Changed payload"));
  await denied(list("club"));
  await denied(list("platform", null));
  await denied(list("mine", away));
  await denied(review(idea, "new", "done"));
  await login(bob);
  await invalid(submit(idea));
  assert.deepEqual(ids(await list("mine")), []);
  assert.equal(await submit(issue, "mesomon", "bug", "a".repeat(3000)), issue);
  await login(visitor);
  await submit(foreign, "chat", "improvement", "Faster replies", away);
  await login(alice);
  const mine = await list("mine");
  assert.deepEqual(ids(mine), [idea]);
  assert.deepEqual(mine.apps.map(a => a.slug), ["chat"]);
  assert.equal(mine.items[0].details, "Add bookmarks");
  assert.equal(mine.items[0].status, "new");
  assert.deepEqual(ids(await list("mine", home, { before: issue })), []);
  console.log("PASS trimmed, retry-safe submissions, UUID collision protection and private member histories");

  await login(manager);
  await denied(submit(uuid(33), "landfall"));
  await denied(submit(uuid(33), "vacancy"));
  await denied(submit(uuid(33), "disabled"));
  await denied(list("club", away));
  await denied(list("platform", null));
  await denied(review(foreign, "new", "closed"));
  const club = await list("club");
  assert.deepEqual(ids(club), [issue, idea]);
  assert.equal(club.items[0].app_name, "Mesomon");
  assert.equal(club.items[0].author_name, "Bob");
  assert.equal(club.items[0].club_name, "Home");
  await invalid(review(idea, "new", "invalid"));
  await review(idea, "new", "reviewing");
  await review(idea, "new", "reviewing");
  await assert.rejects(review(idea, "new", "closed"), { code: "40001" });
  assert.deepEqual(ids(await list("club", home, { app: "chat", status: "reviewing", category: "feature" })), [idea]);
  assert.deepEqual(ids(await list("club", home, { category: "bug", status: "reviewing" })), []);
  await login(alice);
  assert.equal(await submit(idea), idea);
  assert.equal((await list("mine")).items[0].status, "reviewing");
  await login(platformAdmin);
  await denied(list("platform", home));
  assert.deepEqual(ids(await list("platform", null)), [foreign, issue, idea]);
  await review(idea, "reviewing", "planned");
  await login(owner);
  await review(idea, "planned", "done");
  assert.deepEqual(ids(await list("platform", null, { status: "done" })), [idea]);
  console.log("PASS club and platform review scopes, status conflicts, retries and member-visible updates");

  await login(manager);
  await submit(uuid(33), "hidden");
  assert.equal((await list("mine")).items[0].app_slug, "hidden");
  await db.exec(`
    reset role;
    insert into public.dh_private_accounts values ('${bob}', '${away}');
  `);
  await login(owner);
  const visible = await list("platform", null);
  assert.deepEqual(ids(visible), [uuid(33), idea]);
  assert.ok(!visible.apps.some(app => app.slug === "mesomon"));
  await denied(review(issue, "new", "done"));
  await denied(review(foreign, "new", "done"));
  console.log("PASS club admin visibility exceptions and privacy of requests, filter choices and review actions");

  await db.exec(`
    reset role;
    delete from public.dh_private_accounts;
    update public.clubs set status='suspended' where id='${home}';
  `);
  await login(manager);
  await denied(list("club"));
  await denied(review(issue, "new", "done"));
  await denied(submit(uuid(34)));
  await db.exec(`
    reset role;
    update public.clubs set status='active' where id='${home}';
    delete from public.club_members where user_id='${removed}';
    update public.club_members set role='member' where user_id='${manager}';
    delete from public.club_installed_assets where asset_id='${uuid(21)}';
  `);
  await login(removed);
  await denied(list("mine"));
  await denied(submit(uuid(34)));
  await login(manager);
  await denied(list("club"));
  await denied(review(issue, "new", "closed"));
  await login(bob);
  await denied(submit(uuid(35), "mesomon"));
  assert.deepEqual(ids(await list("mine", home, { app: "mesomon" })), [issue]);
  console.log("PASS club suspension, membership and role revocation, retained history after app removal");

  await db.exec(`
    reset role;
    update public.club_members set role='admin' where user_id='${manager}';
    insert into public.club_members(user_id,club_id) values ('${removed}','${home}');
  `);
  // The returning player has no prior submissions, the other three have one each.
  // Six + five + five + five gives a second page without bypassing rate limits.
  const players = [removed, alice, bob, manager];
  for (let i = 0; i < 21; i++) {
    await login(players[i % players.length]);
    await submit(uuid(100 + i), "chat", "improvement");
  }
  await login(removed);
  await assert.rejects(submit(uuid(121)), { code: "P0001" });
  assert.equal(await submit(uuid(100), "chat", "improvement"), uuid(100));
  console.log("PASS per-member submission limit and lost-response retries at the limit");
  // Give all rows the same timestamp to exercise the cursor's UUID tie-breaker.
  await db.exec("reset role; update public.app_change_requests set created_at=now()-interval '2 minutes' where category='improvement'");
  await login(manager);
  const first = await list("club", home, { category: "improvement" });
  assert.equal(first.items.length, 20);
  assert.equal(first.has_more, true);
  await login(removed);
  await submit(uuid(122), "chat", "improvement");
  await login(manager);
  const second = await list("club", home, { category: "improvement", before: first.items.at(-1).id });
  assert.equal(second.has_more, false);
  assert.deepEqual([...ids(first), ...ids(second)], Array.from({ length: 21 }, (_, i) => uuid(120 - i)));
  console.log("PASS filtered pagination stays ordered without gaps or repeats after another submission");
} finally {
  await db.close();
}
