import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

// Run against the shared commissioner fixture (real roles and permission functions).
export async function checkReminderSnapshot({ db, asOwner, actor, id, rpc, insert }) {
  await asOwner(async () => {
    // The commissioner's original test schema predates the additive Lineup column.
    await db.exec("alter table public.drafts add column if not exists draft_format text not null default 'classic'");
    const migration = await readFile(new URL('../../supabase/migrations/20261202102000_draft_commissioner_reminder_snapshot.sql', import.meta.url), 'utf8');
    await db.exec(migration);
  });
  const snapshot = (club = 10, season = 103) => rpc('draft_commissioner_reminder_snapshot', [id(club), id(season)]);
  async function denied(read) {
    await db.exec('savepoint check_permission');
    await assert.rejects(read, error => error.code === '42501');
    await db.exec('rollback to check_permission');
    await db.exec('release check_permission');
  }
  await db.exec('begin');
  try {
    await asOwner(async () => {
      // Break any ambiguity from identical starts_at for the existing season fixtures.
      await db.exec(`update public.draft_seasons set starts_at = '2026-10-01' where id = '${id(100)}';
        update public.draft_seasons set starts_at = '2026-11-01' where id = '${id(103)}';
        update public.draft_seasons set starts_at = '2026-11-30' where id = '${id(102)}'`);
      const room = async (n, topic, config = {}) => insert('drafts', {
        id: id(n), club_id: id(10), created_by: id(1), topic, status: 'in_progress', num_rounds: 3, ...config,
      });
      await room(3000, 'Snake', { current_pick_user_id: id(1) }); // Deliberately stale cached pointer.
      await room(3001, 'Live snake', { is_live: true, clock_paused_at: '2026-11-30T12:00:00Z' });
      await room(3002, 'Lineup', { draft_format: 'lineup', current_pick_user_id: id(1) });
      await room(3003, 'Closed', { status: 'cancelled' });
      await room(3004, 'Nobody seated yet');
      await room(3005, 'Board filled', { num_rounds: 1 });
      await room(3006, 'Former club member');
      await room(3007, 'Hidden creator', { created_by: id(7) });
      await room(3008, 'Clock stopped', { is_live: true });
      await room(3010, 'Lineup desk awaiting repair', { draft_format: 'lineup', current_pick_user_id: id(2) });
      await room(3009, 'Order pending', { status: 'setup', is_live: true, current_pick_user_id: id(1) });
      for (const n of [3000, 3001, 3002, 3005, 3006, 3008, 3010]) {
        const users = n === 3006 ? [4, 1] : [1, 2];
        for (const [index, user] of users.entries()) await insert('draft_participants', {
          club_id: id(10), draft_id: id(n), user_id: id(user), pick_order: index + 1,
        });
      }
      for (const n of [3000, 3001, 3005]) {
        await insert('draft_picks', { club_id: id(10), draft_id: id(n), user_id: id(1), round: 1, pick_number: 1, pick_text: 'Pick one' });
      }
      for (const n of [3000, 3005]) {
        await insert('draft_picks', { club_id: id(10), draft_id: id(n), user_id: id(2), round: 1, pick_number: 2, pick_text: 'Pick two' });
      }
      await insert('draft_skips', { club_id: id(10), draft_id: id(3001), user_id: id(2), round: 1, pick_number: 2 });
    });
    const result = await snapshot();
    const at = n => result.rows.find(row => row.draftId === id(n));
    assert.ok(Number.isFinite(Date.parse(result.generatedAt)));
    assert.deepEqual(at(3000), { draftId: id(3000), topic: 'Snake', format: 'classic', status: 'on_clock', pickerName: 'Member 2', round: 2, pickNumber: 3 });
    assert.deepEqual(at(3001), { draftId: id(3001), topic: 'Live snake', format: 'live', status: 'paused', pickerName: 'Member 2', round: 2, pickNumber: 3 });
    assert.deepEqual(at(3002), { draftId: id(3002), topic: 'Lineup', format: 'lineup', status: 'on_clock', pickerName: 'Member 1', round: 1, pickNumber: 1 });
    assert.equal(at(3008).status, 'on_clock', 'Disabling a live timer still permits a pick');
    for (const [n, status] of [[3004, 'unassigned'], [3005, 'finishing'], [3006, 'unassigned'], [3009, 'lobby'], [3010, 'unassigned']]) {
      assert.equal(at(n).status, status);
      assert.equal(at(n).pickerName, null);
      assert.equal(at(n).pickNumber, null);
    }
    for (const n of [200, 211, 3003, 3007]) assert.equal(at(n), undefined);
    await denied(() => snapshot(11, 101)); // Other club and season.
    await denied(() => snapshot(11, 103)); // Mixed active club and legitimate season.
    await denied(() => snapshot(10, 100)); // A different, still operational office.
    await denied(() => snapshot(10, 102)); // Newer archived seat doesn't outrank a live season.

    await actor(2); await denied(snapshot);
    await actor(3); assert.equal((await snapshot()).rows.length, result.rows.length); // Active-club app admin.
    await actor(6); await denied(snapshot); // Outside app admin.
    await db.exec('set role anon'); await denied(snapshot);

    await asOwner(async () => {
      await db.exec(`update public.draft_seasons set status = 'complete' where club_id = '${id(10)}';
        insert into public.drafts (club_id, created_by, topic, status)
        select '${id(10)}','${id(1)}','Lobby ' || n,'setup' from generate_series(1,1005) n`);
    });
    await actor(1);
    await denied(snapshot);
    assert.equal((await snapshot(10, 102)).rows.length, result.rows.length + 1005, 'All open drafts between seasons, including beyond the REST row cap');
    await asOwner(async () => {
      await db.exec(`update public.drafts set status='complete' where club_id='${id(10)}'`);
    });
    assert.deepEqual((await snapshot(10, 102)).rows, []);
  } finally {
    await db.exec('rollback');
    await actor(1);
  }
}
