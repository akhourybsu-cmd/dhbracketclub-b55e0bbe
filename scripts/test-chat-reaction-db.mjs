// Exercise the committed migration in an isolated PostgreSQL instance.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

const db = new PGlite();
const uuid = n => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const [alice, bob, manager, outsider, owner, privateMember] = [1,2,3,4,5,6].map(uuid);
const [home, other, studio] = [10,11,12].map(uuid);
const [lobby, bulletin, staff, archive, away, backroom] = [20,21,22,23,24,25].map(uuid);
const [post, news, staffPost, archivedPost, awayPost, privatePost, hiddenPost] = [30,31,32,33,34,35,36].map(uuid);
const sql = await readFile(new URL("../supabase/migrations/20261202112000_chat_reaction_integrity.sql", import.meta.url), "utf8");

async function login(id, role = "authenticated") {
  await db.exec("reset role");
  await db.query("select set_config('fixture.uid', $1, false)", [id ?? ""]);
  if (!["authenticated", "anon", "service_role"].includes(role)) throw Error("Unknown role");
  await db.exec("set role " + role);
}

const selectRows = async message => (await db.query(
  "select user_id, emoji, club_id from public.message_reactions where message_id=$1 order by emoji", [message],
)).rows;
async function react(message, actor, emoji, club) {
  const cols = club === undefined ? "" : ", club_id";
  const param = club === undefined ? "" : ", $4";
  const values = club === undefined ? [message, actor, emoji] : [message, actor, emoji, club];
  return (await db.query(`insert into public.message_reactions(message_id, user_id, emoji${cols})
    values($1,$2,$3${param}) on conflict(message_id,user_id,emoji) do nothing returning id,club_id`, values)).rows;
}
const denied = operation => assert.rejects(operation, error => error.code === "42501");

try {
  await db.exec(`
    create role authenticated; create role anon; create role service_role bypassrls;
    create schema auth;
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('fixture.uid',true),'')::uuid
    $$;
    grant usage on schema auth to authenticated, anon, service_role;
    create table public.club_members(user_id uuid primary key, club_id uuid, role text);
    create table public.channels(id uuid primary key, club_id uuid not null, channel_type text not null, archived_at timestamptz);
    create table public.messages(id uuid primary key, channel_id uuid not null references public.channels, club_id uuid not null);
    create table public.message_reactions(
      id uuid primary key default gen_random_uuid(), message_id uuid not null references public.messages on delete cascade,
      user_id uuid not null, emoji text not null, club_id uuid not null default '11111111-1111-1111-1111-111111111111',
      unique(message_id,user_id,emoji)
    );
    create function public.current_user_club_id() returns uuid language sql stable security definer set search_path='' as $$
      select club_id from public.club_members where user_id=auth.uid()
    $$;
    create function public.is_platform_owner(uid uuid) returns boolean language sql stable as $$select uid='${owner}'::uuid$$;
    create function public.is_club_manager(uid uuid, cid uuid) returns boolean language sql stable security definer set search_path='' as $$
      select exists(select 1 from public.club_members where user_id=uid and club_id=cid and role='admin')
    $$;
    grant select on public.messages, public.channels to authenticated;
    grant all on public.message_reactions to anon, authenticated;
    grant all on public.message_reactions,public.messages,public.channels to service_role;
    alter table public.messages enable row level security;
    alter table public.channels enable row level security;
    alter table public.message_reactions enable row level security;
    create policy public_room on public.channels for select to authenticated using (
      club_id=public.current_user_club_id() or public.is_platform_owner(auth.uid())
    );
    create policy visible_post on public.messages for select to authenticated using (
      club_id=public.current_user_club_id() or public.is_platform_owner(auth.uid())
    );
    create policy extra_message_visibility on public.messages as restrictive for select to authenticated using (
      id <> '${hiddenPost}' and (club_id <> '${studio}' or auth.uid()='${privateMember}')
    );
    create policy "Users can add reactions" on public.message_reactions for insert to authenticated with check (auth.uid()=user_id);
    create policy "Users can remove own reactions" on public.message_reactions for delete to authenticated using (auth.uid()=user_id);
    create policy "MessageReactions: club read" on public.message_reactions for select using (club_id=public.current_user_club_id() or public.is_platform_owner(auth.uid()));
    create policy "MessageReactions: club write" on public.message_reactions for all using (club_id=public.current_user_club_id() or public.is_platform_owner(auth.uid()));
    create policy dh_private_visibility on public.message_reactions as restrictive for all to authenticated using (
      (club_id <> '${studio}' or auth.uid()='${privateMember}') and (user_id <> '${privateMember}' or auth.uid()=user_id)
    );
  `);
  for (const [u, c, role] of [[alice,home,"member"], [bob,home,"member"], [manager,home,"admin"], [outsider,other,"member"], [owner,other,"member"], [privateMember,studio,"member"]]) {
    await db.query("insert into club_members values($1,$2,$3)", [u,c,role]);
  }
  for (const [room, club, kind] of [[lobby,home,"general"], [bulletin,home,"announcements"], [staff,home,"admin_only"], [archive,home,"general"], [away,other,"general"], [backroom,studio,"general"]]) {
    await db.query("insert into channels values($1,$2,$3,$4)", [room,club,kind,room === archive ? "2026-01-01" : null]);
  }
  for (const [message, room, club] of [[post,lobby,home], [news,bulletin,home], [staffPost,staff,home], [archivedPost,archive,home], [awayPost,away,other], [privatePost,backroom,studio], [hiddenPost,lobby,home]]) {
    await db.query("insert into messages values($1,$2,$3)", [message,room,club]);
  }
  await react(post, bob, "👍", home);
  await react(staffPost, manager, "👍", home);
  await react(archivedPost, alice, "👍", home);
  await db.exec(sql);

  await login(alice);
  assert.equal((await react(post, alice, "❤️"))[0].club_id, home);
  assert.equal((await react(post, alice, "❤️", home)).length, 0);
  assert.equal((await selectRows(post)).length, 2);
  assert.equal((await react(news, alice, "🔥"))[0].club_id, home);
  console.log("PASS existing and new likes, legacy omitted club, duplicate-safe add, member reactions on announcements");

  await denied(react(news, bob, "☀️", home));
  await denied(react(post, alice, "☀️", other));
  await denied(react(awayPost, alice, "☀️", other));
  await denied(react(hiddenPost, alice, "☀️"));
  assert.equal((await db.query("delete from message_reactions where user_id=$1 returning id", [bob])).rows.length, 0);
  await denied(db.exec("update message_reactions set emoji='☀️'"));
  await denied(db.exec("truncate message_reactions"));
  assert.equal((await db.query("delete from message_reactions where message_id=$1 and user_id=$2 returning id", [post,alice])).rows.length, 1);
  assert.deepEqual((await selectRows(post)).map(row => row.user_id), [bob]);
  console.log("PASS own add/remove, cross-club isolation, hidden parent, peer removal denied, rows immutable");

  assert.equal((await selectRows(staffPost)).length, 0);
  await denied(react(staffPost, alice, "☀️"));
  assert.equal((await selectRows(archivedPost)).length, 1);
  await denied(react(archivedPost, alice, "☀️"));
  assert.equal((await db.query("delete from message_reactions where message_id=$1 returning id", [archivedPost])).rows.length, 1);
  await login(manager);
  assert.equal((await selectRows(staffPost)).length, 1);
  assert.equal((await react(staffPost, manager, "👏"))[0].club_id, home);
  console.log("PASS admin rooms, archived history and eligible withdrawal");

  await login(privateMember);
  assert.equal((await react(privatePost, privateMember, "📷"))[0].club_id, studio);
  await denied(react(post, privateMember, "📷"));
  await login(owner);
  assert.equal((await selectRows(privatePost)).length, 0);
  assert.equal((await selectRows(staffPost)).length, 0);
  assert.equal((await selectRows(post)).length, 1);
  await denied(react(post, owner, "👍"));
  await login(null, "anon");
  await denied(selectRows(post));
  console.log("PASS private sessions, platform analytics, owner-only role and anonymous boundaries");

  await login(null, "service_role");
  assert.equal((await react(staffPost, bob, "🎉"))[0].club_id, home);
  assert.equal((await selectRows(staffPost)).length, 3);
  await db.query("delete from messages where id=$1", [staffPost]);
  assert.equal((await selectRows(staffPost)).length, 0);
  console.log("PASS service maintenance and parent cascade");

  await db.exec("reset role");
  await db.query("delete from club_members where user_id=$1", [bob]);
  await login(bob);
  assert.equal((await selectRows(post)).length, 0);
  await denied(react(post,bob,"📣"));
  console.log("PASS removed membership");
} finally {
  await db.close();
}
