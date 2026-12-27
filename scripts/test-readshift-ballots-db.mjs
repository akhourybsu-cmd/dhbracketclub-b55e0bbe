// Run with node scripts/test-readshift-ballots-db.mjs. No production connections.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const db = new PGlite();
const id = (n) => '11111111-1111-4111-8111-' + String(n).padStart(12, '0');
const [alice, bob, chris, drew, observer, outsider] = [1, 2, 3, 4, 5, 6].map(id);
const [club, away, asset, game, round, mine, b, c] = [10, 11, 12, 13, 14, 15, 16, 17].map(id);
const rows = async (sql, args = []) => (await db.query(sql, args)).rows;
const login = async (member, current = club) => {
  await db.exec('reset role');
  await rows("select set_config('test.uid',$1,false), set_config('test.club',$2,false), set_config('test.role',$3,false)",
    [member || '', current, member ? 'authenticated' : 'anon']);
  await db.exec(member ? 'set role authenticated' : 'set role anon');
};
const edit = async (answer, guess, star = false, previous = null, previousStar = null, reader = alice) =>
  (await rows('select public.readshift_edit_pick($1,$2,$3,$4,$5,$6,$7) as ok',
    [round, reader, answer, guess, star, previous, previousStar]))[0].ok;
const progress = async (submitted) => {
  const counts = await rows('select submitted, total from public.readshift_read_progress($1)', [round]);
  assert.deepEqual(counts, [{ submitted, total: 4 }]);
};
const version = async (value) => {
  const [row] = await rows('select version from public.readshift_games where id=$1', [game]);
  assert.equal(row.version, value);
};
const ballot = () => rows(
  'select answer_id, guessed_user_id, is_strong_read from public.readshift_guesses where round_id=$1 order by answer_id',
  [round],
);
const denied = (promise) => assert.rejects(promise, { code: '42501' });

try {
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create schema auth;
    grant usage on schema auth to authenticated, anon, service_role;
    create function auth.uid() returns uuid language sql stable as
      $$select nullif(current_setting('test.uid',true),'')::uuid$$;
    create function auth.role() returns text language sql stable as
      $$select current_setting('test.role',true)$$;
    create function public.current_user_club_id() returns uuid language sql stable as
      $$select nullif(current_setting('test.club',true),'')::uuid$$;
    create function public.is_app_admin(uuid) returns boolean language sql stable as $$select false$$;
    create function public.dh_visible_club(uuid) returns boolean language sql stable as $$select true$$;
    create function public.dh_visible_member(uuid) returns boolean language sql stable as $$select true$$;
    create table clubs(id uuid primary key, status text default 'active');
    create table club_members(user_id uuid, club_id uuid, role text default 'member', primary key(user_id, club_id));
    create table platform_assets(id uuid primary key, slug text, is_active boolean default true);
    create table club_installed_assets(club_id uuid, asset_id uuid, enabled boolean default true,
      visible_to_members boolean default true, primary key(club_id, asset_id));
    create table readshift_games(id uuid primary key, club_id uuid, created_by uuid,
      current_round int default 1, phase text default 'read', phase_deadline timestamptz default now() + interval '1 hour',
      version int default 0, early_advance boolean default true, updated_at timestamptz default now());
    create table readshift_rounds(id uuid primary key, club_id uuid, game_id uuid, round_number int default 1,
      phase text default 'read', voided boolean default false, scored_at timestamptz,
      read_deadline timestamptz default now() + interval '1 hour', updated_at timestamptz default now());
    create table readshift_participants(id uuid primary key default gen_random_uuid(),
      club_id uuid, game_id uuid, user_id uuid, active boolean default true, unique (game_id,user_id));
    create table readshift_answers(id uuid primary key default gen_random_uuid(), club_id uuid, round_id uuid, user_id uuid,
      locked boolean default true, body text default 'test', unique(round_id,user_id));
    create table readshift_guesses(id uuid primary key default gen_random_uuid(), club_id uuid not null,
      round_id uuid not null, reader_user_id uuid not null, answer_id uuid not null references readshift_answers(id),
      guessed_user_id uuid, is_strong_read boolean not null default false, explanation text,
      created_at timestamptz default now(), updated_at timestamptz default now(),
      unique(round_id,reader_user_id,answer_id));
    alter table readshift_guesses enable row level security;
    grant select, insert, update, delete on readshift_guesses to authenticated;
    grant select on readshift_games to authenticated;
    create policy "rs guesses: own read" on readshift_guesses for select to authenticated using (reader_user_id=auth.uid());
    create policy "rs guesses: own write" on readshift_guesses for insert to authenticated with check (reader_user_id=auth.uid());
    create policy "rs guesses: own update" on readshift_guesses for update to authenticated
      using (reader_user_id=auth.uid()) with check (reader_user_id=auth.uid());
    insert into clubs(id) values ('${club}'), ('${away}');
    insert into platform_assets(id,slug) values ('${asset}','readshift');
    insert into club_installed_assets(club_id,asset_id) values ('${club}','${asset}'), ('${away}','${asset}');
    insert into club_members(user_id,club_id) values
      ('${alice}','${club}'), ('${alice}','${away}'), ('${bob}','${club}'), ('${chris}','${club}'),
      ('${drew}','${club}'), ('${observer}','${club}'), ('${outsider}','${away}');
    insert into readshift_games(id,club_id,created_by) values ('${game}','${club}','${bob}');
    insert into readshift_rounds(id,club_id,game_id) values ('${round}','${club}','${game}');
    insert into readshift_participants(club_id,game_id,user_id) values
      ('${club}','${game}','${alice}'), ('${club}','${game}','${bob}'),
      ('${club}','${game}','${chris}'), ('${club}','${game}','${drew}');
    insert into readshift_answers(id,club_id,round_id,user_id) values
      ('${mine}','${club}','${round}','${alice}'), ('${b}','${club}','${round}','${bob}'),
      ('${c}','${club}','${round}','${chris}');
  `);
  const migration = new URL('../supabase/migrations/20261227130000_readshift_ballots.sql', import.meta.url);
  await db.exec(await readFile(migration, 'utf8'));

  await login(null);
  await denied(edit(b, bob));
  await denied(rows('select * from public.readshift_read_progress($1)', [round]));
  await denied(rows('delete from readshift_guesses'));
  await login(outsider, away);
  await assert.rejects(edit(b, bob, false, null, null, outsider));
  await login(observer);
  await assert.rejects(edit(b, bob, false, null, null, observer));
  assert.deepEqual(await rows('select * from public.readshift_read_progress($1)', [round]), []);
  await login(alice, away);
  await assert.rejects(edit(b, bob));
  await login(alice);
  await denied(rows('select public.readshift_ballot_complete($1,$2)', [round, bob]));
  await denied(rows('insert into readshift_guesses default values'));
  await denied(rows('update readshift_guesses set is_strong_read=true'));
  await denied(rows('delete from readshift_guesses'));
  await assert.rejects(edit(b, chris, false, null, null, chris));
  await assert.rejects(edit(mine, bob));
  await assert.rejects(edit(b, null, true));
  await assert.rejects(edit(b, alice));
  await assert.rejects(edit(b, drew)); // Drew never wrote an answer.
  await assert.rejects(edit(id(99), bob));
  await db.exec(`reset role; delete from club_members where user_id='${alice}' and club_id='${club}'; set role authenticated`);
  await assert.rejects(edit(b, bob));
  await db.exec(`reset role; insert into club_members(user_id,club_id) values ('${alice}','${club}'); set role authenticated`);
  await progress(0);
  await version(0);

  // Each failure leaves the prior pick and the version unchanged.
  for (const [table, condition, restore] of [
    ['clubs', "status='inactive'", "status='active'"],
    ['club_installed_assets', 'enabled=false', 'enabled=true'],
    ['club_installed_assets', 'visible_to_members=false', 'visible_to_members=true'],
    ['platform_assets', 'is_active=false', 'is_active=true'],
    ['readshift_participants', 'active=false', 'active=true'],
    ['readshift_games', "phase='paused'", "phase='read'"],
    ['readshift_games', 'current_round=2', 'current_round=1'],
    ['readshift_games', "phase_deadline=now()-interval '1 minute'", "phase_deadline=now()+interval '1 hour'"],
    ['readshift_rounds', "phase='reveal'", "phase='read'"],
    ['readshift_rounds', 'voided=true', 'voided=false'],
    ['readshift_answers', 'locked=false', 'locked=true'],
  ]) {
    await db.exec(`reset role; update ${table} set ${condition}; set role authenticated`);
    await assert.rejects(edit(b, bob), table + ' ' + condition);
    await db.exec(`reset role; update ${table} set ${restore}; set role authenticated`);
  }
  assert.deepEqual(await ballot(), []);
  await version(0);

  // A commissioner can extend the game deadline without changing round.read_deadline.
  await db.exec("reset role; update readshift_rounds set read_deadline=now()-interval '1 hour'; set role authenticated");
  assert.equal(await edit(b, bob), true);
  assert.equal(await edit(b, bob), true); // lost response, same input
  await assert.rejects(edit(b, chris));  // different edit based on an empty slot
  assert.equal(await edit(b, bob, true, bob), true);
  assert.equal(await edit(b, bob, false, bob, b), true);
  await login(alice);
  assert.deepEqual(await ballot(), [{ answer_id: b, guessed_user_id: bob, is_strong_read: false }]);
  await progress(0);
  await version(0);

  // A second player must not be able to see the first reader's work.
  await login(bob);
  assert.deepEqual(await ballot(), []);
  await login(alice);
  assert.equal(await edit(c, chris), true);
  assert.equal(await edit(c, chris), true);
  await progress(1);
  await version(1);
  assert.equal(await edit(b, bob, true, bob), true);
  assert.equal(await edit(c, chris, true, chris, b), true);
  await assert.rejects(edit(b, bob, true, bob, null)); // another tab moved the star
  await login(alice);
  assert.deepEqual(await ballot(), [
    { answer_id: b, guessed_user_id: bob, is_strong_read: false },
    { answer_id: c, guessed_user_id: chris, is_strong_read: true },
  ]);
  await version(1);

  // Removing a starred pick removes both selections, including across a fresh login.
  assert.equal(await edit(c, null, false, chris, c), true);
  assert.equal(await edit(c, null, false, chris, c), true);
  await login(alice);
  assert.deepEqual(await ballot(), [{ answer_id: b, guessed_user_id: bob, is_strong_read: false }]);
  await progress(0);
  await version(2);
  assert.equal(await edit(c, chris), true);
  await progress(1);
  await version(3);

  // A reader who skipped the writing phase has three eligible cards, not two.
  await login(drew);
  for (const [answer, author] of [[b, bob], [c, chris]]) {
    assert.equal(await edit(answer, author, false, null, null, drew), true);
  }
  await progress(1);
  assert.equal(await edit(mine, alice, false, null, null, drew), true);
  await progress(2);
  await version(4);
  await login(alice);
  assert.equal((await ballot()).length, 2);
  const write = (body, previous = null) => rows(
    'select public.readshift_write_answer($1,$2,$3,$4,$5) as ok', [round,club,drew,body,previous]);
  await login(drew);
  await assert.rejects(write('Late'));
  await denied(rows('update readshift_answers set locked=false'));
  await db.exec("reset role; update readshift_games set phase='shift'; update readshift_rounds set phase='shift'");
  await login(drew);
  await assert.rejects(write('   '));
  await assert.rejects(write('a'.repeat(241)));
  assert.deepEqual(await write('  First   draft '), [{ok: true}]);
  assert.deepEqual(await write('First draft'), [{ok: true}]);
  await assert.rejects(write('Stale'));
  assert.deepEqual(await write('Final','First draft'), [{ok: true}]);
  await db.exec("reset role; update readshift_games set phase_deadline=now()-interval '1 minute'");
  await login(drew);
  await assert.rejects(write('Too late','Final'));
  console.log('READSHIFT ballots passed: eligibility, deadlines, isolation, retry, conflict, stars, clearing and progress.');
} finally {
  await db.close();
}
