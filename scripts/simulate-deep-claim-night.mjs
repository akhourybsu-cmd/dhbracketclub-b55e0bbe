// Private, reproducible economic sensitivity study. Only geology runs in PGlite.
// The forecasts use the shipped pure helpers, not a second live settlement path.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { build } from 'esbuild';
import { createDeepClaimDatabase, DEEP_CLAIM_ACTORS } from './fixtures/deep-claim-db.mjs';

const bundle = await build({
  stdin: {
    contents: ['catalog','simulation','production','business','deepOperations']
      .map(name => `export * from './src/lib/deepClaim/${name}.ts';`).join('\n'),
    resolveDir:process.cwd(),
  }, bundle:true, write:false, platform:'node', format:'esm',
});
const {
  calculateCrewPlan, effectiveWorkerStats, STARTER_WORKERS, BUILDING_UPGRADE_COSTS, CANDIDATE_PROFILES,
  RESOURCE_BY_ID, BUSINESS_CATALOG, collectCargo, withdrawFinite, sellResource, resourceTotal,
  resourceSaleValue, productionQuote, RECIPE_BY_KEY, calculateDeepCrewPlan, buildingBenefits,
  researchEffects, applyResearchBonuses, workerStatsWithEquipment,
} = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));

const sampleCount = 100;
const strategies = ['manual','managed','mixed'];
const visits = ['lunchAndBedtime','active','weekend'];
const checkpoints = [1,7,30];
const contract = BUSINESS_CATALOG.contracts.find(c => c.key === 'yard_foundations');
const workers = STARTER_WORKERS.map((w, i) => ({...w,id:'staff-' + i,wage:w.base_wage}));
const wageFloor = 25;
const hire = 240;
const followUp = 2;
const capacity = buildingBenefits('warehouse',1).warehouse_capacity;
const headroom = 5;
const energyPerDay = 6;
const maxStarts = 3;
const officeCost = BUILDING_UPGRADE_COSTS.mine_office[0];

async function sampleClaims() {
  // Each claim has a shaft through 31 m, and existing horizontal galleries on
  // odd levels. Only immediately reachable mineral faces enter the selector.
  // Reset the *whole* synthetic company between seeds, never edit a saved seed.
  const fixture = await createDeepClaimDatabase();
  const { db } = fixture;
  const claims = [];
  try {
    await db.exec('begin; savepoint empty_company');
    for (let i = 1; i <= sampleCount; i++) {
      const seed = createHash('sha256').update('dc-night-study-v1:' + i).digest('hex').slice(0,32);
      const {rows:[{id}]} = await db.query(`insert into dc_companies
        (club_id,user_id,name,timezone,energy_day,energy_reset_at)
        values($1,$2,'Comparison','America/New_York','2026-12-01','2026-12-02T05:00Z') returning id`,
        [DEEP_CLAIM_ACTORS.club,DEEP_CLAIM_ACTORS.alex]);
      await db.query('insert into dc_worlds(company_id,seed) values($1,$2)',[id,seed]);
      const {rows} = await db.query(`select x,y,public.dc_cell_v1($1,x,y) as raw
        from generate_series(40,56)x cross join generate_series(8,30,2)y
        where x<>48 order by y,x`,[id]);
      const sites = rows.map(({x,y,raw}) => ({
        x,y,edges:y+Math.abs(x-48),material:raw.material,initial:raw.initial_amount,
      }));
      assert.equal(sites.length,192);
      assert.ok(sites.every(s=>s.initial>0 && RESOURCE_BY_ID[s.material]));
      claims.push(sites);
      await db.exec('rollback to empty_company');
    }
    await db.exec('rollback');
    await fixture.assertSourcesUnchanged();
  } finally { await fixture.close(); }
  return claims;
}

function extract(worker, site, remaining, xp = 0) {
  return calculateCrewPlan({
    workers:[{...worker,stats:effectiveWorkerStats(worker.stats,xp)}], mode:'extract',duration_minutes:20,
    path_edges:site.edges,target_depth:site.y,material:site.material,remaining,tool_level:1,
  });
}

function opening() {
  const induction = calculateCrewPlan({
    workers,mode:'extract',duration_minutes:20,path_edges:2,target_depth:1,
    tool_level:1,material:'coal',tutorial:true,
  });
  const pair = [['copper_ore',18,1,3],['tin_ore',12,2,3]].map(([material,amount,y,edges],i) => {
    const plan = extract(workers[i],{material,y,edges},amount,12);
    assert.equal(plan.quantity,amount);
    return plan;
  });
  const afterPair = 180 - induction.wages - officeCost - pair.reduce((s,p)=>s+p.wages,0);
  const sold = resourceSaleValue({copper_ore:pair[0].quantity,tin_ore:pair[1].quantity});
  assert.equal(afterPair,78);
  assert.equal(afterPair+sold,342);
  // Alternative first purchase, on the day the regular roster starts
  // with the first profile. The office upgrade has not been bought here.
  const cost = CANDIDATE_PROFILES[0].hire_cost;
  const housing = BUILDING_UPGRADE_COSTS.workers_quarters[0];
  const firstHireCash = 180 - induction.wages - housing - cost;
  assert.equal(firstHireCash,3);
  return {
    alternativeHireFirst:{firstWorkerHireSeconds:induction.duration_seconds, housing, cost,
      cashRemaining:firstHireCash, crewSlots:buildingBenefits('mine_office',1).crew_slots},
    officeIISeconds:induction.duration_seconds, firstSplitSeconds:induction.duration_seconds,
    cashAfterSplit:afterPair, storedAfterCollection:induction.quantity+pair[0].quantity+pair[1].quantity,
    firstPossibleManagerSeconds:induction.duration_seconds+Math.max(...pair.map(p=>p.duration_seconds)),
    cashAfterSaleAndHire:afterPair+sold-hire,
    assumption:'Instant collection, purchases and sales. Hiring Ruth occupies no bed. The separate hire-first option buys housing and an available 80-credit profile instead of the office.',
  };
}

// Cache repeated arithmetic across seeds. Remaining stock and experience are
// still checked at each departure. Worker stats saturate at level 10.
const quotes = new Map();
function quote(site, xp) {
  const tier = Math.min(9, Math.floor(xp/60));
  const key = [site.material,site.remaining,site.y,site.edges,tier].join(':');
  if (!quotes.has(key)) quotes.set(key,extract(workers[0],site,site.remaining,xp));
  return quotes.get(key);
}

function model(source, schedule, strategy) {
  const sites = source.map(s=>({...s,remaining:s.initial}));
  const initialCash = 342;
  const managerCost = strategy === 'manual' ? 0 : hire;
  let cash = initialCash-managerCost, sales = 0, contractCash = 0, inventory = {};
  let xp = 0, energy = 0, visits = 0, transfers = 0, wages = 0, fees = 0;
  let seconds = 0, unstarted = 0, missedReturns = 0, blocked = 0, firstHold = null;
  let automated = 0, humanStarts = 0;
  const runs = [], extracted = {}, sold = {}, days = {};
  let deniedMinutes = 0;
  const available = site => site.remaining > 0;
  function reviewStock() {
    const target = contract.inputs.stone;
    if (!contractCash && (inventory.stone??0)>=target) {
      inventory.stone-=target;
      cash+=contract.reward;
      contractCash+=contract.reward;
    }
    for (const [key,n] of Object.entries(inventory)) {
      if (!n || (!contractCash && key==='stone')) continue;
      const sale = sellResource(inventory,cash,key,n);
      cash = sale.cash;
      inventory = sale.inventory;
      sales += sale.proceeds;
      sold[key]=(sold[key]??0)+n;
    }
  }
  for (let day=1; day<=30; day++) {
    // Never accumulate missed worker-days. Weekend owners return only at
    // noon on days 1,4,7,... Mixed alternates signed and manual visits.
    energy = energyPerDay;
    const stops = schedule === 'weekend' ? ((day-1)%3 ? [] : [720]) : [720,1200];
    for (const minute of stops) {
      visits++;
      reviewStock();
      const signed = strategy === 'managed' || (strategy==='mixed' && (schedule==='weekend' ? visits%2===1 : minute===720));
      const need = contractCash ? 0 : contract.inputs.stone - (inventory.stone??0);
      // Work this list: one separate disclosed face per launch. No substitution.
      const availableSites = sites.filter(available);
      const selected = [];
      let short = need;
      for (const site of availableSites) {
        if (short<=0 || selected.length===maxStarts) break;
        if (site.material==='stone') {
          selected.push(site);
          short-=quote(site,xp).estimated_yield.min;
        }
      }
      for (const site of availableSites) {
        if (selected.length===maxStarts) break;
        if (!selected.includes(site)) selected.push(site);
      }
      for (let n=0; n<maxStarts; n++) {
        if (n && schedule!=='active' && !signed) {
          missedReturns+=maxStarts-n;
          unstarted+=maxStarts-n;
          break;
        }
        if (n && schedule==='active') visits++;
        const site = selected[n];
        const plan = site && quote(site,xp);
        const fee = n && signed ? followUp : 0;
        let reason = '';
        if (!plan?.feasible_work_time) reason='no_site';
        else if (plan.energy_per_worker>energy) reason='energy';
        else if (cash-plan.wages-fee<wageFloor) reason='cash';
        else if (resourceTotal(inventory)+plan.estimated_yield.max+headroom>capacity) reason='storage';
        if (reason) {
          // Time until the next scheduled review. A signing constraint is
          // not proof the entire company has no other legal action.
          const nextPlanned = schedule==='weekend' ? 72*60 : minute===720 ? 480 : 960;
          deniedMinutes+=Math.min(nextPlanned-20*n,1440-minute-20*n);
          if (reason==='storage') blocked++;
          if (signed && n && !firstHold) firstHold={day,reason,minute:minute+20*n};
          unstarted+=maxStarts-n;
          break;
        }
        const quarry = withdrawFinite(site.remaining,plan.quantity);
        const cargo = {[site.material]:quarry.quantity};
        const load = collectCargo(inventory,cargo,capacity);
        assert.ok(load.complete);
        site.remaining=quarry.remaining;
        inventory=load.inventory;
        extracted[site.material]=(extracted[site.material]??0)+quarry.quantity;
        transfers+=resourceSaleValue(load.collected);
        wages+=plan.wages;
        fees+=fee;
        cash-=plan.wages+fee;
        energy-=plan.energy_per_worker;
        xp+=12*plan.energy_per_worker;
        seconds+=plan.work_seconds;
        if (signed && n) automated++;
        else humanStarts++;
        runs.push([site.x,site.y,site.material,quarry.quantity]);
      }
      assert.ok(energy>=0 && energy<=energyPerDay);
    }
    if (!checkpoints.includes(day)) continue;
    for (const key of Object.keys(RESOURCE_BY_ID)) {
      const removed = sites.filter(s=>s.material===key).reduce((n,s)=>n+s.initial-s.remaining,0);
      const delivered = key==='stone' && contractCash ? contract.inputs.stone : 0;
      assert.equal(removed,extracted[key]??0);
      assert.equal(removed,(inventory[key]??0)+(sold[key]??0)+delivered);
    }
    assert.equal(cash,initialCash-managerCost+sales+contractCash-wages-fees);
    assert.equal(runs.length,automated+humanStarts);
    days[day]={
      visits, voluntaryReturns:visits-1, deniedPlanMinutesThroughMidnight:deniedMinutes, starts:runs.length, humanStarts, automaticRedispatches:automated, unstarted,
      missedForAbsence:missedReturns, storageStops:blocked, shiftsPerVisit:runs.length/visits,
      grossTransferredValue:transfers, unsoldValue:resourceSaleValue(inventory), wages, fees,
      saleProceeds:sales, netCash:cash-initialCash, closingCash:cash, contractCompleted:Number(!!contractCash),
      productiveMinutes:seconds/60, firstAutoHoldDay:firstHold?.day??null,
    };
  }
  return {runs,days};
}

// Three paid stations finish before the first crew. Equipment has no automated
// collection path. A follow-up must wait even when incoming ore fits.
function industrialist() {
  const recipes = ['smelt_copper','polish_quartz','craft_copper_pickaxe'];
  const batches = recipes.map(key=>productionQuote(RECIPE_BY_KEY[key],1,1));
  let stock = {copper_ore:10,coal:2,quartz:6,stone:4,copper_bar:1};
  let cash = 150;
  for (const order of batches) {
    cash-=order.cash_cost;
    for (const [key,n] of Object.entries(order.inputs)) {
      stock[key]-=n;
      assert.ok(stock[key]>=0);
    }
  }
  const starts = [extract(workers[0],{material:'iron_ore',y:2,edges:3},15),
    extract(workers[1],{material:'tin_ore',y:2,edges:3},12)];
  const incoming = starts.reduce((sum,job)=>sum+job.estimated_yield.max,0)
    + batches.reduce((sum,job)=>sum+resourceTotal(job.outputs),0);
  assert.ok(resourceTotal(stock)+incoming+headroom<=capacity);
  const manualGear = [];
  for (const order of [...batches].sort((a,b)=>a.duration_seconds-b.duration_seconds)) {
    assert.ok(order.duration_seconds<starts[0].duration_seconds);
    if (order.equipment_outputs.length) manualGear.push(...order.equipment_outputs);
    else stock = collectCargo(stock,order.outputs,capacity).inventory;
  }
  for (const [i,job] of starts.entries()) {
    cash-=job.wages;
    const cargo = {[i?'tin_ore':'iron_ore']:job.quantity};
    stock=collectCargo(stock,cargo,capacity).inventory;
  }
  assert.deepEqual(manualGear,['copper_pickaxe']);
  assert.equal(resourceTotal(stock),32);
  assert.equal(cash,111);
  return {
    workshopDueSeconds:batches.map(b=>b.duration_seconds), crewDueSeconds:starts[0].duration_seconds,
    incoming, closingCash:cash, processedUnits:stock.copper_bar+stock.polished_quartz,
    totalStored:resourceTotal(stock), requiresDirectCollection:manualGear,
    dispatchBlockedByReadyEquipment:manualGear.length>0,
  };
}

// Hand-authored cutoffs mirror the ordered-list rules. Isolate the capacity
// stop from energy and cash by changing only initial warehouse occupancy.
function limitedSpace() {
  const route = [
    {material:'iron_ore',y:2,edges:3,remaining:15},
    {material:'clay',y:1,edges:3,remaining:16},
    {material:'quartz',y:3,edges:4,remaining:8},
  ];
  const result = [0,86,106].map(occupied=>{
    let used=occupied, starts=0, shifted=0;
    for (const site of route) {
      const plan=quote(site,24+starts*12);
      if (used+plan.estimated_yield.max+headroom>capacity) break;
      starts++;
      used+=plan.quantity;
      shifted+=plan.wages+(starts>1?followUp:0);
    }
    return {occupied,starts,stored:used-occupied,spent:shifted,
      firstStorageStopMinute:starts<3?starts*20:null};
  });
  assert.deepEqual(result.map(r=>r.starts),[3,1,0]);
  assert.deepEqual(result.map(r=>r.spent),[13,3,0]);
  return result;
}

// A conditional capacity comparison. Office expansion only shortens waves.
// Excludes closed paths and insufficient durability under a signed floor.
function veteran() {
  const completed = BUSINESS_CATALOG.research.map(r=>r.key);
  const bonuses = researchEffects(completed).stat_bonuses;
  const tiles = Array.from({length:957},(_,y)=>({x:48,y,terrain:'excavated',remaining:0}));
  const fleet = Array.from({length:12},(_,i)=>({...workers[i%3],id:'veteran-'+i}));
  const equipment = fleet.map(worker=>({
    worker_id:worker.id, definition_key:'nickel_heatshield', durability:5,
  }));
  const crews = Array.from({length:4},(_,i)=>fleet.slice(i*3,i*3+3));
  const assignments = crews.map((crew,index)=>{
    const depth=608+index;
    const route=[{x:48,y:0},{x:48,y:depth},{x:47,y:depth}];
    const members=crew.map(w=>({
      ...w, stats:applyResearchBonuses(workerStatsWithEquipment(w.stats,540,equipment.filter(g=>g.worker_id===w.id)),bonuses),
    }));
    return calculateDeepCrewPlan({workers:members,mode:'extract',duration_minutes:60,route,tiles,
      shaft_level:6,completed_research:completed,equipment,infrastructure:[],tool_level:3,material:'nickel_ore',remaining:36});
  });
  assert.ok(assignments.every(p=>p.feasible_work_time));
  const durabilityAfter = equipment[0].durability-2*assignments[0].energy_per_worker;
  assert.equal(durabilityAfter,1);
  const waves = [3,4].map(level=>{
    const slots=buildingBenefits('mine_office',level).crew_slots;
    const groups = [];
    for (let i=0; i<assignments.length; i+=slots) groups.push(assignments.slice(i,i+slots));
    return {
      slots, waves:groups.length, firstWaveUnits:groups[0].reduce((s,p)=>s+p.quantity,0),
      totalUnits:groups.flat().reduce((s,p)=>s+p.quantity,0),
      workerEnergy:groups.flat().reduce((s,p)=>s+3*p.energy_per_worker,0),
      durationMinutes:groups.length*60, remainingDailyEnergy:fleet.length*energyPerDay-24,
    };
  });
  assert.equal(waves[0].totalUnits,waves[1].totalUnits);
  assert.equal(waves[0].workerEnergy,waves[1].workerEnergy);
  return {waves,durabilityAfter,secondStartAllowedAtFloorOne:durabilityAfter-4>=1,
    assumption:'Four known, separate 36-unit late seams. Four teams of three with equivalent veteran careers, paid lift and all research. Clear routes, no delays, direct collection.'};
}

const rounded = n => Number(n.toFixed(3));
function summarize(records) {
  const means = {};
  for (const key of Object.keys(records[0])) {
    const values = records.map(r=>r[key]).filter(v=>v!==null);
    means[key]=values.length ? rounded(values.reduce((sum,v)=>sum+v,0)/values.length) : null;
  }
  return {...means,claimsWithAutoHold:records.filter(r=>r.firstAutoHoldDay!==null).length};
}

const claims = await sampleClaims();
const forecasts = [];
for (const schedule of visits) {
  const results = claims.map(source=>Object.fromEntries(strategies.map(s=>[s,model(source,schedule,s)])));
  for (const {manual,managed,mixed} of results) {
    if (schedule==='active') {
      for (const automated of [managed,mixed]) {
        assert.deepEqual(automated.runs,manual.runs);
        for (const day of checkpoints) {
          const auto=automated.days[day], hand=manual.days[day];
          assert.equal(auto.grossTransferredValue,hand.grossTransferredValue);
          assert.equal(hand.closingCash-auto.closingCash,hire+auto.fees);
        }
      }
    }
    if (schedule==='weekend') {
      assert.equal(managed.days[1].starts,3);
      assert.equal(managed.days[7].starts,9);
      assert.equal(managed.days[30].starts,30);
      assert.equal(managed.days[30].fees,40);
    }
    for (const day of checkpoints) assert.ok(managed.days[day].starts<=day*energyPerDay);
  }
  for (const day of checkpoints) for (const strategy of strategies) {
    forecasts.push({schedule,strategy,day,means:summarize(results.map(x=>x[strategy].days[day]))});
  }
}

console.log(JSON.stringify({
  inputs:{
    seeds:sampleCount, seedStudy:'First 128 bits of SHA256(dc-night-study-v1:<1..100>)',
    generatedFaces:claims.flat().length,
    source:'Released SQL dc_cell_v1 in isolated PGlite. Job calculations use public arithmetic. No live DB or app access.',
    grid:'Existing odd-depth galleries, finite known faces at x 40–56 except shaft x 48 and y 8,10,…,30. Faces never replenish.',
    scenario:'Independent of the opening. Start each developed company with 342 credits, Office II, a Trading Post, empty stock and a fresh level-one miner. Pay 240 for Ruth in managed and mixed trials.',
    limits:{capacity,headroom,wageFloor,maxStarts,perAutomaticFollowUp:followUp,workerEnergyPerDay:energyPerDay},
    choices:'Sign ordered Quick lists of three distinct faces with zero energy floor. Reserve stone for Yard Foundations, then sort by depth and x. All loads use authorized storage. Owner sells unreserved stock and delivers only at scheduled visits.',
    visits:'Lunch and bedtime at noon and 20:00. Active adds two check-ins at each intermediate return. Weekend visits every 72 hours beginning day 1 at noon. Mixed alternates signed and manual lists, starting with signed.',
    interpretation:'Averages across claims. Gross values are storage transfers at catalog prices. Net cash includes purchases, wages, fees, explicit sales and delivery only. Last loads stay in Stores. First hold day conditional on a hold.',
    scope:'Nominal times, no incidents, gear, finds, research, mandatory purchases, player overrides or processing in the main comparison. No extrapolation to hidden sites, real behavior, device performance or season standings. Gate and concurrency behavior require separate SQL tests.',
  },
  opening:opening(),limitedSpace:limitedSpace(),industrialist:industrialist(),veteran:veteran(),
  pairedChecks:{matchedActiveSeeds:claims.length,oneHourOrderIntermediateVisitsSaved:maxStarts-1,
    equalActiveRoutesAndQuantities:true, weekendNoUnattendedRenewals:true, resourceAndCashConservation:true},
  forecasts,
},null,2));
