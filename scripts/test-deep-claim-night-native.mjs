// Disposable, marker-checked localhost PostgreSQL 17 only. Each actor call uses
// an independent transaction. No clock override exists in the application.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createDeepClaimFeatsDatabase } from './fixtures/deep-claim-feats-db.mjs';
import { createDeepClaimNativeDatabase, nativeRpc } from './fixtures/deep-claim-native-db.mjs';

const database = await createDeepClaimNativeDatabase({reset:process.argv.includes('--reset')});
try {
  const fixture = await createDeepClaimFeatsDatabase({database});
  for (const name of ['20261102080000_deep_claim_training_journal','20261216010000_deep_claim_shift_engine',
    '20261216020000_deep_claim_shift_teams','20261216030000_deep_claim_shift_orders']) {
    await database.exec(await readFile('supabase/migrations/'+name+'.sql','utf8'));
  }
  const defs = await database.query("select pg_get_functiondef(oid) def from pg_proc where pronamespace='public'::regnamespace and proname like 'dc_%' and prokind='f' and prosrc like '%clock_timestamp()%'");
  for (const fn of defs.rows) {
    await database.exec(fn.def.replaceAll('clock_timestamp()',"(current_setting('test.clock')::timestamptz)"));
  }
  await database.exec(`create or replace function public.dc_server_entropy_v3() returns uuid
    language sql volatile security definer set search_path=public,pg_temp as $$
      select md5(n::text)::uuid from generate_series(1,2000)n where not dc_incident_roll_v3(md5(n::text)::uuid,25) limit 1 $$;
    alter table public.dc_worlds alter column seed set default 'c35c07a1-f7c6-4e32-86cd-8a964f15cf32'::uuid;
    update public.dc_shift_flags set purchases=true,automation=true,office4=true;`);
  let minutes=0;
  const actor = (db,name,args={})=>nativeRpc(db,fixture.id(1),name,args);
  const txn = fn=>database.transaction(async db=>{
    await db.query("select set_config('test.clock',$1,true)",[new Date(Date.parse('2026-12-15T15:00:00Z')+minutes*60000).toISOString()]);
    return fn(db);
  });
  const call = (name,args)=>txn(db=>actor(db,name,args));
  const get=()=>call('dc_get');
  const write=async(name,args)=>call(name,{...args,p_expected_revision:(await get()).revision,p_request_id:randomUUID()});
  // Wait at a barrier until two different server backends are ready.
  async function race(left,right) {
    const ids=new Set();
    let release;
    const ready=new Promise(resolve=>{ release=resolve; });
    const both=await Promise.allSettled([left,right].map(fn=>txn(async db=>{
      ids.add((await db.query('select pg_backend_pid() pid')).rows[0].pid);
      if (ids.size===2) release();
      let timeout;
      try {
        await Promise.race([ready,new Promise((_,reject)=>{timeout=setTimeout(()=>reject(new Error('Second backend did not connect')),5000);})]);
      } finally { clearTimeout(timeout); }
      return fn(db);
    })));
    for (const r of both) if (r.status==='rejected') throw r.reason;
    assert.equal(ids.size,2);
    return both.map(r=>r.value);
  }
  const first=await call('dc_bootstrap',{p_name:'Two Lamps',p_request_id:randomUUID()});
  const c=first.company.id;
  const id=name=>first.workers.find(w=>w.name.startsWith(name+' ')).id;
  const request=(action,payload,revision)=>({p_company_id:c,p_action:action,p_payload:payload,p_expected_revision:revision,p_request_id:randomUUID()});
  async function review(action,payload) {
    const q=await call('dc_shift_preview',{p_company_id:c,p_action:action,p_payload:payload});
    assert.ok(q.allowed,JSON.stringify(q.reasons));
    return request(action,{...payload,review_hash:q.review_hash},q.revision);
  }
  const submit=intent=>db=>actor(db,'dc_shift_command',intent);
  const repeat=intent=>race(submit(intent),submit(intent));
  const intro=await write('dc_dispatch_operation',{p_worker_ids:first.workers.map(w=>w.id),p_target_x:47,p_target_y:1,
    p_mode:'extract',p_duration_minutes:20,p_tutorial:true,p_infrastructure_key:null});
  minutes=1;
  await call('dc_collect',{p_job_id:intro.expeditions[0].id,p_request_id:randomUUID()});
  await write('dc_upgrade',{p_building_key:'mine_office'});
  const pair=await review('dispatch_batch',{rows:[{worker_ids:[id('Mara')],x:50,y:1,minutes:20},{worker_ids:[id('Ivo')],x:47,y:2,minutes:20}]});
  const shifts=await repeat(pair);
  for (const state of shifts) {
    assert.equal(state.company.cash,78);
    assert.equal(state.expeditions.filter(j=>j.status==='active').length,2);
  }
  console.log('PASS native concurrent split dispatch, two workers paid once');
  minutes=21;
  const jobs=(await get()).expeditions.filter(j=>j.status==='ready').map(j=>j.id);
  const storage=await review('store_ready',{job_ids:jobs});
  for (const result of await repeat(storage)) assert.equal(result.company.warehouse_used,52);
  console.log('PASS native two devices transfer both loads once');
  await write('dc_sell',{p_resource_key:'copper_ore',p_quantity:18});
  const sold=await write('dc_sell',{p_resource_key:'tin_ore',p_quantity:12});
  const hire=request('hire_manager',{level:1},sold.revision);
  const hires=await race(submit(hire),submit({...hire,p_request_id:randomUUID()}));
  assert.equal(hires.filter(r=>r.refresh).length,1);
  const manager=await get();
  assert.equal(manager.company.cash,102);
  assert.equal(manager.management.manager_level,1);
  console.log('PASS native two purchase identities race, one hire and one 240 cr charge');
  const saved=await call('dc_shift_command',request('save_team',{name:'West Drift',badge:'lamp',mode:'extract',worker_ids:[id('Mara')]},manager.revision));
  const policy={version:1,mode:'available',crews:[{team_id:saved.management.teams[0].id,worker_ids:[id('Mara')],starts:3,minutes:[20]}],
    sites:[[49,2],[46,1],[47,3]],priority:['iron_ore','clay','quartz'],quotas:{},allow_other_materials:false,
    max_elapsed_minutes:60,max_spend:13,cash_floor:25,energy_floor:1,min_margin:0,storage_headroom:5,max_delay_risk_bps:10000,gear_floor:0,
    store_order_cargo:true,store_extra_job_ids:[]};
  minutes=22;
  const sign=await review('sign_order',{policy});
  const [a,b]=await repeat(sign);
  assert.equal(a.management.order.id,b.management.order.id);
  assert.equal(a.company.cash,99);
  console.log('PASS native signed order retried concurrently with one first departure');
  minutes=42;
  const stop=request('stop_order',{order_id:a.management.order.id,revoke_storage:false},a.revision);
  await race(submit(stop),db=>actor(db,'dc_get'));
  minutes=120;
  const returns=await race(db=>actor(db,'dc_get'),db=>actor(db,'dc_get'));
  for (const outcome of returns) {
    assert.equal(outcome.management.order.spent,8);
    assert.equal(outcome.company.cash,94);
    assert.equal(outcome.management.order.status,'stopped');
    assert.equal(outcome.expeditions.filter(j=>j.status!=='collected').length,0);
    for (const kind of ['start','store','return']) assert.equal(outcome.management.events.filter(e=>e.kind===kind && e.order_id===a.management.order.id).length,2);
  }
  assert.deepEqual(returns[0].resources,returns[1].resources);
  assert.equal((await call('dc_shift_command',stop)).company.cash,94);
  console.log('PASS native due follow-up against stop, no third job and both paid returns stored exactly once');
  console.log('PostgreSQL',database.info.version,'· two independent sessions · disposable database');
} finally { await database.close(); }
