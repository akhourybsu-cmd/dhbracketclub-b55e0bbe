// These are elapsed minutes. Save the quoted pace with the first sign-up so a
// refill, a new facility or damage to the depot cannot move an existing job.
(() => {
  'use strict';
  const W=globalThis.VacancyWorld;
  const stations={
    pantry:'food',garden:'food',meal:'bar',clinic:'housing',cistern:'water',
    install:'depot',depot:'depot',ferry:'trade',waterway:'water',rescue:'housing',
    pump:'armory',spillway:'armory'
  };

  function plan(s,mission){
    const m=globalThis.ColonyEngine.MISSIONS.find(v=>v.id===mission?.id);
    if(!m)throw Error('Unknown assignment.');
    const run=s.runs[m.id];
    if(run){
      // Older saves used the published windows and had no long-haul premium.
      return run.pace??{window:m.window,duration:run.endsAt-run.departsAt,challenge:0,bonus:0,reason:''};
    }

    const {town,van,displaced}=s.colony;
    const camp=m.tier===1;
    const station=stations[m.id]??(m.faction||m.line?'news':m.delivery?'trade':'depot');
    const work=camp?Math.max(1,Math.floor(m.duration/4)):m.duration;
    const upgrades=displaced?0:W.facilities.reduce((n,b)=>n+W.level(s,b.id)-1,0);
    const local=W.open(s,station)?W.level(s,station)-1:0;
    const milestones=Math.min(4,Math.floor(upgrades/4));
    const winch=!displaced&&town.fixtures?.winch&&!W.broken(s,'depot');
    const cuts=[];
    let reduction=0;
    if(local){reduction+=local*(camp?8:3);cuts.push(W.place(station).name);}
    if(milestones){reduction+=milestones*(camp?5:2);cuts.push('town upgrades');}
    if(van){reduction+=camp?10:15;cuts.push('van');}
    if(winch){reduction+=camp?15:10;cuts.push('winch');}
    const saved=Math.min(Math.floor(work*(camp?65:35)/100),Math.ceil(work*reduction/100));
    const notes=[];
    if(saved)notes.push(cuts.join(' + ')+' · '+saved+' min saved');

    // Only optional repeat trips carry the premium. First contacts, ferry
    // trades, water deliveries and rescues keep their original target.
    const veteranLead=m.id.startsWith('lead-')&&town.standing[m.faction]>=2;
    const challenge=Number(upgrades>=8&&(veteranLead||m.id==='spillway'));
    const bonus=challenge*2;
    if(challenge)notes.push('Long haul · +1 target · +2 scrap on success');
    return {window:camp?1:m.window,duration:work-saved,challenge,bonus,reason:notes.join(' · ')};
  }
  globalThis.VacancyPace={plan};
})();
