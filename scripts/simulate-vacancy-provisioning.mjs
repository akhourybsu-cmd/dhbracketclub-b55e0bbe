// Run from the repo with node scripts/simulate-vacancy-provisioning.mjs [seeds].
// One real 7-day colony per seed and strategy. Same pay times, starting pair,
// role-level spending and dice seeds. No test clocks or bonuses in production.
import { E } from '../tests/vacancy-spare.mjs';
const W=globalThis.VacancyWorld;
const count=Number(process.argv[2]??32);
if(!Number.isSafeInteger(count)||count<1||count>512)throw Error('Choose 1–512 seeds.');
const team=['Lee','Sal'];
function week(seed,supplies,hours,policy){
  let s=E.create({now:Date.UTC(2026,11,12,9),seed});
  s.colony.supplies=supplies;
  const issue=(type,playerId,fields)=>{s=E.apply(s,{type,playerId,...fields},s.syncedAt);};
  const wait=target=>{s=E.sync(s,s.syncedAt+(target-s.minute)*60000);};
  for(const player of team)issue('createSurvivor',player,{name:player,background:'dispatcher',strength:'Strength'});
  let trips=0,minutes=0,failures=0,visits=0;
  for(let day=0;day<7;day++)for(const hour of hours){
    wait(day*1440+hour*60);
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
      while(s.survivors[i].points>0)issue('upgrade',id,{stat:s.survivors[i].stats[stat]<4?stat:'Energy'});
    }
  }
  wait(7*1440);
  const p=s.survivors[0];
  return {trips,visits,energy:trips*2,minutes,failures,net:s.colony.supplies-supplies,
    xp:(p.level-1)*6+p.xp,scrap:p.salvage,favors:s.colony.town.favors};
}
for(const supplies of [7,40])for(const hours of [[9,17],[9,13,17,21]])for(const policy of ['Ferry','Alternate']){
  const samples=Array.from({length:count},(_,i)=>week(Math.imul(i+1,0x9e3779b9),supplies,hours,policy));
  const mean=key=>+(samples.reduce((sum,x)=>sum+x[key],0)/count).toFixed(2);
  console.log(JSON.stringify({supplies,hours,policy,seeds:count,
    ...Object.fromEntries(Object.keys(samples[0]).map(k=>[k,mean(k)]))}));
}
