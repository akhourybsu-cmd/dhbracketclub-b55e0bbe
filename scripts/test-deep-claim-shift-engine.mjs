// Isolated PostgreSQL, real DH Feats and inbox triggers. No external services.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createDeepClaimFeatsDatabase } from './fixtures/deep-claim-feats-db.mjs';

const env = await createDeepClaimFeatsDatabase();
const { db } = env;
const user = env.id(1);
const rpc = (action, args) => env.rpc(user, action, args);
const one = async (sql, args = []) => (await db.query(sql, args)).rows[0];
try {
  await db.exec(await readFile('supabase/migrations/20261102080000_deep_claim_training_journal.sql', 'utf8'));
  const initial = await rpc('dc_bootstrap', { p_name: 'Lantern Hill', p_request_id: randomUUID() });
  const c = initial.company.id;
  await db.exec(await readFile('supabase/migrations/20261216010000_deep_claim_shift_engine.sql', 'utf8'));
  await db.query("select set_config('test.user',$1,false)", [user]);
  const read = async (sql, args = []) => (await one(sql, [c, ...args])).value;
  const incoming = () => read('select dc_shift_incoming($1) as value');
  const store = (job, time) => read('select dc_shift_store($1,$2,coalesce($3,clock_timestamp())) as value', [job, time ?? null]);
  const settle = time => read('select dc_shift_settle($1,$2) as value', [time]);
  const worker = initial.workers.find(w => w.name === 'Ivo Vale').id;
  const start = (y, time, child) => read('select dc_shift_dispatch($1,$2,47,$3,20,$4,$5) as value', [[worker], y, time, child]);
  const workerState = async () => one('select energy,xp from dc_workers where id=$1', [worker]);
  const stock = key => read('select quantity as value from dc_inventory where company_id=$1 and resource_key=$2', [key]);
  const hall = () => read('select count(*)::int as value from dc_notification_events where company_id=$1 and kind=\'crew\'');
  const inbox = async () => (await one("select count(*)::int n from notifications where user_id=$1 and type='deep_claim'", [user])).n;
  const permissions = await one(`select count(*)::int n, bool_or(has_function_privilege('authenticated',oid,'execute')
    or has_function_privilege('anon',oid,'execute')) as exposed from pg_proc where proname like 'dc_shift_%'`);
  assert.equal(permissions.exposed, false);
  assert.equal(permissions.n, 6);
  await assert.rejects(env.actorQuery(user, 'select dc_shift_incoming($1)', [c]), /permission denied/);
  await assert.rejects(settle('infinity'), /Invalid shift instant/);
  // Isolated historical company, on the 25-hour day before a weekly boundary.
  await db.query(`update dc_companies set energy_day='2024-11-02',energy_reset_at='2024-11-03T04:00Z' where id=$1`, [c]);
  await db.query(`update dc_notification_state set eligible_after='2024-11-01T00:00Z' where company_id=$1`, [c]);
  await db.query(`insert into dc_social_preferences(company_id,standings_enabled) values($1,true)
    on conflict(company_id) do update set standings_enabled=true`, [c]);
  await settle('2024-11-03T04:00Z');
  assert.equal(await read("select energy_reset_at='2024-11-04T05:00Z' as value from dc_companies where id=$1"), true);
  const child = randomUUID();
  const first = await start(2, '2024-11-04T04:35Z', child);
  assert.equal(await start(2, '2024-11-04T04:35Z', child), first);
  await assert.rejects(start(3, '2024-11-04T04:35Z', child), /Request identity already used/);
  assert.equal(await incoming(), 12);
  await settle('2024-11-04T04:54:59Z');
  assert.equal(await incoming(), 12);
  await assert.rejects(store(first, '2024-11-04T04:54:59Z'), /not returned/);
  await settle('2024-11-04T04:55Z');
  assert.equal(await incoming(), 0);
  assert.deepEqual(await store(first, '2024-11-04T04:55Z'), { tin_ore: 12 });
  assert.deepEqual(await store(first, '2024-11-04T04:55Z'), {});
  const second = await start(3, '2024-11-04T04:55Z', randomUUID());
  assert.deepEqual(await workerState(), { energy: 4, xp: 12 });
  assert.equal(await incoming(), 8);
  await settle('2024-11-04T05:00Z');
  assert.deepEqual(await workerState(), { energy: 6, xp: 12 });
  await settle('2024-11-04T05:15Z');
  await settle('2024-11-04T05:15Z');
  assert.equal(await hall(), 2);
  assert.equal(await inbox(), 0);
  assert.deepEqual(await workerState(), { energy: 6, xp: 24 });
  // Half of the eight quartz fits. A retry with no room must transfer nothing.
  await db.query("update dc_inventory set quantity=104 where company_id=$1 and resource_key='stone'", [c]);
  assert.deepEqual(await store(second, '2024-11-04T05:15Z'), { quartz: 4 });
  assert.deepEqual(await store(second, '2024-11-04T05:15Z'), {});
  const snapshot = await rpc('dc_get');
  assert.equal(snapshot.company.cash, 176);
  assert.deepEqual(snapshot.expeditions.find(j => j.id === second).cargo, { quartz: 4 });
  assert.equal(await inbox(), 1);
  assert.equal((await one("select dc_feat_metrics_v5($1)->>'deep_claim_shifts' as shifts", [user])).shifts, '2');
  const week = day => read(`select (dc_standings_v5(club_id,'weekly_mining_value',dc_club_week_v5(club_id,$2))->0->>'value')::int as value from dc_companies where id=$1`, [day]);
  assert.equal(await week('2024-11-04T04:55Z'), 120);
  assert.equal(await week('2024-11-04T05:15Z'), 96);
  await db.query("update dc_inventory set quantity=0 where company_id=$1 and resource_key='stone'", [c]);
  const collect = { p_job_id: second, p_request_id: randomUUID() };
  await rpc('dc_collect', collect);
  await rpc('dc_collect', collect);
  assert.equal(await stock('quartz'), 8);
  assert.equal(await inbox(), 1);
  console.log('PASS private access, historical v7, retry identity, DST, XP, partial loads, weekly value and coalesced inbox');

  // Exercise current production and explicitly reviewed gear alongside mining.
  await db.query("update dc_companies set smeltery_level=1 where id=$1", [c]);
  await db.query(`update dc_inventory set quantity=case resource_key when 'copper_ore' then 20 when 'coal' then 4 when 'stone' then 4 when 'copper_bar' then 1 else 0 end where company_id=$1`, [c]);
  const produce = async (key, batches) => {
    const result = await rpc('dc_start_production', {
      p_recipe_key: key, p_batches: batches, p_expected_revision: (await rpc('dc_get')).revision, p_request_id: randomUUID(),
    });
    return result.production_jobs.find(j => j.recipe_key === key);
  };
  const bars = await produce('smelt_copper', 2);
  const pick = await produce('craft_copper_pickaxe', 1);
  assert.equal(await incoming(), 4);
  const intro = await rpc('dc_dispatch_operation', {
    p_worker_ids: [worker], p_mode: 'extract', p_target_x: 47, p_target_y: 1, p_duration_minutes: 20,
    p_tutorial: true, p_infrastructure_key: null, p_expected_revision: (await rpc('dc_get')).revision, p_request_id: randomUUID(),
  });
  assert.equal(await incoming(), 26);
  const induction = intro.expeditions.find(j => j.tutorial);
  await env.advanceJob(user, induction.id, induction.duration_seconds);
  await env.advanceProduction(user, bars.id, bars.duration_seconds);
  await env.advanceProduction(user, pick.id, pick.duration_seconds);
  await rpc('dc_get');
  assert.equal(await incoming(), 0);
  await db.query("update dc_inventory set quantity=118 where company_id=$1 and resource_key='stone'", [c]);
  assert.deepEqual(await store(bars.id), { copper_bar: 2 });
  assert.deepEqual(await store(bars.id), {});
  assert.deepEqual(await store(pick.id), {});
  const manual = await rpc('dc_collect_production', { p_job_id: pick.id, p_request_id: randomUUID() });
  assert.equal(manual.equipment.length, 1);
  assert.deepEqual(manual.production_jobs.find(j => j.id === bars.id).outputs, { copper_bar: 2 });
  await db.query("update dc_inventory set quantity=0 where company_id=$1 and resource_key='stone'", [c]);
  await rpc('dc_collect_production', { p_job_id: bars.id, p_request_id: randomUUID() });
  assert.equal(await stock('copper_bar'), 4);
  assert.deepEqual(await store(induction.id), { coal: 10, stone: 12 });
  const explore = await rpc('dc_dispatch_operation', {
    p_worker_ids: [worker], p_mode: 'explore', p_target_x: 47, p_target_y: 4, p_duration_minutes: 20,
    p_tutorial: false, p_infrastructure_key: null, p_expected_revision: (await rpc('dc_get')).revision, p_request_id: randomUUID(),
  });
  const active = explore.expeditions.find(j => j.status === 'active');
  const capacity = (await one("select (content#>>'{quote,cargo_capacity}')::int as value from dc_plans where job_id=$1", [active.id])).value;
  assert.equal(await incoming(), capacity);
  await env.assertSourcesUnchanged();
  console.log('PASS public carrying bounds, induction, partial production, equipment exclusion, reviewed collection');
} finally {
  await env.close();
}
