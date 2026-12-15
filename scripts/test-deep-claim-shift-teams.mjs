// Disposable PostgreSQL-only checks for the private staffing layer, before the command adapter.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createDeepClaimDatabase, DEEP_CLAIM_ACTORS as users } from './fixtures/deep-claim-db.mjs';

const fixture = await createDeepClaimDatabase({ tutorial: true });
const { db, rpc, actorQuery } = fixture;
const one = async (sql, params = []) => (await db.query(sql, params)).rows[0];
const start = user => rpc(user, 'dc_bootstrap', { p_name: 'Copper Hill', p_request_id: randomUUID() });
try {
  await db.exec(await readFile('supabase/migrations/20261216010000_deep_claim_shift_engine.sql', 'utf8'));
  const a = await start(users.alex), b = await start(users.blair);
  await db.query('update public.dc_companies set quarters_level=2 where id=$1',[b.company.id]);
  const c = a.company.id;
  const ids = a.workers.map(w => w.id);
  const current = () => rpc(users.alex, 'dc_get');
  const staff = async () => (await one('select public.dc_shift_staff($1,clock_timestamp()) s', [c])).s;
  const act = async (op, payload) => (await one('select public.dc_shift_staff_action($1,$2,$3,clock_timestamp()) r', [c,op,JSON.stringify(payload)])).r;
  const settings = await readFile('supabase/migrations/20261216020000_deep_claim_shift_teams.sql', 'utf8');
  await db.exec(settings);
  const bStaff = (await one('select public.dc_shift_staff($1,clock_timestamp()) s',[b.company.id])).s;
  assert.ok(bStaff.specialist, 'Existing Quarters II companies receive a specialist without waiting for reset');
  assert.deepEqual((await current()).candidates,a.candidates, 'Legacy applicant IDs/names remain unchanged on rollout');
  assert.deepEqual(await one('select * from public.dc_shift_flags'), {singleton:true,purchases:false,automation:false,office4:false,art:true});
  for (const role of ['anon','authenticated']) {
    for (const table of ['dc_teams','dc_shift_flags','dc_shift_offers']) {
      await assert.rejects(actorQuery(users.alex,'select * from public.'+table,[],role), /permission denied/);
      await assert.rejects(actorQuery(users.alex,'delete from public.'+table,[],role), /permission denied/);
    }
    await assert.rejects(actorQuery(users.alex,'select public.dc_shift_staff($1,now())',[c],role), /permission denied/);
    await assert.rejects(actorQuery(users.alex,"select public.dc_shift_staff_action($1,'upgrade_office','{}',now())",[c],role), /permission denied/);
  }
  const template = { name: 'West No. 3', badge: 'lamp', worker_ids: ids.slice(0,2), mode: 'extract' };
  const save = payload => act('save_team',payload);
  await assert.rejects(save(template),/haul/);
  const sent = await rpc(users.alex,'dc_dispatch_operation',{p_worker_ids:ids,p_target_x:47,p_target_y:1,p_mode:'extract',p_duration_minutes:20,p_tutorial:true,p_infrastructure_key:null,p_expected_revision:a.revision,p_request_id:randomUUID()});
  const job = sent.expeditions[0].id;
  await fixture.advanceJob(users.alex,job,34);
  assert.equal((await current()).expeditions[0].status,'ready');
  assert.equal((await staff()).unlocked,false);
  await rpc(users.alex,'dc_collect',{p_job_id:job,p_request_id:randomUUID()});
  assert.equal((await staff()).unlocked,true);
  for (const change of [{name:'   '},{name:'<line>'},{name:'X'.repeat(25)},{badge:'invalid'},{mode:'auto'},{worker_ids:[]},{worker_ids:[ids[0],ids[0]]},{worker_ids:[ids[0],b.workers[0].id]},{cash:1}]) {
    await assert.rejects(save({...template,...change}));
  }
  const saved = await save(template);
  assert.equal(saved.version,1);
  await assert.rejects(save({...template,name:'west No. 3'}));
  const changed = await save({...template,id:saved.team_id,version:1,worker_ids:[ids[2],ids[0]],mode:null});
  assert.equal(changed.version,2);
  await assert.rejects(save({...template,id:saved.team_id,version:1}));
  await assert.rejects(act('delete_team',{id:saved.team_id,version:1}));
  assert.deepEqual((await staff()).teams[0].worker_ids,[ids[2],ids[0]]);
  assert.equal((await staff()).teams[0].mode,null);
  for (let n=1;n<=5;n++) await save({...template,name:'Crew '+n});
  await assert.rejects(save({...template,name:'No room'}));
  await act('delete_team',{id:saved.team_id,version:2});
  assert.equal((await staff()).teams.length,5);
  console.log('PASS · legacy migration, grants, real collection gate, team capacity, membership and editing');

  const candidates = a.candidates.slice(0,2);
  const cost = candidates.reduce((sum,candidate)=>sum+candidate.hire_cost,0);
  const purchase = { name:'The Lanterns',badge:'rail',candidate_ids:candidates.map(candidate=>candidate.id) };
  const hire = props => act('hire_team',{...purchase,...props});
  const state = async () => one('select cash,(select count(*)::int from public.dc_workers where company_id=$1) workers,(select count(*)::int from public.dc_candidates where company_id=$1 and hired_at is not null) hires,(select count(*)::int from public.dc_teams where company_id=$1) teams from public.dc_companies where id=$1',[c]);
  await db.query('update public.dc_companies set cash=2500,quarters_level=1 where id=$1',[c]);
  assert.equal((await staff()).specialist,null);
  await assert.rejects(hire(),/paused|enabled/);
  await db.exec('update public.dc_shift_flags set purchases=true');
  for (const change of [{candidate_ids:[candidates[0].id,candidates[0].id]}, {candidate_ids:[candidates[0].id,b.candidates[1].id]}, {hire_cost:1}, {name:'Crew 1'}]) {
    const before = await state();
    await assert.rejects(hire(change));
    assert.deepEqual(await state(),before);
  }
  // Fill two spare beds with an ordinary hire and a specialist.
  const ordinary = async id => rpc(users.alex,'dc_hire',{p_candidate_id:id,p_expected_revision:(await current()).revision,p_request_id:randomUUID()});
  await ordinary(a.candidates[2].id);
  await db.query('update public.dc_companies set quarters_level=2 where id=$1',[c]);
  await assert.rejects(act('hire_team',{candidate_ids:[bStaff.specialist.id]}),/applicant/);
  const specialist = (await staff()).specialist;
  assert.equal(specialist.hired,false);
  assert.deepEqual((await staff()).specialist,specialist);
  assert.equal((await current()).candidates.length,3);
  await assert.rejects(ordinary(specialist.id));
  const before = await state();
  await act('hire_team',{candidate_ids:[specialist.id]});
  assert.equal((await staff()).specialist.hired,true);
  assert.equal((await state()).cash,before.cash-specialist.hire_cost);
  await assert.rejects(act('hire_team',{candidate_ids:[specialist.id]}));
  // Simulate a full saved camp except for one bed using this isolated fixture.
  await db.query('update public.dc_companies set quarters_level=1 where id=$1',[c]);
  const oneBed = await state();
  assert.equal(oneBed.workers,5);
  await assert.rejects(hire(),/bed/);
  assert.deepEqual(await state(),oneBed);
  await db.query('update public.dc_companies set quarters_level=2,cash=$2 where id=$1',[c,cost+1]);
  await assert.rejects(hire(),/reserve/);
  await db.query('update public.dc_companies set cash=$2 where id=$1',[c,cost+2]);
  const hired = await hire();
  assert.deepEqual(hired.worker_ids,purchase.candidate_ids);
  assert.equal(hired.cost,cost);
  assert.deepEqual(await state(),{cash:2,workers:7,hires:3,teams:6});
  assert.deepEqual((await staff()).teams.find(t=>t.id===hired.team_id).worker_ids,purchase.candidate_ids);
  const workers = (await current()).workers;
  for (const candidate of [...candidates,specialist]) {
    const worker = workers.find(w=>w.id===candidate.id);
    for (const key of ['name','specialty','traits','stats','wage']) assert.deepEqual(worker[key],candidate[key]);
    assert.equal(worker.energy,6);
  }
  await act('delete_team',{id:hired.team_id,version:1});
  await assert.rejects(hire(),/applicant|offer|hired/);
  console.log('PASS · A03 one-bed refusal, mixed profile identity, exact fees and no duplicate hiring');

  const rotation = (await db.query("select public.dc_shift_offer_profile($1,date '2026-12-14'+d) profile from generate_series(0,6) d",[c])).rows.map(r=>r.profile);
  assert.deepEqual(rotation.map(item=>item.specialty),['miner','hauler','surveyor','engineer','miner','hauler','surveyor']);
  assert.deepEqual(rotation.map(item=>item.hire_cost),[105,100,120,125,105,100,120]);
  assert.deepEqual(rotation.map(item=>item.wage),[3,2,3,4,3,2,3]);
  assert.equal(rotation[0].stats.mining,81);
  assert.equal(rotation[1].stats.logistics,86);
  assert.equal(rotation[2].stats.geology,87);
  assert.equal(rotation[3].stats.engineering,88);
  assert.equal(rotation.some(item=>item.name===specialist.name),false);
  // Verify expiry even when funds and housing are both sufficient.
  await db.query('update public.dc_companies set cash=9000,energy_day=energy_day-1 where id=$1',[c]);
  const stale = (await one('select o.id from public.dc_shift_offers o join public.dc_companies c on c.id=o.company_id where company_id=$1 and o.operating_day=c.energy_day',[c])).id;
  await db.query('update public.dc_companies set energy_day=energy_day+1 where id=$1',[c]);
  await assert.rejects(act('hire_team',{candidate_ids:[stale]}),/applicant|offer|expired/);
  await assert.rejects(act('upgrade_office',{}),/paused|enabled/);
  await db.exec('update public.dc_shift_flags set office4=true');
  await assert.rejects(act('upgrade_office',{}),/Office/);
  await db.query('update public.dc_companies set office_level=3,quarters_level=3 where id=$1',[c]);
  await assert.rejects(act('upgrade_office',{}),/Long Shift/);
  await db.query("insert into public.dc_research_orders(company_id,research_key,definition_snapshot,cash_cost,inputs,started_at,completes_at,completed_at) values($1,'workforce_2','{\"duration_seconds\":60}',1,'{}',now()-interval '60 seconds',now(),now())",[c]);
  await assert.rejects(rpc(users.alex,'dc_upgrade',{p_building_key:'mine_office',p_expected_revision:(await current()).revision,p_request_id:randomUUID()}), /fully upgraded/);
  await act('upgrade_office',{});
  await assert.rejects(act('upgrade_office',{}));
  await db.exec('update public.dc_shift_flags set office4=false,purchases=false');
  const updated = await current();
  assert.equal(updated.company.crew_slots,4);
  assert.equal(updated.company.cash,5400);
  assert.deepEqual(updated.buildings.find(b=>b.key==='mine_office'),{key:'mine_office',level:4,max_level:4,upgrade_cost:null,effect:'4 simultaneous crew slots'});
  assert.equal(updated.company.worker_capacity,12);
  console.log('PASS · rotation, midnight, paid Office IV gates and disable-without-downgrade');

  const sites = [[50,1],[47,2],[49,2],[46,1],[47,3]];
  function launch(index, snapshot) {
    const [x,y] = sites[index];
    return rpc(users.alex,'dc_dispatch_operation',{
      p_worker_ids:[updated.workers[index].id], p_target_x:x,p_target_y:y,p_mode:'extract',p_duration_minutes:20,p_tutorial:false,
      p_infrastructure_key:null,p_expected_revision:snapshot.revision,p_request_id:randomUUID(),
    });
  }
  let active = updated;
  for (let i=0;i<4;i++) active = await launch(i, active);
  await assert.rejects(launch(4, active),/occupied|crew slots/);
  const reload = await current();
  const busy = reload.expeditions.filter(job=>job.status==='active');
  assert.equal(busy.length,4);
  assert.equal(new Set(busy.map(job=>job.worker_ids[0])).size,4);
  assert.equal(reload.company.cash,updated.company.cash-busy.reduce((sum,j)=>sum+j.wages,0));
  const jobs = busy.map(j=>j.id);
  for (const id of jobs) await fixture.advanceJob(users.alex,id,1210);
  const ready = await current();
  assert.equal(ready.expeditions.filter(j=>j.status==='ready').length,4);
  assert.equal(ready.workers.filter(w=>w.assigned_job_id).length,0);
  const carried = ready.expeditions.filter(j=>j.status==='ready').reduce((sum,j)=>sum+Object.values(j.cargo).reduce((a,n)=>a+n,0),0);
  for (const job of jobs) await rpc(users.alex,'dc_collect',{p_job_id:job,p_request_id:randomUUID()});
  assert.equal((await current()).company.warehouse_used,updated.company.warehouse_used+carried);
  console.log('PASS · four simultaneous real manual jobs, no fifth, all four returned and stored once');
} finally {
  await fixture.close();
}
