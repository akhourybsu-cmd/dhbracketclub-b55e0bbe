import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {E} from './vacancy-spare.mjs';

const {VacancyFronts:F,VacancyWorld:W,ColonyCalendar:C}=globalThis;
const play=(s,a)=>E.apply(s,a,s.syncedAt);
const wait=(s,m)=>E.sync(JSON.parse(JSON.stringify(s)),s.syncedAt+m*60000);
const order=(s,op,arg='',who=0)=>F.quote(s,s.survivors[who],op,String(arg));
const act=(s,...args)=>play(s,order(s,...args));
function club(players=1,started=true){
  const now=Date.UTC(2026,11,21,14);
  let s=E.create({now,seed:20261221});
  C.attach(s,'America/New_York',now);
  s.minute=540;
  for(let i=0;i<players;i++){
    s=play(s,{type:'createSurvivor',name:['Eve','Caleb','Dana','Luis'][i],
      playerId:'p'+i,background:'guide',strength:i===2?'Intelligence':'Strength'});
  }
  return started?act(s,'start'):s;
}
function invasion(opponent=0,players=1,blockhouse=false){
  let s=club(players);
  if(blockhouse){
    s=act(s,'lot','1-bastion');
    s=wait(s,E.nextRefill(s.minute,s)-s.minute);
  }
  const site=2*opponent;
  if(!s.fronts.known.includes(site))s=act(s,'rumor',opponent);
  s=act(s,'scout',site);
  s=act(s,'take',site);
  s=wait(s,E.nextRefill(s.minute,s)-s.minute);
  s=act(s,'take',site);
  assert.throws(()=>act(s,'take',site),/Confirm/);
  return act(s,'force',site);
}

// Each scenario plays all six factions from actual confirmed -3 orders. No
// clock remains open during contact. Resolve once from a serialized save.
for(const [label,seats,blockhouse,expected] of [
  ['empty',[],false,0],['archer',[0],false,0],['fortified',[0],true,4],
  ['pair',[0,1],false,4],['trio',[0,1,2],false,6],
  ['four posts',[0,1,2,3],false,6],['unstaffed blockhouse',[],true,0],
]){
  let wins=0;
  for(const faction of F.factions)test(label+' vs '+faction.name,()=>{
    let s=invasion(faction.id,Math.max(1,seats.length),blockhouse);
    for(const post of seats)s=act(s,'station',post,post);
    const forecasts=[0,1,2].map(i=>F.defense(s,null,i));
    const holds=forecasts.filter(d=>d.held).length>=2;
    const checkpoint=wait(s,359);
    assert.equal(checkpoint.fronts.attack.wave,0);
    const first=wait(checkpoint,1);
    assert.equal(first.fronts.attack.wave,1);
    const saved=wait(s,380);
    assert.deepEqual(wait(first,20).fronts,saved.fronts);
    const f=saved.fronts;
    assert.equal(f.last.won,holds);
    assert.equal(f.attack,null);
    assert.equal(saved.colony.displaced,!holds);
    assert.equal(f.wins,Number(holds));
    assert.equal(f.falls,Number(!holds));
    assert.equal(f.last.lines.length,forecasts.slice(0,2).some(d=>d.held)?3:2);
    assert.deepEqual(f.last.lines.map(l=>l.power),forecasts.slice(0,f.last.lines.length).map(d=>d.power));
    if(holds){
      wins++;
      assert.equal(f.scores[faction.id],0);
      assert.deepEqual(f.badges,[faction.id]);
      assert.equal(saved.survivors[0].frontWork.waves,3);
    }else assert.equal(saved.colony.supplies,0);
    assert.deepEqual(wait(saved,0).fronts,f);
  });
  test(label+' · six-front balance',()=>assert.equal(wins,expected));
}

test('legacy club opens once, preserves gear, rejects stale or malformed orders',()=>{
  const s=club(1,false);
  const start=order(s,'start');
  const built=play(s,start);
  assert.equal(s.fronts,undefined);
  assert.deepEqual(built.survivors[0].items,s.survivors[0].items);
  assert.throws(()=>play(built,start));
  for(const [op,arg] of [['lot','1-constructor'],['post','00'],['move','roads-12-67'],['work','__proto__'],
    ['trade','0'],['scout','11'],['job','0-prototype'],['station','0'],['build','toString']]){
    assert.throws(()=>act(built,op,arg),op);
  }
  const work=order(built,'work','wire');
  const current=act(built,'move','roads-279-246');
  assert.equal(current.fronts.serial,built.fronts.serial);
  assert.equal(wait(current,1).survivors[0].frontStop.x,279);
  assert.throws(()=>play(wait(current,720),work));
  const after=play(current,work);
  assert.throws(()=>play(after,work));
  assert.equal(after.survivors[0].energy,3);
  assert.equal(after.fronts.stock.cells,3);
});

test('two breaches release posts and the official shelter shift keeps clues, ranks and gear',()=>{
  let s=invasion(0,2);
  s.survivors[0].salvage=9;
  const stale=order(s,'work','wire',1);
  const old=s.survivors[0];
  s=wait(s,370);
  assert.equal(s.colony.displaced,true);
  assert.throws(()=>act(s,'work','wire'));
  s=play(s,{type:'join',missionId:'resettle',playerId:'p1'});
  s=wait(s,90);
  assert.equal(s.colony.displaced,false);
  assert.equal(s.colony.settlement,2);
  assert.equal(s.fronts.season,2);
  assert.equal(s.fronts.falls,1);
  assert.deepEqual(s.fronts.evidence,[0]);
  assert.ok(s.fronts.known.includes(1));
  assert.deepEqual(s.fronts.explored,[]);
  assert.deepEqual(s.survivors[0].items,old.items);
  assert.equal(s.survivors[0].salvage,9);
  assert.equal(s.survivors[0].level,old.level);
  assert.throws(()=>play(s,stale));
});

test('an offline defender comes back to the yard, not the last county road',()=>{
  let s=invasion(0,2,true);
  s=act(s,'move','roads-478-373',1);
  const before=order(s,'move','roads-500-375',1);
  s=act(s,'station',1,1);
  assert.throws(()=>play(s,before),/base changed/);
  assert.throws(()=>act(s,'move','roads-500-375',1),/post/);
  s=act(s,'station',0,0);
  s=wait(s,381);
  assert.equal(s.fronts.last.won,true);
  assert.equal(s.survivors[1].frontStop.zone,'base');
  assert.equal(act(s,'move','roads-500-375',1).survivors[1].frontStop.zone,'roads');
});

test('station locks assignments and brace expires after exactly one wave',()=>{
  let s=invasion(0,2);
  s=act(s,'station',1,1);
  assert.ok(E.canJoin(s,'p1','cistern'));
  assert.throws(()=>act(s,'work','chop',1));
  const rank=F.defense(s).power;
  s=act(s,'boost');
  assert.equal(F.defense(s).power,rank+4);
  assert.throws(()=>act(s,'boost'));
  s=wait(s,360);
  assert.equal(s.fronts.attack.boost,false);
  s=act(s,'station',0,1);
  assert.equal(s.fronts.attack.crew.length,1);
  assert.equal(F.onWatch(act(s,'leave','',1),s.survivors[1]),false);
});

test('residents consume at midnight, with one chance to avert departure',()=>{
  let s=club();
  s=act(s,'hire',2);
  s=act(s,'job','2-guard');
  assert.throws(()=>act(s,'job','1-farm'));
  s=act(s,'job','0-metal');
  s.fronts.stock.food=0;
  s.colony.supplies=80;
  const due=E.night(s).midnight-s.minute;
  assert.equal(wait(s,due-1).fronts.missed,0);
  const once=wait(s,due);
  assert.equal(once.fronts.missed,1);
  assert.equal(once.fronts.npcs.length,3);
  assert.equal(wait(once,1440).fronts.npcs.length,2);
  const safe=wait(act(once,'job','0-farm'),1440);
  assert.equal(safe.fronts.missed,0);
  assert.equal(safe.fronts.npcs.length,3);
});

test('stockpile, mess tins, donated crates and caravan arrival reconcile once',()=>{
  let s=club(2);
  const before=s.colony.supplies;
  s.survivors[1].goods.water=1;
  s=act(s,'give','water',1);
  assert.throws(()=>act(s,'give','water',1));
  s=act(s,'meal');
  assert.equal(s.colony.supplies,before+4);
  s=act(s,'build','garage');
  assert.equal(s.survivors[0].energy,0);
  s=act(s,'trade',0,1);
  assert.throws(()=>act(s,'trade',1,1));
  assert.ok(wait(s,179).fronts.trip);
  const arrived=wait(s,180);
  assert.equal(arrived.fronts.trip,null);
  assert.equal(arrived.colony.supplies,before+6);
  assert.equal(arrived.survivors[1].frontWork.trades,1);
  assert.equal(arrived.fronts.stock.food,10);
  assert.equal(wait(arrived,1).fronts.partners[0],1);
  assert.throws(()=>act(arrived,'trade',0));
});

test('all twelve roads, six clues and final switchboard chapter are attainable from the first lead',()=>{
  let s=club();
  s.colony.supplies=80;
  for(let j=0;j<12;j++){
    if(s.survivors[0].energy<1)s=wait(s,E.nextRefill(s.minute,s)-s.minute);
    const site=s.fronts.known.find(x=>!s.fronts.explored.includes(x));
    assert.notEqual(site,undefined);
    s=act(s,'scout',site);
    assert.throws(()=>act(s,'scout',site));
  }
  assert.equal(s.fronts.evidence.length,6);
  assert.equal(s.fronts.explored.length,12);
  assert.equal(F.level(s.fronts),5);
  assert.equal(F.chapter(s.fronts)[0],'Leave a light on');
});

test('practice uses Vacancy level points and each shown +1 equals a quarter stat',()=>{
  let s=club();
  s.survivors[0].xp=5;
  s=act(s,'work','chop');
  assert.equal(s.survivors[0].points,1);
  assert.equal(s.survivors[0].energy,4);
  const before=F.pledge(s.survivors[0],1);
  s=play(s,{type:'upgrade',playerId:'p0',stat:'Strength'});
  assert.equal(F.pledge(s.survivors[0],1).rank,before.rank+1);
  assert.equal(s.survivors[0].points,0);
  s=act(s,'work','chop');
  assert.equal(s.survivors[0].xp,0);
});

test('browser and server run identical campaign rules',()=>{
  for(const file of ['fronts','world','engine','raids','loot']){
    const text=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
    assert.equal(text('public/vacancy/'+file+'.js'),text('supabase/functions/_shared/vacancy-'+file+'.js'));
  }
});

test('perimeter charges 4, 7, 10, freezes each quote and waits for the refill',()=>{
  const pay=s=>({type:'hub',playerId:'p0',verb:'pledge',target:'perimeter/personal',project:W.projectKey(s,'perimeter')});
  let s=club(1,false);
  s.survivors[0].salvage=30;
  s.colony.supplies=50;
  assert.throws(()=>play(s,pay(s)),/perimeter/i);
  s=act(s,'start');
  assert.throws(()=>play(s,{...pay(s),target:'perimeter/shared'}),/bill/);
  for(const [index,cost] of [4,7,10].entries()){
    assert.equal(W.projectCost(s,'perimeter'),cost);
    const old=pay(s);
    for(let i=0;i<cost;i++)s=play(s,pay(s));
    assert.equal(W.level(s,'perimeter'),index+1);
    assert.throws(()=>play(s,pay(s)),/funded/);
    s=wait(s,E.nextRefill(s.minute,s)-s.minute);
    assert.equal(W.level(s,'perimeter'),index+2);
    assert.throws(()=>play(s,old));
  }
  assert.equal(s.survivors[0].salvage,9);
  assert.equal(s.survivors[0].service.total.scrap,21);
  assert.equal(W.projectCost(s,'perimeter'),0);
  assert.throws(()=>play(s,pay(s)),/funded/);
});

test('fence reduces ordinary watch losses only if in place when the watch starts',()=>{
  for(const [level,kept] of [[1,8],[2,9]]){
    const s=club();
    s.colony.awareness=globalThis.VacancyRaids.threshold;
    s.colony.supplies=12;
    s.colony.town.levels.perimeter=level;
    const current=wait(s,0);
    const watch=current.colony.town.defense;
    assert.equal(watch.perimeter,level);
    current.colony.town.levels.perimeter=4;
    assert.equal(wait(current,watch.endsAt-current.minute).colony.supplies,kept);
  }
});

test('no spending a crate or energy on a load that cannot fit',()=>{
  const s=club();
  s.survivors[0].goods.parts=1;
  s.fronts.stock.steel=F.cap(s.fronts)-1;
  assert.throws(()=>act(s,'give','parts'),/whole crate/);
  assert.throws(()=>act(s,'work','scrap'),/whole load/);
  assert.equal(s.survivors[0].goods.parts,1);
  assert.equal(s.survivors[0].energy,4);
});

test('underway crews can use medicine in Six Fronts, never install fixtures',()=>{
  for(const started of [true,false]){
    let s=club(1,started);
    s.survivors[0].health=1;
    s.survivors[0].pack={bandage:1,bell:1};
    s=play(s,{type:'join',missionId:'cistern',playerId:'p0'});
    const use=target=>play(s,{type:'item',playerId:'p0',target});
    assert.throws(()=>use('bell'),/assignment/);
    if(started)assert.equal(use('bandage').survivors[0].health,3);
    else assert.throws(()=>use('bandage'),/assignment/);
  }
});

test('cooks and incoming freight cover the same midnight bill advertised by the motel',()=>{
  let s=club(2);
  s=act(s,'job','1-cook');
  s=act(s,'build','garage');
  s=act(s,'trade',0,1);
  s.colony.supplies=0;
  const before=structuredClone(s);
  const bill=E.night(s);
  assert.deepEqual(s,before);
  assert.equal(bill.projected,3);
  const settled=wait(s,bill.midnight-s.minute);
  assert.equal(settled.colony.supplies,bill.left);
  assert.equal(settled.colony.shortageStreak,0);
  assert.deepEqual(wait(settled,0).fronts,settled.fronts);
});

test('midnight forecasts never settle real pantry work or double-credit a shift',()=>{
  const s=play(club(),{type:'join',missionId:'pantry',playerId:'p0'});
  const before=structuredClone(s);
  E.night(s);
  E.night(s);
  assert.deepEqual(s,before);
  const done=wait(s,s.runs.pantry.endsAt-s.minute);
  assert.equal(done.fronts.stock.food,s.fronts.stock.food+1);
  assert.equal(done.survivors[0].service.total.camp,1);
  assert.equal(wait(done,1).survivors[0].service.total.camp,1);
});

test('a guest joins the yard once and leaves the ordinary escort pool',()=>{
  const s=club();
  s.colony.town.guests=[{id:'guest-0',name:'June Mercer',strength:'Composure',background:'cook'}];
  const hired=act(s,'hire','guest-0');
  assert.equal(hired.fronts.npcs.at(-1).name,'June Mercer');
  assert.equal(hired.fronts.stock.food,s.fronts.stock.food-2);
  assert.equal(hired.survivors[0].energy,s.survivors[0].energy-1);
  assert.equal(W.availableResidents(hired).length,0);
  assert.throws(()=>act(hired,'hire','guest-0'),/unavailable/);
});

test('rank spending expands the real energy bar and construction spends the whole upgraded bar',()=>{
  let s=club();
  s.survivors[0].points=1;
  s=play(s,{type:'upgrade',playerId:'p0',stat:'Energy'});
  assert.equal(s.survivors[0].maxEnergy,4.25);
  assert.equal(s.survivors[0].energy,4.25);
  const work=act(s,'work','gather');
  assert.throws(()=>act(work,'lot','1-farm'),/full energy/);
  const built=act(s,'lot','1-farm');
  assert.equal(built.fronts.plots[1],'farm');
  assert.equal(built.survivors[0].energy,0);
  const next=wait(built,E.nextRefill(built.minute,built)-built.minute);
  assert.equal(next.survivors[0].energy,4.25);
});
