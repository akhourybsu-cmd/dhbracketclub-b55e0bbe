import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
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

const { ColonyEngine:E, ColonyCalendar:C, VacancyWorld:W, VacancyCounty:county }=globalThis;
const now=Date.UTC(2026,11,12,14);
const act=(s,type,fields)=>E.apply(s,{type,...fields},now);
function camp(size=2,seed=937){
  let s=E.create({now,seed});
  for(let i=0;i<size;i++)s=act(s,'createSurvivor',{playerId:'p'+i,name:'Guest '+i,background:i%2?'guide':'mechanic',strength:i%2?'Strength':'Charisma'});
  return s;
}
const tick=(s,minutes)=>act(s,'advance',{minutes});
const join=(s,missionId,n=0,role)=>act(s,'join',{playerId:'p'+n,missionId,role});
const town=(s,verb,target='',n=0)=>act(s,'hub',{playerId:'p'+n,verb,target});
const go=(s,id,n=1)=>{
  for(let i=0;i<n;i++)s=join(s,id,i);
  return tick(s,s.runs[id].endsAt-s.minute);
};
test('the browser and host ship identical calendar, county, world and expedition rules',()=>{
  for(const f of ['calendar','county','world','pace','loot','shop','raid-puzzles','raids','calls','line','requests','patch','engine']){
    assert.deepEqual(fs.readFileSync('public/vacancy/'+f+'.js'),fs.readFileSync('supabase/functions/_shared/vacancy-'+f+'.js'));
  }
});
test('27 local groups have reciprocal alliances and conflicts, with an assignment for each',()=>{
  assert.equal(new Set(county.map(f=>f.name)).size,27);
  const shapes=new Set(county.map(f=>f.id.split('-')[0]));assert.equal(shapes.size,9);
  for(const t of shapes)assert.equal(county.filter(f=>f.id.startsWith(t+'-')).length,3);
  for(const f of county){
    assert.ok(W.missions.some(m=>m.faction===f.id));
    for(const kind of ['ally','rival'])assert.ok(f.links.some(l=>l.kind===kind),f.name+' '+kind);
    for(const e of f.links)assert.ok(county.find(g=>g.name===e.name).links.some(x=>x.name===f.name&&x.kind===e.kind));
  }
});
test('DST changes refill in local time but never shorten an expedition',()=>{
  for(const [date,elapsed] of [[Date.UTC(2026,2,8,5),660],[Date.UTC(2026,10,1,4),780]]){
    const s=camp();s.syncedAt=date;C.attach(s,'America/New_York',date);
    assert.equal(s.minute,0);assert.equal(E.nextRefill(s.minute,s),elapsed);
    const working=E.apply(s,{type:'join',playerId:'p0',missionId:'ferry'},date);
    assert.equal(working.runs.ferry.endsAt,165);
    const back=E.sync(working,date+elapsed*60000);
    assert.equal(E.clock(back.minute,back),'Day 1 · 12:00 PM');
    assert.equal(back.survivors[0].energy,4);assert.equal(back.reports[0].minute,165);
    assert.equal(E.nextRefill(back.minute,back),elapsed+720);
  }
});
test('a long open-tab gap agrees with a continuously visited colony',()=>{
  const a=camp();let b=a;
  for(let i=1;i<=6*24;i++)b=E.sync(b,now+i*3600000);
  assert.deepEqual(E.sync(a,now+6*86400000),b);
});
test('bar leads stay private until discovered, expire and leave evidence after an investigation',()=>{
  const m=W.missions.find(v=>v.id==='lead-town-0');
  let s=camp();assert.equal(W.visible(s,m),false);assert.throws(()=>join(s,m.id));
  s=town(s,'listen');assert.equal(W.visible(s,m),true);
  assert.throws(()=>town(s,'listen'),/visitors/);
  assert.equal(W.visible(tick(tick(s,1440),1440),m),false);
  s=go(s,m.id,2);assert.equal(s.colony.town.passbook,'held');
  assert.ok(s.colony.town.heard.some(x=>x.status==='Verified'));
  assert.equal(town(s,'passbook','keep').colony.trust,-1);
  const returned=town(s,'passbook','return');assert.throws(()=>town(returned,'passbook','keep'));
  s=go(returned,'waterway',2);assert.equal(s.reports[0].returnScene,'water');
  assert.equal(s.colony.town.stock.water,1);
  assert.equal(s.colony.town.guests.length,1);
});
test('a room key passes to one replacement, and a companion cannot be double booked',()=>{
  let s=go(town(camp(),'listen'),'lead-town-0',2);
  const id=s.colony.town.guests[0].id;
  s=town(s,'invite',id);
  assert.throws(()=>town(s,'invite',id,1));
  s=town(s,'release');s.survivors[0].condition='Lost';
  s=act(s,'createSurvivor',{playerId:'p0',residentId:id});
  assert.equal(s.survivors[1].name,'June Mercer');assert.equal(s.colony.town.guests.length,0);
  assert.throws(()=>act(s,'createSurvivor',{playerId:'p0',residentId:id}));
});
test('each building has four delayed upgrades, with the last one gated by a special delivery',()=>{
  for(const b of W.facilities){
    let s=camp();s.colony.supplies=50;s.survivors[0].salvage=50;
    for(let lv=1;lv<=4;lv++){
      const need=W.projectCost(s,b.id);
      for(let i=0;i<need-1;i++)s=town(s,'pledge',b.id+'/personal');
      if(lv===4){
        assert.throws(()=>town(s,'pledge',b.id+'/personal'),/Recover/);
        s=go(s,'fetch-'+b.id);
      }
      s=town(s,'pledge',b.id+'/personal');
      assert.throws(()=>town(s,'pledge',b.id+'/personal'),/funded/);
      assert.equal(W.level(s,b.id),lv);
      s=tick(s,E.nextRefill(s.minute,s)-s.minute);
      assert.equal(W.level(s,b.id),lv+1);
    }
    assert.equal(W.projectCost(s,b.id),0);
  }
});
test('loaned kits retain wear, escrow and service limits hold, and cancelled hires refund once',()=>{
  let s=camp(3);const t=s.colony.town;
  t.levels.armory=3;s.survivors[0].salvage=30;
  s=town(town(s,'kit','make'),'kit','fit');s=go(s,'ferry');
  const before=s.survivors[0].kitUses;
  s=town(s,'store',W.kit);s=town(s,'claim',W.kit,1);
  assert.equal(s.survivors[1].kitUses,before);assert.equal(s.survivors[0].kitUses,0);
  assert.throws(()=>town(s,'claim',W.kit));
  s=tick(s,E.nextRefill(s.minute,s)-s.minute);
  s.colony.town.offer={id:'hire',name:'Milo',stat:'Composure',fee:4,until:W.period(s)+2};
  const funds=s.survivors[0].salvage;
  s=town(s,'hire');s.colony.supplies=2;s=act(s,'join',E.station(s,'p0','pump','intake').action);
  assert.throws(()=>town(s,'pledge','bar/shared',2));
  s=tick(s,45);assert.equal(s.survivors[0].salvage,funds);assert.equal(s.survivors[0].support,undefined);
  assert.throws(()=>town(s,'hire','',2));
});
test('missed deliveries can be restored and relocation keeps personal inventory intact',()=>{
  let s=camp();s.colony.supplies=0;s.survivors[0].salvage=8;
  s=tick(s,900);const k=s.colony.town.short[0];assert.ok(k);
  s=go(s,'service-'+k);assert.ok(!s.colony.town.short.includes(k));
  for(let i=0;i<4;i++)s=tick(s,1440);
  assert.ok(s.colony.displaced);assert.throws(()=>join(s,'meal'));
  s=go(s,'resettle');assert.equal(s.colony.settlement,2);assert.ok(!s.colony.displaced);
  assert.ok(s.survivors[0].salvage>=8);assert.equal(s.colony.shelter,3);
});
test('a completed rescue preserves the original player and records the assisted return',()=>{
  let s=camp();s.survivors[1].condition='Stranded';s.survivors[1].rescueBy=s.minute+100;
  s=go(s,'rescue');assert.equal(s.survivors[1].condition,'Ready');
  assert.equal(s.reports[0].returnScene,'assisted');
});
test('30 days of one daily water haul per player sustain small and large colonies without runaway income',()=>{
  for(const size of [1,2,4,8]){
    let s=camp(size);
    for(let d=0;d<30;d++){
      for(let offset=0;offset<size;offset+=4){
        for(let j=offset;j<Math.min(size,offset+4);j++)s=join(s,'cistern',j);
        s=tick(s,40);
      }
      assert.throws(()=>join(s,'cistern'),/already hauled/);
      s=tick(s,1440-s.minute%1440);
      assert.equal(s.colony.shortageStreak,0);assert.equal(s.colony.shelter,4);
    }
    assert.ok(s.colony.supplies>=7&&s.colony.supplies<=37,'size '+size+' end '+s.colony.supplies);
  }
});

test('all 27 stories resolve in a rotating county and their choices are final for the whole club',()=>{
  const seen=new Set();
  for(let i=0;i<27;i++){
    let s=camp(2,937);s.colony.town.visits=i;
    s=town(s,'listen');
    const mid=s.reports[0].missionId;
    const m=W.missions.find(v=>v.id===mid);
    assert.ok(m?.description);assert.ok(!seen.has(mid));seen.add(mid);
    s=go(s,mid,2);
    const report=s.reports[0];
    assert.notEqual(report.outcome,'Failure',mid);
    assert.ok(report.story.length>40&&!report.story.includes('undefined'),mid);
    const decision=W.decisions[m.faction];
    if(decision){
      const stock=town(s,'decision',m.faction+'/stock');
      assert.equal(stock.colony.supplies,s.colony.supplies+3);
      assert.equal(stock.colony.awareness,1);
      assert.throws(()=>town(stock,'decision',m.faction+'/favor',1),/settled/);
      const favor=town(s,'decision',m.faction+'/favor',1);
      assert.equal(favor.colony.town.standing[m.faction],2);
    }
  }
  assert.equal(seen.size,27);
});

test('a crew can forecast danger and keep a dungeon objective even on a failed return',()=>{
  let before=camp();
  before=act(before,'join',E.station(before,'p0','pump','intake').action);
  before=act(before,'join',E.station(before,'p1','pump','brace').action);
  const forecast=E.forecast(before,'pump');
  assert.equal(forecast.checks.length,2);
  let success=0,stranded=0,both=0;
  for(let i=0;i<1200;i++){
    before.rng=Math.imul(i,2654435761)>>>0;
    const s=tick(before,405);
    const won=s.colony.filter,cutOff=s.survivors[0].condition==='Stranded';
    success+=Number(won);stranded+=Number(cutOff);both+=Number(won&&cutOff);
    assert.ok(s.colony.supplies>=0);
  }
  assert.ok(Math.abs(success/1200-forecast.checks[0].odds)<.03);
  assert.ok(Math.abs(1-stranded/1200-forecast.checks[1].odds)<.03);
  assert.ok(both>0);
});

test('an escort refund never overfills a purse or disappears after the survivor earns more scrap',()=>{
  let s=camp();
  s.survivors[0].salvage=99;
  s.colony.town.offer={id:'hire',name:'Eli',stat:'Strength',fee:4,until:W.period(s)+2};
  s=town(s,'hire');
  s=go(s,'cistern');
  assert.equal(s.survivors[0].salvage,96);
  s=town(s,'release');
  assert.equal(s.survivors[0].salvage,99);
  assert.equal(s.survivors[0].escortRefund,1);
  s=E.sync(JSON.parse(JSON.stringify(s)),now);
  s.colony.town.passbook='held';
  assert.throws(()=>town(s,'passbook','keep'),/room for 2 scrap/);
  assert.equal(s.colony.town.passbook,'held');
  assert.equal(s.colony.trust,0);
  s=town(s,'pledge','depot/personal');
  assert.equal(s.survivors[0].salvage,99);
  assert.equal(s.survivors[0].escortRefund,undefined);
  s=town(s,'pledge','depot/personal');
  assert.equal(s.survivors[0].salvage,98);
  assert.throws(()=>town(s,'passbook','keep'),/room for 2 scrap/);
  s=town(s,'pledge','depot/personal');
  s=town(s,'passbook','keep');
  assert.equal(s.survivors[0].salvage,99);
  assert.equal(s.colony.trust,-1);
});

test('a refill releases expired companions on routine shifts but preserves risky signups through departure',()=>{
  let s=camp();
  s.colony.town.guests=[{id:'guest-0',name:'June Mercer',background:'cook',strength:'Composure'}];
  s=town(s,'invite','guest-0');
  s=tick(s,1440-s.minute-3);
  assert.equal(W.availableResidents(s).length,0);
  const hauling=tick(join(s,'cistern'),3);
  assert.equal(hauling.runs.cistern.phase,'active');
  assert.equal(hauling.survivors[0].support,undefined);
  assert.equal(W.availableResidents(hauling).length,1);
  const crossing=tick(join(s,'ferry'),3);
  assert.equal(crossing.runs.ferry.phase,'recruiting');
  assert.equal(W.availableResidents(crossing).length,0);
  const leaving=tick(crossing,27);
  assert.equal(leaving.survivors[0].support.departed,true);
  assert.equal(W.availableResidents(leaving).length,0);
  assert.equal(W.availableResidents(tick(leaving,135)).length,1);
});
