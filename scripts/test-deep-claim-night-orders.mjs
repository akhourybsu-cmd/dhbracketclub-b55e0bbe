// PGlite only. Run from repository root. The full DH Feats and inbox stack
// executes on an isolated company with a private, rollback-only server clock.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createDeepClaimFeatsDatabase } from './fixtures/deep-claim-feats-db.mjs';

const fixture = await createDeepClaimFeatsDatabase();
const { db } = fixture;
const one = async (sql, args = []) => (await db.query(sql, args)).rows[0];
const actor = fixture.id(1);
const base = Date.parse('2026-12-15T15:00:00Z');
const time = (minutes, offset = 0) => db.query("select set_config('test.clock',$1,true)", [new Date(base + minutes * 60_000 + offset).toISOString()]);
const active = snapshot => snapshot.expeditions.filter(j => j.status === 'active');
const ready = snapshot => snapshot.expeditions.filter(j => j.status === 'ready');
const person = (snapshot, name) => snapshot.workers.find(w => w.name.startsWith(name + ' '));
const worker = (snapshot, name) => person(snapshot, name).id;
const economy = s => ({
  cash: s.company.cash, stock: s.resources, used: s.company.warehouse_used,
  workers: s.workers.map(w => [w.id,w.energy,w.xp,!!w.assigned_job_id]),
  equipment: s.equipment.map(e => [e.id,e.durability]),
  jobs: s.expeditions.map(j => [j.worker_ids,j.target,j.started_at,j.completes_at,j.status,j.wages,j.cargo]),
  seams: s.world.tiles.filter(t => t.material).map(t => [t.x,t.y,t.material,t.remaining]),
  order: s.management.order && { ...s.management.order, id: null },
  events: s.management.events.map(e => [e.kind,e.at,e.detail]),
});
const signatures = new Map();
async function rpc(name, args = {}, user = actor) {
  const def = signatures.get(name);
  assert.ok(def, 'Unknown RPC ' + name);
  const values = [];
  const call = Object.entries(args).map(([key,value]) => {
    const i = def.names.indexOf(key);
    assert.ok(i >= 0, 'Unknown argument ' + key);
    const type = def.types[i];
    values.push(type === 'jsonb' ? JSON.stringify(value) : value);
    return key + '=>$' + values.length + '::' + type;
  });
  await db.exec('savepoint rpc; set local role authenticated');
  try {
    await db.query("select set_config('test.user',$1,true), set_config('test.role','authenticated',true)",[user]);
    const result = await one('select public.'+name+'('+call.join(',')+') data',values);
    await db.exec('reset role; release savepoint rpc');
    return result.data;
  } catch (error) {
    await db.exec('rollback to savepoint rpc; release savepoint rpc');
    throw error;
  }
}
const get = () => rpc('dc_get');
let companyId;
const request = (action,payload,revision) => ({p_company_id:companyId,p_action:action,p_payload:payload,p_expected_revision:revision,p_request_id:randomUUID()});
const command = intent => rpc('dc_shift_command',intent);
const preview = (action,payload) => rpc('dc_shift_preview',{p_company_id:companyId,p_action:action,p_payload:payload});
async function reviewed(action,payload) {
  const q = await preview(action,payload);
  assert.ok(q.allowed,JSON.stringify(q));
  return request(action,{...payload,review_hash:q.review_hash},q.revision);
}
const change = async (action,payload) => command(request(action,payload,(await get()).revision));
const write = async (name,args) => rpc(name,{...args,p_expected_revision:(await get()).revision,p_request_id:randomUUID()});
const branch = async (title, test) => {
  await db.exec('savepoint scenario');
  try { await test(); console.log('PASS ' + title); }
  finally { await db.exec('rollback to savepoint scenario; release savepoint scenario'); }
};

async function install() {
  for (const migration of ['20261102080000_deep_claim_training_journal','20261216010000_deep_claim_shift_engine',
    '20261216020000_deep_claim_shift_teams','20261216030000_deep_claim_shift_orders']) {
    await db.exec(await readFile('supabase/migrations/'+migration+'.sql','utf8'));
  }
  const defs = (await db.query(`select proname,pg_get_functiondef(oid) def,proargnames names,
     array(select format_type(t,null) from unnest(proargtypes::oid[])t) types from pg_proc
     where pronamespace='public'::regnamespace and proname like 'dc_%' and prokind='f'`)).rows;
  // Replace only server time and the public engine's existing entropy hook.
  // Every DDL change, actor, trigger effect and saved state is rolled back.
  await db.exec('begin');
  await time(0);
  for (const fn of defs) {
    signatures.set(fn.proname,fn);
    if (fn.def.includes('clock_timestamp()')) {
      await db.exec(fn.def.replaceAll('clock_timestamp()',"(current_setting('test.clock')::timestamptz)"));
    }
  }
  await db.exec(`create or replace function public.dc_server_entropy_v3() returns uuid
       language sql volatile security definer set search_path=public,pg_temp as $$
       select current_setting('test.seed')::uuid $$;
     alter table public.dc_worlds alter column seed set default 'c35c07a1-f7c6-4e32-86cd-8a964f15cf32'::uuid;
     update public.dc_shift_flags set purchases=true,automation=true,office4=true`);
  await seed(false);
}
async function seed(incident) {
  await db.query(`select set_config('test.seed',id::text,true) from
    (select md5(n::text)::uuid id from generate_series(1,2000)n) ids
    where dc_incident_roll_v3(id,case when $1 then 1 else 25 end)=$1 order by id limit 1`,[incident]);
}

async function exercise() {
  const start = await rpc('dc_bootstrap',{p_name:'Lantern Hill',p_request_id:randomUUID()});
  const c = start.company.id;
  companyId = c;
  const mara = worker(start,'Mara'), ivo = worker(start,'Ivo'), tessa = worker(start,'Tessa');
  const cash = amount => db.query('update dc_companies set cash=$2 where id=$1',[c,amount]);
  const dispatch = (people,x,y,tutorial=false) => write('dc_dispatch_operation',{
    p_worker_ids:people,p_target_x:x,p_target_y:y,p_mode:'extract',p_duration_minutes:20,
    p_tutorial:tutorial,p_infrastructure_key:null,
  });
  await assert.rejects(change('hire_manager',{level:1}),/requirements/);
  const [opening] = active(await dispatch([mara,ivo,tessa],47,1,true));
  await time(1);
  const initial = await rpc('dc_collect',{p_job_id:opening.id,p_request_id:randomUUID()});
  assert.deepEqual([initial.company.cash,initial.company.warehouse_used],[173,22]);
  const office = await write('dc_upgrade',{p_building_key:'mine_office'});
  assert.equal(office.company.crew_slots,2);
  const left = {worker_ids:[mara],x:50,y:1,minutes:20};
  const right = {worker_ids:[ivo],x:47,y:2,minutes:20};
  for (const [label,other] of [['same site',{...right,x:50,y:1}],['same person',{...right,worker_ids:[mara]}],['unaffordable',right]]) {
    await branch('A02 atomic refusal · '+label,async () => {
      if (label==='unaffordable') await cash(4);
      const rows = [left,other];
      const before = await get();
      const review = await preview('dispatch_batch',{rows});
      assert.equal(review.allowed,false);
      assert.equal(review.rows[1].allowed,false);
      const refusal = await command(request('dispatch_batch',{rows,review_hash:review.review_hash},before.revision));
      assert.equal(refusal.refresh,true);
      assert.deepEqual(economy(await get()),economy(before));
      assert.equal((await one('select count(*)::int n from dc_reservations where company_id=$1',[c])).n,0);
    });
  }
  const pairIntent = await reviewed('dispatch_batch',{rows:[left,right]});
  const pair = await command(pairIntent);
  assert.deepEqual([pair.company.cash,active(pair).length,person(pair,'Tessa').assigned_job_id],[78,2,null]);
  assert.deepEqual(economy(await command(pairIntent)),economy(pair));
  assert.ok(pair.management.stories.overlap_at);
  await time(21);
  const landed = await get();
  const loads = {job_ids:ready(landed).map(j=>j.id)};
  assert.equal(loads.job_ids.length,2);
  const accept = await reviewed('store_ready',loads);
  const piled = await command(accept);
  assert.deepEqual(economy(await command(accept)),economy(piled));
  assert.deepEqual([piled.company.cash,piled.company.warehouse_used,piled.resources.copper_ore,piled.resources.tin_ore],[78,52,18,12]);
  console.log('PASS A01 two real starts and receipts, Tessa home, 78 cr and 52 units');
  await write('dc_sell',{p_resource_key:'copper_ore',p_quantity:18});
  const sold = await write('dc_sell',{p_resource_key:'tin_ore',p_quantity:12});
  assert.deepEqual([sold.company.cash,sold.company.warehouse_used],[342,22]);
  const hire = request('hire_manager',{level:1},sold.revision);
  const hired = await command(hire);
  assert.deepEqual([hired.company.cash,hired.workers.length,hired.management.manager_level],[102,3,1]);
  assert.deepEqual(economy(await command(hire)),economy(hired));
  assert.equal((await command({...hire,p_request_id:randomUUID()})).refresh,true);
  await assert.rejects(change('hire_manager',{level:2}),/requirements/);
  const saved = await change('save_team',{name:'West Drift',badge:'lamp',mode:'extract',worker_ids:[mara]});
  const team = saved.management.teams[0];
  const policy = {version:1,mode:'available',crews:[{team_id:team.id,worker_ids:[mara],starts:3,minutes:[20]}],
    sites:[[49,2],[46,1],[47,3]],priority:['iron_ore','clay','quartz'],quotas:{},allow_other_materials:false,
    max_elapsed_minutes:60,max_spend:13,cash_floor:25,energy_floor:1,storage_headroom:5,max_delay_risk_bps:10000,gear_floor:0,
    store_order_cargo:true,store_extra_job_ids:[]};
  const sign = async (overrides={}) => command(await reviewed('sign_order',{policy:{...policy,...overrides}}));
  await time(22);
  console.log('PASS A04 paid 240 once for Ruth, independent of worker housing');
  await branch('A18 a manual installation earns the original crew one Line builder patch',async()=>{
    await db.query("update dc_inventory set quantity=10 where company_id=$1 and resource_key in ('stone','clay')",[c]);
    const launched = await write('dc_dispatch_operation',{p_worker_ids:[mara],p_target_x:48,p_target_y:4,
      p_mode:'infrastructure',p_duration_minutes:20,p_tutorial:false,p_infrastructure_key:'supports'});
    const job = active(launched)[0];
    assert.equal(launched.management.stories.patches.length,0);
    await change('save_team',{id:team.id,version:team.version,name:team.name,badge:team.badge,mode:'extract',worker_ids:[ivo]});
    await time(55);
    const returned = await get();
    assert.ok(returned.infrastructure.some(i=>i.status==='installed'));
    assert.deepEqual(returned.management.stories.patches.map(p=>[p.kind,p.id,p.team_id,p.worker_ids]),
      [['installed',job.id,team.id,[mara]]]);
    assert.deepEqual((await get()).management.stories.patches,returned.management.stories.patches);
  });
  const intent = await reviewed('sign_order',{policy});
  async function run(stepped) {
    const signed = await command(intent);
    assert.deepEqual(economy(await command(intent)),economy(signed));
    assert.equal(signed.company.cash,99);
    assert.equal(active(signed)[0].target.x,49);
    if (stepped) for (let m=1;m<60;m++) {
      await time(22+m);
      const state=await get();
      assert.equal(active(state).length,1);
      assert.equal(state.management.order.spent,3+5*Math.floor(m/20));
    }
    await time(82);
    const finished=await get();
    const events=finished.management.events.filter(e=>e.order_id === signed.management.order.id).reverse();
    const starts=events.filter(e=>e.kind==='start');
    assert.deepEqual(starts.map(e=>e.detail.material),['iron_ore','clay','quartz']);
    assert.deepEqual(starts.map(e=>e.detail.fee),[0,2,2]);
    assert.deepEqual(starts.map(e=>Date.parse(e.at)-base),[22,42,62].map(t=>t*60_000));
    assert.deepEqual([finished.company.cash,person(finished,'Mara').energy,finished.company.warehouse_used],[89,1,61]);
    assert.deepEqual(finished.management.order.stored,{iron_ore:15,clay:16,quartz:8});
    assert.equal(finished.management.order.status,'complete');
    // Independently balance every mineral, including zero entries and seams
    // not present in the original order. No sale or outside credits here.
    const stock = (s,k) => s.world.tiles.filter(tile=>tile.material===k).reduce((n,t)=>n+t.remaining,0);
    for (const [key,quantity] of Object.entries(saved.resources)) {
      const transferred=finished.management.order.stored[key] ?? 0;
      assert.equal(finished.resources[key],quantity+transferred,key+' inventory');
      assert.equal(stock(saved,key)-stock(finished,key),transferred,key+' depletion');
    }
    assert.equal(ready(finished).length,0);
    assert.equal(finished.company.cash,saved.company.cash-starts.reduce((n,e)=>n+e.detail.fee+e.detail.wages,0));
    assert.equal(finished.management.qualifying_orders,1);
    for (let n=0;n<3;n++) assert.deepEqual(economy(await get()),economy(finished));
    assert.deepEqual(economy(await command(intent)),economy(finished));
    const ack=await change('ack_report',{through:events.at(-1).seq});
    const old=await change('ack_report',{through:events[0].seq});
    assert.equal(old.management.cursor,ack.management.cursor);
    return economy(finished);
  }
  let late;
  await branch('A05, A15 offline return · 89 cr, 4 fees, 61 units, one energy',async()=> {late=await run(false);});
  await branch('A05 minute-by-minute settlement matches one late read',async()=>assert.deepEqual(await run(true),late));

  for (const [mode,allow] of [['available',false],['available',true],['list',true]]) await branch('A06 '+mode+' · reserve first choice, clay permitted = ' + allow, async () => {
    const sites = [[47,3],[49,2]];
    if (allow) sites.push([46,1]);
    await sign({mode,sites,priority:['quartz','iron_ore'],allow_other_materials:allow});
    await write('dc_dispatch_operation',{p_worker_ids:[ivo],p_target_x:49,p_target_y:2,p_duration_minutes:60,
      p_tutorial:false,p_mode:'extract',p_infrastructure_key:null});
    await time(42);
    const updated = await get();
    const next = active(updated).find(j => j.worker_ids.includes(mara));
    const fallback = allow && mode === 'available';
    if (fallback) {
      assert.deepEqual(next.target,{x:46,y:1});
      const start = updated.management.events.find(e => e.kind==='start' && e.job_id===next.id);
      assert.equal(start.detail.skipped,'site_busy');
    } else {
      assert.equal(next,undefined);
      assert.equal(updated.management.order.reason,'site_busy');
    }
    assert.equal(updated.management.order.spent,fallback ? 8 : 3);
    assert.equal(updated.management.order.status,fallback ? 'working' : 'held');
  });
  await branch('A06 no permission for spent, undisclosed or unlisted deposits',async () => {
    for (const sites of [[[47,1]],[[50,9]],[[47,3]]]) {
      await assert.rejects(preview('sign_order',{policy:{...policy,sites,priority:['coal']}}),/open, connected/);
    }
    assert.equal((await get()).management.order,null);
    const explicit = await sign({mode:'list',sites:[[47,3],[49,2]]});
    assert.equal(active(explicit)[0].target.x,47);
  });
  const material = (key,qty) => db.query('update dc_inventory set quantity=$3 where company_id=$1 and resource_key=$2',[c,key,qty]);
  const produce = (key,batches) => write('dc_start_production',{p_recipe_key:key,p_batches:batches});
  for (const mask of [0,1,2,3]) await branch('A07 coincident jobs · manual / workshop permission mask ' + mask, async () => {
    await db.query('update dc_companies set smeltery_level=1 where id=$1',[c]);
    await material('iron_ore',48); await material('coal',12);
    const batch = (await produce('smelt_iron',4)).production_jobs[0];
    const manual = active(await dispatch([ivo],47,3))[0];
    const extras = [manual,batch].filter((_,i)=>mask & (1<<i)).map(j=>j.id);
    const signed = await sign({sites:[[49,2],[46,1]],store_extra_job_ids:extras});
    assert.equal(active(signed).find(j=>j.worker_ids.includes(mara)).completes_at,batch.completes_at);
    assert.equal(manual.completes_at,batch.completes_at);
    await time(42);
    const result = await get();
    assert.equal(result.resources.iron_bar,mask & 2 ? 12 : 0);
    assert.equal(result.resources.quartz,mask & 1 ? 8 : 0);
    assert.equal(result.resources.iron_ore,15);
    assert.deepEqual(result.management.order.stored,{iron_ore:15});
    assert.equal(result.management.order.spent,mask===3 ? 8 : 3);
    assert.equal(active(result).length,mask===3 ? 1 : 0);
    assert.deepEqual(economy(await get()),economy(result));
  });
  await branch('A07 finished tools require a human signature',async()=>{
    await material('copper_bar',1);
    const batch=(await produce('craft_copper_pickaxe',1)).production_jobs[0];
    await assert.rejects(preview('sign_order',{policy:{...policy,store_extra_job_ids:[batch.id]}}),/material loads/);
    await sign();
    await time(42);
    const state=await get();
    assert.equal(state.management.order.reason,'ready_production');
    assert.equal(state.production_jobs[0].status,'ready');
    assert.equal(state.equipment.length,0);
    await assert.rejects(preview('store_ready',{job_ids:[batch.id]}),/separate collection/);
  });
  await branch('A08 partial load, stale estimate and lost delivery response',async()=>{
    await db.query('update dc_tiles set remaining=10 where x=46 and y=1 and company_id=$1',[c]);
    const manual = active(await dispatch([mara],46,1))[0];
    await time(42);
    const landed=await get();
    assert.equal(ready(landed)[0].cargo.clay,10);
    const payload={job_ids:[manual.id]};
    const old=await reviewed('store_ready',payload);
    await material('stone',106);
    assert.equal((await command(old)).refresh,true);
    const partial=await reviewed('store_ready',payload);
    await command(partial);
    const state=await command(partial);
    assert.equal(state.resources.clay,4);
    assert.equal(state.company.warehouse_used,120);
    assert.equal(ready(state)[0].cargo.clay,6);
    assert.equal((await preview('store_ready',payload)).allowed,false);
    await material('stone',100);
    const after=await command(await reviewed('store_ready',payload));
    assert.equal(after.resources.clay,10);
    assert.equal(after.company.cash,landed.company.cash);
    assert.equal(ready(after).length,0);
  });
  for (const [funds,budget,expected] of [[32,13,'cash_floor'],[33,13,null],[100,7,'spend_cap']]) {
    await branch('A09 cash '+funds+', cap '+budget,async () => {
      await cash(funds);
      await sign({max_spend:budget});
      await time(42);
      const state=await get();
      assert.equal(state.management.order.reason,expected);
      assert.equal(active(state).length,expected ? 0 : 1);
      assert.equal(state.company.cash,funds-(expected ? 3 : 8));
    });
  }
  await branch('A10 no departure at cutoff, earned cargo survives',async()=>{
    await sign({max_elapsed_minutes:20});
    await time(42);
    const state=await get();
    assert.equal(state.management.order.status,'expired');
    assert.equal(state.company.cash,99);
    assert.equal(state.resources.iron_ore,15);
    assert.equal(active(state).length,0);
  });
  for (const [at,paid] of [[41,3],[42,8]]) {
    await branch('A12 stop at minute '+at+', paid costs honored exactly once',async()=>{
      const begun=await sign();
      const stop=request('stop_order',{order_id:begun.management.order.id,revoke_storage:true},begun.revision);
      await time(at);
      const stopping=await command(stop);
      assert.equal(stopping.management.order.spent,paid);
      assert.equal(stopping.management.order.status,'wrapping');
      await time(85);
      const stopped=await command(stop);
      assert.equal(stopped.management.order.status,'stopped');
      assert.equal(stopped.company.cash,102-paid);
      assert.equal(ready(stopped).length,1);
      assert.equal(stopped.management.events.filter(e=>e.kind==='stop').length,1);
    });
  }

  await branch('A13 cross-company context and legacy client protection',async()=>{
    const stranger=fixture.id(4);
    const other=await rpc('dc_bootstrap',{p_name:'Iron Works',p_request_id:randomUUID()},stranger);
    await assert.rejects(command({...intent,p_company_id:other.company.id}),/original club/);
    await assert.rejects(rpc('dc_shift_preview',{p_company_id:other.company.id,p_action:'sign_order',p_payload:{policy}}),/original club/);
    await assert.rejects(rpc('dc_shift_command',intent,stranger),/original club/);
    const client=label=>db.query("select set_config('request.headers',$1,true)",[JSON.stringify({'x-client-info':label})]);
    await client('dh-deep-claim/legacy');
    assert.equal((await get()).management,undefined);
    await client('dh-deep-claim/night-v1');
    const state=await sign();
    await client('dh-deep-claim/legacy');
    await assert.rejects(get(),/Update Deep Claim/);
    await client('dh-deep-claim/night-v1');
    assert.deepEqual(economy(await get()),economy(state));
  });
  await branch('A08 pending find ceiling stops the next start', async()=>{
    const begun=await sign();
    await db.query(`insert into dc_discoveries(company_id,job_id,x,y,kind,name,quality,detail,sale_value,salvage,status,discovered_at)
      select $1,$2,x,10,'fern_fossil','Ancient fern','common','A preserved frond.',15,'{}','pending',current_setting('test.clock')::timestamptz
      from generate_series(1,24-(select count(*)::int from dc_discoveries where company_id=$1 and status in ('pending','planned'))) x`,[c,active(begun)[0].id]);
    await time(82);
    const held=await get();
    assert.equal(held.management.order.reason,'find_review');
    assert.equal(held.management.order.spent,3);
    assert.equal(held.discovery_summary.pending,24);
  });
  await branch('A10 setup delay pushes an earned return past the end · no further job',async()=>{
    // Prepare one reachable revealed at-risk seam with the real hazard calculator.
    await db.query(`select dc_reveal_v1($1,48,y) from generate_series(7,22)y`,[c]);
    await db.query('update dc_tiles set remaining=0 where company_id=$1 and x=48',[c]);
    await db.query("insert into dc_tiles(company_id,x,y,material,initial_amount,remaining) values($1,47,22,'iron_ore',18,18)",[c]);
    await db.query("update dc_workers set stats=jsonb_set(stats,'{safety}','10') where id=$1",[mara]);
    await seed(true);
    const deep={...policy,sites:[[47,22]],max_elapsed_minutes:20};
    const previewSafe=await preview('sign_order',{policy:{...deep,max_delay_risk_bps:0}});
    assert.deepEqual(previewSafe.reasons,['risk_limit']);
    const begun=await sign(deep);
    const job=active(begun)[0];
    assert.ok(Date.parse(job.completes_at)>base+42*60_000);
    await time(42);
    assert.equal(active(await get()).length,1);
    await time(50);
    const result=await get();
    assert.equal(result.management.order.status,'expired');
    assert.equal(result.company.cash,99);
    assert.ok(result.resources.iron_ore>0);
    assert.equal(ready(result).length,0);
  });
  for (const [startAt,resetAt] of [
    ['2027-03-14T06:30Z','2027-03-15T04:00Z'],
    ['2027-11-07T05:30Z','2027-11-08T05:00Z'],
  ]) await branch('A11 club daylight transition '+startAt, async()=>{
    const minutes=(Date.parse(startAt)-base)/60_000;
    await time(minutes);
    await sign();
    await time(minutes+60);
    const state=await get();
    assert.equal(person(state,'Mara').energy,3);
    assert.equal(state.company.cash,89);
    assert.equal((await one('select energy_reset_at=$2 as correct from dc_companies where id=$1',[c,resetAt])).correct,true);
  });
  await branch('A11 weekly standings and one club reset during 72-hour catch-up',async()=>{
    const minutes=(Date.parse('2027-03-15T03:35Z')-base)/60_000;
    await db.query(`insert into dc_social_preferences(company_id,standings_enabled) values ($1,true)
      on conflict(company_id) do update set standings_enabled=true`,[c]);
    await time(minutes);
    await sign();
    await time(minutes+72*60);
    const state=await get();
    assert.equal(person(state,'Mara').energy,6);
    assert.equal(state.company.cash,89);
    assert.deepEqual(state.management.order.starts,[3]);
    const weekly = async instant => (await one(`select (dc_standings_v5(club_id,'weekly_mining_value',dc_club_week_v5(club_id,$2))->0->>'value')::int n from dc_companies where id=$1`,[c,instant])).n;
    for (let pass=0;pass<2;pass++) {
      assert.equal(await weekly('2027-03-15T03:55Z'),210);
      assert.equal(await weekly('2027-03-15T04:15Z'),128);
      assert.deepEqual(economy(await get()),economy(state));
    }
  });
  for (const edit of [false,true]) await branch('A12 gear floor, training and equipment locks · team edit '+edit,async()=>{
    const item=await one(`insert into dc_equipment(company_id,definition_key,definition_version,definition_snapshot,slot,worker_id,durability,max_durability)
      select $1,definition_key,version,definition,definition->>'slot',$2,4,(definition->>'max_durability')::integer
      from dc_equipment_catalog where definition_key='copper_pickaxe' and version=1 returning id`,[c,mara]);
    await sign({gear_floor:1});
    await assert.rejects(write('dc_train',{p_worker_id:mara,p_stat:'mining'}),/return/);
    await assert.rejects(write('dc_assign_equipment',{p_item_id:item.id,p_worker_id:ivo}),/return/);
    if (edit) await change('save_team',{id:team.id,version:team.version,name:team.name,badge:team.badge,mode:'extract',worker_ids:[ivo]});
    await time(42);
    const held=await get();
    assert.equal(held.management.order.reason,edit ? 'crew_changed' : 'gear_floor');
    assert.equal(held.equipment[0].durability,2);
    assert.equal(held.management.order.spent,3);
    assert.deepEqual(held.management.order.policy.crews[0].worker_ids,[mara]);
  });

  const twoOffers=async()=>{
    const choices=(await get()).candidates.slice(0,2);
    return {ids:choices.map(w=>w.id),cost:choices.reduce((n,w)=>n+w.hire_cost,0)};
  };
  await branch('A03 whole crew purchase binds identities and cannot repeat',async()=>{
    await db.query('update dc_companies set cash=900,quarters_level=1 where id=$1',[c]);
    const offers=await twoOffers();
    const payload={name:'Brass Rail',badge:'rail',mode:'extract',candidate_ids:offers.ids};
    const buy=request('hire_team',payload,(await get()).revision);
    const enlarged=await command(buy);
    assert.equal(enlarged.company.cash,900-offers.cost);
    assert.equal(enlarged.workers.length,5);
    assert.deepEqual(enlarged.management.teams.find(t=>t.name===payload.name).worker_ids,offers.ids);
    assert.deepEqual(economy(await command(buy)),economy(enlarged));
    await assert.rejects(command({...buy,p_payload:{...payload,name:'Different'}}),/identity already used/);
  });
  await branch('A03 unsent applicant quote cannot cross the operating day',async()=>{
    await db.query('update dc_companies set cash=900,quarters_level=1 where id=$1',[c]);
    const payload={name:'Brass Rail',badge:'rail',mode:'extract',candidate_ids:(await twoOffers()).ids};
    await time(24*60);
    await assert.rejects(change('hire_team',payload),/applicant|offer|expired/);
    assert.equal((await get()).company.cash,900);
  });
  await branch('A04 three single-start orders cannot unlock the promotion',async()=>{
    for (let i=0;i<3;i++) {
      await sign({crews:[{...policy.crews[0],starts:1}],sites:[policy.sites[i]]});
      await time(42+20*i);
      assert.equal((await get()).management.qualifying_orders,0);
    }
    assert.ok((await get()).management.manager_requirements.some(line=>line.includes('2 returns')));
  });
  for (const change of ['flag','membership','asset']) await branch('A13 terminal revocation · '+change,async()=>{
    await sign();
    if (change==='flag') {
      await db.exec('update dc_shift_flags set automation=false;update dc_shift_flags set automation=true');
    } else if (change==='membership') {
      await db.query('delete from club_members where user_id=$1',[actor]);
      await assert.rejects(get(),/membership/);
      await db.query('insert into club_members(user_id,club_id) values($1,$2)',[actor,start.company.club_id]);
    } else {
      await db.exec('update club_installed_assets set enabled=false');
      await assert.rejects(get());
      await db.exec('update club_installed_assets set enabled=true');
    }
    await time(82);
    const state=await get();
    assert.equal(state.management.order.status,'stopped');
    assert.equal(state.company.cash,99);
    assert.equal(state.management.manager_level,1);
    assert.equal(ready(state).length,1);
    const kept=await rpc('dc_collect',{p_job_id:ready(state)[0].id,p_request_id:randomUUID()});
    assert.equal(kept.resources.iron_ore,15);
  });
  await branch('A14 Office IV · two managed and two manual jobs, no fifth departure',async()=>{
    // Entitlements only. All starts and collections below run as the owner.
    await db.query('update dc_companies set office_level=4,quarters_level=3,cash=2000 where id=$1',[c]);
    await db.query('update dc_managers set level=2 where company_id=$1',[c]);
    const second=(await change('save_team',{name:'East Drift',badge:'pick',mode:'extract',worker_ids:[ivo]})).management.teams.find(t=>t.name==='East Drift');
    const hires=(await twoOffers()).ids;
    await change('hire_team',{name:'Brass Rail',badge:'rail',mode:'extract',candidate_ids:hires});
    const crews=[team,second].map(t=>({team_id:t.id,worker_ids:t.worker_ids,minutes:[20],starts:1}));
    const begun=await sign({crews});
    assert.equal(active(begun).length,2);
    assert.equal(new Set(active(begun).map(j=>j.target.x)).size,2);
    const startX=begun.company.cash;
    await dispatch([tessa],47,3);
    const full=await dispatch([hires[0]],49,3);
    assert.equal(active(full).length,4);
    assert.equal(new Set(active(full).flatMap(j=>j.worker_ids)).size,4);
    await assert.rejects(dispatch([hires[1]],47,3),/occupied|crew slots/);
    assert.deepEqual(economy(await get()),economy(full));
    await time(42);
    const home=await get();
    const loads=ready(home).map(j=>j.id);
    assert.equal(loads.length,2);
    const collected=await command(await reviewed('store_ready',{job_ids:loads}));
    assert.ok(collected.company.cash<startX);
    assert.equal(ready(collected).length,0);
    assert.equal(active(collected).length,0);
    assert.equal(collected.management.order.status,'complete');
  });

  await branch('A09 margin check uses low estimate, with an override for needed supplies', async()=>{
    const first = {...policy, sites:[[49,2]]};
    const check = p => preview('sign_order',{policy:p});
    const iron = await check({...first,min_margin:165}); // 12 × 14 cr − 3 cr wages
    assert.equal(iron.allowed,true);
    assert.equal(iron.rows[0].estimated_yield.min,12);
    assert.deepEqual((await check({...first,min_margin:166})).reasons,['min_margin']);
    for (const bad of [-1,100000,'0',null]) await assert.rejects(check({...first,min_margin:bad}),/shift limits|shift instructions/);
    await db.query('update dc_tiles set remaining=1 where x=46 and y=1 and company_id=$1',[c]);
    const clay = {...policy,sites:[[46,1]]};
    assert.deepEqual((await check({...clay,min_margin:0})).reasons,['min_margin']);
    assert.equal((await check(clay)).allowed,true);
    assert.equal((await get()).company.cash,102);
  });
  for (const floor of [19,20]) await branch('A09 margin includes the 2 cr follow-up fee · floor '+floor, async()=>{
    await sign({sites:[[49,2],[46,1]],min_margin:floor});
    await time(42);
    const next = await get();
    // 12 clay × 2 cr − 3 cr wages − 2 cr fee. Nothing sold or charged for a held shift.
    assert.equal(next.management.order.policy.min_margin,floor);
    assert.equal(next.management.order.reason,floor===19 ? null : 'min_margin');
    assert.equal(active(next).length,floor===19 ? 1 : 0);
    assert.equal(next.company.cash,floor===19 ? 94 : 99);
    assert.equal(person(next,'Mara').energy,floor===19 ? 2 : 3);
  });

}
try {
  await install();
  await exercise();
  await fixture.assertSourcesUnchanged();
} catch (error) {
  console.error(error.message,error.where ?? error.stack);
  process.exitCode=1;
} finally {
  await db.exec('rollback');
  await fixture.close();
}
