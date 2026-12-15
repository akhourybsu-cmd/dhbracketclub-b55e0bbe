// Run from the repository root. Exercise the public RPCs in an isolated PGlite
// database, including PostgREST header negotiation and the real admission limit.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createDeepClaimDatabase, fixtureId, DEEP_CLAIM_ACTORS as actors } from './fixtures/deep-claim-db.mjs';

const fixture = await createDeepClaimDatabase({ tutorial: true });
const { db } = fixture;
const modern = 'dh-deep-claim/night-v1';
const headers = version => db.query("select set_config('request.headers',$1,false)", [JSON.stringify({ 'x-client-info': version })]);
const alternate = id => '{' + id + '}'; // Legal PostgreSQL UUID spelling, invalid saved client reference.
const phase = (s, job) => s.expeditions.find(e => e.id === job.id)?.status;
const events = (s, kind) => s.management.events.filter(e => e.kind === kind);

async function company(user) {
  const rpc = (name, args = {}) => fixture.rpc(user, 'dc_' + name, args);
  const get = () => rpc('get');
  const start = await rpc('bootstrap', { p_name: 'West Drift', p_request_id: randomUUID() });
  const id = start.company.id;
  const worker = name => start.workers.find(w => w.name.startsWith(name + ' ')).id;
  // Seed just the entitlement, cash and single saved crew for each owner.
  await db.query('update public.dc_companies set office_level=2, cash=600 where id=$1', [id]);
  await db.query('insert into public.dc_managers(company_id,level) values($1,1)', [id]);
  const crew = { team_id: randomUUID(), worker_ids: [worker('Mara')], starts: 2, minutes: [20] };
  await db.query("insert into public.dc_teams(id,company_id,name,badge,worker_ids,mode) values($1,$2,'West','pick',$3,'extract')",
    [crew.team_id, id, crew.worker_ids]);
  const policy = {
    version: 1, mode: 'available', crews: [crew], sites: [[49,2],[47,3]], priority: ['iron_ore','quartz'],
    allow_other_materials: false, max_elapsed_minutes: 360, max_spend: 13, cash_floor: 25, energy_floor: 1,
    storage_headroom: 5, max_delay_risk_bps: 1000, store_order_cargo: true, store_extra_job_ids: [],
  };
  const preview = (changes = {}, owner = id) => rpc('shift_preview', {
    p_action: 'sign_order', p_payload: { policy: { ...policy, ...changes } }, p_company_id: owner,
  });
  const command = (action, payload, revision, owner = id) => rpc('shift_command', {
    p_action: action, p_payload: payload, p_expected_revision: revision, p_request_id: randomUUID(), p_company_id: owner,
  });
  async function sign(changes = {}) {
    const quote = await preview(changes);
    assert.ok(quote.allowed, JSON.stringify(quote.reasons));
    const signed = await command('sign_order', { policy: { ...policy, ...changes }, review_hash: quote.review_hash }, quote.revision);
    assert.equal(signed.management.order.status, 'working');
    const job = signed.expeditions.find(e => e.status === 'active' && e.worker_ids.includes(worker('Mara')));
    assert.ok(job);
    return { signed, job };
  }
  async function manual() {
    const work = await rpc('dispatch_operation', {
      p_request_id: randomUUID(), p_expected_revision: (await get()).revision,
      p_worker_ids: [worker('Ivo')], p_mode: 'extract', p_target_x: 47, p_target_y: 2,
      p_duration_minutes: 60, p_infrastructure_key: null, p_tutorial: false,
    });
    return work.expeditions.find(e => e.status === 'active' && e.worker_ids.includes(worker('Ivo')));
  }
  async function finish(job) {
    const seconds = Math.ceil((Date.parse(job.completes_at) - Date.parse(job.started_at)) / 1000);
    await fixture.advanceJob(user, job.id, seconds + 1);
    return get();
  }
  const stop = s => command('stop_order', { order_id: s.management.order.id, revoke_storage: true }, s.revision);
  return { id, crew, rpc, get, preview, command, sign, manual, finish, stop };
}

try {
  for (const migration of ['20261216010000_deep_claim_shift_engine', '20261216020000_deep_claim_shift_teams', '20261216030000_deep_claim_shift_orders']) {
    await db.exec(await readFile('supabase/migrations/' + migration + '.sql', 'utf8'));
  }
  await fixture.applyPendingMigrations();
  await db.exec('update public.dc_shift_flags set purchases=true, automation=true, office4=true');
  await headers(modern);
  const a = await company(actors.alex);
  const b = await company(actors.other);
  await assert.rejects(a.preview({}, b.id), { code: '42501' });
  await assert.rejects(a.command('delete_team', { team_id: a.crew.team_id }, (await a.get()).revision, b.id), { code: '42501' });
  for (const crew of [{ ...a.crew, team_id: alternate(a.crew.team_id) }, { ...a.crew, worker_ids: a.crew.worker_ids.map(alternate) }]) {
    await assert.rejects(a.preview({ crews: [crew] }), /saved crews/);
  }
  await headers('supabase-js-web/2');
  assert.ok(!Object.hasOwn(await a.get(), 'management'));
  await headers(modern);
  const extra = await a.manual();
  await assert.rejects(a.preview({ store_extra_job_ids: [alternate(extra.id)] }), /storage permissions/);
  const { signed, job } = await a.sign({ crews: [{ ...a.crew, starts: 1 }], store_extra_job_ids: [extra.id] });
  await headers(undefined);
  await assert.rejects(a.get(), /Update Deep Claim/);
  await assert.rejects(a.rpc('upgrade', {
    p_building_key: 'warehouse', p_expected_revision: signed.revision, p_request_id: randomUUID(),
  }), /Update Deep Claim/);
  await headers(modern);
  const current = await a.get();
  assert.equal(current.revision, signed.revision);
  assert.equal(current.company.cash, signed.company.cash);
  console.log('PASS company binding, canonical policy IDs, cached client response and rollback');

  const waiting = await a.finish(job);
  assert.equal(waiting.management.order.status, 'wrapping');
  assert.equal(phase(waiting, extra), 'active');
  const done = await a.finish(extra);
  assert.equal(done.management.order.status, 'complete');
  assert.equal(phase(done, extra), 'collected');
  assert.equal(events(done, 'store').filter(e => e.job_id === extra.id).length, 1);
  assert.deepEqual(done.management.order.stored, waiting.management.order.stored);
  assert.equal(events(await a.get(), 'store').length, 2);
  console.log('PASS signed storage survives its last managed leg and credits exactly once');

  const optional = await b.manual();
  const single = await b.sign({ crews: [{ ...b.crew, starts: 1 }], store_extra_job_ids: [optional.id] });
  const wrapping = await b.finish(single.job);
  assert.equal((await b.stop(wrapping)).management.order.status, 'stopped');
  const revoked = await b.finish(optional);
  assert.equal(phase(revoked, optional), 'ready');
  assert.equal(events(revoked, 'store').length, 1);
  console.log('PASS owner can revoke outstanding storage after the last managed return');

  const c = await company(actors.casey);
  const pending = await c.sign();
  await db.exec('update public.dc_shift_flags set automation=false; update public.dc_shift_flags set automation=true;');
  const paused = await c.finish(pending.job);
  assert.equal(paused.management.order.status, 'stopped');
  assert.equal(paused.management.order.reason, 'authority_revoked');
  assert.equal(phase(paused, pending.job), 'ready');
  assert.equal(paused.company.cash, pending.signed.company.cash);
  assert.equal(events(paused, 'start').length, 1);
  console.log('PASS restoring the automation flag leaves revoked starts and storage off');

  const d = await company(actors.blair);
  const first = await d.sign();
  await db.query("insert into public.dc_requests select gen_random_uuid(),$1,$2,$3,'fixture','{}'::jsonb,now() from generate_series(1,120)",
    [d.id, actors.club, actors.blair]);
  const next = await d.finish(first.job);
  assert.equal(next.management.order.status, 'working', next.management.order.reason);
  assert.equal(next.management.order.spent, 8);
  assert.equal(events(next, 'start').length, 2);
  assert.equal(events(next, 'start')[0].detail.fee, 2);
  await assert.rejects(d.stop(next), /Too many updates/);
  assert.equal(events(await d.get(), 'start').length, 2);
  console.log('PASS throttled client traffic cannot consume or cancel a scheduled follow-up');
  // Erin belongs to the second club. Disabling that installation must
  // leave Blair's active order alone, even when the asset returns.
  const e = await company(fixtureId(5));
  const running = await e.sign();
  const enable = value => db.query(`update public.club_installed_assets set enabled=$1
    where club_id=$2 and asset_id=(select id from public.platform_assets where slug='deep-claim')`, [value, actors.otherClub]);
  await enable(false);
  await assert.rejects(e.get(), { code: '42501' });
  await enable(true);
  const restored = await e.finish(running.job);
  assert.equal(restored.management.order.reason, 'authority_revoked');
  assert.equal(phase(restored, running.job), 'ready');
  assert.equal(events(restored, 'start').length, 1);
  assert.equal((await d.get()).management.order.status, 'working');
  console.log('PASS re-enabling one club neither restarts its orders nor interrupts another club');

  await fixture.assertSourcesUnchanged();
} finally {
  await fixture.close();
}
