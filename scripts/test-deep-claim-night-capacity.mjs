// A14. Two managed and two manual crews on a real paid Office IV.
// Isolated companies and a controllable server clock. No production clocks or accounts.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createDeepClaimDatabase, DEEP_CLAIM_ACTORS as actors } from './fixtures/deep-claim-db.mjs';

const fixture = await createDeepClaimDatabase({ tutorial:true });
const { db } = fixture;
const active = s => s.expeditions.filter(j => j.status === 'active');
const ready = s => s.expeditions.filter(j => j.status === 'ready');
const count = items => items.reduce((a,n) => a+n,0);
const clock = minute => db.query("select set_config('test.clock',$1,false)",[new Date(Date.parse('2026-12-15T15:00Z')+minute*60000).toISOString()]);

async function install() {
  for (const name of ['16010000_deep_claim_shift_engine','16020000_deep_claim_shift_teams','16030000_deep_claim_shift_orders']) {
    await db.exec(await readFile('supabase/migrations/202612'+name+'.sql','utf8'));
  }
  const definitions = await db.query(`select pg_get_functiondef(oid) def from pg_proc
    where pronamespace='public'::regnamespace and prokind='f' and proname like 'dc_%' and prosrc like '%clock_timestamp()%'`);
  for (const { def } of definitions.rows) {
    await db.exec(def.replaceAll('clock_timestamp()',"(current_setting('test.clock')::timestamptz)"));
  }
  await fixture.applyPendingMigrations();
}

async function exercise(user, revoke) {
  await clock(0);
  await db.exec('update dc_shift_flags set purchases=true,automation=true,office4=true');
  const call = (name,args={}) => fixture.rpc(user,name,args);
  const get = () => call('dc_get');
  const write = async (name,args) => call(name,{...args,p_expected_revision:(await get()).revision,p_request_id:randomUUID()});
  const start = await call('dc_bootstrap',{p_name:'Four Lamps',p_request_id:randomUUID()});
  const c = start.company.id;
  const request = (action,payload) => ({p_company_id:c,p_action:action,p_payload:payload});
  const change = (action,payload) => write('dc_shift_command',request(action,payload));
  const dispatch = (id,x,y,minutes,tutorial=false) => write('dc_dispatch_operation',{
    p_worker_ids:[id],p_mode:'extract',p_target_x:x,p_target_y:y,p_duration_minutes:minutes,
    p_infrastructure_key:null,p_tutorial:tutorial,
  });
  const first = await dispatch(start.workers[0].id,47,1,20,true);
  await clock(1);
  await call('dc_collect',{p_job_id:active(first)[0].id,p_request_id:randomUUID()});

  // Prime only pre-existing campaign unlocks. Pay Office IV, both hires and
  // every job through normal authenticated RPCs against production SQL.
  await db.query('update dc_companies set office_level=3,quarters_level=3,cash=6000 where id=$1',[c]);
  await db.query(`insert into dc_research_orders(company_id,research_key,definition_snapshot,cash_cost,inputs,started_at,completes_at,completed_at)
    values($1,'workforce_2','{"duration_seconds":60}',1,'{}','2026-12-14T12:00Z','2026-12-14T12:01Z','2026-12-14T12:01Z')`,[c]);
  await db.query('insert into dc_managers(company_id,level) values($1,2)',[c]);
  const expanded = await change('upgrade_office',{});
  assert.deepEqual([expanded.company.crew_slots,expanded.company.cash,expanded.company.worker_capacity],[4,2400,12]);
  const hires = expanded.candidates.slice(0,2);
  const staff = await change('hire_team',{candidate_ids:hires.map(person=>person.id),name:'East Loft',badge:'cart'});
  assert.equal(staff.company.cash,2400-count(hires.map(person=>person.hire_cost)));
  assert.equal(staff.workers.length,5);
  const ids = [...start.workers,...hires].map(w=>w.id);
  const crews=[];
  for (let i=0;i<2;i++) {
    const name = 'West '+(i+1);
    const worker_ids=[ids[i]];
    const saved=await change('save_team',{name,worker_ids,badge:'lamp',mode:'extract'});
    crews.push({team_id:saved.management.teams.find(t=>t.name===name).id,worker_ids,starts:1,minutes:[i===0?20:60]});
  }
  const policy = {version:1,mode:'available',crews,sites:[[50,1],[47,2]],priority:['copper_ore','tin_ore'],
    quotas:{},allow_other_materials:false,max_elapsed_minutes:360,max_spend:100,cash_floor:25,energy_floor:0,
    storage_headroom:5,max_delay_risk_bps:10000,gear_floor:0,store_order_cargo:true,store_extra_job_ids:[]};
  const quote = await call('dc_shift_preview',request('sign_order',{policy}));
  assert.equal(quote.allowed,true,JSON.stringify(quote.reasons));
  const signed = await change('sign_order',{policy,review_hash:quote.review_hash});
  assert.equal(signed.management.order.status,'working');
  assert.deepEqual(signed.management.order.starts,[1,1]);
  assert.equal(active(signed).length,2);
  assert.equal(signed.company.cash,staff.company.cash-quote.cost);
  const managed = new Set(active(signed).map(j=>j.id));
  await dispatch(ids[2],49,2,60);
  const full = await dispatch(ids[3],46,1,180);
  const jobs = active(full);
  assert.equal(jobs.length,4);
  assert.equal(new Set(jobs.flatMap(j=>j.worker_ids)).size,4);
  assert.ok(jobs.every(j=>j.wages>0));
  assert.equal(full.company.cash,staff.company.cash-count(jobs.map(j=>j.wages)));
  const reservations = async () => (await db.query('select job_id from dc_reservations where company_id=$1',[c])).rows.map(r=>r.job_id).sort();
  assert.deepEqual(await reservations(),jobs.map(j=>j.id).sort());
  const energies = s => s.workers.map(w=>[w.id,w.energy,w.assigned_job_id]);
  await assert.rejects(dispatch(ids[4],47,3,20),/occupied|crew slots/);
  const retry = await get();
  assert.deepEqual(energies(retry),energies(full));
  assert.equal(retry.company.cash,full.company.cash);
  assert.equal(retry.revision,full.revision);
  assert.deepEqual(await reservations(),jobs.map(j=>j.id).sort());

  await db.exec('update dc_shift_flags set purchases=false,office4=false,automation='+(!revoke));
  const snapshot = await get();
  assert.equal(snapshot.management.office4,false);
  assert.equal(snapshot.company.crew_slots,4);
  assert.equal(active(snapshot).length,4);
  assert.equal(snapshot.management.manager_level,2);
  assert.equal(snapshot.management.order.status,revoke ? 'stopped' : 'working');
  if (revoke) {
    await db.exec('update dc_shift_flags set automation=true');
    assert.equal((await get()).management.order.status,'stopped');
  }
  // The 20m job returns first. Check the remaining jobs by frozen identities
  // rather than positions in the response list.
  await clock(32);
  const partial = await get();
  const remaining = jobs.filter(j=>j.duration_minutes!==20);
  assert.equal(active(partial).length,3);
  for (const job of remaining) {
    assert.equal(partial.workers.find(w=>w.id===job.worker_ids[0]).assigned_job_id,job.id);
    assert.deepEqual(active(partial).find(j=>j.id===job.id).target,job.target);
  }
  assert.deepEqual(await reservations(),remaining.map(j=>j.id).sort());
  assert.equal(ready(partial).length,revoke ? 1 : 0);
  await clock(241);
  const home = await get();
  assert.equal(active(home).length,0);
  assert.ok(home.workers.every(w=>w.assigned_job_id===null));
  assert.deepEqual(await reservations(),[]);
  assert.equal(home.management.order.status,revoke ? 'stopped' : 'complete');
  assert.deepEqual(ready(home).map(j=>j.id).sort(),jobs.filter(j=>revoke || !managed.has(j.id)).map(j=>j.id).sort());
  const loads={job_ids:ready(home).map(j=>j.id)};
  const receipt=await call('dc_shift_preview',request('store_ready',loads));
  assert.equal(receipt.allowed,true);
  const batch={...request('store_ready',{...loads,review_hash:receipt.review_hash}),p_expected_revision:receipt.revision,p_request_id:randomUUID()};
  const end=await call('dc_shift_command',batch);
  const repeated=await call('dc_shift_command',batch);
  assert.equal(end.company.cash,full.company.cash);
  assert.equal(end.company.crew_slots,4);
  assert.equal(ready(end).length,0);
  assert.deepEqual(repeated.resources,end.resources);
  assert.equal(repeated.revision,end.revision);
  for (const {target} of jobs) {
    const tile = s => s.world.tiles.find(t=>t.x===target.x && t.y===target.y);
    const extracted = tile(staff).remaining-tile(end).remaining;
    const material = tile(staff).material;
    assert.ok(extracted>0);
    assert.equal(end.resources[material]-staff.resources[material],extracted);
  }
  console.log('PASS A14 · two managed + two manual, fifth blocked, four identities, stock and Office IV preserved · '+(revoke?'automation withdrawn':'automatic return'));
}

try {
  await install();
  await exercise(actors.alex,false);
  await exercise(actors.blair,true);
  await fixture.assertSourcesUnchanged();
} finally { await fixture.close(); }
