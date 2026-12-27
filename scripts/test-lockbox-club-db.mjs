// Exercise actual club migrations and authenticated roles in disposable PostgreSQL.
import { PGlite } from '@electric-sql/pglite';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const db = new PGlite();
const id = (n) => '11111111-1111-4111-8111-' + String(n).padStart(12, '0');
const [alice, bob, eve, other, club, away, asset] = [1, 2, 3, 4, 10, 11, 12].map(id);
const query = async (q, a = []) => (await db.query(q, a)).rows;
const call = async (name, ...args) =>
  (
    await query(
      'select public.lockbox_' + name + '_v1(' + args.map((_, i) => '$' + (i + 1)).join(',') + ') as res',
      args,
    )
  )[0].res;
const login = async (who) => {
  await db.exec('reset role');
  if (who === 'admin') return;
  await query("select set_config('test.uid',$1,false)", [who]);
  await db.exec('set role authenticated');
};
const migration = (file) =>
  readFile(new URL('../supabase/migrations/' + file + '.sql', import.meta.url), 'utf8');
const denied = (p) => assert.rejects(p, { code: '42501' });
try {
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth;
    grant usage on schema auth to authenticated;
    create function auth.uid() returns uuid language sql stable as $$select current_setting('test.uid',true)::uuid$$;
    create table profiles(id uuid primary key,display_name text);
    create table clubs(id uuid primary key,status text default 'active');
    create table club_members(user_id uuid,club_id uuid,role text default 'member');
    create table platform_assets(id uuid,slug text,is_active boolean default true);
    create table club_installed_assets(club_id uuid,asset_id uuid,enabled boolean default true, visible_to_members boolean default true);
    create function current_user_club_id() returns uuid language sql stable security definer as $$select club_id from club_members where user_id=auth.uid()$$;
    create function dh_visible_club(uuid) returns boolean language sql as $$select true$$;
    create function dh_visible_member(uuid) returns boolean language sql as $$select true$$;
    create function is_app_admin(uuid) returns boolean language sql as $$select false$$;
    insert into profiles values('${alice}','Alice'),('${bob}','Bob'),('${eve}','Eve'),('${other}','Other');
    insert into clubs(id) values('${club}'),('${away}');
    insert into club_members(user_id,club_id) values('${alice}','${club}'),('${bob}','${club}'),('${eve}','${club}'),('${other}','${away}');
    insert into platform_assets(id,slug) values('${asset}','lockbox');
    insert into club_installed_assets(club_id,asset_id) values('${club}','${asset}'),('${away}','${asset}');
  `);
  await db.exec(await migration('20260330204738_decb69b7-3a04-4675-bb3b-709ef2f4ab44'));
  await db.exec(await migration('20260330223756_ed80f015-291f-4ea2-a08b-b92c1116cf5e'));
  for (const table of ['weeks', 'locks', 'attempts', 'guesses', 'scores']) {
    await db.exec(
      `alter table lockbox_${table} add column club_id uuid not null;grant all on lockbox_${table} to authenticated,anon`,
    );
  }
  await db.exec(`insert into lockbox_weeks(week_number,year,status,starts_at,ends_at,club_id)
    values(4,2019,'complete','2019-01-04','2019-01-05','${club}')`);
  await db.exec(await migration('20261227100000_lockbox_club_rounds'));
  await db.exec('set role anon');
  await denied(call('day', club));
  await denied(query('select * from lockbox_locks'));
  await login(alice);
  assert.equal((await query('select * from lockbox_weeks where year=2019'))[0].status, 'complete');
  const day = await call('day', club);
  assert.equal((await call('day', club)).id, day.id);
  assert.equal(
    (
      await query(
        "select (ends_at at time zone 'America/New_York')::date-(starts_at at time zone 'America/New_York')::date as days from lockbox_weeks where id=$1",
        [day.id],
      )
    )[0].days,
    1,
  );
  const grid = [
    [3, 0, 2, 0, 4],
    [1, 0, 0, 0, 1],
    [1, 1, 1, 1, 1],
    [1, 1, 1, 1, 1],
    [1, 1, 1, 1, 1],
  ];
  const seal = (board = grid, code = '3,4,1') =>
    call('seal', club, day.id, code, 'Blue,Purple,Red', JSON.stringify(board));
  await assert.rejects(seal(grid, '1,1,2'), /different/);
  await assert.rejects(seal(grid.slice(1)), /five/);
  await assert.rejects(seal([[3, 0, 0, 0, 4], ...grid.slice(1)]), /one safe/);
  await assert.rejects(seal([[3, 1, 2, 0, 4], ...grid.slice(1)]), /one safe/);
  assert.equal(await seal(), true);
  assert.equal(await seal(), false);
  await assert.rejects(seal(grid, '1,2,3'), /already/);
  const my = await call('own', club, day.id),
    lock = my.id;
  assert.deepEqual(my.maze_grid, grid);
  const play = (turn, phase, value) => call('guess', club, lock, turn, phase, value);
  await denied(play(1, 'number', '3,4,1'));
  await login(other);
  assert.notEqual((await call('day', away)).id, day.id);
  await denied(call('rival', club, lock));
  await denied(call('rival', away, lock));
  await denied(play(1, 'number', '0,1,2'));
  assert.equal((await query('select id from lockbox_locks')).length, 0);
  await login(bob);
  await denied(query('select number_code from lockbox_locks'));
  await denied(query('select maze_grid from lockbox_locks'));
  await denied(query('select * from lockbox_guesses'));
  await denied(query('update lockbox_locks set is_cracked=true'));
  await denied(query('insert into lockbox_attempts default values'));
  await denied(call('finalize', club));
  await denied(call('reminders'));
  await login('admin');
  const groups = await query('select * from lockbox_reminders_v1() order by club_id');
  assert.deepEqual(groups, [
    { club_id: club, members: [bob, eve] },
    { club_id: away, members: [other] },
  ]);
  await login(bob);
  assert.equal(await call('own', club, day.id), null);
  const rival = () => call('rival', club, lock);
  const sealed = await rival();
  assert.equal(sealed.maze_grid, null);
  assert.equal(sealed.number_code, undefined);
  await assert.rejects(play(1, 'maze', 'solved'), /changed/);
  await assert.rejects(play(1, 'number', '7,7,7'), /three/);
  assert.equal((await play(1, 'number', '3,1,2')).correct, false);
  assert.equal((await play(1, 'number', '3,1,2')).replayed, true);
  await assert.rejects(play(1, 'number', '3,4,1'), /Another device/);
  const g = (await rival()).guesses[0];
  assert.equal(g.correct_position, 1);
  assert.equal(g.correct_value, 1);
  assert.equal((await play(2, 'number', '3,4,1')).correct, true);
  assert.equal((await play(3, 'color', 'Blue,Purple,Red')).correct, true);
  assert.equal((await rival()).maze_grid[0][2], 0);
  await assert.rejects(play(4, 'maze', 'solved'), /Trace/);
  await assert.rejects(play(4, 'maze', '0,4'), /adjacent/);
  await assert.rejects(play(4, 'maze', '0,5,6,7,8,3,4'), /Invalid/);
  await assert.rejects(play(4, 'maze', '0,1,2'), /exit/);
  const mined = await play(4, 'maze', '0,1,2,3,4');
  assert.equal(mined.correct, false);
  assert.equal(mined.mine, 2);
  const solve = () => play(5, 'maze', '0,1,6,7,8,3,4');
  assert.equal((await solve()).correct, true);
  assert.equal((await solve()).replayed, true);
  const done = await rival();
  assert.equal(done.guesses.length, 5);
  assert.equal(done.attempt.total_attempts, 5);
  assert.ok(done.attempt.is_solved);
  await assert.rejects(play(6, 'maze', '0,1,2,3,4'), /changed/);
  await login(eve);
  assert.deepEqual((await rival()).guesses, []);
  await login('admin');
  await query("update lockbox_weeks set ends_at=now()-interval '1 minute' where id=$1", [day.id]);
  await login(eve);
  assert.equal((await rival()).closed, true);
  await assert.rejects(play(1, 'number', '4,2,1'), /closed/);
  await login('admin');
  assert.equal(await call('finalize', club), 1);
  assert.equal(await call('finalize', club), 0);
  assert.deepEqual(
    (await query('select total_points from lockbox_scores order by rank')).map((s) => s.total_points),
    [12, 0],
  );
  // Run the actual day opener with a disposable clock in a rollback-only
  // transaction. A member can still play at 8 pm, including both DST edges.
  await db.exec('begin');
  const definition = (await query(`select pg_get_functiondef('lockbox_day_v1(uuid)'::regprocedure) as body`))[0].body;
  await db.exec(definition.replaceAll('clock_timestamp()', "current_setting('test.instant')::timestamptz"));
  await login(alice);
  for (const [date,hours] of [['2026-12-15',24],['2026-03-08',23],['2026-11-01',25]]) {
    await query("select set_config('test.instant',$1,false)", [date+' 20:00 America/New_York']);
    const round = await call('day',club);
    assert.equal(round.round_date,date);
    assert.equal(Date.parse(round.ends_at)-Date.parse(round.starts_at),hours*3600000);
    assert.equal(Date.parse(round.ends_at)-Date.parse(round.server_now),4*3600000);
  }
  await db.exec('rollback');
  await login('admin');
  await query('delete from club_members where user_id=$1',[bob]);
  await login(bob);
  await denied(rival());
  await login('admin');
  await query('update club_installed_assets set enabled=false');
  await login(alice);
  await denied(call('day', club));
  await denied(call('own', club, day.id));
  assert.equal((await query('select id from lockbox_locks')).length, 0);
  console.log(
    'PASS • membership, isolated days, preserved history, valid mazes, secret redaction, atomic turns, retries, scoring, expiry and disabled asset',
  );
} finally {
  await db.close();
}
