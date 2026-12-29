(function(root,factory){
  const api=factory();
  if(root)root.ColonyEngine=api;
})(typeof globalThis==='object'?globalThis:this,function(){
'use strict';
const F=globalThis.VacancyFronts;
const Line=globalThis.VacancyLine, Requests=globalThis.VacancyRequests;
const L=globalThis.VacancyLoot, P=globalThis.VacancyPace, Shop=globalThis.VacancyShop;
const W=globalThis.VacancyWorld, R=globalThis.VacancyRaids, calendar=globalThis.ColonyCalendar;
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
    risk:'A wet battery needs a day to dry. Failure or costly success adds 1 notoriety. No mortal risk.',
    reward:'Recover a van battery. An exceptional run awards the repair volunteer a pocket lamp.'},
  {id:'ferry',name:'Trade at the ferry',tier:2,location:'Ferry landing',duration:135,window:30,energy:2,supplyCost:0,minCrew:1,maxCrew:2,
    roles:[role('talk','Negotiate a trade','Charisma'),role('load','Carry the provisions','Strength')],difficulty:6,
    description:'The operator has dry provisions and needs two hands on the freight before the next crossing.',
    risk:'Failure costs ferry goodwill and adds 1 notoriety. No mortal risk.',reward:'Bring back provisions. Repeat orders can be smaller when the motel is well stocked.'},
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
MISSIONS.push(...W.campMissions(camp),...W.missions);
MISSIONS.push({...MISSIONS.find(m=>m.id==='pump'),id:'spillway',name:'Descend the spillway',
  description:'The filter is running. Beyond the intake, six-hour tides uncover a different section of the old service tunnel.',
  reward:'Recover 6–9 shared supplies and earn up to 4 practice. An exceptional return brings a storm lantern.',
  difficulty:9,window:90});
MISSIONS.push(...Line.missions);
const mission=id=>MISSIONS.find(m=>m.id===id);
const bg=id=>BACKGROUNDS.find(b=>b.id===id);
const copy=v=>JSON.parse(JSON.stringify(v));
const day=(t,s)=>Math.floor(calendar.civil(t,s)/1440)+1;
const half=(t,s)=>Math.floor(calendar.civil(t,s)/720);
const nextRefill=(t,s)=>calendar.next(t,s);
function clock(t,s){
  if(!Number.isFinite(t))return '—';
  t=calendar.civil(t,s);
  const h=Math.floor(t/60)%24;
  return 'Day '+day(t)+' · '+(h%12||12)+':'+String(Math.floor(t)%60).padStart(2,'0')+(h<12?' AM':' PM');
}
// These modules extend the existing save. Older rules-only fixtures can still
// replay pre-expansion saves without installing presentation dependencies.
const staff=globalThis.VacancyStaff, north=globalThis.VacancyNorth;
const market=globalThis.VacancyMarket, stays=globalThis.VacancyStays;
const extensions={staff,north,market,stays};
function initializeKeys(s){
  globalThis.VacancyHomes?.init(s);
  if(!staff||!north||!market||!stays)return s;
  s.spareKeys=1;
  for(const module of [stays,market,north,staff])module.init(s);
  return s;
}
function initialize(s){
  // Also signals support to newer clients during a rolling Edge release.
  initRegister(s);
  s.colony.frontDesk??={supplied:null};
  // Existing guests see the retained register. A new guest starts at check-in.
  for(const p of s.survivors)p.reportRead??={through:0,seen:[]};
  return initializeKeys(Requests.init(Line.init(L.init(W.init(s)))));
}
function create(opts={}){
  const now=Number.isFinite(opts.now)?opts.now:Date.now();
  return initialize({version:2,minute:540,syncedAt:now,rng:(Number.isFinite(opts.seed)?opts.seed:now)>>>0,seq:0,survivors:[],runs:{},reports:[],
    colony:{supplies:7,shelter:4,upkeep:4,battery:false,batteryDryAt:0,van:false,garden:0,awareness:0,filter:false,trust:0,wellFedUntil:0,pantryDay:0,cookSupplyDay:0,shortageStreak:0,lastUpkeep:null}
  });
}
const person=(s,id)=>s.survivors.find(p=>p.id===id);
const getRole=(m,id)=>m.roles.find(r=>r.id===id);
// The live Journal keeps 120 reports. As they roll off, preserve the first
// telling of each finite story beat, never loot, player IDs or private replies.
// Use the actual receipt id for same-minute ordering, without consuming seq.
function fileChapter(s,r){
  const m=mission(r.missionId);
  let beat;
  if(m&&(r.outcome==='Complete'||r.outcome?.endsWith('success'))){
    beat=m.id;
    if(m.id==='garden')beat+=r.tokens?.includes('Garden 2/2')?'-2':'-1';
    if(m.id==='cistern'&&!r.firstPail)return;
  }else if(r.missionId==='north'&&['Voting open','Voting closed','Yard 17'].includes(r.outcome)){
    beat='north-'+r.outcome;
  }else if(r.missionId==='stays'&&r.outcome==='Answered'){
    const stay=globalThis.VacancySpareData.inn.stays.find(x=>x.title===r.title);
    if(stay)beat='guest-'+stay.id;
  }
  if(!beat)return;
  const cuts=s.register.film??={};
  if(Object.hasOwn(cuts,beat))return;
  const {id,minute,missionId,title,outcome,story}=r;
  cuts[beat]={id,minute,missionId,title,outcome,story};
  if(r.firstPail)cuts[beat].firstPail=true;
  if(m?.id==='garden')cuts[beat].tokens=r.tokens?.filter(t=>t.startsWith('Garden '));
}
function record(s,missionId,title,outcome,story,tokens,why,crew=[]){
  s.reports.unshift({id:'r'+(++s.seq),minute:s.minute,missionId,title,outcome,story,tokens,why,crew});
  if(s.reports.length>120){
    const old=s.reports.pop();
    fileChapter(s,old);
    for(const p of s.survivors.concat(s.resting||[])){
      const read=p.reportRead;
      if(!read)continue;
      const seen=read.seen.includes(old.id);
      if(seen)read.seen=read.seen.filter(id=>id!==old.id);
      if(seen||Number(old.id.slice(1))<=read.through)continue;
      read.truncated=true;
      // Keep one outstanding personal result beyond the shared timeline.
      if(p.keyNo&&(old.crewKeys?.includes(p.keyNo)||old.rescuedKey===p.keyNo))read.saved=old;
    }
  }
}
function readReports(s,a){
  const p=person(s,a.playerId);
  if(!p)throw Error('Check in at the motel first.');
  const read=p.reportRead,n=Number(String(a.reportId).slice(1));
  if(!Number.isSafeInteger(n)||n<=0||a.reportId!=='r'+n)throw Error('Invalid journal receipt.');
  if(n<=read.through)return;
  if(!s.reports.some(r=>r.id===a.reportId)&&read.saved?.id!==a.reportId)
    throw Error('The register has changed. Review the latest reports.');
  if(a.type==='readReports'){
    read.through=n;
    read.seen=read.seen.filter(id=>Number(id.slice(1))>n);
    delete read.truncated;
  }else if(read.saved?.id!==a.reportId&&!read.seen.includes(a.reportId))read.seen.push(a.reportId);
  if(read.saved&&(read.saved.id===a.reportId||Number(read.saved.id.slice(1))<=read.through))delete read.saved;
}
function stampDispatch(s,r,events,returnFailed=false){
  const report=s.reports[0];
  if(r.freight)report.freight=r.freight;
  report.dispatchId=r.dispatchId||'legacy-'+r.departsAt;
  if(events){
    const m=mission(r.missionId);
    events.push({kind:'dispatch',minute:s.minute,supplies:s.colony.supplies,mission_id:m.id,
      dispatch_id:String(report.dispatchId),outcome:report.outcome,tier:m.tier,min_crew:m.minCrew,
      max_crew:m.maxCrew,crew:r.crew.length,assistants:r.assistants.length,paired_after:r.pairedAfter??null,
      desk_minutes:r.deskMinutes||0,return_failed:returnFailed});
  }
  report.crewKeys=[...r.crew.map(c=>c.playerId),...r.assistants].map(id=>person(s,id)?.keyNo??null);
  if(report.outcome==='Rescued'&&person(s,r.targetId)?.keyNo)report.rescuedKey=person(s,r.targetId).keyNo;
}
// A member can have several lives. Numbers identify people in public records,
// never accounts. They use a separate sequence so migration cannot change rolls,
// report IDs, duty draws or an existing registration receipt.
const rooms=24;
function initRegister(s){
  if(!s.register){
    s.register={serial:0,pages:[]};
    // Old reports identify people by display name alone. Preserve the actual
    // text as an unsigned entry rather than guessing a link between namesakes.
    for(const r of s.reports)if(r.outcome==='Survivor lost'||r.outcome==='Rescued'||r.missionId==='succession'){
      s.register.pages.push({minute:r.minute,outcome:r.outcome,note:r.story});
    }
  }
  for(const p of s.survivors){
    if(!p.keyNo)p.keyNo=++s.register.serial;
    p.lastVisit??=s.minute;
    if(p.condition==='Lost'&&!p.inRegister)rememberLoss(s,p);
  }
}
function keyName(p){return p.keyNo?p.name+' · Key '+p.keyNo:p.name;}
function signature(p){return {keyNo:p.keyNo,name:p.name,background:p.background};}
function rememberLoss(s,p,minute){
  p.inRegister=true;
  s.register.pages.unshift({...signature(p),minute,level:p.level,lastJob:p.lastJob,outcome:'Lost'});
}
function resting(s,id){return s.resting?.find(p=>p.id===id);}
function living(s){return s.survivors.filter(p=>p.condition!=='Lost');}
function tied(s,p){
  if(F?.onWatch(s,p))return 'Leave your defensive post first.';
  if(p.condition!=='Ready'||R.busy(s,p.id)||Object.values(s.runs).some(r=>r.crew.some(c=>c.playerId===p.id)||r.assistants.includes(p.id)))return 'Finish your assignment first.';
  if(p.staff?.jobs?.length)return 'Wait for your staff to get back.';
  if(p.support)return 'Release your escort first.';
  if(s.market?.offers?.some(o=>o.from===p.id||o.to===p.id))return 'Finish your open trade first.';
  if(s.north?.deadline>s.minute&&(p.north?.eligible||p.north?.offer||p.north?.aid?.status==='held'))return 'Wait for the North Road vote to close.';
  return '';
}
function spareRoom(s){
  if(living(s).length<rooms)return null;
  return s.survivors.filter(p=>s.minute-p.lastVisit>=7*1440&&!tied(s,p))
    .sort((a,b)=>a.lastVisit-b.lastVisit||a.keyNo-b.keyNo)[0];
}
function roomOffer(s,id){
  if(s.roomOffer)return s.roomOffer; // Already projected for this authenticated member.
  const p=person(s,id),saved=resting(s,id),count=living(s).length;
  const blocker=!p||p.condition==='Lost'?'':!s.survivors.some(other=>other!==p&&other.condition==='Ready')?'One survivor must stay to tend the motel.':tied(s,p);
  const rotate=!!spareRoom(s);
  return {count,capacity:rooms,full:count>=rooms&&!rotate,rotate,blocker,
    saved:saved?signature(saved):null};
}
function storeKey(s,p){
  s.survivors=s.survivors.filter(q=>q.id!==p.id);
  p.storedAt=s.minute;
  (s.resting??=[]).push(p);
  // The bill still covers people who used a bed today, even if they leave.
  const today=day(s.minute,s);
  s.departures=(s.departures||[]).filter(row=>row.day===today);
  s.departures.push({day:today,keyNo:p.keyNo,worked:p.lastActive===today});
}
function takeRoom(s){
  if(living(s).length>=rooms){
    const idle=spareRoom(s);
    if(!idle)throw Error('All 24 rooms are in use. Ask a free survivor to leave their key at the desk.');
    storeKey(s,idle);
  }
}
function handKey(s,a){
  if(a.op==='leave'){
    const p=person(s,a.playerId);
    if(!p||p.condition!=='Ready'||String(p.keyNo)!==a.key)throw Error('Check your room key again.');
    const why=roomOffer(s,p.id).blocker;
    if(why)throw Error(why);
    storeKey(s,p);
  }else if(a.op==='return'){
    const p=resting(s,a.playerId);
    if(!p||String(p.keyNo)!==a.key)throw Error('That key isn’t waiting at the desk.');
    takeRoom(s);
    s.resting=s.resting.filter(q=>q.id!==p.id);
    s.departures=s.departures?.filter(row=>row.keyNo!==p.keyNo);
    const refills=half(s.minute,s)-half(p.storedAt,s);
    if(refills>0){
      p.energy=p.maxEnergy-Number(refills===1&&!!p.tired);
      p.health=Math.min(L.healthCap,p.health+refills);
      p.tired=false;
    }
    delete p.storedAt;
    s.survivors.push(p);
    initializeKeys(s);
  }else throw Error('Choose a key at the desk.');
}
function canReplace(s,id){
  const survivor=person(s,id);
  return Boolean(survivor && survivor.condition==='Lost' && s.minute>=(survivor.successorAt ?? 0));
}
function addPerson(s,a){
  if(a.residentId){
    if(!W.open(s,'housing'))throw Error('Housing needs its water delivery.');
    if(!canReplace(s,a.playerId))throw Error('A resident can take over after a loss at the next dawn.');
    const {name,background,strength}=W.claim(s,a.residentId);
    a={...a,name,background,strength};
  }
  const b=bg(a.background), name=typeof a.name==='string'?a.name.trim():'';
  if(!name||name.length>36)throw Error('Choose a name between 1 and 36 characters.');
  if(!b)throw Error('Choose a background.');
  if(!STATS.includes(a.strength)||b.stats.includes(a.strength))throw Error('Choose a strength outside your background strengths.');
  const id=a.playerId===undefined?'s'+(++s.seq):a.playerId;
  if(typeof id!=='string'||!id.length||id.length>100)throw Error('Invalid survivor ID.');
  if(resting(s,id))throw Error('Pick up your saved key at the desk.');
  const former=person(s,id);
  if(former){
    if(former.condition!=='Lost')throw Error('You already have a survivor.');
    if(!canReplace(s,id))throw Error('A newcomer can arrive at '+clock(former.successorAt,s)+'.');
    s.survivors=s.survivors.filter(row=>row.id!==id);
  }
  takeRoom(s);
  s.survivors.push({id,name,keyNo:++s.register.serial,lastVisit:s.minute,background:b.id,stats:Object.fromEntries(STATS.map(k=>[k,b.stats.includes(k)||a.strength===k?2:1])),energy:4,xp:0,level:1,points:0,condition:'Ready',rescueBy:0,items:[b.item],practiced:[],lastCampPractice:-1,lastAssistDay:0});
  // The register belongs to the member, even when a new survivor takes over.
  if(!former||former.firstKeyAt!=null)person(s,id).firstKeyAt=former?former.firstKeyAt:s.minute;
  person(s,id).reportRead=former?.reportRead??{through:s.seq,seen:[]};
  for(const key of ['desk','staff','north','home','service','frontWork']){
    if(former?.[key])person(s,id)[key]=former[key];
  }
  initializeKeys(L.init(W.init(s)));
  if(former){
    const page=s.register.pages.find(row=>row.keyNo===former.keyNo&&row.outcome==='Lost');
    if(page){page.successor=signature(person(s,id));page.passedAt=s.minute;}
  }
  if(former)record(s,'succession',name+' takes a room key','New survivor',former.name+' remains in the motel register.',[b.name],'The rescue window closed and dawn arrived.',[name]);
}
function availableEnergy(s,id){
  const p=person(s,id);if(!p)return 0;
  return p.energy-Number(R.busy(s,id)?.mode==='raid')-Object.values(s.runs).filter(r=>r.phase==='recruiting').reduce((n,r)=>n+(r.crew.some(c=>c.playerId===id)?mission(r.missionId).energy:0)+Number(r.assistants.includes(id)),0);
}
function availableSupplies(s){
  return s.colony.supplies-Object.values(s.runs).filter(r=>r.phase==='recruiting').reduce((n,r)=>n+mission(r.missionId).supplyCost,0);
}
function stranded(s){return s.survivors.filter(p=>p.condition==='Stranded').sort((a,b)=>a.rescueBy-b.rescueBy)[0];}
function lockReason(s,m){
  const c=s.colony;
  if(!m)return 'Unknown assignment.';
  if(c.displaced&&!['resettle','rescue'].includes(m.id))return 'Find a new foothold at the motel office first.';
  if(m.signature&&W.broken(s,'depot'))return 'Repair Bob’s depot to resume building projects.';
  if(!W.visible(s,m))return 'This assignment is not available right now.';
  if(m.id==='resettle'&&Object.values(s.runs).some(r=>r.missionId!=='resettle'))return 'Wait for the last expedition before relocating.';
  if(m.id==='spillway'&&stranded(s))return 'Rescue the stranded survivor first.';
  if(m.id==='install'){
    if(c.van)return 'The van is running.';
    if(!c.battery)return 'Recover a battery at the county depot first.';
    if(s.minute<c.batteryDryAt)return 'The battery dries at '+clock(c.batteryDryAt,s)+'.';
  }
  if(m.id==='depot'&&(c.battery||c.van))return 'The garage has received the battery.';
  if(m.id==='garden'&&c.garden>=2)return 'The garden already produces supplies.';
  if(m.id==='pantry'&&c.pantryDay===day(s.minute,s))return 'The pantry is sealed for tonight.';
  if(m.id==='meal'&&c.wellFedUntil>s.minute)return 'The camp is already Well Fed.';
  if(m.id==='clinic'&&c.shelter>=5)return 'The clinic roof is sound.';
  if(m.id==='pump'&&stranded(s))return 'Rescue the stranded survivor before returning to the station.';
  if(m.id==='pump'&&c.filter)return 'The filter is home.';
  if(m.id==='rescue'){
    const p=stranded(s);
    if(!p)return 'Available when a survivor is stranded.';
    if((s.runs.rescue?.endsAt??s.minute+P.plan(s,m).window+P.plan(s,m).duration)>p.rescueBy)return 'A rescue cannot return before the deadline.';
  }
  return '';
}
// Minutes are server ticks. A crew departs before input on the departure
// tick, but a returning crew settles before loss on the exact rescue deadline.
// Preserve the crew's frozen itinerary even if later upgrades shorten new trips.
function windowFor(s,id){
  const m=mission(id),run=s.runs[id],pace=P.plan(s,m);
  const depart=run?.departsAt??s.minute+pace.window;
  const back=run?.endsAt??depart+pace.duration;
  const due=id==='rescue'?stranded(s)?.rescueBy??null:null;
  const expiry=m.faction?s.colony.town.leads[id]:null;
  let last=run?depart-1:null;
  if(expiry!=null)last=Math.min(last??Infinity,expiry-1);
  if(due!==null&&!run)last=due-pace.window-pace.duration;
  const open=(!run||run.phase==='recruiting'&&run.crew.length<m.maxCrew)&&
    (last===null||last>=s.minute)&&!lockReason(s,m);
  return {depart,back,last,due,open};
}
function status(s,id){
  const m=mission(id), r=m?s.runs[id]:null, why=lockReason(s,m);
  if(r)return {...copy(r),reason:r.phase==='recruiting'?'Sign-up is open.':'Returns at '+clock(r.endsAt,s)+'.'};
  return {phase:why?'locked':'open',reason:why,crew:[],assistants:[],departsAt:null,endsAt:null};
}
const busy=(s,id)=>F?.onWatch(s,person(s,id))||!!R.busy(s,id)||Object.values(s.runs).some(r=>r.crew.some(c=>c.playerId===id)||r.assistants.includes(id));
const unused=(m,crew)=>m.roles.find(r=>!crew.some(c=>c.role===r.id));
const refillEnergy=p=>p.maxEnergy-Number(!!p.tired);
function canJoin(s,id,mid,roleId){
  const m=mission(mid),p=person(s,id),r=m?s.runs[mid]:null,locked=lockReason(s,m);
  if(!p)return 'Create or select a survivor first.';
  if(p.condition!=='Ready')return 'Your survivor is unavailable.';
  if(locked)return locked;
  if(mid==='cistern'&&p.waterDay===day(s.minute,s))return 'You have already hauled water today.';
  if(m.faction&&s.colony.town.leads[mid]<=s.minute)return 'The lead expired. The signed crew keeps its places.';
  if(r?.phase==='active')return 'The crew has departed.';
  if(F?.onWatch(s,person(s,id)))return 'Leave your defensive post in Six Fronts first.';
  if(busy(s,id))return 'You already have an assignment. Withdraw before departure or wait for your return.';
  if(r?.assistants.includes(id))return 'Withdraw your assist before taking a seat.';
  if(availableEnergy(s,id)<m.energy)return 'Requires '+m.energy+' available energy.';
  // A tonic can restore today's energy without clearing the next refill's fatigue.
  // Refills settle before departures on the same minute, including for later seats.
  if(p.tired&&refillEnergy(p)<m.energy){
    const refill=nextRefill(s.minute,s);
    if((r?.departsAt??s.minute+P.plan(s,m).window)>=refill)
      return 'Fatigue leaves you with '+refillEnergy(p)+' energy at '+clock(refill,s)+'. You need '+m.energy+' at departure.';
  }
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
  if(F?.onWatch(s,person(s,id)))return 'Leave your defensive post in Six Fronts first.';
  if(busy(s,id))return 'You already have an assignment.';
  if(p.lastAssistDay===day(s.minute,s))return 'You used your specialty assist today.';
  if(availableEnergy(s,id)<1)return 'Requires 1 energy.';
  return '';
}
// The intake volunteer crosses last. Without one the first volunteer does.
// Use the same order for the forecast, the receipt and the actual crossing.
const exposedRow=crew=>crew.find(row=>row.role==='intake')||crew[0];
function station(s,playerId,missionId,role){
  const m=mission(missionId);
  if(m?.tier!==3||!role||canJoin(s,playerId,missionId,role))return null;
  const run=s.runs[missionId], pace=P.plan(s,m);
  const depart=run?.departsAt??s.minute+pace.window;
  const back=run?.endsAt??depart+pace.duration;
  const crew=[...(run?.crew||[]),{playerId,role}];
  const risk=exposedRow(crew);
  const checks=forecast(s,missionId,playerId,role).checks;
  // An optimistic concurrency check, not a client-issued grant. On a retry
  // the server compares its own crew, costs, times and odds before reserving.
  const crossing=JSON.stringify([missionId,run?.dispatchId??null,depart,back,m.energy,m.supplyCost,
    crew.map(c=>[c.playerId,person(s,c.playerId).keyNo,c.role]),checks.map(c=>[c.points,c.target])]);
  const action={type:'join',playerId,missionId,role,crossing};
  if(risk.playerId===playerId)action.exposed='yes';
  return {action,risk,checks,depart,back};
}
// A successful county stop brings a fresh order. Keep full rates when the
// crew needs provisions. Lock the order size with the first signup. A run
// saved before this rule always keeps its original full cargo.
function ferryQuote(s,workers=1){
  const run=s.runs.ferry;
  const ready=s.colony.ferryFilled&&!s.colony.town.short.length;
  const light=run?!!run.lightLoad:!!ready&&availableSupplies(s)>=2*night(s).base;
  const extra=Number(s.colony.van)+Number(workers>1);
  const loads=light?[1,1,2]:[2,3,5];
  return {light,min:loads[0]+extra,clean:loads[1]+extra,max:loads[2]+extra};
}
// The first volunteer fixes the destination of extra cargo. A new partner
// still adds one crate. Waiting for midnight cannot reprice a signed load.
function freightQuote(s,m,workers=1){
  const ferry=m.id==='ferry',pair=Number(workers>1),c=s.colony,r=s.runs[m.id];
  const gross=ferry?ferryQuote(s,workers):{min:2+pair,clean:3+pair,max:4+pair};
  const plan=W.freightPlan(s,availableSupplies(s));
  const repeat=ferry?c.ferryFilled||c.freight?.traded:c.town.standing[m.faction]>0;
  const cap=r?r.freightCap||0:plan.ready&&repeat?(gross.light?1:2):0;
  return {...gross,cap,reserve:plan.reserve};
}
// Confirm what the member saw. A mission id alone can refer to a different
// crew by the time a second phone reconnects. Room keys also protect a
// successor from actions intended for a previous survivor on that account.
function booking(s,playerId,missionId){
  const m=mission(missionId);
  if(!m)throw Error('Unknown assignment.');
  const key=id=>person(s,id)?.keyNo??null;
  const r=s.runs[m.id],pace=P.plan(s,m);
  const crew=r?[r.dispatchId??null,r.departsAt,r.crew.map(row=>[key(row.playerId),row.role]),
    r.assistants.map(key)]:null;
  const cargo=m.id==='ferry'||m.faction?freightQuote(s,m):null;
  // Minutes on an unsigned itinerary naturally advance. A change of crew,
  // lead, rescue target, route premium or actual cargo requires another look.
  return JSON.stringify([m.id,key(playerId),crew,pace.duration,pace.challenge,
    m.faction?s.colony.town.leads[m.id]:null,m.id==='rescue'?stranded(s)?.keyNo:null,
    cargo&&[cargo.min,cargo.clean,cargo.max,cargo.cap]]);
}
function join(s,a){
  const error=canJoin(s,a.playerId,a.missionId,a.role);if(error)throw Error(error);
  const m=mission(a.missionId);
  if(m.tier===3){
    const offer=station(s,a.playerId,m.id,a.role);
    if(!offer||offer.action.crossing!==a.crossing)
      throw Error('Review the current crew, crossing odds and departure time before signing up.');
    if(offer.action.exposed!==a.exposed)throw Error('Confirm who risks being stranded before signing up.');
  }
  const pace=P.plan(s,m);
  const desk=s.colony.frontDesk;
  if(!s.runs[m.id])desk.dispatched=(desk.dispatched||0)+1;
  const r=s.runs[m.id]||{missionId:m.id,dispatchId:desk.dispatched,phase:'recruiting',crew:[],assistants:[],pace,departsAt:s.minute+pace.window,endsAt:s.minute+pace.window+pace.duration};
  if(m.id==='ferry'||m.faction){
    const quote=freightQuote(s,m);
    if(a.split!==undefined&&a.split!==String(quote.cap))
      throw Error('The motel’s share changed. Refresh and review the load before you sign up.');
    if(!s.runs[m.id]){
      if(m.id==='ferry')r.lightLoad=quote.light;
      r.freightCap=quote.cap;
    }
  }
  r.crew.push({playerId:a.playerId,role:a.role||unused(m,r.crew).id});
  if(r.crew.length===2)r.pairedAfter=Math.max(0,s.minute-r.departsAt+(r.pace?.window??m.window));
  if(m.tier===3&&a.exposed==='yes')r.crossingVolunteer=a.playerId;
  s.runs[m.id]=r;
}
function leave(s,a,events){
  const r=mission(a.missionId)&&s.runs[a.missionId];
  if(!r||r.phase!=='recruiting')throw Error('You can withdraw before departure.');
  if(!r.crew.some(c=>c.playerId===a.playerId)&&!r.assistants.includes(a.playerId))throw Error('You have no pledge on this assignment.');
  if(mission(a.missionId).tier===3&&r.crew.length>1&&exposedRow(r.crew).playerId===a.playerId){
    // Never transfer mortal risk to a teammate who accepted a different seat.
    for(const row of r.crew)W.release(s,person(s,row.playerId));
    record(s,a.missionId,mission(a.missionId).name,'Did not depart',
      person(s,a.playerId).name+' withdrew from the crossing. The crew must choose who crosses last again.',
      ['Energy released','Supplies released'],'No one inherits another volunteer’s risk.',names(s,r));
    stampDispatch(s,r,events);
    delete s.runs[a.missionId];
    return;
  }
  r.crew=r.crew.filter(c=>c.playerId!==a.playerId);
  if(r.crew.length<2)delete r.pairedAfter;
  r.assistants=r.assistants.filter(id=>id!==a.playerId);
  if(mission(a.missionId).difficulty)W.release(s,person(s,a.playerId));
  if(!r.crew.length)delete s.runs[a.missionId];
}
function checkPlan(s,m,rows,name){
  let crew=rows.map(c=>({p:person(s,c.playerId),role:c.role,stat:getRole(m,c.role).stat}));
  if(m.tier===3&&name==='Objective')crew=crew.filter(c=>c.role!=='lookout');
  if(name==='Return'){
    // Choose the strongest distinct pair for balance and composure on the return.
    const options=crew.flatMap(first=>crew.filter(second=>second!==first).map(second=>[
      {...first,stat:'Dexterity'}, {...second,stat:'Composure'}
    ]));
    if(options.length)crew=options.sort((a,b)=>(
      L.power(b[0].p,'Dexterity')+L.power(b[1].p,'Composure')-L.power(a[0].p,'Dexterity')-L.power(a[1].p,'Composure')
    ))[0];else crew=crew.map(c=>({...c,stat:c.role==='lookout'?'Composure':'Dexterity'}));
  }
  const bonus=W.bonus(s,m,crew)||crew.some(c=>{
    const items=c.p.items;
    return (['repair','intake'].includes(c.role)&&name==='Objective'&&items.includes('Test meter'))||
      (c.role==='route'&&items.includes('Survey compass'))||(c.role==='brace'&&name==='Objective'&&items.includes('Folding rule'))||
      (c.role==='talk'&&items.includes('Hand radio'))||(name==='Return'&&(items.includes('Storm lantern')||items.includes('Pocket lamp')));
  });
  const line=m.line?Line.modifiers(s,m,crew):null;
  const points=crew.reduce((n,c)=>n+L.power(c.p,c.stat),0)+Number(bonus)+(line?.points||0);
  const pressure=(m.tier>1&&s.colony.awareness>=R.threshold&&m.id!=='ferry')?1:0;
  const goodwill=m.id==='ferry'&&s.colony.trust>=3?1:0;
  const target=(name==='Return'?7:m.difficulty+P.plan(s,m).challenge)+pressure-goodwill+(line?.target||0);
  return {name,points,target,odds:Math.min(6,Math.max(0,8+points-target))/6,
    explanation:crew.map(c=>L.describe(c.p,c.stat)).concat(bonus?['gear or support +1']:[],line?.notes||[]).join(' + ')||'No crew'};
}
function forecast(s,mid,id,roleId){
  const m=mission(mid);if(!m)return {summary:'Unknown assignment',details:'',checks:[]};
  if(!m.difficulty)return {summary:'Assured on completion',details:m.risk,checks:[]};
  const r=s.runs[mid], rows=[...(r?.crew||[])];
  if(id&&!rows.some(c=>c.playerId===id)&&!canJoin(s,id,mid,roleId))rows.push({playerId:id,role:roleId||unused(m,rows).id});
  if(!rows.length)return {summary:'Select a survivor to forecast',details:'Each volunteer contributes their role stat. Fitting equipment adds up to 1.',checks:[]};
  const stages=m.tier===3?['Objective','Return']:['Objective'];
  const checks=r?.plans||stages.map(k=>checkPlan(s,m,rows,k));
  return {summary:checks.map(c=>c.name+' '+Math.round(c.odds*100)+'%').join(' · '),details:checks.map(c=>c.explanation+' + d6 vs '+c.target).join('. '),checks};
}
function dieRoll(s){
  s.rng=(Math.imul(s.rng,1664525)+1013904223)>>>0;
  return 1+Math.floor(s.rng/4294967296*6);
}
function roll(s,plan){
  const {roll:die,total,rounding}=L.checkedRoll(s,plan.points,dieRoll),delta=total-plan.target;
  const outcome=delta<=-2?'Failure':delta<=0?'Costly success':delta<=2?'Clean success':'Exceptional success';
  return {outcome,why:plan.name+': '+plan.explanation+rounding+' + roll '+die+' = '+total+' vs '+plan.target+'.'};
}
function practice(s,p,stat,n,tokens){
  if(!p||!n)return;
  if(!p.practiced.includes(stat))p.practiced.push(stat);
  p.xp+=n;tokens.push(p.name+' · +'+n+' '+stat+' practice');
  while(p.xp>=6){
    p.xp-=6;p.level++;p.points++;
    p.energy=p.maxEnergy;p.tired=false;
    tokens.push(p.name+' reached level '+p.level,p.name+' · energy refilled');
  }
}
function campPractice(s,p,stat,tokens){
  if(p.lastCampPractice!==half(s.minute,s)){p.lastCampPractice=half(s.minute,s);practice(s,p,stat,1,tokens);}
}
function award(p,item,tokens){if(p&&!p.items.includes(item)){p.items.push(item);tokens.push(p.name+' · '+item);}}
const names=(s,r)=>r.crew.map(row=>person(s,row.playerId).name);
function shortOnEnergy(s,r){
  // availableEnergy includes the pledge itself, so zero covers the full cost.
  return r.crew.some(row=>availableEnergy(s,row.playerId)<0)||r.assistants.some(id=>availableEnergy(s,id)<0);
}
function cancelDeparture(s,r,events,why){
  const m=mission(r.missionId);
  for(const row of r.crew)if(m.difficulty)W.release(s,person(s,row.playerId));
  record(s,m.id,m.name,'Did not depart','The crew released its pledges. Every survivor and supply is available again.',
    ['Energy released','Supplies released'],why,names(s,r));
  stampDispatch(s,r,events);
  delete s.runs[m.id];
}
function departure(s,r,events){
  const m=mission(r.missionId);
  // A pending pre-consent signup must fail closed. Already-departed crews
  // retain their original outcome and never enter this branch on reload.
  const unconfirmed=m.tier===3&&(!r.crossingVolunteer||exposedRow(r.crew)?.playerId!==r.crossingVolunteer);
  if(unconfirmed||r.crew.length<m.minCrew||s.colony.supplies<m.supplyCost||
      (s.colony.displaced&&!['rescue','resettle'].includes(m.id))){
    return cancelDeparture(s,r,events,unconfirmed?'Nobody confirmed the crossing risk. Choose roles again.':
      'The minimum crew or required supplies were missing at departure.');
  }
  if(shortOnEnergy(s,r))return cancelDeparture(s,r,events,'A volunteer had too little energy at departure.');
  r.phase='active';r.wellFed=s.colony.wellFedUntil>s.minute;
  if(m.id==='rescue')r.targetId=stranded(s)?.id;
  s.colony.supplies-=m.supplyCost;
  for(const row of r.crew){
    const p=person(s,row.playerId);
    p.energy-=m.energy;p.lastActive=day(s.minute,s);
    if(m.difficulty&&p.support)p.support.departed=true;
  }
  for(const id of r.assistants){const p=person(s,id);p.energy--;p.lastAssistDay=day(s.minute,s);}
  if(m.difficulty){
    // Freeze boosts at actual departure. A cancelled or underfilled shift never spends them.
    r.plans=forecast(s,m.id).checks;
    for(const row of r.crew){
      const p=person(s,row.playerId);
      if(p.prepared.map)row.notes=true;
      if(p.prepared.padding)row.padded=true;
      p.prepared={};
    }
  }
}
function finishCamp(s,r,m,tokens){
  const c=s.colony,p=person(s,r.crew[0].playerId);
  let story='';
  if(m.delivery){
    W.deliver(s,m.delivery);
    story='Bob initials the '+m.delivery+' entry. The delivery has reached its counter.';tokens.push('Delivery complete');
  }
  if(m.signature){
    c.town.found[m.signature]=true;
    story=p.name+' brings the '+W.place(m.signature).signature+' to the receiving table.';tokens.push('Final component secured');
  }
  switch(m.id){
    case 'cistern':
      for(const row of r.crew){
        const worker=person(s,row.playerId);
        worker.waterDay=day(s.minute,s);
        if(worker!==p)campPractice(s,worker,getRole(m,row.role).stat,tokens);
      }
      const hauled=r.crew.length+Number(c.lastHaul!==day(s.minute,s));
      c.lastHaul=day(s.minute,s);
      c.supplies+=hauled;
      story='By the time the rain stops, the marked containers stand in a neat row outside the diner.';
      tokens.push('+'+hauled+' shared supplies');break;
    case 'resettle':
      W.relocate(s);
      Object.assign(c,{settlement:c.settlement+1,displaced:false,shelter:3,shortageStreak:0,garden:0,filter:false,wellFedUntil:0,pantryDay:0,awareness:0});
      if(s.fronts&&F){
        Object.assign(c,{van:false,battery:false,batteryDryAt:0});
        F.init(s,s.fronts);
      }
      c.supplies+=3;story='The survivors find another stretch of dry rooms beside the county road. Bob sets up his folding chair.';
      tokens.push('Settlement '+c.settlement,'+3 supplies','Shelter 3/5');break;
    case 'pantry':{
      const date=day(s.minute-1,s),before=W.bill(s,date);
      c.pantryDay=date;
      const after=W.bill(s,date);
      story=p.name+' seals the loose pantry door. A sack of flour that would have spoiled will make it through the night.';
      tokens.push(after.due<before.due?'Tonight’s upkeep −1':after.crates.length<before.crates.length?
        'One stored crate spared · Bill unchanged':'Bill unchanged · Minimum upkeep reached');
      break;
    }
    case 'garden':
      c.garden++;story=c.garden===2?'The second bed is in. Pale shoots line the shallow end. Tomorrow some of the food can come from home.':'The first raised bed sits inside the chipped pool. One more shift brings the garden into production.';
      tokens.push('Garden '+c.garden+'/2',c.garden===2?'Nightly production +1':'One more shift needed');break;
    case 'meal':
      c.wellFedUntil=nextRefill(s.minute,s);story=p.name+' sets out a hot pot by the diner window. Departing crews carry its warmth into the rain.';tokens.push('Well Fed until '+clock(c.wellFedUntil,s));
      if(p.items.includes('Spice tin')&&c.cookSupplyDay!==day(s.minute,s)){c.cookSupplyDay=day(s.minute,s);c.supplies++;tokens.push('Spice tin · +1 supply');}break;
    case 'clinic':
      if(c.displaced){
        story='The last room flooded before the crew could seal the roof. They carried their tools back to the office.';
        tokens.push('Shelter lost · relocate');
        break;
      }
      c.shelter=Math.min(5,c.shelter+1);story=p.name+' checks the roof seam above each recovery bed. By the time rain starts again the blankets are dry.';tokens.push('Shelter +1');break;
    case 'install':
      c.battery=false;c.van=true;story=p.name+' shuts the hood. Two headlamps paint the puddles gold, and neighbors watch the van roll into the courtyard.';tokens.push('Van operational','Ferry cargo +1','Battery installed');break;
  }
  campPractice(s,p,getRole(m,r.crew[0].role).stat,tokens);
  return {story,outcome:'Complete',why:'The pledged shift met the project requirement.'};
}
// Count settled actions once, on the authoritative copy. Presentation
// forecasts call W.act on shallow copies and must never award credit.
function credit(s,id,key){
  if(!s.fronts)return;
  const p=person(s,id);
  if(!p)return;
  const book=p.service??={total:{},days:[]};
  const today=day(s.minute,s);
  book.days=book.days.filter(b=>b.date>today-7);
  let bucket=book.days.find(b=>b.date===today);
  if(!bucket)book.days.push(bucket={date:today});
  for(const row of [book.total,bucket])row[key]=(row[key]||0)+1;
}
function finishRun(s,r,events){
  const m=mission(r.missionId),c=s.colony,prior=c.awareness,team=names(s,r),tokens=[];
  // Journal text uses display names, which aren't unique. Track actual participants instead.
  const participants=[...r.crew.map(row=>row.playerId),...r.assistants];
  for(const id of participants)person(s,id).lastJob=m.id;
  const levels=new Map(participants.map(id=>[id,person(s,id).level]));
  if(m.supplyCost)tokens.push('Departure · −'+m.supplyCost+' '+(m.supplyCost===1?'supply':'supplies'));
  const firstPail=m.id==='cistern'&&c.lastHaul==null&&c.settlement===1;
  let result,returnFailed=false;
  if(m.tier===1)result=finishCamp(s,r,m,tokens);
  else if(m.line){
    result=Line.resolve(s,r,m,roll(s,r.plans[0]),tokens);
    for(const row of r.crew){
      const p=person(s,row.playerId);
      const xp=result.outcome==='Failure'?Line.failureXP(s,p,m):m.energy;
      if(xp)practice(s,p,getRole(m,row.role).stat,xp,tokens);
      else tokens.push(p.name+' · No XP · '+(p.health?'Already practiced this part':'Recover health before retrying'));
    }
  }
  else if(m.faction){
    result=W.resolve(s,r,m,roll(s,r.plans[0]),tokens);
    if(result.outcome!=='Failure'&&(c.ferryFilled||s.runs.ferry)){
      c.ferryFilled=false;
      if(s.runs.ferry)s.runs.ferry.freshOrder=true;
      tokens.push('Fresh orders · Next ferry booking gets a full load');
    }
    for(const row of r.crew)practice(s,person(s,row.playerId),getRole(m,row.role).stat,result.outcome==='Failure'?1:2,tokens);
  }
  else if(m.id==='rescue'){
    const target=person(s,r.targetId);
    if(target?.condition==='Stranded'){
      s.register.pages.unshift({...signature(target),minute:s.minute,outcome:'Rescued',rescuer:signature(person(s,r.crew[0].playerId))});
      target.condition='Ready';target.rescueBy=0;tokens.push(target.name+' rescued');
      result={returnScene:'assisted',outcome:'Rescued',story:team[0]+' finds '+target.name+' beyond the catwalk. There are two sets of footprints on the way home.',why:'The crew followed the marked route before the deadline.'};
    }else result={outcome:'Closed',story:'The recovery window has closed.',why:'No stranded survivor remained.'};
    practice(s,person(s,r.crew[0].playerId),'Composure',2,tokens);
  }else{
    const rolls=r.plans.map(plan=>roll(s,plan)),o=rolls[0].outcome,won=o!=='Failure',exceptional=o==='Exceptional success';
    let story;
    if(m.id==='depot'){
      if(won){c.battery=true;c.batteryDryAt=r.assistants.length?s.minute:s.minute+1440;
        tokens.push('+1 van battery',r.assistants.length?'Battery dry · ready to fit':'Battery dry at '+clock(c.batteryDryAt,s));}
      if(!won||o==='Costly success'){c.awareness++;tokens.push('Notoriety +1');}
      if(exceptional)award(person(s,r.crew.find(x=>x.role==='repair')?.playerId),'Pocket lamp',tokens);
      story=won?team.join(' and ')+(team.length===1?' finds':' find')+' a working battery on the bottom shelf. '+(r.assistants.length?'The wrap from camp keeps it dry through the crossing.':'Water seeps into the case. It needs a day in the garage to dry.')+
        (o==='Costly success'?' A patrol slows at the turnoff as the crew heads home.':''):'The last shelf has been picked clean. The crew returns without the battery, and the patrol notices fresh tracks.';
    }else if(m.id==='ferry'){
      const price=ferryQuote(s,r.crew.length);
      const haul=won?W.splitFreight(s,r,exceptional?price.max:o==='Clean success'?price.clean:price.min,tokens):0;
      if(haul){
        c.freight.traded=true;
        c.ferryFilled=!r.freshOrder;
        if(price.light)tokens.push(r.freshOrder?'Light load · Full order next trip':'Light load · A successful county visit brings fresh orders');
      }
      c.supplies+=haul;c.trust+=won?(o==='Costly success'?0:1):-1;
      if(haul)tokens.push('+'+haul+' shared supplies');if(o!=='Costly success')tokens.push('Ferry trust '+(won?'+1':'−1'));
      story=won?'The operator watches the crew unload the last crate. '+(haul===1?'One supply waits':haul+' supplies wait')+' under the bench by the time the ferry pulls away.':'Nobody agrees on the value of the load. The ferry casts off and the crew takes the empty road back.';
    }else{
      const ret=rolls[1].outcome, exposed=person(s,exposedRow(r.crew).playerId);
      if(won){
        const cargo=m.id==='pump'?(exceptional?5:3):(exceptional?9:6);
        c.filter=true;c.supplies+=cargo;
        tokens.push(m.id==='pump'?'Filter recovered':'Spillway cleared','+'+cargo+' shared supplies');
      }
      if(o==='Costly success'){c.awareness++;tokens.push('Notoriety +1');}
      if(ret==='Failure'){returnFailed=true;exposed.condition='Stranded';exposed.rescueBy=s.minute+1440;tokens.push(exposed.name+' stranded','Rescue by '+clock(exposed.rescueBy,s));}
      else if(ret==='Costly success'){
        for(const row of r.crew){
          const who=person(s,row.playerId);
          if(r.wellFed||who.items.includes('First-aid pouch'))tokens.push(who.name+' · fatigue prevented');
          else{
            if(who.energy>=1)who.energy--;
            else who.tired=true;
            tokens.push(who.name+' · −1 energy'+(who.tired?' at next refill':''));
          }
        }
      }
      if(ret==='Exceptional success')award(exposed,'Storm lantern',tokens);
      story=(won?(m.id==='pump'?'The intake opens. The crew recovers a filter and dry stores. ':'The crew lifts a sealed crate above the high-water mark. '):'The beast returns before the intake can be opened. ')+
        (ret==='Failure'?exposed.name+' is cut off when the catwalk drops. The others mark a rescue route.':ret==='Costly success'?'The long scramble over the catwalk takes its toll.':'The crew finds its footing and crosses together.');
      tokens.push('Return · '+ret);
    }
    for(const row of r.crew)practice(s,person(s,row.playerId),getRole(m,row.role).stat,won?(m.tier===3?4:2):1,tokens);
    result={outcome:o,story,why:rolls.map(r=>r.why).join(' ')};
  }
  for(const id of r.assistants)campPractice(s,person(s,id),'Dexterity',tokens);
  if((result.outcome==='Failure'||returnFailed)&&c.awareness===prior){
    c.awareness++;tokens.push('Notoriety +1');
  }
  if(m.faction&&['Clean success','Exceptional success'].includes(result.outcome)){
    c.town.favors++;tokens.push('+1 favor');
  }
  if(r.deskMinutes)tokens.push('Front desk · '+r.deskMinutes+' min saved');
  W.finish(s,r,m,result,tokens);
  if(!returnFailed)F?.lead(s,m,result,tokens);
  Requests.credit(s,r,m,result,tokens);
  stays?.human(s,r,m,result,tokens);
  const finds=L.finish(s,r,m,result,returnFailed,tokens);
  record(s,m.id,m.name,result.outcome,result.story,tokens,result.why,team.concat(r.assistants.map(id=>person(s,id).name+' (camp assist)')));
  if(result.outcome!=='Closed'){
    for(const row of r.crew)credit(s,row.playerId,m.tier===1?'camp':'field');
    for(const id of r.assistants)credit(s,id,'assist');
  }
  stampDispatch(s,r,events,returnFailed);
  for(const [id,before] of levels){
    const p=person(s,id);
    if(p.level>before){
      // Keep one unread notice through offline catch-up and journal rotation.
      p.promotion={reportId:s.reports[0].id,from:p.promotion?.from??before,level:p.level,missionId:m.id};
    }
  }
  if(firstPail)s.reports[0].firstPail=true;
  if(finds.length)s.reports[0].finds=finds;
  if(result.returnScene)s.reports[0].returnScene=result.returnScene;
  delete s.runs[m.id];
}
function upkeep(s){return W.bill(s,day(s.minute,s));}
// The desk, staff register and midnight settlement share one bill. A
// signed supper must finish by midnight. Only a finished plate can be spent.
function payment(s,bill,kitchen){
  const free=availableSupplies(s);
  const stores=free+bill.production;
  const paid=Math.min(bill.due,Math.max(0,stores));
  const plate=Number(!!kitchen&&paid<bill.due);
  const short=bill.due-paid-plate;
  return {...bill,kitchen,free,paid,plate,short,left:stores-paid,
    damage:Number(short>0&&s.colony.shortageStreak>0)};
}
// Public forecast through the next midnight. Replay the same join, departure,
// camp return, request, project and bill rules on disposable data. Private
// dice, loot and outcomes from unsigned helpers never enter a quote.
function sixDue(s,at){
  if(!F||!s.fronts||s.colony.displaced)return 0;
  const {trip}=s.fronts;
  return F.yields(s.fronts).gain.supplies+(trip?.at<=at?trip.pay.supplies:0);
}
function quoteNight(input,offer){
  const midnight=calendar.next(input.minute,input,1440),noon=nextRefill(input.minute,input);
  const current=day(input.minute,input),t=input.colony.town,k=input.staff?.kitchen;
  const kitchen=k&&k.expires>=midnight?(k.ready?'ready':'cooking'):null;
  const pending=noon<midnight&&Object.values(t.pending).some(at=>at<=noon);
  const losses=input.survivors.filter(p=>p.condition==='Stranded'&&p.rescueBy<midnight);
  // Avoid copying a long Journal or running the projection for idle colonies.
  const frontDue=sixDue(input,midnight);
  const project=frontDue||offer||pending||losses.length||Object.keys(input.runs).length;
  const s=project?{...input,reports:[],register:{serial:input.register?.serial,pages:[]},runs:copy(input.runs),survivors:input.survivors.map(p=>({
    ...p,practiced:[...p.practiced],pack:{...p.pack},support:p.support&&{...p.support}
  })),colony:{...input.colony,freight:{...input.colony.freight},frontDesk:{...input.colony.frontDesk},
    requests:copy(input.colony.requests),town:{...t,
      stock:{...t.stock},overflow:{...t.overflow},found:{...t.found},short:[...t.short],
      work:{...t.work},pending:{...t.pending},levels:{...t.levels}
    }}}:input;
  let start,end,understaffed=false,uncertain=input.fronts?.attack?.at<=midnight||R.events(input).some(event=>event.endsAt<=midnight);
  if(offer){
    const {playerId,missionId:id,role}=offer,m=mission(id);
    if(!m||canJoin(s,playerId,id,role))return null;
    const action=m.tier===3?station(s,playerId,id,role)?.action:offer;
    if(!action)return null;
    join(s,action);
    const r=s.runs[id];
    start=r.departsAt;end=r.endsAt;
    understaffed=r.crew.length<m.minCrew;
  }
  const free=availableSupplies(s),events=[];
  // Ties follow progress(): crews return before the refill, and leave after.
  for(const r of Object.values(s.runs))if(r.endsAt<=midnight)events.push({at:r.endsAt,kind:'return',r});
  const heldAtNoon=noon<midnight&&Object.values(s.runs).some(r=>r.phase==='recruiting'&&r.departsAt>=noon);
  if(pending||heldAtNoon)events.push({at:noon,kind:'refill'});
  for(const p of losses)events.push({at:p.rescueBy,kind:'loss',id:p.id});
  for(const r of Object.values(s.runs))if(r.phase==='recruiting'&&r.departsAt<midnight)
    events.push({at:r.departsAt,kind:'depart',r});
  for(const {at,kind,r,id} of events.sort((a,b)=>a.at-b.at)){
    s.minute=at;
    if(kind==='refill'){
      if(pending)W.refill(s,()=>{});
      if(heldAtNoon)refillCrew(s);
      continue;
    }
    if(kind==='loss'){
      const p=person(s,id);
      if(p.condition==='Stranded')p.condition='Lost';
      continue;
    }
    if(!s.runs[r.missionId])continue; // Did not depart
    if(kind==='depart'){departure(s,r);continue;}
    const m=mission(r.missionId),tokens=[];
    if(m.difficulty)uncertain=true;
    else if(m.tier===1){
      const result=finishCamp(s,r,m,tokens);
      Requests.credit(s,r,m,result,tokens);
    }else if(m.id==='rescue'){
      const target=person(s,r.targetId);
      if(target?.condition==='Stranded'){
        target.condition='Ready';
        Requests.credit(s,r,m,{outcome:'Rescued'},tokens);
      }
    }
    delete s.runs[m.id];
  }
  if(frontDue)s.colony.supplies+=frontDue;
  const bill=W.bill(s,current),result=payment(s,bill,kitchen);
  const pantry=s.colony.pantryDay===current;
  const beforePantry=pantry?W.bill({...s,colony:{...s.colony,pantryDay:0}},current):bill;
  const storage=bill.base-beforePantry.due-beforePantry.crates.length;
  return {...result,free,projected:result.free,uncertain,midnight,start,end,understaffed,
    pantry,shelter:Math.max(0,s.colony.shelter-result.damage),storage};
}
function night(s){return quoteNight(s);}
// Compare the forecast that was actually shown with the server's projected
// bill after payment. A concurrent purchase must not turn a safe tap into a
// shortage. Old clients and queued receipts may omit this comparison.
function budgetKey(q){
  return [q.midnight,q.free,q.due,q.short,q.left,q.plate,q.damage,q.shelter].join('/');
}
function settle(s,events){
  const c=s.colony,summary=W.bill(s,day(s.minute-1,s));
  const ready=staff?.plate(s);
  staff?.usePlate(s);
  // Observe on the actual clock path only. Neither quoteNight nor a practice
  // client has the server's per-attempt event sink. Levels exclude vacant rooms.
  const night=events&&{kind:'night',minute:s.minute,base_cost:summary.base,
    levels:living(s).map(p=>p.level).sort((a,b)=>a-b)};
  if(!summary.base){
    if(events)events.push({...night,supplies:c.supplies,due:0,paid:0,production:0,shortage:0});
    return;
  }
  const {due,production:produced,crates,paid,plate,short,damage}=payment(s,summary,ready);
  c.supplies+=produced-paid;
  if(events)events.push({...night,supplies:c.supplies,due,paid,production:produced,shortage:short});
  c.shortageStreak=short?c.shortageStreak+1:0;
  if(damage)c.shelter=Math.max(0,c.shelter-damage);
  W.charge(s,summary,short);
  c.lastUpkeep={minute:s.minute,produced,due,paid,crates,...(ready?{plate}:{})};
  if(c.awareness<R.threshold)c.awareness=Math.max(0,c.awareness-1);
  const missing=c.town.short;
  record(s,'upkeep','Overnight upkeep',short?'Shortfall':'Paid',
    !short?'The night watch signs off on a quiet ledger.':missing.length
      ? 'Missing deliveries put services on limited hours. Recovery shifts are posted on the board.'
      : 'Bob used every kind of crate. There still weren’t enough shared supplies to cover the night.',
    ['Upkeep −'+paid,'Garden +'+produced,...(short?['Short by '+short]:[]),...(damage?['Shelter −1']:[]),...(ready?[plate?'Warm supper · 1 covered':'Warm supper · no shortage']:[]),...crates.map(k=>'Used 1 '+k),...missing.map(k=>'Needed · '+k)],
    'Base cost '+summary.base+' less pantry and storage savings. Mission pledges remain reserved.');
  if(c.shelter===0){
    c.displaced=true;R.cancel(s,record);
    record(s,'resettle','The last room is flooded','Displaced','Take the relocation job at the office. Survivors keep their packs and their county journal.',['New shelter needed'],'Consecutive shortages exhausted the remaining shelter.');
  }
}
function nextEvent(s,refill=nextRefill(s.minute,s)){
  const times=[refill,F?.next(s)??Infinity,...R.events(s).map(e=>e.endsAt)];
  for(const module of Object.values(extensions))if(module?.next)times.push(module.next(s));
  for(const r of Object.values(s.runs))times.push(r.phase==='recruiting'?r.departsAt:r.endsAt);
  for(const p of s.survivors){
    if(p.condition==='Stranded')times.push(p.rescueBy);
    if(p.condition==='Lost'&&p.successorAt>s.minute)times.push(p.successorAt);
  }
  if(s.colony.battery&&s.colony.batteryDryAt>s.minute)times.push(s.colony.batteryDryAt);
  return Math.min(...times.filter(t=>t>s.minute));
}
function resolveEvents(s){
  for(const e of R.events(s))if(e.endsAt<=s.minute){
    R.resolve(s,e,availableSupplies(s),dieRoll,record);
    for(const row of e.crew)credit(s,row.playerId,e.mode==='defense'?'watch':'raid');
  }
}
function refillCrew(s,events){
  for(const p of s.survivors)if(p.condition!=='Lost'){
    p.energy=refillEnergy(p);p.tired=false;
    p.health=Math.min(L.healthCap,p.health+1);
  }
  // Previously saved crews could pledge more than a tired volunteer refills.
  // Release the entire crew immediately, never changing who bears crossing risk.
  for(const r of Object.values(s.runs))if(r.phase==='recruiting'&&shortOnEnergy(s,r))
    cancelDeparture(s,r,events,'Fatigue left a volunteer short of energy after the refill. Choose the crew again.');
}
function progress(s,target,events){
  while(s.minute<target){
    const refill=nextRefill(s.minute,s),t=nextEvent(s,refill);if(t>target){s.minute=target;break;}s.minute=t;
    for(const r of Object.values(s.runs))if(r.phase==='active'&&r.endsAt<=t)finishRun(s,r,events);
    resolveEvents(s);
    if(s.fronts&&F&&!s.colony.displaced){
      F.tick(s,record);
      if(s.colony.displaced){
        for(const r of Object.values(s.runs))if(r.phase==='recruiting'&&r.missionId!=='rescue'){
          cancelDeparture(s,r,events,'The invasion forced us to evacuate.');
        }
        s.colony.supplies=0;
      }
    }
    // Process work first, including a plate which finishes exactly at midnight.
    staff?.tick(s,record);
    north?.tick(s,record);
    stays?.tick?.(s,record);
    if(t===refill){
      if(W.period(s)%2===0){
        F?.midnight(s);
        settle(s,events);
        if(s.fronts&&s.colony.displaced&&!s.fronts.over)F?.lose(s,record,'The river reached the last room');
      }
      W.refill(s,record);
      refillCrew(s,events);
    }
    for(const p of s.survivors)if(p.condition==='Stranded'&&p.rescueBy<=t){
      p.condition='Lost';rememberLoss(s,p,t);p.rescueBy=0;p.successorAt=calendar.next(t,s,1440,360);record(s,'rescue','A name in the register','Survivor lost','The rescue window for '+p.name+' has closed. The camp records their name in the register.',[p.name+' lost'],'The posted 24-hour rescue window elapsed.',[p.name]);
    }
    if(events&&market)for(const offer of market.offers(s)){
      if(offer.expires<=t)events.push({kind:'expired',minute:offer.expires,supplies:s.colony.supplies});
    }
    market?.tick(s,record);
    for(const r of Object.values(s.runs))if(r.phase==='recruiting'&&r.departsAt<=t)departure(s,r,events);
  }
}
function sync(input,now=Date.now(),events){
  if(!Number.isFinite(now))throw Error('Invalid clock.');
  const s=initialize(copy(input)),steps=Math.max(0,Math.floor((now-s.syncedAt)/60000));
  s.colony.town.favors??=0;
  resolveEvents(s);
  if(steps){s.syncedAt+=steps*60000;progress(s,s.minute+steps,events);}
  // Let a returning club respond even if its last failed mission was days ago.
  R.watch(s,record);
  Shop.refresh(s);
  return s;
}
function apply(input,a,now=Date.now(),events){
  const s=sync(input,now,events);
  if(!a||typeof a!=='object')throw Error('Unknown action.');
  if(a.booking!==undefined&&['join','leave','assist'].includes(a.type)&&
     a.booking!==booking(s,a.playerId,a.missionId)){
    throw Error('The crew or trip changed. Check the updated shift before trying again.');
  }
  switch(a.type){
    case 'roomKey':handKey(s,a);break;
    case 'createSurvivor':addPerson(s,a);break;
    case 'home':
      if(!globalThis.VacancyHomes||s.lampRow!==1)throw Error('Reopen Vacancy to visit Lamp Row.');
      globalThis.VacancyHomes.act(s,person(s,a.playerId),a);
      break;
    case 'fronts':
      if(!F)throw Error('Reopen the motel to enter the yard.');
      F.act(s,person(s,a.playerId),a,campPractice);
      break;
    case 'staff':case 'north':case 'market':case 'stays':{
      const p=person(s,a.playerId);
      if(!p||s.spareKeys!==1||!extensions[a.type])throw Error('Open the register with your own survivor.');
      extensions[a.type].act(s,p,a,record);
      break;
    }
    case 'desk':{
      const due=globalThis.VacancyDesk.submit(s,person(s,a.playerId),a);
      if(due)finishRun(s,due,events);
      break;
    }
    case 'patch':globalThis.VacancyPatch.submit(s,person(s,a.playerId),a.target);break;
    case 'item':L.use(s,person(s,a.playerId),a.target,record);break;
    case 'raid':R.act(s,a,availableSupplies(s),record);break;
    case 'hub':{
      const before=s.colony.supplies;
      if(a.verb==='pledge'&&a.target==='perimeter/shared'&&!a.budget)throw Error('Review tonight’s bill before using shared supplies.');
      W.act(s,a,availableSupplies(s),record);
      if(a.budget!==undefined&&a.budget!==budgetKey(night(s)))
        throw Error('The midnight forecast changed. Refresh and check the cost again. No payment was taken.');
      if(a.verb==='give')credit(s,a.playerId,'crates');
      if(['pledge','repair'].includes(a.verb)&&a.target.endsWith('/personal'))credit(s,a.playerId,'scrap');
      if(events&&a.verb==='roadSign')events.push({kind:'project',minute:s.minute,
        supplies:s.colony.supplies,spent:before-s.colony.supplies});
      break;
    }
    case 'join':join(s,a);break;
    case 'leave':leave(s,a,events);break;
    case 'assist':{const error=canAssist(s,a.playerId,a.missionId);if(error)throw Error(error);s.runs[a.missionId].assistants.push(a.playerId);break;}
    case 'advance':{
      if(!Number.isInteger(a.minutes)||a.minutes<1||a.minutes>1440)throw Error('Advance by 1–1,440 minutes.');
      progress(s,s.minute+a.minutes,events);break;
    }
    case 'readReports':case 'readReceipt':readReports(s,a);break;
    case 'dismissPromotion':{
      const p=person(s,a.playerId);
      if(!p)throw Error('Choose your own survivor.');
      // A late close from another device cannot dismiss a newer promotion.
      if(p.promotion && p.promotion.reportId===a.reportId)delete p.promotion;
      break;
    }
    case 'upgrade':{
      const p=person(s,a.playerId);
      if(!p||p.condition!=='Ready'||p.points<1)throw Error('You need a level point and a ready survivor.');
      if(a.stat==='Energy'){
        p.maxEnergy+=.25;p.energy+=.25;
      }else{
        if(!STATS.includes(a.stat)||p.stats[a.stat]>=L.skillCap)throw Error('Choose a skill below '+L.skillCap+'.');
        p.stats[a.stat]+=.25;
      }
      p.points--;
      // A previous point can be spent as this request settles a new level.
      // Never consume the new notice on behalf of that earlier choice.
      if(!p.points)delete p.promotion;
      else if(p.promotion)p.promotion.from=Math.max(p.promotion.from,p.level-p.points);
      break;
    }
    default:throw Error('Unknown action.');
  }
  const visitor=person(s,a.playerId);
  if(visitor&&!['advance','dismissPromotion','readReceipt','readReports'].includes(a.type))visitor.lastVisit=s.minute;
  R.watch(s,record);
  Shop.refresh(s);
  return s;
}
return {keyName,roomOffer,upkeep,night,quoteNight,budgetKey,ferryQuote,freightQuote,STATS,BACKGROUNDS,MISSIONS,create,sync,apply,status,windowFor,forecast,canJoin,booking,station,exposedRow,canAssist,availableEnergy,availableSupplies,nextEvent,nextRefill,clock,day,canReplace};
});
