import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { launch } from './vacancy-host.mjs';
import '../public/vacancy/calendar.js';
import '../public/vacancy/county.js';
import '../public/vacancy/world.js';
import '../public/vacancy/pace.js';
import '../public/vacancy/loot.js';
import '../public/vacancy/shop.js';
import '../public/vacancy/raids.js';
import '../public/vacancy/calls.js';
import '../public/vacancy/line.js';
import '../public/vacancy/requests.js';
import '../public/vacancy/patch.js';
import '../public/vacancy/engine.js';

const {ColonyEngine:E,VacancyLoot:L,VacancyRaids:R}=globalThis;
const now=Date.UTC(2026,11,12,14);
const act=(s,type,fields)=>E.apply(s,{type,playerId:'kit',...fields},s.syncedAt);
const tick=(s,minutes)=>act(s,'advance',{minutes});
const use=(s,target)=>act(s,'item',{target});
const upgrade=(s,stat)=>act(s,'upgrade',{stat});
const join=(s,missionId,playerId='kit')=>act(s,'join',{missionId,playerId});
const finish=(s,id)=>tick(s,s.runs[id].endsAt-s.minute);
const kit=s=>s.survivors[0];
function colony(seed=1){
  let s=E.create({now,seed});
  for(const playerId of ['kit','max'])s=act(s,'createSurvivor',{playerId,name:playerId,background:'guide',strength:'Intelligence'});
  return s;
}

test('promotion restores fractional capacity, provides a single choice and survives reload',()=>{
  let s=colony();
  Object.assign(kit(s),{xp:5,energy:1.25,maxEnergy:4.25,tired:true});
  s=finish(join(s,'pantry'),'pantry');
  assert.deepEqual([kit(s).energy,kit(s).tired,kit(s).points,kit(s).xp,kit(s).level],[4.25,false,1,0,2]);
  const bigger=upgrade(s,'Energy');
  assert.deepEqual([kit(bigger).energy,kit(bigger).maxEnergy,kit(bigger).points],[4.5,4.5,0]);
  assert.throws(()=>upgrade(bigger,'Strength'),/point/);
  assert.throws(()=>upgrade(s,'constructor'),/skill/);
  const enhanced=upgrade(s,'Strength');
  assert.equal(kit(enhanced).stats.Strength,1.25);
  assert.equal(kit(enhanced).maxEnergy,4.25);
  assert.deepEqual(E.sync(JSON.parse(JSON.stringify(enhanced)),now),enhanced);
  const trip=finish(join(bigger,'garden'),'garden');
  assert.equal(kit(trip).energy,3.5);
  assert.equal(kit(tick(trip,720-trip.minute)).energy,4.5);
});

test('legacy balances and unspent whole upgrades are preserved once',()=>{
  const s=colony(),p=kit(s);
  for(const field of ['health','pack','prepared','maxEnergy'])delete p[field];
  p.points=1;p.salvage=23;
  let migrated=E.sync(s,now);
  assert.equal(kit(migrated).salvage,23);
  assert.equal(kit(migrated).points,4);
  for(let i=0;i<4;i++)migrated=upgrade(migrated,'Intelligence');
  assert.equal(kit(migrated).stats.Intelligence,3);
  assert.equal(kit(migrated).points,0);
  kit(migrated).stats.Intelligence=4;kit(migrated).points=1;
  assert.throws(()=>upgrade(migrated,'Intelligence'),/below/);
});

test('fractional checks match the displayed chance on all 24 sub-faces, including raids',()=>{
  for(const part of [0,.25,.5,.75]){
    const s=colony();
    kit(s).stats.Charisma=1+part;
    const plan=E.forecast(s,'ferry','kit','talk').checks[0];
    const event={target:6,crew:[{playerId:'kit',points:1+part}]};
    let shift=0,raid=0;
    for(let i=0;i<24;i++){
      const draw=L.checkedRoll({rng:Math.floor((i+.5)*2**32/24)},plan.points,()=>1+Math.floor(i/4));
      if(draw.total>=plan.target-1)shift++;
      if(draw.total>=event.target)raid++;
    }
    assert.equal(shift/24,plan.odds);
    assert.equal(raid/24,R.forecast(event).odds);
  }
});

test('each recovery provision consumes one copy, clamps to capacity, rejects full and unavailable packs',()=>{
  for(const [i,id] of ['mint','coffee','meal','tonic'].entries()){
    const s=colony();
    const p=kit(s);
    L.give(p,id);
    assert.throws(()=>use(s,id),/full/);
    p.energy=.25;
    const end=use(s,id);
    assert.equal(kit(end).energy,Math.min(4,1.25+i));
    assert.equal(kit(end).pack[id],undefined);
    assert.throws(()=>use(end,id),/pack/);
  }
  const s=colony();
  Object.assign(kit(s),{health:1,pack:{bandage:2}});
  assert.throws(()=>use(join(s,'ferry'),'bandage'),/assignment/);
  assert.throws(()=>use(s,'toString'),/pack/);
  assert.equal(kit(use(s,'bandage')).health,3);
  assert.equal(kit(use(use(s,'bandage'),'bandage')).health,4);
  assert.equal(kit(tick(s,180)).health,2);
});

test('a spent or remotely changed stack cannot silently switch the Use button to a different provision',async t=>{
  const s=colony();
  Object.assign(kit(s),{energy:.25,pack:{mint:1,tonic:1}});
  const {click,find,state,refresh,window}=await launch(t,{save:JSON.stringify(s)});
  const useButton='.find-label [data-action=item]';
  await click('[data-arrival=enter]');
  await click('.hud-item.energy');
  await click('[data-action=crew-tab][data-id=pack]');
  assert.equal(find(useButton).dataset.id,'mint');
  await click(useButton);
  assert.equal(kit(state()).energy,1.25);
  assert.equal(window.document.querySelector(useButton),null);
  assert.equal(kit(state()).pack.tonic,1);
  await click('[data-action=inspect-find][data-id=tonic]');
  assert.match(find('.find-label').textContent,/2¾ energy/);
  const changed=state();
  kit(changed).pack={coffee:1,tonic:1};
  await refresh(JSON.stringify(changed));
  assert.equal(find(useButton).dataset.id,'tonic');
  delete kit(changed).pack.tonic;
  await refresh(JSON.stringify(changed));
  assert.equal(window.document.querySelector(useButton),null);
  await click('[data-action=inspect-find][data-id=coffee]');
  await click(useButton);
  assert.equal(kit(state()).energy,3.25);
  const wounded=state();
  Object.assign(kit(wounded),{health:L.healthCap-1,pack:{bandage:1}});
  await refresh(JSON.stringify(wounded));
  await click('[data-action=inspect-find][data-id=bandage]');
  assert.match(find('.find-label').textContent,/Restores 1 health/);
  await click(useButton);
  assert.equal(kit(state()).health,L.healthCap);
});

test('pack gear opens the survivor’s own raid when a motel watch is also active',async t=>{
  let s=colony();
  kit(s).pack={sling:1};
  s=act(s,'raid',{verb:'launch',target:'bandit-0'});
  s.colony.awareness=4;
  s=E.sync(s,now);
  assert.ok(s.colony.town.defense);
  const {click,find,state}=await launch(t,{save:JSON.stringify(s)});
  await click('[data-arrival=enter]');
  await click('.hud-item.energy');
  await click('[data-action=crew-tab][data-id=pack]');
  await click('.find-label [data-action=raids]');
  assert.equal(find('.drawer').dataset.item,s.colony.town.raid.id);
  assert.equal(find('[data-action=raid-gear][data-id=sling]').getAttribute('aria-pressed'),'false');
  assert.equal(state().colony.town.raid.crew[0].gear,undefined);
});

test('notes and lining survive cancellation, camp work and a failed departure, then apply once',()=>{
  let s=colony();
  kit(s).pack={map:2,padding:1};
  s=use(use(s,'map'),'padding');
  assert.throws(()=>use(s,'map'),/Already/);
  s=act(join(s,'ferry'),'leave',{missionId:'ferry'});
  s=tick(act(s,'join',E.station(s,'kit','pump','intake').action),45);
  assert.equal(s.reports[0].outcome,'Did not depart');
  s=finish(join(s,'pantry'),'pantry');
  assert.deepEqual(kit(s).prepared,{map:true,padding:true});
  const planned=E.forecast(s,'ferry','kit','talk').checks[0];
  assert.equal(planned.points,2);
  s=tick(join(s,'ferry'),30);
  assert.deepEqual(s.runs.ferry.plans[0],planned);
  assert.deepEqual(kit(s).prepared,{});
  s=finish(s,'ferry');
  assert.equal(s.reports[0].outcome,'Failure');
  assert.equal(kit(s).health,4);
  assert(s.reports[0].tokens.includes('kit · lining prevented a wound'));
  assert.equal(E.forecast(s,'ferry','kit','talk').checks[0].points,1);
});
test('a failed trip takes a single health point and being wounded changes the preview',()=>{
  let s=colony();
  kit(s).health=2;
  s=finish(join(s,'ferry'),'ferry');
  assert.equal(kit(s).health,1);
  assert.equal(E.forecast(s,'ferry','kit','talk').checks[0].points,0);
  L.give(kit(s),'bandage');
  assert.equal(E.forecast(use(s,'bandage'),'ferry','kit','talk').checks[0].points,1);
});

test('field finds are personal, reproducible and independent of the expedition dice',()=>{
  let s=colony();
  s.lootSeed=1;
  s=join(join(s,'ferry'),'ferry','max');
  const result=finish(s,'ferry');
  assert.deepEqual({...result,syncedAt:now+165*60000},E.sync(s,now+165*60000));
  assert.equal(result.reports[0].finds[0].playerId,'kit');
  assert.ok(kit(result).pack[result.reports[0].finds[0].id]);
  const other=finish({...s,lootSeed:888},'ferry');
  assert.equal(other.rng,result.rng);
  assert.equal(other.reports[0].outcome,result.reports[0].outcome);
  assert.deepEqual(E.sync(result,now),result);
  for(const m of E.MISSIONS.filter(m=>m.tier>1))assert.equal(L.outside(m),true,m.id);
  const camp=finish(join(colony(),'garden'),'garden');
  assert.deepEqual(kit(camp).pack,{});
  assert.equal(camp.reports[0].finds,undefined);
});

test('all drop categories are reachable, have matching artwork and exclude the legendary',()=>{
  const s=colony(),found=new Set();
  for(let i=0;i<2500;i++){
    kit(s).pack={};
    found.add(L.find(s,kit(s),[],true));
  }
  const sheet=readFileSync('public/vacancy/assets/finds.svg','utf8');
  for(const id of Object.keys(L.items)){
    assert.equal(found.has(id),id!=='lantern',id);
    assert.ok(sheet.includes('id="'+id+'"'),id);
  }
  assert.ok(found.has(undefined));
});

test('permanent defense gear and installed fixtures have verified effects without stacking',()=>{
  let s=colony();
  kit(s).pack={winch:1,bell:1,sling:1,lantern:1};
  const normal=join(s,'cistern').runs.cistern;
  s=use(use(s,'winch'),'bell');
  assert.ok(join(s,'cistern').runs.cistern.endsAt<normal.endsAt);
  assert.throws(()=>use(s,'sling'),/pledge/);
  s.colony.awareness=4;s=E.sync(s,now);
  const event=s.colony.town.defense;
  assert.equal(R.forecast(event).points,0);
  const pledge=gear=>act(s,'raid',{verb:'pledge',target:event.id,stat:'Composure',gear});
  const sling=pledge('sling');
  assert.equal(R.forecast(sling.colony.town.defense).points,6);
  const legend=pledge('lantern');
  assert.equal(R.forecast(legend.colony.town.defense).points,7);
  const result=tick(legend,360);
  assert.equal(kit(result).pack.lantern,1);
  assert.equal(result.reports[0].outcome,'Held the gate');
  assert.throws(()=>act(s,'raid',{playerId:'max',verb:'pledge',target:event.id,stat:'Charisma',gear:'lantern'}),/equipment/);
});

test('established colonies see the actual long-haul target and receive the quoted premium once',()=>{
  let s=colony(1337);
  s.colony.filter=true;
  for(const p of s.survivors)for(const stat of Object.keys(p.stats))p.stats[stat]=4;
  const targets=state=>E.forecast(state,'spillway','kit','intake').checks.map(c=>c.target);
  assert.deepEqual(targets(s),[9,7]);
  Object.assign(s.colony.town.levels,{housing:5,bar:5});
  s=act(s,'join',E.station(s,'kit','spillway','intake').action);
  s=act(s,'join',E.station(s,'max','spillway','brace').action);
  assert.deepEqual(targets(s),[10,7]);
  assert.equal(s.runs.spillway.pace.bonus,2);
  s=tick(s,90);
  assert.deepEqual(s.runs.spillway.plans.map(c=>c.target),[10,7]);
  s=finish(s,'spillway');
  assert.deepEqual(s.survivors.map(p=>p.salvage),[5,5]);
  assert.deepEqual(E.sync(s,s.syncedAt).survivors,s.survivors);
});
