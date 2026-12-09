(function(root,factory){
  const api=factory();
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  if(root)root.ColonyEngine=api;
})(typeof globalThis==='object'?globalThis:this,function(){
'use strict';
const STATS=['Charisma','Intelligence','Strength','Dexterity','Composure'];
const BACKGROUNDS=[
  ['mechanic','Mechanic','Intelligence','Dexterity','Test meter','Adds 1 when testing a battery or diagnosing the station intake.'],
  ['medic','Medic','Intelligence','Composure','First-aid pouch','Prevents pump station fatigue for the wearer.'],
  ['guide','Trail Guide','Dexterity','Composure','Survey compass','Adds 1 when guiding a depot run.'],
  ['carpenter','Carpenter','Strength','Dexterity','Folding rule','Adds 1 when bracing the station intake.'],
  ['cook','Cook','Strength','Charisma','Spice tin','Cooking a hot meal earns an extra supply once per day.'],
  ['dispatcher','Radio Dispatcher','Charisma','Composure','Hand radio','Adds 1 when negotiating at the ferry.']
].map(([id,name,s1,s2,item,perk])=>({id,name,stats:[s1,s2],item,perk}));
const role=(id,name,stat)=>({id,name,stat});
const camp=(id,name,location,duration,stat,description,reward)=>({
  id,name,tier:1,location,duration,window:5,energy:1,supplyCost:0,minCrew:1,maxCrew:1,roles:[role('worker','Work shift',stat)],description,reward,risk:'Routine work. No injury risk.'
});
const MISSIONS=[
  camp('pantry','Seal the pantry','Diner',20,'Dexterity','Rain is getting under the storeroom door. Keep the flour dry for one more night.','Reduce tonight’s upkeep by 1.'),
  camp('garden','Tend the pool garden','Courtyard',40,'Strength','Carry soil into the drained pool. Two shifts establish a producing garden.','Advance the garden by one shift. A complete garden produces 1 supply each midnight.'),
  camp('meal','Cook a hot meal','Diner',25,'Charisma','Set a pot on the stove before the crew departs.','Well Fed protects departing survivors from fatigue until the next refill.'),
  camp('clinic','Patch the clinic roof','Clinic',25,'Dexterity','Fix the leaking seam above the recovery beds.','Restore 1 shelter, up to 5.'),
  {id:'depot',name:'Recover the van battery',tier:2,location:'County depot',duration:120,window:30,energy:2,supplyCost:1,minCrew:1,maxCrew:2,
    roles:[role('repair','Test the battery','Intelligence'),role('route','Guide the return','Dexterity')],difficulty:8,
    description:'A shelf at the depot may still hold a working battery. Test it before the patrol passes.',
    risk:'A wet battery needs a day to dry. Failure or costly success adds 1 patrol awareness. No mortal risk.',
    reward:'Recover a van battery. An exceptional run awards the repair volunteer a pocket lamp.'},
  {id:'ferry',name:'Trade at the ferry',tier:2,location:'Ferry landing',duration:135,window:30,energy:2,supplyCost:0,minCrew:1,maxCrew:2,
    roles:[role('talk','Negotiate a trade','Charisma'),role('load','Carry the provisions','Strength')],difficulty:6,
    description:'The operator has dry provisions and needs two hands on the freight before the next crossing.',
    risk:'Failure costs ferry goodwill. No mortal risk.',reward:'Earn 2–5 shared supplies on success. The restored van carries 1 extra.'},
  {id:'pump',name:'Enter the flooded station',tier:3,location:'Pumping station',duration:360,window:45,energy:4,supplyCost:2,minCrew:2,maxCrew:3,
    roles:[role('intake','Reopen the intake','Intelligence'),role('brace','Brace the gate','Strength'),role('lookout','Watch the crossing','Composure')],difficulty:8,
    description:'A marsh beast nests beneath the pump room. Recover the filter and cross the damaged catwalk.',
    risk:'Mortal risk. A failed return strands the intake volunteer (or the first volunteer if the intake seat is empty). A 24-hour rescue window opens.',
    reward:'A filter, supplies and 4 practice on objective success. An exceptional return awards a storm lantern.'},
  camp('install','Install the van battery','Garage',35,'Intelligence','Fit the recovered battery into the van and test its lights.','Restore the van and add cargo space to future ferry runs.'),
  {id:'rescue',name:'Bring our survivor home',tier:2,location:'Pumping station',duration:90,window:10,energy:2,supplyCost:0,minCrew:1,maxCrew:1,
    roles:[role('rescue','Lead the rescue','Composure')],description:'Follow the marks left beside the catwalk before the rescue window closes.',
    risk:'A rescue must finish before the marked deadline.',reward:'Bring the stranded survivor home alive.'}
];
const mission=id=>MISSIONS.find(m=>m.id===id);
const bg=id=>BACKGROUNDS.find(b=>b.id===id);
const copy=v=>JSON.parse(JSON.stringify(v));
const day=t=>Math.floor(t/1440)+1;
const half=t=>Math.floor(t/720);
const nextRefill=t=>(half(t)+1)*720;
function clock(t){
  if(!Number.isFinite(t))return '—';
  const h=Math.floor(t/60)%24;
  return 'Day '+day(t)+' · '+(h%12||12)+':'+String(Math.floor(t)%60).padStart(2,'0')+(h<12?' AM':' PM');
}
function create(opts={}){
  const now=Number.isFinite(opts.now)?opts.now:Date.now();
  return {version:1,minute:540,syncedAt:now,rng:(Number.isFinite(opts.seed)?opts.seed:now)>>>0,seq:0,survivors:[],runs:{},reports:[],
    colony:{supplies:7,shelter:4,upkeep:4,battery:false,batteryDryAt:0,van:false,garden:0,awareness:0,filter:false,trust:0,wellFedUntil:0,pantryDay:0,cookSupplyDay:0,shortageStreak:0,lastUpkeep:null}
  };
}
const person=(s,id)=>s.survivors.find(p=>p.id===id);
const getRole=(m,id)=>m.roles.find(r=>r.id===id);
function record(s,missionId,title,outcome,story,tokens,why,crew=[]){
  s.reports.unshift({id:'r'+(++s.seq),minute:s.minute,missionId,title,outcome,story,tokens,why,crew});
  if(s.reports.length>120)s.reports.length=120;
}
function canReplace(s,id){
  const survivor=person(s,id);
  return Boolean(survivor && survivor.condition==='Lost' && s.minute>=(survivor.successorAt ?? 0));
}
function addPerson(s,a){
  const b=bg(a.background), name=typeof a.name==='string'?a.name.trim():'';
  if(!name||name.length>36)throw Error('Choose a name between 1 and 36 characters.');
  if(!b)throw Error('Choose a background.');
  if(!STATS.includes(a.strength)||b.stats.includes(a.strength))throw Error('Choose a strength outside your background strengths.');
  const id=a.playerId===undefined?'s'+(++s.seq):a.playerId;
  if(typeof id!=='string'||!id.length||id.length>100)throw Error('Invalid survivor ID.');
  const former=person(s,id);
  if(former){
    if(former.condition!=='Lost')throw Error('You already have a survivor.');
    if(!canReplace(s,id))throw Error('A newcomer can arrive at '+clock(former.successorAt)+'.');
    s.survivors=s.survivors.filter(row=>row.id!==id);
  }else if(s.survivors.length>=24)throw Error('The sample camp is full.');
  s.survivors.push({id,name,background:b.id,stats:Object.fromEntries(STATS.map(k=>[k,b.stats.includes(k)||a.strength===k?2:1])),energy:4,xp:0,level:1,points:0,condition:'Ready',rescueBy:0,items:[b.item],practiced:[],lastCampPractice:-1,lastAssistDay:0});
}
function availableEnergy(s,id){
  const p=person(s,id);if(!p)return 0;
  return p.energy-Object.values(s.runs).filter(r=>r.phase==='recruiting').reduce((n,r)=>n+(r.crew.some(c=>c.playerId===id)?mission(r.missionId).energy:0)+Number(r.assistants.includes(id)),0);
}
function availableSupplies(s){
  return s.colony.supplies-Object.values(s.runs).filter(r=>r.phase==='recruiting').reduce((n,r)=>n+mission(r.missionId).supplyCost,0);
}
function stranded(s){return s.survivors.filter(p=>p.condition==='Stranded').sort((a,b)=>a.rescueBy-b.rescueBy)[0];}
function lockReason(s,m){
  const c=s.colony;
  if(!m)return 'Unknown assignment.';
  if(m.id==='install'){
    if(c.van)return 'The van is running.';
    if(!c.battery)return 'Recover a battery at the county depot first.';
    if(s.minute<c.batteryDryAt)return 'The battery dries at '+clock(c.batteryDryAt)+'.';
  }
  if(m.id==='depot'&&(c.battery||c.van))return 'The garage has received the battery.';
  if(m.id==='garden'&&c.garden>=2)return 'The garden already produces supplies.';
  if(m.id==='pantry'&&c.pantryDay===day(s.minute))return 'The pantry is sealed for tonight.';
  if(m.id==='meal'&&c.wellFedUntil>s.minute)return 'The camp is already Well Fed.';
  if(m.id==='clinic'&&c.shelter>=5)return 'The clinic roof is sound.';
  if(m.id==='pump'&&stranded(s))return 'Rescue the stranded survivor before returning to the station.';
  if(m.id==='pump'&&c.filter)return 'The filter is home.';
  if(m.id==='rescue'){
    const p=stranded(s);
    if(!p)return 'Available when a survivor is stranded.';
    if(s.minute+m.window+m.duration>p.rescueBy)return 'A rescue cannot return before the deadline.';
  }
  return '';
}
function status(s,id){
  const m=mission(id), r=m?s.runs[id]:null, why=lockReason(s,m);
  if(r)return {...copy(r),reason:r.phase==='recruiting'?'Sign-up is open.':'Returns at '+clock(r.endsAt)+'.'};
  return {phase:why?'locked':'open',reason:why,crew:[],assistants:[],departsAt:null,endsAt:null};
}
const busy=(s,id)=>Object.values(s.runs).some(r=>r.crew.some(c=>c.playerId===id));
const unused=(m,crew)=>m.roles.find(r=>!crew.some(c=>c.role===r.id));
function canJoin(s,id,mid,roleId){
  const m=mission(mid),p=person(s,id),r=m?s.runs[mid]:null,locked=lockReason(s,m);
  if(!p)return 'Create or select a survivor first.';
  if(p.condition!=='Ready')return 'Your survivor is unavailable.';
  if(locked)return locked;
  if(r?.phase==='active')return 'The crew has departed.';
  if(busy(s,id))return 'You already have an assignment. Withdraw before departure or wait for your return.';
  if(r?.assistants.includes(id))return 'Withdraw your assist before taking a seat.';
  if(availableEnergy(s,id)<m.energy)return 'Requires '+m.energy+' available energy.';
  if(!r&&availableSupplies(s)<m.supplyCost)return 'Requires '+m.supplyCost+' available shared supplies.';
  const crew=r?.crew||[];
  if(crew.length>=m.maxCrew)return 'The crew is full.';
  if(roleId&&(!getRole(m,roleId)||crew.some(c=>c.role===roleId)))return 'Choose an open role.';
  return '';
}
function canAssist(s,id,mid){
  const p=person(s,id),r=s.runs[mid];
  if(!p||p.condition!=='Ready')return 'Select an available survivor.';
  if(mid!=='depot')return 'This assignment has no camp assist.';
  if(!r||r.phase!=='recruiting')return 'The depot crew must be recruiting.';
  if(r.assistants.length)return 'The battery wrap is already pledged.';
  if(busy(s,id))return 'You already have an assignment.';
  if(p.lastAssistDay===day(s.minute))return 'You used your specialty assist today.';
  if(availableEnergy(s,id)<1)return 'Requires 1 energy.';
  return '';
}
function join(s,a){
  const error=canJoin(s,a.playerId,a.missionId,a.role);if(error)throw Error(error);
  const m=mission(a.missionId);
  const r=s.runs[m.id]||{missionId:m.id,phase:'recruiting',crew:[],assistants:[],departsAt:s.minute+m.window,endsAt:s.minute+m.window+m.duration};
  r.crew.push({playerId:a.playerId,role:a.role||unused(m,r.crew).id});s.runs[m.id]=r;
}
function leave(s,a){
  const r=mission(a.missionId)&&s.runs[a.missionId];
  if(!r||r.phase!=='recruiting')throw Error('You can withdraw before departure.');
  if(!r.crew.some(c=>c.playerId===a.playerId)&&!r.assistants.includes(a.playerId))throw Error('You have no pledge on this assignment.');
  r.crew=r.crew.filter(c=>c.playerId!==a.playerId);
  r.assistants=r.assistants.filter(id=>id!==a.playerId);
  if(!r.crew.length)delete s.runs[a.missionId];
}
function checkPlan(s,m,rows,name){
  let crew=rows.map(c=>({p:person(s,c.playerId),role:c.role,stat:getRole(m,c.role).stat}));
  if(m.id==='pump'&&name==='Objective')crew=crew.filter(c=>c.role!=='lookout');
  if(name==='Return'){
    // Choose the strongest distinct pair for balance and composure on the return.
    const options=crew.flatMap(first=>crew.filter(second=>second!==first).map(second=>[
      {...first,stat:'Dexterity'}, {...second,stat:'Composure'}
    ]));
    if(options.length)crew=options.sort((a,b)=>(
      b[0].p.stats.Dexterity+b[1].p.stats.Composure-a[0].p.stats.Dexterity-a[1].p.stats.Composure
    ))[0];else crew=crew.map(c=>({...c,stat:c.role==='lookout'?'Composure':'Dexterity'}));
  }
  const bonus=crew.some(c=>{
    const items=c.p.items;
    return (['repair','intake'].includes(c.role)&&name==='Objective'&&items.includes('Test meter'))||
      (c.role==='route'&&items.includes('Survey compass'))||(c.role==='brace'&&name==='Objective'&&items.includes('Folding rule'))||
      (c.role==='talk'&&items.includes('Hand radio'))||(name==='Return'&&(items.includes('Storm lantern')||items.includes('Pocket lamp')));
  });
  const points=crew.reduce((n,c)=>n+Math.min(3,c.p.stats[c.stat]),0)+Number(bonus);
  const target=name==='Return'?7:m.difficulty;
  return {name,points,target,odds:Math.min(6,Math.max(0,8+points-target))/6,
    explanation:crew.map(c=>c.p.name+' '+c.stat+' '+c.p.stats[c.stat]).concat(bonus?['equipment +1']:[]).join(' + ')||'No crew'};
}
function forecast(s,mid,id,roleId){
  const m=mission(mid);if(!m)return {summary:'Unknown assignment',details:'',checks:[]};
  if(!m.difficulty)return {summary:'Assured on completion',details:m.risk,checks:[]};
  const r=s.runs[mid], rows=[...(r?.crew||[])];
  if(id&&!rows.some(c=>c.playerId===id)&&!canJoin(s,id,mid,roleId))rows.push({playerId:id,role:roleId||unused(m,rows).id});
  if(!rows.length)return {summary:'Select a survivor to forecast',details:'Each volunteer contributes their role stat. Fitting equipment adds up to 1.',checks:[]};
  const stages=m.id==='pump'?['Objective','Return']:['Objective'];
  const checks=r?.plans||stages.map(k=>checkPlan(s,m,rows,k));
  return {summary:checks.map(c=>c.name+' '+Math.round(c.odds*100)+'%').join(' · '),details:checks.map(c=>c.explanation+' + d6 vs '+c.target).join('. '),checks};
}
function roll(s,plan){
  s.rng=(Math.imul(s.rng,1664525)+1013904223)>>>0;
  const die=1+Math.floor(s.rng/4294967296*6),total=die+plan.points,delta=total-plan.target;
  const outcome=delta<=-2?'Failure':delta<=0?'Costly success':delta<=2?'Clean success':'Exceptional success';
  return {outcome,why:plan.name+': '+plan.explanation+' + roll '+die+' = '+total+' vs '+plan.target+'.'};
}
function practice(s,p,stat,n,tokens){
  if(!p||!n)return;
  if(!p.practiced.includes(stat))p.practiced.push(stat);
  p.xp+=n;tokens.push(p.name+' · +'+n+' '+stat+' practice');
  while(p.xp>=6){p.xp-=6;p.level++;p.points++;tokens.push(p.name+' reached level '+p.level);}
}
function campPractice(s,p,stat,tokens){
  if(p.lastCampPractice!==half(s.minute)){p.lastCampPractice=half(s.minute);practice(s,p,stat,1,tokens);}
}
function award(p,item,tokens){if(p&&!p.items.includes(item)){p.items.push(item);tokens.push(p.name+' · '+item);}}
const names=(s,r)=>r.crew.map(row=>person(s,row.playerId).name);
function departure(s,r){
  const m=mission(r.missionId);
  if(r.crew.length<m.minCrew||s.colony.supplies<m.supplyCost){
    record(s,m.id,m.name,'Did not depart','The crew released its pledges. Every survivor and supply is available again.',
      ['Energy released','Supplies released'],'The minimum crew or required supplies were missing at departure.',names(s,r));delete s.runs[m.id];return;
  }
  r.phase='active';r.wellFed=s.colony.wellFedUntil>s.minute;
  if(m.id==='rescue')r.targetId=stranded(s)?.id;
  s.colony.supplies-=m.supplyCost;
  for(const row of r.crew)person(s,row.playerId).energy-=m.energy;
  for(const id of r.assistants){const p=person(s,id);p.energy--;p.lastAssistDay=day(s.minute);}
  if(m.difficulty)r.plans=forecast(s,m.id).checks;
}
function finishCamp(s,r,m,tokens){
  const c=s.colony,p=person(s,r.crew[0].playerId);
  let story='';
  switch(m.id){
    case 'pantry':
      c.pantryDay=day(s.minute);story=p.name+' seals the loose pantry door. A sack of flour that would have spoiled will make it through the night.';tokens.push('Tonight’s upkeep −1');break;
    case 'garden':
      c.garden++;story=c.garden===2?'The second bed is in. Pale shoots line the shallow end. Tomorrow some of the food can come from home.':'The first raised bed sits inside the chipped pool. One more shift brings the garden into production.';
      tokens.push('Garden '+c.garden+'/2',c.garden===2?'Nightly production +1':'One more shift needed');break;
    case 'meal':
      c.wellFedUntil=nextRefill(s.minute);story=p.name+' sets out a hot pot by the diner window. Departing crews carry its warmth into the rain.';tokens.push('Well Fed until '+clock(c.wellFedUntil));
      if(p.items.includes('Spice tin')&&c.cookSupplyDay!==day(s.minute)){c.cookSupplyDay=day(s.minute);c.supplies++;tokens.push('Spice tin · +1 supply');}break;
    case 'clinic':
      c.shelter=Math.min(5,c.shelter+1);story=p.name+' checks the roof seam above each recovery bed. By the time rain starts again the blankets are dry.';tokens.push('Shelter +1');break;
    case 'install':
      c.battery=false;c.van=true;story=p.name+' shuts the hood. Two headlamps paint the puddles gold, and neighbors watch the van roll into the courtyard.';tokens.push('Van operational','Ferry cargo +1','Battery installed');break;
  }
  campPractice(s,p,m.roles[0].stat,tokens);
  return {story,outcome:'Complete',why:'The pledged shift met the project requirement.'};
}
function finishRun(s,r){
  const m=mission(r.missionId),c=s.colony,team=names(s,r),tokens=[];
  if(m.supplyCost)tokens.push('Departure · −'+m.supplyCost+' '+(m.supplyCost===1?'supply':'supplies'));
  let result;
  if(m.tier===1)result=finishCamp(s,r,m,tokens);
  else if(m.id==='rescue'){
    const target=person(s,r.targetId);
    if(target?.condition==='Stranded'){
      target.condition='Ready';target.rescueBy=0;tokens.push(target.name+' rescued');
      result={outcome:'Rescued',story:team[0]+' finds '+target.name+' beyond the catwalk. There are two sets of footprints on the way home.',why:'The crew followed the marked route before the deadline.'};
    }else result={outcome:'Closed',story:'The recovery window has closed.',why:'No stranded survivor remained.'};
    practice(s,person(s,r.crew[0].playerId),'Composure',2,tokens);
  }else{
    const rolls=r.plans.map(plan=>roll(s,plan)),o=rolls[0].outcome,won=o!=='Failure',exceptional=o==='Exceptional success';
    let story;
    if(m.id==='depot'){
      if(won){c.battery=true;c.batteryDryAt=r.assistants.length?s.minute:s.minute+1440;
        tokens.push('+1 van battery',r.assistants.length?'Battery dry · ready to fit':'Battery dry at '+clock(c.batteryDryAt));}
      if(!won||o==='Costly success'){c.awareness++;tokens.push('Patrol awareness +1');}
      if(exceptional)award(person(s,r.crew.find(x=>x.role==='repair')?.playerId),'Pocket lamp',tokens);
      story=won?team.join(' and ')+' find a working battery on the bottom shelf. '+(r.assistants.length?'The wrap from camp keeps it dry through the crossing.':'Water seeps into the case. It needs a day in the garage to dry.')+
        (o==='Costly success'?' A patrol slows at the turnoff as the crew heads home.':''):'The last shelf has been picked clean. The crew returns without the battery, and the patrol notices fresh tracks.';
    }else if(m.id==='ferry'){
      const haul=won?({'Costly success':2,'Clean success':3,'Exceptional success':5}[o]+Number(c.van)):0;
      c.supplies+=haul;c.trust+=won?(o==='Costly success'?0:1):-1;
      if(haul)tokens.push('+'+haul+' shared supplies');if(o!=='Costly success')tokens.push('Ferry trust '+(won?'+1':'−1'));
      story=won?'The operator watches the crew unload the last crate. '+haul+' supplies await them under the bench by the time the ferry pulls away.':'Nobody agrees on the value of the load. The ferry casts off and the crew takes the empty road back.';
    }else{
      const ret=rolls[1].outcome, exposed=person(s,(r.crew.find(x=>x.role==='intake')||r.crew[0]).playerId);
      if(won){c.filter=true;c.supplies+=exceptional?5:3;tokens.push('Filter recovered','+'+(exceptional?5:3)+' shared supplies');}
      if(o==='Costly success'){c.awareness++;tokens.push('Enemy awareness +1');}
      if(ret==='Failure'){exposed.condition='Stranded';exposed.rescueBy=s.minute+1440;tokens.push(exposed.name+' stranded','Rescue by '+clock(exposed.rescueBy));}
      else if(ret==='Costly success'){
        for(const row of r.crew){
          const who=person(s,row.playerId);
          if(r.wellFed||who.items.includes('First-aid pouch'))tokens.push(who.name+' · fatigue prevented');
          else{const old=who.energy;who.energy=Math.max(0,old-1);tokens.push(who.name+' · fatigue'+(old?' (−1 energy)':''));}
        }
      }
      if(ret==='Exceptional success')award(exposed,'Storm lantern',tokens);
      story=(won?'The intake opens. The crew recovers a filter and dry stores. ':'The beast returns before the intake can be opened. ')+
        (ret==='Failure'?exposed.name+' is cut off when the catwalk drops. The others mark a rescue route.':ret==='Costly success'?'The long scramble over the catwalk takes its toll.':'The crew finds its footing and crosses together.');
      tokens.push('Return · '+ret);
    }
    for(const row of r.crew)practice(s,person(s,row.playerId),getRole(m,row.role).stat,won?(m.tier===3?4:2):1,tokens);
    result={outcome:o,story,why:rolls.map(r=>r.why).join(' ')};
  }
  for(const id of r.assistants)campPractice(s,person(s,id),'Dexterity',tokens);
  record(s,m.id,m.name,result.outcome,result.story,tokens,result.why,team.concat(r.assistants.map(id=>person(s,id).name+' (camp assist)')));
  delete s.runs[m.id];
}
function settle(s){
  const c=s.colony,produced=Number(c.garden>=2),due=Math.max(1,c.upkeep-Number(c.pantryDay===day(s.minute-1)));
  c.supplies+=produced;
  const paid=Math.min(due,Math.max(0,availableSupplies(s)));c.supplies-=paid;c.shortageStreak=paid===due?0:c.shortageStreak+1;
  if(c.shortageStreak>1)c.shelter=Math.max(0,c.shelter-1);
  c.lastUpkeep={minute:s.minute,produced,due,paid};
  record(s,'upkeep','Overnight upkeep',paid===due?'Paid':'Shortfall',
    paid===due?'The night watch signs off on a quiet ledger. The camp covered its bill.':'The pantry cannot cover tonight’s bill. The ferry landing has provisions to earn.',
    ['Upkeep −'+paid,'Garden +'+produced,paid===due?'Bill covered':'Shortfall '+(due-paid)],'Base cost '+c.upkeep+' less completed pantry savings. Reserved supplies stay pledged.');
}
function nextEvent(s){
  const times=[nextRefill(s.minute)];
  for(const r of Object.values(s.runs))times.push(r.phase==='recruiting'?r.departsAt:r.endsAt);
  for(const p of s.survivors){
    if(p.condition==='Stranded')times.push(p.rescueBy);
    if(p.condition==='Lost'&&p.successorAt>s.minute)times.push(p.successorAt);
  }
  if(s.colony.battery&&s.colony.batteryDryAt>s.minute)times.push(s.colony.batteryDryAt);
  return Math.min(...times.filter(t=>t>s.minute));
}
function progress(s,target){
  while(s.minute<target){
    const t=nextEvent(s);if(t>target){s.minute=target;break;}s.minute=t;
    for(const r of Object.values(s.runs))if(r.phase==='active'&&r.endsAt<=t)finishRun(s,r);
    if(t%720===0){
      if(t%1440===0)settle(s);
      for(const p of s.survivors)if(p.condition!=='Lost')p.energy=4;
    }
    for(const p of s.survivors)if(p.condition==='Stranded'&&p.rescueBy<=t){
      p.condition='Lost';p.rescueBy=0;p.successorAt=(Math.floor((t-360)/1440)+1)*1440+360;record(s,'rescue','A name in the register','Survivor lost','The rescue window for '+p.name+' has closed. The camp records their name in the register.',[p.name+' lost'],'The posted 24-hour rescue window elapsed.',[p.name]);
    }
    for(const r of Object.values(s.runs))if(r.phase==='recruiting'&&r.departsAt<=t)departure(s,r);
  }
}
function sync(input,now=Date.now()){
  if(!Number.isFinite(now))throw Error('Invalid clock.');
  const s=copy(input),steps=Math.max(0,Math.floor((now-s.syncedAt)/60000));
  if(steps){s.syncedAt+=steps*60000;progress(s,s.minute+steps);}return s;
}
function apply(input,a,now=Date.now()){
  const s=sync(input,now);
  if(!a||typeof a!=='object')throw Error('Unknown action.');
  switch(a.type){
    case 'createSurvivor':addPerson(s,a);break;
    case 'join':join(s,a);break;
    case 'leave':leave(s,a);break;
    case 'assist':{const error=canAssist(s,a.playerId,a.missionId);if(error)throw Error(error);s.runs[a.missionId].assistants.push(a.playerId);break;}
    case 'advance':{
      if(!Number.isInteger(a.minutes)||a.minutes<1||a.minutes>1440)throw Error('Advance by 1–1,440 minutes.');
      progress(s,s.minute+a.minutes);break;
    }
    case 'upgrade':{
      const p=person(s,a.playerId);
      if(!p||p.points<1||!p.practiced.includes(a.stat)||p.stats[a.stat]>=3)throw Error('Choose a practiced stat below 3 and spend an available level point.');
      p.points--;p.stats[a.stat]++;break;
    }
    default:throw Error('Unknown action.');
  }
  return s;
}
return {STATS,BACKGROUNDS,MISSIONS,create,sync,apply,status,forecast,canJoin,canAssist,availableEnergy,availableSupplies,nextEvent,nextRefill,clock,day,canReplace};
});
