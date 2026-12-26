// Run from the repo with node scripts/simulate-vacancy-provisioning.mjs [seeds] [days] [--truck] [--established].
// One simulated colony per seed and strategy. Same pay times, starting pair,
// role-level spending and dice seeds. No test clocks or bonuses in production.
import { E } from '../tests/vacancy-spare.mjs';
const W=globalThis.VacancyWorld;
const args=process.argv.slice(2).filter(v=>!['--truck','--established'].includes(v));
const count=Number(args[0]??32),days=Number(args[1]??7);
const truck=process.argv.includes('--truck');
if(!Number.isSafeInteger(days)||days<1||days>56)throw Error('Choose 1–56 days.');
if(!Number.isSafeInteger(count)||count<1||count>512)throw Error('Choose 1–512 seeds.');
const established=process.argv.includes('--established');
const roster=established?['Lee','Sal','Jo','Kit']:['Lee','Sal'];
function simulate(seed,supplies,hours,policy){
  let s=E.create({now:Date.UTC(2026,11,12,9),seed});
  s.colony.supplies=supplies;
  const issue=(type,playerId,fields)=>{s=E.apply(s,{type,playerId,...fields},s.syncedAt);};
  const wait=target=>{s=E.sync(s,s.syncedAt+(target-s.minute)*60000);};
  for(const player of roster)issue('createSurvivor',player,{name:player,background:'dispatcher',strength:'Strength'});
  // Four rotating volunteers in a developed motel, two on each trip.
  // No pantry, desk, hospital, trade or staff actions in either policy.
  if(established){
    Object.assign(s.colony,{garden:2,filter:true,van:true,trust:6,shelter:5});
    Object.assign(s.colony.town.levels,{food:3,water:2});
  }
  let trips=0,minutes=0,failures=0,visits=0,trucks=0,shortages=0;
  for(let day=0;day<days;day++)for(const hour of hours){
    wait(day*1440+hour*60);
    const start=(trips*2)%roster.length,team=roster.slice(start,start+2);
    if(hour===hours[0]&&s.colony.shortageStreak)shortages++;
    if(truck){
      const order=W.freightPlan(s,E.availableSupplies(s));
      if(!order.reason){
        issue('hub',team[0],{verb:'freight',target:order.target});
        trucks++;
      }
    }
    if(team.some(id=>E.canJoin(s,id,'ferry')))continue;
    const t=s.colony.town;
    let missionId='ferry';
    // Compare one departure per check-in, two people × two energy each.
    if(policy==='Alternate'&&trips%2&&W.open(s,'bar')&&
      (t.heardAt!==W.period(s)||t.rumors<W.rumorLimit(s))){
      issue('hub',team[0],{verb:'listen'});
      missionId=s.reports[0].missionId;
      visits++;
    }
    for(const id of team)issue('join',id,{missionId});
    const end=s.runs[missionId].endsAt;
    minutes+=end-s.minute;
    wait(end);
    trips++;
    failures+=Number(s.reports.find(r=>r.missionId===missionId).outcome==='Failure');
    for(const [i,id] of team.entries()){
      const stat=i?'Strength':'Charisma';
      const seat=start+i;
      while(s.survivors[seat].points>0)issue('upgrade',id,{stat:s.survivors[seat].stats[stat]<4?stat:'Energy'});
    }
  }
  wait(days*1440);
  if(s.colony.shortageStreak)shortages++;
  const p=s.survivors[0];
  return {trips,visits,energy:trips*4/roster.length,minutes,failures,net:s.colony.supplies-supplies,
    trucks,shortages,freight:s.colony.freight?.sent||0,xp:(p.level-1)*6+p.xp,scrap:p.salvage,favors:s.colony.town.favors};
}
for(const supplies of [7,40])for(const hours of [[9,17],[9,13,17,21]])for(const policy of ['Ferry','Alternate']){
  const samples=Array.from({length:count},(_,i)=>simulate(Math.imul(i+1,0x9e3779b9),supplies,hours,policy));
  const mean=key=>+(samples.reduce((sum,x)=>sum+x[key],0)/count).toFixed(2);
  console.log(JSON.stringify({supplies,hours,policy,seeds:count,days,established,truck,
    ...Object.fromEntries(Object.keys(samples[0]).map(k=>[k,mean(k)]))}));
}
