// A read-only manifest for a single trip. Only the engine can commit a
// departure or issue a return receipt. A room key identifies one survivor
// even after another character checks in under the same account or name.
(() => {
  'use strict';
  const routes=new Map(window.ColonyEngine.MISSIONS
    .filter(m=>m.tier>1||m.id==='cistern').map(m=>[m.id,m]));
  const positive=n=>Number.isSafeInteger(n)&&n>0;
  const outcomes=['Clean success','Exceptional success','Costly success','Failure'];
  const gear={Intelligence:'notes',Strength:'bag',Charisma:'notes',Composure:'lamp',Dexterity:'tool'};
  const kit={water0:'pail',water1:'cloth',water2:'lamp',water3:'notes',intake:'tool',brace:'tool',
    repair:'tool',haul:'pail',route:'lamp',lookout:'lamp',rescue:'lamp'};

  function rider({keyNo,name},tool){
    return {keyNo,name,coat:window.VacancyShiftWatch.colourFor({keyNo}),tool};
  }
  function trip(m,record,home,people,cargo=''){
    const key=m.id+'@'+record.dispatchId;
    const site=m.id==='cistern'?'Cistern':window.VacancyMap.location(m);
    return {key,missionId:m.id,site,home,people,cargo};
  }

  function departure(s,run){
    const m=routes.get(run?.missionId),active=s?.runs?.[m?.id];
    if(!m||!s?.colony||s.colony.displaced||run.phase!=='active'||!positive(run.dispatchId)||
      active?.phase!=='active'||active.dispatchId!==run.dispatchId||active.departsAt!==run.departsAt||active.endsAt!==run.endsAt||
      !Array.isArray(run.crew)||active.crew?.length!==run.crew.length||
      run.crew.length<m.minCrew||run.crew.length>m.maxCrew||
      !(run.departsAt<=s.minute&&s.minute<run.endsAt))return null;
    const people=[];
    // Look up the departing crew only. Someone wrapping a battery at the
    // garage is working, but never accompanies the depot party.
    for(const [i,row] of run.crew.entries()){
      if(!row||active.crew[i]?.playerId!==row.playerId||active.crew[i]?.role!==row.role)return null;
      const p=s.survivors?.find(person=>person.id===row.playerId);
      const role=m.roles.find(r=>r.id===row.role);
      if(!p||p.condition!=='Ready'||!positive(p.keyNo)||!role||people.some(r=>r.keyNo===p.keyNo))return null;
      people.push(rider(p,kit[role.id]||gear[role.stat]||'bag'));
    }
    return trip(m,run,false,people);
  }

  // Use only the filed quantities. County freight, departure costs, scrap
  // and personal items do not contribute to the motel's shared supply total.
  function haul(m,r,people){
    if(r.outcome==='Failure')return m.id==='depot'?'No battery':'No supplies';
    if(m.id==='depot'&&r.tokens.includes('+1 van battery')){
      people[0].tool='battery';
      return 'Van battery';
    }
    const labels=[];
    const water=m.id==='cistern'||m.id==='waterway';
    const shared=r.tokens.find(t=>/^\+[1-9]\d* shared supplies$/.test(t));
    const bonus=m.line&&window.VacancyLine.marks.some(mark=>r.tokens.includes(mark.name+' · +1 shared supply'));
    const count=shared?parseInt(shared,10):Number(bonus);
    if(count){
      for(const p of people.slice(0,count))p.tool=water?'pail':'crate';
      labels.push(count+(count===1?' supply':' supplies'));
    }
    if(m.id==='pump'&&r.tokens.includes('Filter recovered'))labels.unshift('Filter');
    if(m.line){
      const crate=r.tokens.find(t=>/^1 (water|parts|materials|food) crate · (In storage|Services restored|Held at the depot)$/.test(t));
      if(crate){
        people.at(-1).tool='crate';
        labels.push(crate.split(' · ')[0]);
      }else if(r.tokens.some(t=>t.startsWith('Postcard · '))){
        if(!count)people[0].tool='notes';
        labels.push('Postcard');
      }
    }
    return labels.join(' · ');
  }

  function strandedIndex(s,r,people){
    const candidates=people.filter(p=>r.tokens.includes(p.name+' stranded'));
    if(candidates.length===1)return people.indexOf(candidates[0]);
    // The crossing receipt doesn't record a separate stranded key. On a
    // namesake collision, use the exact deadline or a dated register page
    // before it. If the records disagree, omit the scene.
    const deadline=r.minute+1440;
    const keys=new Set((s.survivors||[]).filter(p=>p.condition==='Stranded'&&p.rescueBy===deadline).map(p=>p.keyNo));
    for(const page of s.register?.pages||[]){
      if((page.outcome==='Rescued'&&page.minute>r.minute&&page.minute<=deadline)||
         (page.outcome==='Lost'&&page.minute===deadline))keys.add(page.keyNo);
    }
    const match=candidates.filter(p=>keys.has(p.keyNo));
    return match.length===1?people.indexOf(match[0]):-1;
  }

  function homecoming(s,r){
    const m=routes.get(r?.missionId);
    if(!m||!s?.colony||s.colony.displaced||!positive(r.dispatchId)||!Number.isSafeInteger(r.minute)||r.minute>s.minute||
      !Array.isArray(r.crew)||!Array.isArray(r.crewKeys)||!Array.isArray(r.tokens)||!r.tokens.every(t=>typeof t==='string')||
      r.crew.length!==r.crewKeys.length||!r.crewKeys.every(positive)||new Set(r.crewKeys).size!==r.crewKeys.length)return null;
    if(m.id==='cistern'?r.outcome!=='Complete':m.id==='rescue'?r.outcome!=='Rescued':!outcomes.includes(r.outcome))return null;
    const resident=key=>s.survivors?.find(p=>p.keyNo===key)||s.resting?.find(p=>p.keyNo===key)||
      s.register?.pages?.find(p=>p.keyNo===key);
    const people=[];
    for(const [i,key] of r.crewKeys.entries()){
      const p=resident(key);
      if(!p)return null;
      // The engine appends assistants after the crew. A member may have
      // chosen a name ending in "(camp assist)", so compare the whole entry.
      if(m.id==='depot'&&i===r.crew.length-1&&r.crew[i]===p.name+' (camp assist)')continue;
      if(r.crew[i]!==p.name)return null;
      people.push(rider(p,'bag'));
    }
    if(people.length<m.minCrew||people.length>m.maxCrew)return null;
    if(m.tier===3){
      const crossing=window.VacancyBriefing.crossing(r);
      if(!outcomes.includes(crossing))return null;
      if(crossing==='Failure'){
        const at=strandedIndex(s,r,people);
        if(at<0)return null;
        people.splice(at,1);
      }
    }
    if(m.id==='rescue'){
      const saved=positive(r.rescuedKey)&&resident(r.rescuedKey);
      if(!saved||r.crewKeys.includes(saved.keyNo)||!r.tokens.includes(saved.name+' rescued'))return null;
      people[0].tool='lamp';
      people.push(rider(saved,'rest'));
      return trip(m,r,true,people,'Rescued '+saved.name);
    }
    return trip(m,r,true,people,haul(m,r,people));
  }
  window.VacancyJourneyRoster={departure,homecoming};
})();
