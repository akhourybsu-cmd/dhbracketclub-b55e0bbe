// node scripts/simulate-vacancy-campaign.mjs [seeds] [days] [raid interval in days, 0 to skip] [--no-trucks]
// A fixed series of check-ins in a developed motel. No club credentials,
// direct inventory edits or synthetic roll outcomes after check-in.
// --no-trucks skips only the optional morning shipment from motel stores.
// Deliveries still include freight earned on missions and raids.
import assert from 'node:assert/strict';
import { E } from '../tests/vacancy-spare.mjs';
const {ColonyCalendar:C,VacancyWorld:W,VacancyRaids:R,VacancyLoot:L}=globalThis;
const args=process.argv.slice(2).filter(arg=>arg!=='--no-trucks');
const manualTrucks=!process.argv.includes('--no-trucks');
assert.ok(args.length<=3&&!args.some(arg=>arg.startsWith('--')),'Use [seeds] [days] [raid interval] [--no-trucks]');
const samples=Number(args[0]??4),days=Number(args[1]??56);
for(const n of [samples,days])assert.ok(Number.isInteger(n)&&n>0&&n<=90,'Use 1–90 seeds and days');
const raidInterval=Number(args[2]??1);
assert.ok(Number.isInteger(raidInterval)&&raidInterval>=0,'Use a nonnegative raid interval');
const cast=[
  ['Sal','dispatcher','Strength'],['Jo','carpenter','Intelligence'],
  ['Kit','mechanic','Charisma'],['June','guide','Strength']
];
function run(seedIndex,size,callFavors){
  const now=seedIndex%2?Date.UTC(2026,9,20,13):Date.UTC(2026,1,23,14);
  let s=E.create({now,seed:Math.imul(seedIndex+1,0x9e3779b9)});
  C.attach(s,'America/New_York',now);
  const report={raids:0,wins:0,watches:0,held:0,spent:0,trucks:0,shortages:0,losses:0};
  const act=(playerId,type,fields)=>{s=E.apply(s,{type,playerId,...fields},s.syncedAt)};
  const team=cast.slice(0,size).map(([name,background,strength])=>{
    act(name,'createSurvivor',{name,background,strength});
    return name;
  });
  const person=id=>s.survivors.find(p=>p.id===id);
  Object.assign(s.colony,{garden:2,filter:true,van:true,trust:6,shelter:5,supplies:40});
  Object.assign(s.colony.town.levels,{food:3,water:2});
  const tick=t=>{
    assert.ok(t>=s.minute);
    const events=[];
    s=E.sync(s,s.syncedAt+(t-s.minute)*60000,events);
    for(const event of events)if(event.kind==='night'&&event.shortage)report.shortages++;
    assert.ok(E.availableSupplies(s)>=0&&s.colony.town.favors>=0);
    for(const p of s.survivors){
      assert.ok(E.availableEnergy(s,p.id)>=0&&p.energy<=p.maxEnergy);
      assert.ok(p.xp>=0&&p.xp<6&&p.salvage>=0&&p.salvage<=99);
    }
  };
  const party=offset=>Array.from({length:Math.min(size,2)},(_,i)=>team[(offset+i)%size]);
  const invest=id=>{
    while(person(id).points){
      const stat=['Strength','Charisma','Dexterity','Intelligence','Composure'].find(k=>person(id).stats[k]<L.skillCap);
      act(id,'upgrade',{stat:stat||'Energy'});
    }
  };
  function shift(crew,id){
    for(const member of crew){
      if(E.canJoin(s,member,id))continue;
      act(member,'join',{missionId:id,booking:E.booking(s,member,id)});
    }
    if(!s.runs[id])return;
    tick(s.runs[id].endsAt);
    for(const member of crew)invest(member);
  }
  function pledge(event,crew){
    const current=()=>s.colony.town[event.mode];
    const back=(id,extra)=>act(id,'raid',{verb:'pledge',target:event.id,stat:R.best(person(id),event),...extra});
    const ready=crew.filter(id=>!R.reason(s,person(id),event));
    for(const id of ready)if(!R.member(current(),id))back(id);
    // Join first, then buy the fewest +2 boosts that improve the chance of
    // winning. If even all available favors cannot help, save them.
    const before=R.forecast(current());
    const available=Math.min(s.colony.town.favors,ready.length);
    if(callFavors&&before.need<=6+2*available){
      for(const id of ready.slice(0,available)){
        if(R.forecast(current()).odds>=1)break;
        back(id,{favor:'yes'});
        report.spent++;
      }
    }
    tick(event.endsAt);
    const outcome=s.reports.find(r=>r.eventId===event.id).outcome;
    if(event.mode==='raid'){
      report.raids++;
      if(outcome==='Raid won')report.wins++;
    }else{
      report.watches++;
      if(outcome==='Held the gate')report.held++;
    }
  }
  for(let d=0;d<days;d++){
    const next=C.next(s.minute,s,1440,9*60);
    const base=s.minute;
    // Reload through report rollover and daylight saving time. This also
    // catches accidental reseeding or duplicate settlement after hydration.
    const copy=JSON.parse(JSON.stringify(s));
    assert.deepEqual(E.sync(copy,s.syncedAt),s);
    if(s.colony.displaced){
      report.losses++;
      shift([team[0]],'resettle');
    }
    const first=party(d),second=party(d+2);
    const order=W.freightPlan(s,E.availableSupplies(s));
    if(manualTrucks&&!order.reason){
      act(first[0],'hub',{verb:'freight',target:order.target});
      assert.equal(s.colony.freight.sent,order.sent+order.cost);
      report.trucks++;
    }
    shift(first,'ferry');
    tick(base+240);
    if(W.open(s,'bar')){
      act(second[0],'hub',{verb:'listen'});
      shift(second,s.reports[0].missionId);
    }
    const watch=s.colony.town.defense;
    if(watch)pledge(watch,first);
    if(s.minute<base+540)tick(base+540);
    // Rotate three sites. For four members, only two attend any given roll.
    const site=R.bases[report.raids%R.bases.length];
    if(raidInterval&&d%raidInterval===0&&!R.launchReason(s,person(first[0]),site,E.availableSupplies(s))){
      act(first[0],'raid',{verb:'launch',target:site.id});
      pledge(s.colony.town.raid,first);
    }
    if(s.colony.town.defense)pledge(s.colony.town.defense,second);
    tick(next);
    assert.ok(s.reports.length<=120);
    assert.equal(E.day(s.minute,s),d+2);
  }
  return {...report,supplies:s.colony.supplies,favors:s.colony.town.favors,
    deliveries:W.freightPlan(s,E.availableSupplies(s)).deliveries,
    minLevel:Math.min(...s.survivors.map(p=>p.level)),maxLevel:Math.max(...s.survivors.map(p=>p.level))};
}
for(const members of [1,2,4])for(const callFavors of (raidInterval?[false,true]:[false])){
  const rows=Array.from({length:samples},(_,i)=>run(i,members,callFavors));
  const means=Object.fromEntries(Object.keys(rows[0]).map(k=>[k,+(rows.reduce((n,row)=>n+row[k],0)/samples).toFixed(2)]));
  console.log(JSON.stringify({members,callFavors,days,samples,raidInterval,...(manualTrucks?{}:{manualTrucks}),...means}));
}
