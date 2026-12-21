// Disposable PostgreSQL with synthetic identities. No Supabase credentials or club data.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const db = new PGlite();
const migration = name => readFileSync(new URL('../supabase/migrations/' + name, import.meta.url), 'utf8');
const id = () => crypto.randomUUID();
const [club, other, alice, bob, outsider, oldKey, key] = Array.from({ length: 7 }, id);
const origin = Date.parse('2025-11-02T04:00:00Z') / 60000;
const state = minute => ({ minute, syncedAt: (origin + minute) * 60000,
  calendar: { origin, zone: 'America/New_York' }, colony: { supplies: 10 }, survivors: [] });
const dispatch = { kind: 'dispatch', minute: 90, mission_id: 'ferry', dispatch_id: '1',
  outcome: 'Clean success', crew: 1, assistants: 1, tier: 2, min_crew: 1, max_crew: 2, supplies: 9,
  desk_minutes: 3, return_failed: false };
const night = { kind: 'night', minute: 150, supplies: 10, base_cost: 2, due: 0, paid: 0,
  production: 1, shortage: 0, levels: [2, 8] };
const action = { type: 'join', missionId: 'ferry', role: 'talk' };
const rows = async (sql, args = []) => (await db.query(sql, args)).rows;
const one = async (sql, args) => (await rows(sql, args))[0];
const asRole = (role, sql, args = []) => db.transaction(async tx => {
  await tx.exec('set local role ' + role);
  return (await tx.query(sql, args)).rows;
});
const commitSql = 'select public.vacancy_commit_v2($1,$2,$3,$4,$5,$6,$7) as result';
const commit = async (revision, minute, events = [], request = null, actor = alice,
  data = request ? action : null, home = club) => {
  const bindings = [home, actor, revision, state(minute), request, data, JSON.stringify(events)];
  return (await asRole('service_role', commitSql, bindings))[0].result;
};
const denied = promise => assert.rejects(promise, { code: '42501' });
const totals = () => one(`
  select revision::int,
    (select count(*)::int from vacancy_action_receipts where club_id=$1) receipts,
    (select count(*)::int from vacancy_observations where club_id=$1) events
  from vacancy_colonies where club_id=$1`, [club]);

try {
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create schema auth;
    create function auth.uid() returns uuid language sql as $$ select null::uuid $$;
    create function current_user_club_id() returns uuid language sql as $$ select null::uuid $$;
    create function dh_visible_member(uuid) returns boolean language sql as $$ select true $$;
    create function dh_visible_club(uuid) returns boolean language sql as $$ select true $$;
    create table clubs (id uuid primary key, status text, settings jsonb);
    create table club_members (club_id uuid, user_id uuid);
    create table platform_assets (id uuid primary key default gen_random_uuid(), slug text, is_active boolean);
    create table club_installed_assets (club_id uuid, asset_id uuid, enabled boolean, visible_to_members boolean);
    create table dh_private_accounts (workspace_id uuid, user_id uuid);
    grant select, update on all tables in schema public to service_role;
    insert into clubs values ('${club}', 'active', '{}'), ('${other}', 'active', '{}');
    insert into club_members values ('${club}', '${alice}'), ('${club}', '${bob}'), ('${other}', '${outsider}');
    insert into platform_assets (slug, is_active) values ('vacancy', true);
    insert into club_installed_assets select c.id, a.id, true, true from clubs c cross join platform_assets a;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  `);
  await db.exec(migration('20261212090000_vacancy_colony.sql'));
  await asRole('service_role', 'select vacancy_commit_v1($1,$2,$3,$4,$5,$6)',
    [club, alice, 0, state(0), oldKey, action]);
  await db.exec(migration('20261221170000_vacancy_observations.sql'));

  assert.equal((await one('select accepted_at from vacancy_action_receipts where request_id=$1', [oldKey])).accepted_at, null);
  assert.equal((await one("select relrowsecurity from pg_class where oid='public.vacancy_observations'::regclass")).relrowsecurity, true);
  for (const role of ['anon', 'authenticated']) {
    await denied(asRole(role, 'select * from vacancy_action_receipts'));
    await denied(asRole(role, 'select * from vacancy_observations'));
    await denied(asRole(role, 'insert into vacancy_observations default values'));
    await denied(asRole(role, commitSql, [club, alice, 1, state(5), key, action, '[]']));
  }
  await denied(commit(1, 4, [], key, outsider));
  await db.query('update club_installed_assets set visible_to_members=false where club_id=$1', [club]);
  await denied(commit(1, 4, [], key));
  await db.query('update club_installed_assets set visible_to_members=true where club_id=$1', [club]);
  assert.deepEqual(await totals(), {revision: 1, receipts: 1, events: 0});

  // Two clients can submit the same key. PGlite serializes these calls, so exercise
  // both the replay check and the stale-revision branch explicitly.
  const accepted = await Promise.all([commit(1, 10, [], key), commit(1, 10, [], key)]);
  assert.deepEqual(accepted.sort(), ['replayed', 'saved']);
  const stamp = async () => (await one('select accepted_at::text as stamp from vacancy_action_receipts where request_id=$1', [key])).stamp;
  const first = await stamp();
  assert.ok(first && (await one("select abs(extract(epoch from (clock_timestamp() - $1::timestamptz))) < 60 as recent", [first])).recent);
  assert.equal(await commit(1, 150, [dispatch, night], id(), bob), 'conflict');
  await assert.rejects(commit(2, 150, [dispatch], key, alice, {type: 'leave'}), { code: '22023' });
  assert.deepEqual(await totals(), {revision: 2, receipts: 2, events: 0});

  // Bad observations must fail the entire transaction, including the accepted-action receipt.
  const retry = id();
  await assert.rejects(commit(2, 150, [dispatch, {...night, kind: 'invalid'}], retry), { code: '23514' });
  assert.deepEqual(await totals(), {revision: 2, receipts: 2, events: 0});
  // An offline catch-up has no request ID. Two clients observe the same settlement.
  const catchup = await Promise.all([commit(2, 150, [dispatch, night]), commit(2, 150, [dispatch, night], null, bob)]);
  assert.deepEqual(catchup.sort(), ['conflict', 'saved']);
  assert.deepEqual(await totals(), {revision: 3, receipts: 2, events: 2});
  const events = await rows('select * from vacancy_observations where club_id=$1 order by occurred_at', [club]);
  // Both map to 01:30 at the fall clock change. The actual instants differ by an hour.
  for (const [index, event] of events.entries()) {
    const input = [dispatch, night][index];
    assert.equal(event.kind, input.kind);
    assert.equal(event.occurred_at.getTime(), state(input.minute).syncedAt);
    assert.ok(event.recorded_at > event.occurred_at);
  }
  assert.equal(events[0].crew, 1);
  assert.equal(events[0].assistants, 1);
  assert.equal(events[0].outcome, dispatch.outcome);
  assert.equal(events[0].desk_minutes, 3);
  assert.equal(events[0].return_failed, false);
  assert.equal(events[1].base_cost, 2);
  assert.deepEqual(events[1].levels, [2, 8]);
  assert.equal(events[1].paid, 0);
  assert.equal(events[1].production, 1);
  assert.equal(await commit(3, 151, [], retry), 'saved');
  assert.equal(await commit(3, 151, [dispatch], retry), 'replayed');
  assert.equal(await stamp(), first);
  assert.deepEqual(await totals(), {revision: 4, receipts: 3, events: 2});
  // Use the true second acceptance as the edge of adjacent reporting windows.
  // No backfill, duplicate or sync can inflate either count.
  const split = await one(`with boundary as (
    select accepted_at as at from vacancy_action_receipts where request_id=$1
  )
  select count(*) filter(where accepted_at < at)::int as earlier,
    count(*) filter(where accepted_at >= at)::int as later,
    count(*) filter(where accepted_at is null)::int as legacy
  from vacancy_action_receipts cross join boundary where club_id=$2`, [retry, club]);
  assert.deepEqual(split, { earlier: 1, later: 1, legacy: 1 });
  // A new request ID cannot create a second record of a settled dispatch.
  await assert.rejects(commit(4, 155, [dispatch], id()), { code: '23505' });
  assert.deepEqual(await totals(), {revision: 4, receipts: 3, events: 2});
  // Club scope applies to identifiers too.
  assert.equal(await commit(0, 150, [dispatch], key, outsider, action, other), 'saved');
  assert.deepEqual(await totals(), {revision: 4, receipts: 3, events: 2});
  assert.equal(await commit(4, 170, [
    {kind: 'project', minute: 160, supplies: 8, spent: 2},
    {kind: 'expired', minute: 170, supplies: 8},
  ]), 'saved');
  const extra = await rows('select kind, supplies, spent from vacancy_observations where club_id=$1 and revision=5 order by event_no', [club]);
  assert.deepEqual(extra, [
    { kind: 'project', supplies: 8, spent: 2 },
    { kind: 'expired', supplies: 8, spent: null },
  ]);
  console.log('Vacancy observations passed. Legacy receipts, deduplication, settlement time, rollback and club isolation verified.');
} finally {
  await db.close();
}
