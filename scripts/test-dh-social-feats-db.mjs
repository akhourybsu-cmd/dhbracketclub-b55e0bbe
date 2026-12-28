// Exercise the real Everlist write path, reaction ownership and Chat receipts
// in isolated PostgreSQL. Run with node scripts/test-dh-social-feats-db.mjs.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

const db = new PGlite();
const id = n => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const [alice,bob,privateUser,outsider] = [1,2,3,4].map(id);
const [home,other,studio,hidden] = [10,11,12,13].map(id);
async function apply(name) {
  await db.exec(await readFile(new URL("../supabase/migrations/" + name + ".sql", import.meta.url), "utf8"));
}
async function as(member) {
  await db.exec("reset role");
  await db.query("select set_config('fixture.uid', $1, false)",[member || ""]);
  if (member) await db.exec("set role authenticated");
}
const metric = async (user=alice) =>
  (await db.query("select dh_feat_social_metrics($1) as counts", [user])).rows[0].counts;
const days = async (user=alice) =>
  (await db.query("select day::text from dh_feat_social_days($1) day order by day",[user])).rows.map(r=>r.day);
const zero = {everlist_titles:0,everlist_reviews:0,everlist_shelves:0,chat_days:0,chat_appreciated_days:0};
const speak = async (n,channel=20,user=alice,club=home,body="Hello!") => db.query(
  "insert into messages(id,channel_id,user_id,club_id,content,created_at) values($1,$2,$3,$4,$5,'2000-01-01')",
  [id(n),id(channel),user,club,body]
);
const react = async (n,user,emoji="star") => db.query(
  "insert into message_reactions(message_id,user_id,emoji) values($1,$2,$3)", [id(n),user,emoji]
);

try {
  await db.exec(`
    create schema auth;
    create role anon;
    create role authenticated;
    create role service_role;
    grant usage on schema auth to authenticated;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
      $$select nullif(current_setting('fixture.uid',true),'')::uuid$$;
    create table profiles(id uuid primary key, display_name text, avatar_url text);
    create table clubs(id uuid primary key,status text default 'active',settings jsonb default '{}');
    create table club_members(club_id uuid,user_id uuid);
    create table dh_private_accounts(user_id uuid,workspace_id uuid);
    create function dh_public_member(uuid) returns boolean language sql stable as
      $$select not exists(select 1 from public.dh_private_accounts where user_id=$1)$$;
    create function dh_visible_member(uuid) returns boolean language sql stable as $$select dh_public_member($1)$$;
    create function current_user_club_id() returns uuid stable language sql security definer as
      $$select club_id from public.club_members where user_id=auth.uid() limit 1$$;
    create function is_platform_owner(uuid) returns boolean stable language sql as $$select false$$;
    create function is_club_manager(uuid,uuid) returns boolean stable language sql as $$select false$$;
    create function set_updated_at() returns trigger language plpgsql as
      $$begin new.updated_at=now(); return new; end$$;
    create table platform_assets(id uuid primary key default gen_random_uuid(),name text,slug text unique,
      category text,short_description text,full_description text,icon_name text,placement_area text,
      requires_configuration boolean,is_premium boolean,default_configuration_json jsonb,sort_order int,is_active boolean default true);
    create table club_installed_assets(club_id uuid,asset_id uuid,enabled boolean default true,visible_to_members boolean default true);
    create table channels(id uuid primary key, club_id uuid,channel_type text,archived_at timestamptz);
    create table messages(id uuid primary key,channel_id uuid,user_id uuid,club_id uuid,content text,created_at timestamptz);
    create table message_reactions(message_id uuid references messages on delete cascade, user_id uuid,
      emoji text,club_id uuid not null,unique(message_id,user_id,emoji));
    alter table message_reactions enable row level security;
    grant select on channels to authenticated;
    grant select,insert on messages to authenticated;
    create table dh_feat_accounts(user_id uuid primary key,dirty boolean not null default true);
    insert into auth.users values ('${alice}'),('${bob}'),('${privateUser}'),('${outsider}');
    insert into profiles(id) select id from auth.users;
    insert into clubs(id) values ('${home}'),('${other}'),('${studio}'),('${hidden}');
    update clubs set settings='{"private_session":true}' where id='${hidden}';
    insert into club_members values ('${home}','${alice}'),('${home}','${bob}'),('${home}','${privateUser}'),('${other}','${outsider}');
    insert into dh_private_accounts values ('${privateUser}','${studio}');
    insert into channels values
      ('${id(20)}','${home}','general',null), ('${id(21)}','${home}','admin_only',null),
      ('${id(22)}','${home}','announcements',null), ('${id(23)}','${home}','general',now()),
      ('${id(24)}','${home}','event',null), ('${id(25)}','${other}','general',null);
    insert into platform_assets(slug) values ('chat');
  `);
  await apply("20261202112000_chat_reaction_integrity");
  await apply("20261218010000_media_lists");
  await apply("20261221210000_media_lists_videos");
  await db.exec(`
    insert into club_installed_assets(club_id,asset_id) select c.id,a.id from clubs c cross join platform_assets a;
    insert into media_lists_catalog(category,external_id,title,artwork,url)
      select category,n::text,category||n,'https://example.org/image','https://example.org/item'
        from unnest(array['movies','books']) category cross join generate_series(1,5) n;
    insert into media_lists_catalog(category,external_id,title,artwork,url) values
      ('videos','vimeo:1','Video','https://example.org/image','https://example.org/item');
    insert into media_lists_ratings(club_id,user_id,category,external_id,score,created_at) values
      ('${home}','${alice}','books','1',0,'2024-05-05 23:59:00-07'),
      ('${other}','${alice}','books','1',100,'2024-05-06'),
      ('${studio}','${alice}','books','2',30,'2024-05-03'),
      ('${hidden}','${alice}','movies','2',30,'2024-05-02'),
      ('${home}','${privateUser}','movies','1',30,'2024-05-01');
  `);
  await speak(30);
  await apply("20261228085000_dh_feat_member_flag");
  await apply("20261228092000_dh_feat_social_sources");
  assert.deepEqual(await metric(),{...zero,everlist_titles:1});
  assert.deepEqual(await days(),["2024-05-06"]);
  assert.deepEqual(await metric(privateUser),zero);
  assert.deepEqual(await days(privateUser),[]);
  const catalog=JSON.parse(await readFile(new URL("../src/lib/feats/socialCatalog.json",import.meta.url),"utf8"));
  assert.deepEqual(catalog.map(f=>f.key).sort(),Object.keys(zero).sort());

  await as(alice);
  for (const query of ["select * from dh_feat_chat_messages","select dh_feat_social_metrics($1)",
    "select * from dh_feat_social_days($1)","select * from dh_feat_social_clubs($1)","update dh_feat_chat_messages set appreciated=true"]) {
    await assert.rejects(db.query(query,query.includes("$1")?[bob]:[]),{code:"42501"});
  }
  const rate=(category,key,review)=>db.query("select media_lists_rate($1,$2,$3,95,$4)",[home,category,key,review]);
  await assert.rejects(rate("games","absent",""),{code:"22023"});
  await rate("books","1","Brief" + " ".repeat(80));
  await as();
  assert.deepEqual(await days(),["2024-05-06"],"an edit is not a new activity day");
  assert.equal((await metric()).everlist_reviews,0);
  await as(alice);
  for(const cat of ["movies","books"])for(let n=1;n<=5;n++)await rate(cat,String(n),"");
  await rate("movies","1","A".repeat(40));
  await rate("books","1","a ".repeat(40));
  await rate("books","2","B".repeat(39));
  await rate("videos","vimeo:1","C".repeat(40));
  await as();
  const rated={...zero,everlist_titles:11,everlist_reviews:2,everlist_shelves:2};
  assert.deepEqual(await metric(),rated);
  assert.deepEqual((await db.query("select user_id from dh_feat_accounts where dirty")).rows,[{user_id:alice}]);
  await db.exec("update dh_feat_accounts set dirty=false");
  console.log("PASS Everlist verified history, edits, media breadth, distinct reviews, club privacy and ownership");

  await speak(31); // no JWT
  await as(bob);
  await speak(32); // spoofed sender
  await react(30,bob); // legacy sender
  await as(privateUser);
  await speak(33,20,privateUser);
  await as(outsider);
  await speak(34,20,outsider);
  await as(alice);
  await speak(35,21);
  await speak(36,22);
  await speak(37,23);
  await speak(38,25);
  await speak(39,20,alice,home," \n ");
  await speak(43,20,alice,home,null);
  await as();
  await db.exec("update club_installed_assets set enabled=false");
  await as(alice);
  await speak(40);
  await as();
  assert.deepEqual(await metric(),rated);
  assert.deepEqual((await db.query("select user_id from dh_feat_accounts where dirty")).rows,[]);
  await db.exec("update club_installed_assets set enabled=true");
  await as(alice);
  await speak(41);
  await react(41,alice);
  await as(privateUser);
  await react(41,privateUser);
  await as();
  assert.deepEqual(await metric(),{...rated,chat_days:1});
  assert.deepEqual((await db.query("select user_id from dh_feat_accounts where dirty")).rows,[{user_id:alice}]);
  const today=(await db.query("select (now() at time zone 'UTC')::date::text d")).rows[0].d;
  assert.deepEqual(await days(),["2024-05-06",today]);
  await db.exec("update dh_feat_accounts set dirty=false");
  await as(bob);
  await react(41,bob);
  await as();
  assert.deepEqual((await db.query("select user_id from dh_feat_accounts where dirty")).rows,[{user_id:alice}]);
  await db.exec("update dh_feat_accounts set dirty=false");
  await as(alice);
  await speak(42,24);
  await as(bob);
  await react(41,bob,"second");
  await react(42,bob);
  await as();
  const recognized={...rated,chat_days:1,chat_appreciated_days:1};
  assert.deepEqual(await metric(),recognized);
  assert.deepEqual(await metric(bob),zero);
  assert.deepEqual((await db.query("select user_id from dh_feat_accounts where dirty")).rows,[],
    "a repeated daily action does not invalidate scores");
  await db.exec(`delete from club_members where user_id='${alice}';
    update club_installed_assets set enabled=false;`);
  assert.deepEqual(await metric(),recognized);
  await db.exec("delete from messages");
  assert.deepEqual(await metric(),rated);
  console.log("PASS chat authentication, channel eligibility, UTC grouping, reaction attribution, deletion and private access");
} finally {
  await db.close();
}
