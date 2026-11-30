// Run locally with node scripts/test-chat-attachment-db.mjs. All identities and
// rows live in a disposable PostgreSQL database.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

const db = new PGlite();
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const [owner, reader, outsider, clubA, clubB, roomA, roomB] = Array.from({ length: 7 }, (_, i) => id(i + 1));
const bucket = "chat-attachments-private";
const paths = ["old.jpg", "draft.jpg", "report.pdf", "report.pdf.extra", "edit.png"]
  .map((file) => `${owner}/${file}`);
const [image, draft, report, similar, replacement] = paths;
const oversized = `${owner}/${"é".repeat(2500)}.png`;
const url = (path) => `lovable-private://${bucket}/${path}`;
const migration = (file) => readFile(new URL(`../supabase/migrations/${file}`, import.meta.url), "utf8");

async function signIn(user) {
  await db.exec("reset role");
  await db.query("select set_config('fixture.uid', $1, false)", [user]);
  await db.exec("set role authenticated");
}

async function files() {
  const { rows } = await db.query("select name from storage.objects where bucket_id = $1 order by name", [bucket]);
  return rows.map(({ name }) => name);
}

async function message(key, text, author = owner) {
  await db.query("insert into public.messages values ($1, $2, $3, $4, $5)", [id(key), author, roomA, clubA, text]);
}

try {
  await db.exec(`
    create role authenticated; create role anon;
    create schema auth; create schema storage;
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('fixture.uid', true), '')::uuid $$;
    create function auth.role() returns text language sql stable as $$ select 'authenticated'::text $$;
    create function storage.foldername(text) returns text[] language sql immutable as $$ select (string_to_array($1, '/'))[1:-1+cardinality(string_to_array($1, '/'))] $$;
    create table storage.buckets(id text primary key, name text, public boolean);
    create table storage.objects(bucket_id text, name text, primary key(bucket_id, name));
    create table public.club_members(user_id uuid primary key, club_id uuid not null, role text default 'member');
    create table public.user_roles(user_id uuid, role text);
    create table public.channels(id uuid primary key, club_id uuid not null, channel_type text not null default 'general');
    create table public.messages(id uuid primary key, user_id uuid not null, channel_id uuid references public.channels, club_id uuid not null, content text not null);
    create table public.message_link_previews(message_id uuid references public.messages on delete cascade, url text);
    create function public.current_user_club_id() returns uuid language sql stable security definer set search_path='' as $$
      select club_id from public.club_members where user_id=auth.uid()
    $$;
    create function public.is_platform_owner(uuid) returns boolean language sql stable security definer set search_path='' as $$
      select exists(select 1 from public.user_roles where user_id=$1 and role='owner')
    $$;
    create function public.is_app_admin(uuid) returns boolean language sql stable security definer set search_path='' as $$
      select exists(select 1 from public.user_roles where user_id=$1 and role='admin')
    $$;
    create function public.is_club_admin(uuid,uuid) returns boolean language sql stable security definer set search_path='' as $$
      select exists(select 1 from public.club_members where user_id=$1 and club_id=$2 and role='admin')
    $$;
    create function public.is_club_manager(uuid,uuid) returns boolean language sql stable security definer set search_path='' as $$
      select public.is_club_admin($1,$2) or public.is_app_admin($1)
    $$;
    grant usage on schema storage, auth to authenticated;
    grant select on storage.objects, public.messages, public.channels, public.message_link_previews to authenticated;
    grant insert, update, delete on public.messages to authenticated;
    alter table storage.objects enable row level security;
    alter table public.messages enable row level security;
    alter table public.channels enable row level security;
    alter table public.message_link_previews enable row level security;
    create policy "fixture visible previews" on public.message_link_previews for select to authenticated
      using (exists (select 1 from public.messages m where m.id = message_link_previews.message_id));
    create policy "fixture readable channels" on public.channels for select to authenticated using (club_id=public.current_user_club_id());
    create policy "fixture club messages" on public.messages for all to authenticated using (club_id=public.current_user_club_id()) with check (club_id=public.current_user_club_id());
  `);
  await db.query("insert into public.club_members values ($1,$4),($2,$4),($3,$5)", [owner, reader, outsider, clubA, clubB]);
  await db.query("insert into public.channels values ($1,$2),($3,$4)", [roomA, clubA, roomB, clubB]);
  for (const path of paths) await db.query("insert into storage.objects values ($1,$2)", [bucket, path]);
  await message(10, `Photos\n${url(image)}\n${url(report)}#n=Crew%20report.pdf\n${url(image)}`);
  await db.query("insert into public.message_link_previews values ($1,$2),($1,$3)", [id(10), url(image), url(draft)]);
  await message(13, url(oversized));
  // Include both the original and later policies to exercise partially upgraded installations.
  await db.exec(await migration("20260507035146_6a980087-0169-4ffb-9bc6-c06983525236.sql"));
  await db.exec(await migration("20260810023331_adab50e2-9002-4a95-875d-22c385629bf8.sql"));
  await db.exec(await migration("20261202110000_chat_attachment_audience.sql"));

  await signIn(reader);
  assert.deepEqual(await files(), [image, report].sort());
  assert.equal((await db.query("select count(*)::int as n from chat_attachment_references")).rows[0].n, 2);
  assert.equal((await db.query("select has_table_privilege(current_user,'chat_attachment_references','INSERT') as allowed")).rows[0].allowed, false);
  console.log("PASS historical photo and named file, deduplication, exact paths and read-only references");

  const previews = (await db.query("select url from public.message_link_previews")).rows.map((row) => row.url);
  assert.ok(previews.includes(url(image)) && previews.includes(url(draft)));
  assert.ok((await files()).includes(image) && !(await files()).includes(draft));
  console.log("PASS shared-media previews resolve through their message and cannot publish a separate draft");

  await db.exec("reset role");
  await db.exec(`create policy test_visibility on public.messages as restrictive for select to authenticated using (id <> '${id(10)}')`);
  await signIn(reader);
  assert.deepEqual(await files(), []);
  await db.exec("reset role; drop policy test_visibility on public.messages");
  console.log("PASS extra message visibility restrictions apply to stored files");

  await signIn(outsider);
  assert.deepEqual(await files(), []);
  await signIn(owner);
  assert.deepEqual(await files(), [...paths].sort());
  console.log("PASS private drafts and club isolation");

  await message(14, url(oversized));
  assert.equal((await db.query("select count(*)::int as n from public.chat_attachment_references where message_id in ($1,$2)", [id(13), id(14)])).rows[0].n, 0);
  console.log("PASS oversized pasted URLs remain ordinary text during backfill and message submission");

  await message(11, url(replacement));
  await signIn(reader);
  assert.deepEqual(await files(), [image, report, replacement].sort());
  await message(12, url(draft), reader);
  assert.ok(!(await files()).includes(draft));
  await db.query("update public.messages set content=$1 where id=$2", [`Edited caption\n${url(image)}\n${url(similar)}`, id(10)]);
  assert.deepEqual(await files(), [image, replacement].sort());
  console.log("PASS uploader publication, ordinary edits, and moderation retaining only previously published files");

  await db.exec("reset role");
  await db.query("update public.club_members set club_id=$1 where user_id=$2", [clubB, owner]);
  await signIn(outsider);
  assert.deepEqual(await files(), []);
  await signIn(reader);
  assert.deepEqual(await files(), [image, replacement].sort());
  await db.query("delete from public.messages where id=$1", [id(11)]);
  assert.deepEqual(await files(), [image]);
  console.log("PASS uploader transfer preserves original audience and message deletion removes its reference");

  await db.exec("reset role");
  const [staffRoom, staffAuthor, clubAdmin, appAdmin, platformOwner] = [25, 26, 27, 28, 29].map(id);
  const staffFile = `${staffAuthor}/private-notes.pdf`;
  await db.query("insert into public.channels values ($1,$2,'admin_only')", [staffRoom, clubA]);
  await db.query("insert into public.club_members values ($1,$5,'admin'), ($2,$5,'admin'), ($3,$5,'member'), ($4,$5,'member')", [staffAuthor, clubAdmin, appAdmin, platformOwner, clubA]);
  await db.query("insert into public.user_roles values ($1,'admin'),($2,'owner')", [appAdmin, platformOwner]);
  await db.query("insert into storage.objects values ($1,$2)", [bucket, staffFile]);
  await signIn(staffAuthor);
  await db.query("insert into public.messages values ($1,$2,$3,$4,$5)", [id(30), staffAuthor, staffRoom, clubA, url(staffFile)]);
  await signIn(reader);
  // Even when the historical message RLS allows a same-club SELECT, the private
  // file must still respect the admin channel restriction used by Chat's UI.
  assert.equal((await db.query("select id from public.messages where id=$1", [id(30)])).rows.length, 1);
  assert.ok(!(await files()).includes(staffFile));
  for (const member of [clubAdmin, appAdmin]) {
    await signIn(member);
    assert.ok((await files()).includes(staffFile));
  }
  await signIn(platformOwner);
  assert.ok(!(await files()).includes(staffFile));
  await db.exec("reset role");
  await db.query("insert into public.user_roles values ($1,'admin')", [platformOwner]);
  await signIn(platformOwner);
  assert.ok((await files()).includes(staffFile));
  console.log("PASS admin-only room files match club and app admin roles, including an owner with admin rights");

  await db.exec("reset role");
  assert.equal((await db.query("select has_table_privilege('anon','chat_attachment_references','SELECT') as allowed")).rows[0].allowed, false);
  console.log("PASS reference data is private to authenticated message readers");
} finally {
  await db.close();
}
