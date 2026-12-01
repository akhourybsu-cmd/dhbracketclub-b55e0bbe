import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createLeagueTestDb } from "./lib/call-sheet-test-db.mjs";

const { db, users, asUser, action, state } = await createLeagueTestDb();
try {
  await db.exec(`
    create table auth.users(id uuid primary key);
    insert into auth.users select id from public.profiles;
    create schema storage;
    create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
    create table storage.objects(bucket_id text,name text,primary key(bucket_id,name));
    grant usage on schema storage to authenticated;
    grant select on storage.objects to authenticated;
    alter table storage.objects enable row level security;
  `);
  await db.exec(
    await readFile(new URL("../supabase/migrations/20261203093000_csf_crests.sql", import.meta.url), "utf8"),
  );
  const { seasonId } = await action("createSeason", { name: "Crest checks" });
  const { teamId } = await action("join", {
    seasonId,
    city: "Inlet",
    name: "Pilots",
    abbr: "IP",
    color: "#254642",
    awayColor: "#ffffff",
    crest: "wing",
    stadium: "Pier",
  });
  const reserve = async () =>
    (await db.query("select csf_begin_crest($1,$2) t", [seasonId, teamId])).rows[0].t;
  const finish = (id) => db.query("select csf_finish_crest($1,$2)", [id, users[0]]);
  const readCount = async () => Number((await db.query("select count(*) n from storage.objects")).rows[0].n);
  await db.exec("set role authenticated");
  await asUser(users[1]);
  await assert.rejects(reserve);
  await asUser();
  const ticket = await reserve();
  await assert.rejects(finish(ticket.id));
  await assert.rejects(db.query("select * from csf_crest_uploads"));
  await db.exec("reset role");
  await assert.rejects(finish(ticket.id));
  for (const file of ["thumb.png", "mark.png"])
    await db.query("insert into storage.objects values('csf-crests',$1)", [ticket.prefix + "/" + file]);
  await db.exec("set role authenticated");
  assert.equal(await readCount(), 0);
  await db.exec("reset role");
  await finish(ticket.id);
  await finish(ticket.id);
  await db.exec("set role authenticated");
  assert.equal(await readCount(), 2);
  const published = await state();
  assert.equal(published.teams[0].crestPath, ticket.prefix + "/mark.png");
  await asUser(users[1], "10000000-0000-0000-0000-000000000000");
  assert.equal(await readCount(), 0);
  await asUser();
  await action("leaveEnrollment", { seasonId });
  assert.equal((await state()).returningTeam.crestPath, ticket.prefix + "/mark.png");
  await action("join", { seasonId });
  assert.equal((await state()).teams[0].crestPath, ticket.prefix + "/mark.png");
  await db.exec("reset role");
  await db.query("update club_installed_assets set enabled=false");
  await db.exec("set role authenticated");
  assert.equal(await readCount(), 0);
  await assert.rejects(reserve);
  await db.exec("reset role");
  await db.query("update club_installed_assets set enabled=true");
  for (let i = 1; i < 8; i++) await reserve();
  await assert.rejects(reserve);
  await db.query("update csf_seasons set status='active' where id=$1", [seasonId]);
  await assert.rejects(reserve);
  console.log(
    "PASS crest authoring, private storage, upload budget, enrollment freeze, member/club checks, service-only publication and retry",
  );
} finally {
  await db.close();
}
