// The map is a client of the same ColonyStore as the register.
(()=>{
'use strict';
const F=globalThis.VacancyFronts,E=globalThis.ColonyEngine,A=globalThis.FrontArt,W=globalThis.VacancyWorld;
const esc=x=>String(x??'').replace(/[&<>"']/g,z=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[z]));
const sign=n=>n>0?'+'+n:String(n),cap=(n,a,b)=>Math.min(b,Math.max(a,n));
const energy=v=>Number.isInteger(v.maxEnergy)&&Number.isInteger(v.energy)?
 v.energy+' / '+v.maxEnergy+' energy':v.energy*4+' / '+v.maxEnergy*4+' segments';
const clock=(s,m)=>E.clock(m,s),distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const duration=m=>m>=60?Math.floor(m/60)+'h '+(m%60?m%60+'m':''):m+'m';
const paths={
 base:'M3 11 12 3l9 8v10h-7v-7h-4v7H3Z',crew:'M12 13a5 5 0 1 0 0-10 5 5 0 1 0 0 10M3 22a9 8 0 0 1 18 0',
 build:'M3 19 14 8 11 5l3-3 8 8-3 3-3-3L5 21Z',roads:'m2 5 7-3 6 3 7-3v17l-7 3-6-3-7 3ZM9 2v17m6-14v17',
 watch:'M12 2 3 5v6q0 7 9 11 9-4 9-11V5ZM12 7v10m-4-6h8',
 log:'M5 3h15v18H5Zm4 0v18m3-12h5m-5 5h5',exit:'M10 4 2 12l8 8M2 12h19',
 chevron:'m9 6 6 6-6 6',time:'M12 22a10 10 0 1 0 0-20 10 10 0 1 0 0 20M12 6v6l4 3',
 food:'M2 13c0-10 8-7 10-6 2-1 10-4 10 6q-3 11-10 7-7 4-10-7Zm10-6q1-6 7-5',
 wood:'M12 2 4 11h4l-6 7h20l-6-7h4ZM12 18v5',steel:'M2 17 6 8h12l4 9ZM4 13h16M9 8l-1 9',
 cells:'M14 2 4 14h7l-1 8 10-13h-8Z',supplies:'M3 7h18v14H3Zm5-1V3h8v3m-4 4v8m-4-4h8',
 zoom:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',close:'M5 5l14 14M19 5 5 19'
};
const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+paths[k]+'"/></svg>';
const btn=(id,name,detail='',cls='',blocked=false,price='')=>'<button type="button" data-do="'+esc(id)+'" class="'+cls+'"'+(blocked?' disabled':'')+'><span>'+esc(name)+
 (price?' <em class="fx-price">'+esc(price.replace(/(\d) /g,'$1\u00a0'))+'</em>':'')+'</span>'+(detail?'<small>'+esc(detail)+'</small>':'')+'</button>';
const nav=(id,k,name,cls='')=>'<button type="button" data-do="'+esc(id)+'" class="fx-key '+cls+'">'+icon(k)+'<span>'+esc(name)+'</span></button>';
const para=(text,cls='')=>'<p class="'+cls+'">'+esc(text)+'</p>';
const sub=t=>'<h3>'+esc(t)+'</h3>';
const metric=(name,t,warning=false)=>'<div class="fx-row'+(warning?' fx-risk':'')+'"><span>'+esc(name)+'</span><b>'+esc(t)+'</b></div>';
const cmd=(op,arg,label,info,ok=true,cls='',price='')=>btn('do/'+op+'/'+arg,label,info,cls,!ok,price);
const openPanel=(id,label,note='')=>btn('see/'+id,label,note);
const onMap=(id,label,detail)=>btn('go/'+id,label,detail);
const track=(pct,caption)=>'<div class="fx-track"><i style="width:'+cap(Math.floor(pct*100),0,100)+'%"></i></div>'+para(caption,'fx-tiny');
const tabs=[['base','Base'],['crew','Crew'],['build','Build'],['roads','Roads'],['watch','Defense'],['log','Story']];
// Draw the small illustrations once per variation. These use the same building,
// faction and survivor sprites as the walkable map.
const stamps=new Map();
function stamp(tile,index=0,level=1){
 const code=[tile,index,level].join('-');
 if(!stamps.has(code)){
  const c=document.createElement('canvas');
  c.width=c.height=96;
  const ctx=c.getContext('2d');
  if(!ctx)return '';
  A.draw(ctx,null,{tile,index,level,zone:'base'});
  if(stamps.size>=80)stamps.clear();
  stamps.set(code,c.toDataURL());
 }
 return '<img class="fx-stamp" alt="" width="48" height="48" src="'+stamps.get(code)+'">';
}
function menuArt(s,action){
 const [kind,target='',arg='']=action.split('/');
 const id=kind==='do'&&['build','post'].includes(target)?(target==='post'?'post'+arg:arg):target;
 const number=Number(id.replace(/\D/g,'')),f=s.fronts;
 if(['lodge','garage','depot','radio'].includes(id))return stamp(id,0,Math.min(3,(f?.build[id]||0)+Number(kind==='do')));
 if(id==='lot')return stamp('plot',arg.split('-')[1]);
 if(id==='hire'&&kind==='do')return stamp('npc',Number(arg.split('-').at(-1)));
 if(id.startsWith('member')&&s.survivors[number])return stamp('person',s.survivors[number].keyNo);
 if(id.startsWith('npc'))return stamp('npc',number);
 if(id.startsWith('plot'))return stamp('plot',f?.plots[number]);
 if(id.startsWith('post'))return stamp('post',number,(f?.posts[number]||1)+Number(kind==='do'));
 if(id.startsWith('threat'))return stamp('site',number);
 if(/^(site|risk|mission)/.test(id))return stamp('site',number>>1);
 if(id.startsWith('trade'))return stamp('town',0,1+Number(!!f.partners[kind==='do'?Number(arg):number]));
 return '';
}
const fold=(id,title,detail,body)=>'<details class="fx-fold" data-section="'+esc(id)+'"><summary><span><strong>'+
 esc(title)+'</strong><small>'+esc(detail)+'</small></span>'+icon('chevron')+'</summary><div class="fold-inner">'+body+'</div></details>';
// Scouting and salvage allow partial loads. Unlike yard materials the motel's
// general supplies have no storage limit. Trading settles later on arrival.
function proceeds(f,load){
 const received={},lost={};
 for(const [k,n] of Object.entries(load)){
  received[k]=k==='supplies'?n:Math.min(n,Math.max(0,F.cap(f)-f.stock[k]));
  lost[k]=n-received[k];
 }
 const take=F.list(received),leave=F.list(lost);
 return (take?'Motel gets '+take+'.':'')+(leave?(take?' ':'')+'No room for '+leave+'.':'');
}
// Price previews use the same shipment and production tables as settlement.
function shortage(f,cost){
 const missing={};
 for(const [item,n] of Object.entries(cost))missing[item]=Math.max(0,n-f.stock[item]);
 const list=F.list(missing);
 return list?'Short '+list:'';
}
function dutyChange(f,index,job){
 const before=F.yields(f);
 const after=F.yields({...f,npcs:f.npcs.map((n,i)=>i===index?{...n,job}:n)});
 const changes=[];
 for(const key of Object.keys(before.gain)){
  const diff=after.gain[key]-before.gain[key];
  if(diff)changes.push((diff>0?'+':'−')+F.list({[key]:Math.abs(diff)}));
 }
 if(job==='guard')changes.push('+1 defense');
 if(f.npcs[index].job==='guard')changes.push('−1 defense');
 const warning=after.short>before.short;
 if(warning)changes.push('Short '+after.short+' food tonight');
 if(before.short&&!after.short)changes.push('Everyone eats tonight');
 return {summary:changes.join(' · '),warning};
}
const grid=body=>'<div class="fx-grid">'+body+'</div>';
function waveStrip(s,row){
 const a=s.fronts.attack;
 return '<div class="fx-waves">'+Array.from({length:3},(_,j)=>{
  const done=j<a.wave, d=done?a.lines[j]:F.defense(s,row,j-a.wave);
  const caption=done?(d.held?'Held':'Breached'):(d.held?'Hold':'Breach');
  return '<div class="'+(d.held?'fx-hold':'fx-break')+(done?' fx-past':'')+'">'+
   '<small>Wave '+(j+1)+'</small><strong>'+esc(F.posts[d.post][0])+'</strong>'+
   '<span><span class="fx-sr">Defense </span>'+d.power+' / '+d.target+'<span class="fx-sr"> required</span></span><b>'+(d.held?'✓ ':'! ')+caption+'</b></div>';
 }).join('')+'</div>';
}
// The pointer and objective always agree. Its only actions are travel or
// opening a preview. Energy, goods and assignments still need confirmation.
function fieldGoal(s,p,zone){
 const f=s.fronts;
 if(!f||s.colony.displaced)return null;
 const base=zone==='base',roads=zone==='roads',clues=f.evidence.length;
 const goal=(to,title,hint,target='',danger=false)=>({to,title,hint,target,danger,clues});
 const a=f.attack;
 if(a){
  const line=F.defense(s),q=a.crew.find(r=>r.key===p.keyNo);
  const name=F.posts[line.post][0];
  return goal('see/watch',F.factions[a.who].name+' · Wave '+(a.wave+1)+' in '+duration(a.at-s.minute),
   (q?'On duty at '+F.posts[q.post][0]:'Cover '+name)+' · '+line.power+'/'+line.target+' defense',base?'post'+line.post:roads?'base':'roads',true);
 }
 const plates=F.yields(f).short,bill=E.night(s).short;
 const home=place=>base?place:roads?'base':'roads';
 if(plates)return goal('see/crew','Short '+plates+' food tonight','Assign a farmhand or gather food at Stores.',home('lodge'),true);
 if(bill)return goal('see/depot','Short '+bill+' supplies tonight','Haul water or pack mess tins.',home('depot'),true);
 const ready=F.ready(s,p)&&!F.onWatch(s,p);
 const scoutCost=!ready?'Finish your shift to scout':p.energy<1?'Scouting needs 1 energy':'Scout for 1 energy';
 if(zone.startsWith('site')){
  const i=+zone.slice(4),g=F.factions[i>>1],site=g.sites[i%2],mapped=f.explored.includes(i);
  return goal('see/mission'+i,mapped?'Choose a mission':site,mapped?site+' · Review the risks':scoutCost+(f.evidence.includes(g.id)?' · Map the route':' · Find a clue'),'mission'+i);
 }
 if(base&&f.last?.won&&s.minute-f.last.ended<720)return goal('see/log','Motel held','Read the night register');
 if(base&&p.points)return goal('see/member'+s.survivors.indexOf(p),'Train your survivor',p.points+' ready to spend');
 if(base&&f.trip)return goal('see/garage','Caravan returns in '+duration(f.trip.at-s.minute),F.routes[f.trip.id].name,'garage');
 if(clues===6)return base?goal('see/log','Broadcast silenced','+2 defense on staffed waves · Read the ending'):
  goal('see/atlas','Return to the county',f.explored.length+' of 12 sites scouted');
 const i=f.known.find(n=>!f.evidence.includes(n>>1)&&!f.explored.includes(n));
 if(i==null)return goal(base?'see/radio':'see/atlas','Find the next signal',f.heard<f.build.radio?'Tune in for a new lead':'New leads at midnight',home('radio'));
 const g=F.factions[i>>1],site=g.sites[i%2];
 if(roads)return goal('see/threat'+g.id,'Follow the signal',g.name+' · Travel to '+site,'threat'+g.id);
 return goal('go/roads','Find the broadcast','Take the county road to '+site,'roads');
}
function yardCamera(width,height,top,bottom,follow,point){
 // Fit shows every stop. Close view fills the display and can pan past
 // the HUD on both ends, even at the gate on the last row of the yard.
 const h=Math.max(1,bottom-top);
 const fit=Math.min(width/960,h/640);
 const scale=follow?Math.max(.96,Math.min(1.6,fit*1.33),width/960,height/640):fit;
 const x=follow?cap(width/2-point.x*scale,width-960*scale,0):(width-960*scale)/2;
 const y=follow?cap(top+h/2-point.y*scale,bottom-640*scale,top):top+(h-640*scale)/2;
 return {x,y,scale};
}
function panel(s,p,key){
 const f=s.fronts,a=f?.attack,i=Number(key.replace(/[^0-9]/g,'')),u=E.night(s);
 const free=F.ready(s,p)&&!F.onWatch(s,p);
 const page=(title,body,kicker='Six Fronts')=>({title,body,kicker});
 if(!f&&!s.colony.displaced)return page('Claim the yard',
  para('Ruth looks out over the empty pool. “Give me a shovel and a week,” she says. “We’ll have tomatoes.”')+
  para('Start for the whole club. Each resident eats 1 food at midnight. At −3 relations a faction attacks. Two breaches cost everyone the base.','fx-warning')+
  cmd('start','','Start the shared settlement','Keeps existing keys, gear, missions and story.',p.condition==='Ready','fx-main'),'Vacancy   /   Six Fronts');
 if(key==='log'){
  const latest=f?.log||[],attack=a?F.factions[a.who]:null;
  let recap=f?.over?'We lost the motel. '+f.over+'. The crew made it out with their packs.':
    attack?attack.name+' followed us home. '+(a.breaches?'One more breach will cost us the motel.':'We have to hold two waves.')+' '+(a.crew.length?a.crew.map(q=>q.name).join(', ')+' on watch.':'No one is on watch.'):
    f?.last?.won?F.factions[f.last.who].name+' broke off the attack. We hung the '+F.factions[f.last.who].relic.toLowerCase()+' over the gate after the last wave.':
    f?.season>1?'We salvaged the register and found rooms on higher ground. The old routes still lead somewhere.':'Ruth planted the empty pool. Cal took the saw. At dawn we found six different sets of tracks outside the gate.';
  if(f&&!f.over){
   const n=f.partners.filter(Boolean).length,net=F.yields(f).net;
   recap+=' '+(f.trip?'The caravan is out at '+F.routes[f.trip.id].name+'. ':n?'We trade with '+n+' settlement'+(n===1?'':'s')+'. ':'');
   if(net<0)recap+='The kitchen is drawing '+(-net)+' food a night from stores.';
   else if(!a)recap+=f.explored.length?'We’ve scouted '+f.explored.length+' of the twelve sites.':'The radio can pick up leads on the roads out.';
  }
  const win=!a&&!f?.over&&f?.last?.won?f.last:null;
  const banner=win?'<div class="fx-relic">'+stamp('relic',win.who)+
   '<div><small>Motel held · '+win.lines.filter(line=>line.held).length+' of 3 waves</small><strong>'+
   esc(F.factions[win.who].relic)+'</strong><span>On watch · '+
   esc([...new Set(win.lines.flatMap(line=>line.names))].join(', '))+'</span></div></div>':'';
  const chapter=f?F.chapter(f):null;
  const clues=f?.evidence||[];
  return page('The story so far',banner+window.VacancyCinema.button('yard')+para(recap,'fx-quote')+
    (chapter?sub(chapter[0])+para(chapter[1])+track(clues.length/6,clues.length===6?'Broadcast silenced · +2 to every staffed wave.':clues.length+' / 6 clues · Scout one site in each territory to silence the broadcast.')+
     (clues.length?openPanel('clues','Read the field notes',clues.map(i=>F.evidence[i][0]).join(' · ')):''):'')+
    (btn('exit/story','Open the full story register','Mile 9, unlocked chapters and decisions.'))+
    (f?metric('Bases lost · Invasions held',f.falls+' · '+f.wins)+(f.badges.length?sub('Trophies · '+f.badges.length+' of 6')+
      '<div class="fx-trophies">'+f.badges.map(x=>'<figure>'+stamp('relic',x)+'<figcaption>'+esc(F.factions[x].relic)+'</figcaption></figure>').join('')+'</div>':metric('Trophies','None yet')):'')+
    fold('records','Settlement journal',latest.length+' recent entries',latest.map(r=>'<article><small>'+esc(clock(s,r.minute))+' · BASE '+r.season+'</small><b>'+esc(r.head)+'</b>'+para(r.text)+'</article>').join('')),'From the night register');
 }
 if(key==='clues')return page('The field notes',(f.evidence||[]).map(j=>sub(F.evidence[j][0]+' · '+F.factions[j].name)+para(F.evidence[j][1])).join('')+openPanel('log','Story so far'),'The motel switchboard');
 if(s.colony.displaced){
  const r=s.runs.resettle;
  return page('Find a new foothold',para(f?.over||'The motel is gone.','fx-warning')+para('Keep your skills, gear, clues and map. Find shelter, then scout new routes to the sites you know. The new settlement starts with basic posts, Ruth, Cal and one farm.')+
   (r?para('New camp expected '+clock(s,r.endsAt)+'.'):btn('exit/resettle','Look for shelter','Review the route and join the search.','fx-main'))+
   (btn('exit/board','See remaining expeditions'))+openPanel('log','Read the journal'),'Base lost');
 }
 const forecast=row=>waveStrip(s,row)+para('Defense / strength needed to hold','fx-legend');
 const food=F.yields(f),build=(kind,id)=>{
  const plan=F.blueprint(f,kind,String(id));
  if(!plan)return '';
  const reason=F.level(f)<plan.lv?'Needs base level '+plan.lv:!free?'Finish your shift or leave your post':
    p.energy!==p.maxEnergy?'Needs full energy · '+energy(p):shortage(f,plan.cost);
  const price=F.list(plan.cost)+' · '+p.maxEnergy+' energy';
  return cmd(kind,id,plan.name,plan.desc+(reason?' '+reason+'.':''),!reason,'fx-plan',price);
 };
 const buildInfo=para('Build with shared materials and your full energy bar. Final upgrades unlock at base level 3.');
 const supply=metric('Food after midnight',f.stock.food+' → '+cap(f.stock.food+food.net,0,F.cap(f))+' food',!!food.short)+
  metric('Club upkeep · tonight',u.due+' supplies')+metric('Shelter',s.colony.shelter+' / 5')+
  (u.short?para('Short '+u.short+' supplies tonight. Consecutive shortages damage shelter.','fx-warning'):'');
 if(key==='info')return page('Your first shift',para('Tap a building, a resident or the ground to walk. Drag to look around. Fit shows the whole map. The gold arrow points to your objective. On a keyboard, move with the arrow keys or WASD and press E to interact.')+
   para('The yard belongs to the club. Food feeds the residents. Supplies pay for the motel. Yard work uses your own energy, just like a shift on the Board.')+
   para('Spend a full bar on a building or keep energy for a shift. Scouting costs 1 energy and reveals roads.')+
   supply+openPanel('garage','Build the caravan')+openPanel('crew','Meet the residents')+openPanel('depot','Gather supplies'),
   'Vacancy  /  Field guide');
 if(key==='crew'||key==='lodge')return page(key==='crew'?'The work roster':'Bunkhouse',
  (p.points?openPanel('member'+s.survivors.indexOf(p),'Train '+p.name+'   ·   +1 rank',p.points+(p.points===1?' upgrade point ready':' upgrade points ready')):'')+supply+para('Farmhands grow '+food.gain.food+'. Each resident eats one. '+(food.short?'Short '+food.short+' tonight. Two missed nights cost a resident.':'Residents work at midnight.'))+
  (food.short?openPanel('depot','Gather food','Forage for 3 food or donate a crate from your pack.'):'')+
  sub('Residents · daily jobs')+f.npcs.map((n,j)=>openPanel('npc'+j,n.name+'  ·  '+F.jobs[n.job][0],F.jobs[n.job][1])).join('')+
  fold('beds','Housing',f.npcs.length+' / '+F.beds(f)+' beds full',openPanel('hire','Offer a bed','2 food and 1 energy to recruit')+build('build','lodge'))+
  fold('survivors','Club survivors',s.survivors.length+' players · Shifts and contributions',
  (btn('exit/board','Open the assignment board','Dispatch a crew on a county mission.'))+
  s.survivors.map((v,j)=>openPanel('member'+j,v.name+'  ·  Key '+v.keyNo,(v.condition!=='Ready'?v.condition:F.onWatch(s,v)?'Defending':!F.ready(s,v)?'On assignment':v.background)+' · '+energy(v))).join('')+openPanel('stats','Compare contributions','Construction, donations, chores, scouting, trade and defense')),'Who’s keeping us alive');
 if(key==='hire'){
  const reason=f.npcs.length>=F.beds(f)?'No free beds. Improve the bunkhouse.':f.stock.food<2?'Gather '+(2-f.stock.food)+' more food at Stores.':p.energy<1?'You need 1 energy.':'';
  const row=(name,line,id)=>cmd('hire',id,name,line+'  ·  2 food + 1 energy',!reason&&free);
  return page('Offer a bed',(reason?para(reason,'fx-warning'):'')+para('Every new resident needs 1 food a night. Assign a job after they arrive.')+
   W.availableResidents(s).map(g=>row(g.name,'Moves here from the guest register',g.id)).join('')+
   F.recruits.map(([name,line],j)=>f.npcs.some(n=>n.name===name)?'':row(name,line,j)).join('')+build('build','lodge'),f.npcs.length+' / '+F.beds(f)+' beds full');
 }
 if(key.startsWith('npc')&&f.npcs[i]){
  const n=f.npcs[i];
  return page(n.name,para('“'+(F.recruits.find(([name])=>name===n.name)?.[1]||'I can take a shift. What needs doing?')+'”','fx-quote')+metric('Working now',F.jobs[n.job][0])+
   sub('Change in nightly production or defense')+
   Object.entries(F.jobs).map(([id,[title]])=>{
    const slots=F.hands(f,id),full=F.workers(f,id)>=slots,same=n.job===id;
    const blocked=!slots?(id==='power'?'Build a generator':'Build a farm'):'No open slots';
    const plan=dutyChange(f,i,id);
    const note=same?'Current duty':full?blocked:plan.summary;
    return cmd('job',i+'-'+id,title,note,!full&&!same,same?'fx-chosen':!full&&plan.warning?'fx-danger':'');
   }).join(''),'Change daily assignment');
 }
 if(key==='stats')return page('Who did the work?',para('Counts from Six Fronts. Ties share the lead. A wave counts when a defender is present at contact.')+
   Object.entries({chores:'Supply runs',donations:'Crates donated',builds:'Projects built',scouts:'Sites mapped',sorties:'Salvage missions',trades:'Deliveries',recruits:'New residents',waves:'Waves defended',holds:'Sieges survived'}).map(([id,title])=>{
    const members=s.survivors.map(w=>[w.name+' #'+w.keyNo,w.frontWork?.[id]||0]).sort((a,b)=>b[1]-a[1]);
    return sub(title)+members.map(([name,n])=>metric(name,n&&n===members[0][1]?'★ '+n:n)).join('');
   }).join(''),'Crew ledger');
 if(key.startsWith('member')&&s.survivors[i]){
  const q=s.survivors[i];
  const own=q.id===p.id;
  return page(q.name,metric('Energy',energy(q))+
   metric('Level '+q.level,q.points+' unspent points')+track(q.xp/6,q.xp+' / 6 XP · Level up for a full refill and 1 training point.')+
   (F.onWatch(s,q)?para('Retake your post to use a new rank. Your current assignment keeps the saved value.'):'')+
   para('One rank here adds ¼ to the same skill on your motel sheet. Each whole skill is four ranks.')+
   (own&&q.condition==='Ready'&&q.points>0?btn('upgrade/Energy','+1 energy segment   ·   '+(4*q.maxEnergy)+' → '+(4*q.maxEnergy+1),'Spend one point for ¼ extra energy each refill.','fx-plan'):'')+
   E.STATS.map(k=>{
    const rank=4*q.stats[k];
    return metric(k,rank+' / 16')+'<div class="fx-ranks" aria-hidden="true">'+Array.from({length:16},(_,r)=>'<i class="'+(r<rank?'on':'')+'"></i>').join('')+'</div>'+
     (own&&q.condition==='Ready'&&q.points>0&&rank<16?btn('upgrade/'+k,'+1 '+k+' rank   ·   '+rank+' → '+(rank+1),'Spend 1 point · '+q.stats[k]+' → '+(q.stats[k]+0.25)+' on your motel sheet.','fx-plan'):'');
   }).join('')+
  fold('service','Motel service','Past seven days / total since the ledger opened',
  Object.entries({camp:'Camp shifts',field:'Field missions',assist:'Assists',raid:'Raids',watch:'Gate watches',crates:'Crates given',scrap:'Personal payments'}).map(([k,name])=>{
    const recent=(q.service?.days||[]).reduce((n,v)=>n+(v.date>F.day(s)-7?v[k]||0:0),0);
    return metric(name,recent+' / '+(q.service?.total?.[k]||0));
  }).join('')+
  openPanel('stats','Contribution board'))+(q===p?btn('exit/crew','Open pack and training'):''),'Key '+q.keyNo+'  /  '+q.background);
 }
 if(key==='depot'){
  const runs=Object.entries({chop:'Cut fallen trees',scrap:'Strip a wreck',gather:'Forage',wire:'Recover a battery',haul:'Haul water'}).map(([id,title])=>{
   const room=F.fits(f,F.errands[id]);
   return cmd('work',id,title,'1 energy → '+F.list(F.errands[id])+(room?'':' · Storage full'),p.energy>=1&&free&&room);
  }).join('');
  const donated=Object.entries(F.crates).map(([id,pay])=>{
   const room=F.fits(f,pay);
   return p.goods[id]?cmd('give',id,'Donate 1 '+id+' crate',p.goods[id]+' in your pack → '+F.list(pay)+' for the motel'+(room?'':' · Storage full'),room&&F.ready(s,p)):'';
  }).join('');
  const shortAfter=Math.max(0,food.due-food.gain.food-f.stock.food+3);
  return page('Shared stockpile',supply+
   para('Yard materials are shared. Food feeds residents. Supplies cover motel upkeep.','fx-tiny')+
   (!free?para('Finish your shift or leave your defensive post before a supply run.'):
    p.energy<1?para('Supply runs need 1 energy. Next refill at '+clock(s,E.nextRefill(s.minute,s))+'.'):'')+
   (food.short||u.short?sub('Needed tonight')+runs:fold('runs','Supply runs','Spend 1 energy · Gather for the motel',runs))+
   fold('gifts','Share provisions',donated?'Donate a crate or pack mess tins':'Turn food into motel supplies',
    (donated&&!F.ready(s,p)?para('Finish your assignment before donating.'):'')+donated+
    cmd('meal','','Pack mess tins','3 shared food → 2 motel supplies'+(f.stock.food>=3&&shortAfter?' · Leaves us short '+shortAfter+' food tonight.':''),f.stock.food>=3,shortAfter?'fx-danger':''))+
   fold('storage','Storage',F.cap(f)+' per material · Motel supplies have no limit',
    F.keys.map(k=>metric(F.labels[k],f.stock[k]+' / '+F.cap(f))).join('')+build('build','depot')+openPanel('stats','See who contributed')),
   'Food and materials');
 }
 if(key==='build')return page('Improve the base',
  track(F.level(f)===5?1:(f.progress%3)/3,'Base level '+F.level(f)+' / 5  ·  '+f.progress+' experience')+
  para('Build or hold the gate for 2 XP. Scout or recruit for 1. Each project takes a full energy bar.')+
  sub('Grounds')+grid(f.plots.map((v,j)=>openPanel('plot'+j,v?F.lots[v][0]:'Open plot','Lot '+(j+1)+(v?' · Built':' · Choose'))).join(''))+
  fold('buildings','Buildings','Beds · Transport · Storage · Radio',grid(Object.entries(F.buildings).map(([id,[name]])=>openPanel(id,name,'Level '+f.build[id]+' / 3')).join('')))+
  fold('defenses','Defenses','Perimeter and four stations',btn('exit/perimeter','Perimeter · '+W.place('perimeter').stages[s.colony.town.levels.perimeter-1],'Visit Bob at the depot to improve the gate.')+F.posts.map((post,j)=>openPanel('post'+j,post[0]+'  ·  '+f.posts[j]+' / 3',post[f.posts[j]+1])).join(''))+openPanel('depot','Gather building materials'),'Shared construction');
 if(key.startsWith('plot')){
  const type=f.plots[i];
  return page(type?F.lots[type][0]:'Build on plot '+(i+1),type?para(F.lots[type][2])+openPanel('crew','Manage workers')+openPanel('build','Other plots'):
   buildInfo+para('Choose carefully. This site stays built until the next settlement.')+Object.keys(F.lots).map(k=>build('lot',i+'-'+k)).join('')+openPanel('depot','Get materials'),'Grounds  /  '+(i+1)+' of 5');
 }
 if(key==='garage')return page('Caravan',para(f.build.garage?'The crew runs one convoy at a time. Each neighbor accepts one order a day. Returning partners add up to two extra supplies.':'Build a handcart to trade with the four survivor settlements.')+
  (f.trip?para('Returning from '+F.routes[f.trip.id].name+' in '+duration(f.trip.at-s.minute)+'. '+F.list(f.trip.pay),'fx-quote'):'')+
  build('build','garage')+sub('Today’s requests')+F.routes.map(r=>openPanel('trade'+r.id,r.name+(f.sent.includes(r.id)?'  ·  Sent':''),F.list(r.cost)+'  →  '+F.list(F.tradePay(f,r.id)))).join('')+
  openPanel('depot','Gather supplies'),'Fleet  /  '+['No vehicle','Handcart','Freight truck','Armored convoy'][f.build.garage]);
 if(key.startsWith('trade')){
  const r=F.routes[i],blocked=!free?'Finish your shift or leave your post':!f.build.garage?'Build the caravan first':f.trip?'Caravan away':f.sent.includes(i)?'Filled today':shortage(f,r.cost)||(p.energy<1?'Need 1 energy':'');
  return page(r.name,para(r.need,'fx-quote')+metric('Send',F.list(r.cost))+metric('Receive',F.list(F.tradePay(f,i)))+
   cmd('trade',i,'Send caravan',blocked||'1 energy · '+duration((4-f.build.garage)*60).trim()+' round trip. Make room before it returns or excess cargo is lost.',!blocked,'fx-main')+
   (shortage(f,r.cost)?openPanel('depot','Gather cargo'): '')+openPanel('garage','See the garage'),f.partners[i]+' deliveries completed');
 }
 if(key==='radio'||key==='atlas')return page(key==='radio'?'Radio room':'The county',
  para('Tune in to mark a site. Scout it to find the second and pick up another trail. At −3 the faction attacks the motel.')+
  metric('Leads left today',f.build.radio-f.heard)+F.factions.map(g=>{
   const n=g.sites.filter((_,j)=>f.known.includes(2*g.id+j)).length;
   return openPanel('threat'+g.id,g.name+'  ·  '+sign(f.scores[g.id]),n+' / 2 sites located');
  }).join('')+build('build','radio')+openPanel('garage','Survivor settlements'),'Six threats  /  Twelve sites');
 if(key.startsWith('threat')){
  const g=F.factions[i],ids=[i*2,i*2+1],more=ids.some(j=>!f.known.includes(j));
  return page(g.name,para(g.hook,'fx-quote')+metric('Relations',sign(f.scores[i]))+
   ids.map(j=>f.known.includes(j)?onMap('site'+j,'Travel to '+g.sites[j%2],f.explored.includes(j)?'Mapped · Choose a mission':'Scout to open mission choices.'):para('Unmarked site · Listen for a lead.')).join('')+
   (more?cmd('rumor',i,'Tune in for a lead',f.heard<f.build.radio?'Use one radio lead.':'More at midnight.',f.heard<f.build.radio):'')+openPanel('atlas','All threats'),'County intelligence');
 }
 if(key.startsWith('mission')){
  const g=F.factions[i>>1],q=f.scores[g.id],mapped=f.explored.includes(i);
  const goods=proceeds(f,{[g.yieldKey]:i%2?5:4,supplies:i%2?2:3});
  const energyNote=free&&p.energy<1?'You need 1 energy.':free&&mapped&&p.energy<2?'Salvage needs 2 energy.':'';
  return page(g.sites[i%2],para(g.hook,'fx-quote')+
   (i===2?para('Scout the road outside the fence. The raid inside Yard 17 follows the North Road investigation.'):'')+metric('Relations',sign(q))+
   (energyNote?para(energyNote,'fx-tiny'):'')+
   (!mapped?cmd('scout',i,'Scout this site','1 energy · Reveal routes. '+proceeds(f,{wood:1,steel:1})+(f.evidence.includes(g.id)?'':' Find a broadcast clue.'),free&&p.energy>=1,'fx-main'):
   a?.who===g.id?openPanel('watch','The invasion has started'):
   cmd('ease',i,g.ease,(q>=3?'Relations at maximum':'+1 relations')+' · 1 energy and '+F.list({[g.offer]:1})+(f.stock[g.offer]?'':' · Out of stock'),free&&q<3&&f.stock[g.offer]>0&&p.energy>=1)+
   (q===-2?btn('see/risk'+i,g.raid+'  ·  Invasion risk','Review before spending 2 energy. '+goods,'fx-danger'):
   cmd('take',i,g.raid,'2 energy · Relations '+sign(q)+' → '+sign(q-1)+'. '+goods+(q===-1?' One more raid after this triggers an invasion.':''),free&&p.energy>=2)))+
   openPanel('threat'+g.id,'Other sites')+onMap('roads','Return to the county'),g.name+'  /  Road '+(i+1));
 }
 if(key.startsWith('risk')){
  const g=F.factions[i>>1];
  const blocked=f.scores[g.id]!==-2?'Relations changed. Review the site again.':a||s.colony.town.defense?
   'Finish the current attack first.':!free?'Finish your shift or leave your post.':p.energy<2?'You need 2 energy.':'';
  return page('Risk the whole base?',para(g.raid+' will put '+g.name+' at −3. In six hours they attack. If two waves break through, the club loses the motel, structures and stockpile. Everyone will need to rebuild.','fx-warning')+
   cmd('force',i,'Start the invasion',blocked||'Spend 2 energy. '+proceeds(f,{[g.yieldKey]:i%2?5:4,supplies:i%2?2:3}),!blocked,'fx-danger')+
   openPanel('mission'+i,'Back out safely'),g.name+'  /  Final warning');
 }
 if(key.startsWith('post')){
  const row=F.posts[i],lv=f.posts[i],assigned=a?.crew.find(r=>r.key===p.keyNo)?.post===i;
  const current=assigned&&a.crew.some(r=>r.key===p.keyNo&&r.rank===p.stats[row[1]]*4);
  return page(row[0],para(row[lv+1]+'  ·  '+row[1]+' rank '+p.stats[row[1]]*4+'. Each upgrade adds 2 while staffed.')+
   (a?sub('If you take this post')+forecast(F.pledge(p,i))+cmd('station',i,current?'On duty here':assigned?'Refresh my station':'Take this post',F.ready(s,p)?'0 energy. Your rank stays on duty even when you close the game.':'Finish your other assignment first.',!current&&F.ready(s,p),'fx-main')+
   (assigned?cmd('leave','','Leave this post','The crew will lose your strength.'):''):para('You can take a station when a faction reaches −3.'))+
   build('post',i)+openPanel('watch','Review defenses'),'Defense  /  Level '+lv);
 }
 if(key==='watch'){
  const d=F.defense(s),g=a&&F.factions[a.who],last=f.last;
  return page(a?g.name+' inbound':'Hold the perimeter',
   (f.evidence?.length===6?para('Switchboard silenced · +2 with at least one defender.','fx-quote'):'')+
   (a?para('Wave '+(a.wave+1)+' of 3 · '+clock(s,a.at)+' · '+F.posts[d.post][0]+'. '+a.breaches+' of 2 breaches.','fx-warning')+
    sub('If nobody moves')+forecast()+para('Hold two waves. Each lands 10 minutes apart. Posts stay staffed offline.','fx-tiny')+
    cmd('boost','',a.boost?'Braced for this wave':'Brace this wave  +4','2 timber and 1 steel. Expires at contact.',!a.boost&&F.roomFor(s,{wood:2,steel:1})):
    para('Take a station during the six-hour warning. You can close the app after your assignment saves. Hold two waves to win supplies and a trophy. Two breaches force relocation. Keep your ranks, gear and discoveries.'))+
    grid(F.posts.map(([name,stat],j)=>{
     const who=a?.crew.filter(r=>r.post===j).map(r=>r.name).join(', ');
     return openPanel('post'+j,name,(who||'Open')+' · Lv '+f.posts[j]+' · '+stat+' '+p.stats[stat]*4+(d?.post===j?' · +4 here':''));
    }).join(''))+fold('math','How defense works','Posts · Residents · Buildings',para('Each post uses its strongest defender plus 2 for each helper. The targeted post adds 4 when staffed. Each guard adds 1. A blockhouse adds 2. With a defender, each finished perimeter upgrade and the night bell add 1 apiece.'))+
    (last?sub('Last siege · '+F.factions[last.who].name)+last.lines.map(l=>metric(F.posts[l.post][0],l.power+' / '+l.target+(l.held?' held':' breach'),!l.held)).join(''):'')+
    openPanel('build','Improve the base'),'Night watch');
 }
 return page('The yard',openPanel('crew','See who’s here')+openPanel('build','See buildings'));
}
// Find a short walk to the nearest open tile. The map also has keyboard-accessible menus.
function course(s,zone,start,end){
 const W=60,H=40,cell=16,blocks=A.features(s,zone).filter(o=>!['npc','fog'].includes(o.tone)&&!['roads','base'].includes(o.id));
 const solid=(x,y)=>blocks.some(o=>{
  const w=o.id==='lodge'?134:o.id.startsWith('post')?27:o.id.startsWith('plot')?47:53;
  return Math.abs(x-o.x)<w&&y<o.y-3&&y>o.y-(o.id==='lodge'?74:51);
 });
 const grid=(x,y)=>cap(Math.floor(x/cell),1,W-2)+W*cap(Math.floor(y/cell),1,H-2);
 const xy=n=>({x:n%W*cell+8,y:Math.floor(n/W)*cell+8});
 const n=grid(start.x,start.y),q=[n],prev=new Map([[n,null]]);
 let best=n;
 for(let j=0;j<q.length;j++){
  const here=q[j],point=xy(here);
  if(distance(point,end)<distance(xy(best),end))best=here;
  if(best===grid(end.x,end.y))break;
  for(const d of [1,-1,W,-W,W+1,W-1,-W+1,-W-1]){
   const k=here+d,{x,y}=xy(k);
   if(x<16||x>944||y<24||y>628||prev.has(k)||solid(x,y))continue;
   q.push(k);prev.set(k,here);
  }
 }
 const route=[];for(let j=best;j!==n;j=prev.get(j))route.unshift(xy(j));
 return route;
}
let dispose;
function open(api){
 if(dispose)return;
 const modal=document.createElement('dialog');
 modal.className='sf-world';modal.setAttribute('aria-label','Vacancy · Six Fronts');
 modal.innerHTML='<div class="fx-shell"><header></header><div class="fx-stage"><canvas aria-label="Motel and county map. Tap to walk. Drag to look around or use the menus below."></canvas><div class="fx-top"></div><div class="fx-tracker"><button class="fx-beacon" type="button" hidden><i></i>Locate</button><div class="fx-hint" role="status"></div></div></div><nav></nav></div><div class="fx-scrim" hidden><section role="region" aria-label="Interaction"><div class="fx-head"></div><div class="fx-body"></div></section></div><div role="status" class="fx-toast" hidden></div>';
 document.body.append(modal);modal.showModal();
 const $=selector=>modal.querySelector(selector),canvas=$('canvas'),ctx=canvas.getContext('2d'),stage=$('.fx-stage'),sheet=$('.fx-scrim'),body=$('.fx-body'),toast=$('.fx-toast');
 const tracker=$('.fx-tracker'),beacon=$('.fx-beacon'),topBar=$('.fx-top'),hint=$('.fx-hint'),header=$('header'),navBar=$('nav');
 let top=0,bottom=0,hintMarkup='',dirty=true,pan=null,drag=null,marker=null;
 function instruments(){
  const head=header.offsetHeight,foot=navBar.offsetHeight;
  stage.style.setProperty('--fx-head',head+'px');
  stage.style.setProperty('--fx-foot',foot+'px');
  top=head+topBar.offsetHeight+18;
  bottom=stage.clientHeight-foot-tracker.offsetHeight-18;
  dirty=true;
 }
 const observer=typeof ResizeObserver==='function'?new ResizeObserver(instruments):null;
 for(const el of [header,navBar,topBar,tracker,stage])observer?.observe(el);
 const layer=document.createElement('canvas');layer.width=960;layer.height=640;
 const fringe=document.createElement('canvas');
 let painted='',light='day';
 let s=api.load(),id=api.member(),key=api.initial||'',lock=false,stopped=false,raf,toastTimer,shareTimer,prior='',spots=[],last=0,offsetX=0,offsetY=0,scale=1;
 let stride=209,walkTime=0;
 let view={zone:'base',id,x:413,y:340},route=[],goal='',focus=true,held=new Set(),lastTap=0;
  const calm=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
 const me=()=>s.survivors.find(p=>p.id===id);
 const post=()=>s.fronts?.attack?.crew.find(r=>r.key===me()?.keyNo);
 // History is local to this visit. Retain directories and reading position,
 // never a saved price, action or previous member's copy of the yard.
 const trail=[];
 const remember=()=>({
  page:sheet.dataset.page,title:$('.fx-head h2')?.textContent,scroll:body.scrollTop,
  sections:Array.from(body.querySelectorAll('.fx-fold[open]'),el=>el.dataset.section),
  summary:document.activeElement?.closest('.fx-fold>summary')?.parentElement.dataset.section,
  button:document.activeElement?.dataset.do
 });
 function visitPanel(name,from){
  if(!sheet.hidden&&key&&key!==name){
   const past=trail.findIndex(entry=>entry.page===name);
   if(past>=0){const [target]=trail.splice(past);see(name,false,target);return;}
   trail.push({...remember(),button:from});
   if(trail.length>8)trail.shift();
  }
  see(name);
 }
 function goBack(){
  const target=trail.pop();
  if(target)see(target.page,false,target);
  else see('');
 }
 function restore(){
  trail.length=0;
  const pos=me()?.frontStop;
  if(pos&&s.fronts?.season===pos.season)Object.assign(view,{zone:pos.zone,x:pos.x,y:pos.y});
  else Object.assign(view,{zone:'base',x:413,y:340});
  if(post()){const [x,y]=A.wall[post().post];Object.assign(view,{zone:'base',x:x+18,y:y+25});}
  view.id=id;route=[];goal='';prior='';view.dest=null;pan=drag=null;
 }
 restore();
 function notify(message){
  toast.textContent=message;toast.hidden=false;clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>{toast.hidden=true;},3400);
 }
 function quit(where){
  if(stopped)return;stopped=true;dispose=null;unsubscribe?.();cancelAnimationFrame(raf);
  observer?.disconnect();clearTimeout(toastTimer);clearTimeout(shareTimer);modal.close();modal.remove();api.done?.(where);
 }
 const unsubscribe=api.subscribe?.(next=>{
  if(stopped||!next||lock)return;
  const before=s;
  s=next;
  if(!me()){quit();return;}
  if(before.fronts?.attack&&before.fronts.attack.wave!==s.fronts?.attack?.wave){
   api.play?.(s.fronts.attack?'gate':s.colony.displaced?'trouble':'reward');
   if(!key)notify(s.fronts.log[0].head+' · '+s.fronts.log[0].text);
  }
  if(before.fronts?.season!==s.fronts?.season||before.survivors.find(v=>v.id===id)?.keyNo!==me().keyNo){
   key='';sheet.hidden=true;restore();
  }
  render(true);
 });
 dispose=()=>quit();
 function see(name,same=false,resume){
  key=name;
  if(!same)toast.hidden=true;
  if(name)drag=null;
  if(!s.fronts&&!s.colony.displaced)key='start';
  if(s.colony.displaced&&!['log','clues'].includes(key))key='lost';
  sheet.hidden=!key;$('.fx-shell').inert=!!key;held.clear();
  if(!key){trail.length=0;modal.querySelector('.fx-top button')?.focus({preventScroll:true});return;}
  route=[];view.dest=null;goal='';
  const page=panel(s,me(),key);
  const saved=resume||(same&&sheet.dataset.page===key?remember():null);
  sheet.dataset.page=key;
  const headingArt=key==='watch'&&s.fronts?.attack?stamp('site',s.fronts.attack.who):menuArt(s,'see/'+key);
  const back=trail.length?nav('back','exit','Back'):'';
  $('.fx-head').innerHTML=(back||headingArt)+'<div><small>'+esc(page.kicker)+'</small><h2>'+esc(page.title)+'</h2></div>'+
   (key==='start'||key==='lost'?nav('exit/','exit','Exit'):nav('close','close','Close'));
  if(back)$('.fx-head [data-do=back]').setAttribute('aria-label','Back to '+trail.at(-1).title);
  const blocked=!F.ready(s,me())||F.onWatch(s,me());
  const shift=blocked&&/^(mission|risk|hire)/.test(key)?para('Finish your shift or leave your post before setting out.','fx-warning'):'';
  body.innerHTML=shift+page.body;
  for(const button of body.querySelectorAll('button[data-do]')){
   const art=menuArt(s,button.dataset.do);
   if(art){
    button.classList.add('fx-illustrated');
    button.insertAdjacentHTML('afterbegin',art);
   }
  }
  let focus;
  if(saved){
   for(const panel of body.querySelectorAll('.fx-fold')){
    panel.open=saved.sections.includes(panel.dataset.section);
    if(saved.summary===panel.dataset.section)focus=panel.querySelector('summary');
   }
   if(saved.button)focus=[...sheet.querySelectorAll('button[data-do]')].find(el=>
     el.dataset.do===saved.button&&!el.disabled&&!el.closest('details:not([open])'));
  }
  body.scrollTop=saved?.scroll||0;
  (focus||$('.fx-head button')).focus({preventScroll:true});
 }
 function render(same=false){
  const f=s.fronts,p=me(),a=f?.attack,zone=view.zone;
  light=A.daylight(s);
  modal.classList.toggle('fx-unclaimed',!f);
  modal.dataset.light=light;
  $('.fx-shell').inert=!!key;
  const [day,time]=clock(s,s.minute).split(' · ');
  const region=zone==='base'?'Motel yard':zone==='roads'?'The county':F.factions[(+zone.slice(4))>>1].sites[+zone.slice(4)%2];
  $('header').innerHTML='<div class="fx-brand"><b>VACANCY</b><small>SIX FRONTS</small></div>'+
   '<button data-do="see/crew" class="fx-face">'+stamp('person',p.keyNo)+'<strong>'+esc(p.name)+'</strong><span>'+energy(p)+'</span><i aria-hidden="true" style="--left:'+100*p.energy/p.maxEnergy+'%"></i></button>'+
   '<button class="fx-time" data-do="see/info">'+icon('time')+'<span><small>'+esc(day)+'</small>'+esc(time)+'</span></button>'+
   '<button data-do="see/depot" class="fx-stock">'+(f?[...F.keys,'supplies'].map(k=>'<span>'+icon(k)+'<b>'+(k==='supplies'?s.colony.supplies:f.stock[k])+'</b><small>'+F.labels[k]+'</small></span>').join(''):'')+'</button>';
  $('.fx-top').innerHTML='<div>'+nav('exit/','exit','Motel')+
   '<span>'+esc(region)+(zone==='base'&&f?' · Lv '+F.level(f):'')+'</span></div><div>'+
   (zone==='base'?nav('see/depot','supplies','Stores'):nav(zone==='roads'?'see/atlas':'go/roads','roads',zone==='roads'?'Sites':'Back'))+
   nav('zoom','zoom',focus?'Fit':'Follow')+'</div>';
  $('nav').innerHTML=tabs.map(([k,label])=>nav(k==='base'?'go/base':k==='roads'?(zone==='roads'?'see/atlas':'go/roads'):'see/'+k,k,label,((k===zone||k==='roads'&&zone.startsWith('site'))?'is-here ':'')+(k==='watch'&&a?'fx-alarm':''))).join('');
  const current=fieldGoal(s,p,zone);
  view.target=current?.target;
  marker=view.target?A.features(s,zone).find(x=>x.id===view.target):null;
  beacon.hidden=!marker;
  if(marker)beacon.setAttribute('aria-label','Locate '+marker.title+' on the map');
  if(current){
   const n=current.clues;
   const count=current.danger?(a?'On watch':'Tonight'):n+'/6 clues';
   const ticks='<span class="fx-trail" aria-hidden="true">'+Array.from({length:6},(_,i)=>'<i'+(n>i?' class="found"':'')+'></i>').join('')+'</span>';
   const badge='<span class="fx-progress">'+(current.danger?icon('watch'):ticks)+'<b>'+count+'</b></span>';
   const ticket='<button type="button" data-do="'+esc(current.to)+'" class="'+(current.danger?'fx-danger':'')+'">'+badge+'<span class="fx-next">'+esc(current.title)+'<small>'+esc(current.hint)+'</small></span><span aria-hidden="true">›</span></button>';
   if(hintMarkup!==ticket){hint.innerHTML=ticket;hintMarkup=ticket;}
  }else hintMarkup=hint.innerHTML='';
  instruments();
  if(key||!f||s.colony.displaced)see(key,same);
  prior='';
 }
 function go(zone){
  clearTimeout(shareTimer);view.zone=zone;view.x=zone==='base'?464:478;view.y=zone==='base'?497:zone==='roads'?373:485;
  goal='';view.dest=null;route=[];pan=drag=null;see('');render();share();
 }
 async function commit(action,after){
  if(lock)return;lock=true;modal.setAttribute('aria-busy','true');
  try{
   s=await api.act(action);
   if(stopped)return;
   if(!me()){quit();return;}
   id=api.member();view.id=id;after?.();render(true);
  }catch(err){
   if(stopped)return;
   api.play?.('error');
   s=api.load();
   if(!me()){quit();return;}
   render(true);notify(err.message||'Check the connection and try again.');
  }finally{lock=false;modal.removeAttribute('aria-busy');}
 }
 function share(){
  clearTimeout(shareTimer);
  if(!['base','roads'].includes(view.zone)||!s.fronts||s.colony.displaced||me()?.condition!=='Ready'||post())return;
  const pos=view.zone+'-'+cap(Math.round(view.x),16,944)+'-'+cap(Math.round(view.y),24,628);
  shareTimer=setTimeout(()=>{
   if(!lock&&!stopped&&!view.dest&&me()&&!post()&&!s.colony.displaced){
    const a=F.quote(s,me(),'move',pos);
    const prev=me().frontStop;
    if(prev?.season===s.fronts?.season&&pos===prev.zone+'-'+prev.x+'-'+prev.y)return;
    api.act(a).catch(()=>{if(!stopped)notify('Couldn’t share your last stop. Walk again to retry.');});
   }
  },1100);
 }
 function visit(item){
  if(!item)return;
  if(['base','roads'].includes(item.id))go(item.id);
  else see(item.id);
 }
 function walk(dest,name=''){
  if(!s.fronts||key)return;
  pan=null;dirty=true;
  if(post()&&view.zone==='base'){
   if(name)visit({id:name});else see('post'+post().post);return;
  }
  route=course(s,view.zone,view,dest);goal=name;
  // Keep a selected stop within a second, even when WebKit skips frames.
  const length=route.reduce((sum,v,i)=>sum+distance(i?route[i-1]:view,v),0);
  stride=name?Math.max(300,length):209;
  walkTime=performance.now();
  view.dest=route.at(-1)||{x:view.x,y:view.y};
 }
 // Dragging scouts the landscape locally. Only a deliberate tap walks the
 // survivor and shares a new stop. Base, roads and sites use the same camera.
 canvas.addEventListener('pointerdown',e=>{
  if(key||!scale||lock||!s.fronts||e.button!==0||!e.isPrimary)return;
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,left:offsetX,top:offsetY};
  canvas.setPointerCapture?.(e.pointerId);
 });
 canvas.addEventListener('pointermove',e=>{
  if(!drag||drag.id!==e.pointerId)return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(!drag.moved&&Math.hypot(dx,dy)<7)return;
  drag.moved=true;
  if(!focus)return;
  pan={x:cap((stage.clientWidth/2-drag.left-dx)/scale,0,960),
       y:cap(((top+bottom)/2-drag.top-dy)/scale,0,640)};
  dirty=true;
 });
 const cancelDrag=e=>{if(drag?.id===e.pointerId)drag=null;};
 canvas.addEventListener('pointercancel',cancelDrag);
 canvas.addEventListener('lostpointercapture',cancelDrag);
 function aimCompass(width){
  if(!marker)return;
  const dx=offsetX+marker.x*scale-width/2,dy=offsetY+marker.y*scale-(top+bottom)/2;
  const bearing=Math.round(Math.atan2(dy,dx)*180/Math.PI+90)+'deg';
  if(beacon.style.getPropertyValue('--bearing')!==bearing)beacon.style.setProperty('--bearing',bearing);
 }
 // The compass only centers the camera. Even the gate uses a separate,
 // deliberate tap to travel to another part of the world.
 beacon.addEventListener('click',()=>{
  if(!marker||lock||key)return;
  if(!focus){focus=true;render();}
  pan={x:marker.x,y:marker.y};
  dirty=true;
  api.play?.('map');
 });
 canvas.addEventListener('pointerup',e=>{
  if(!drag||e.pointerId!==drag.id)return;
  const start=drag;
  drag=null;
  if(start.moved||Math.hypot(e.clientX-start.x,e.clientY-start.y)>=7||key||lock||!s.fronts)return;
  const b=canvas.getBoundingClientRect();
  const x=(e.clientX-b.left-offsetX)/scale,y=(e.clientY-b.top-offsetY)/scale;
  if(x<0||y<0||x>960||y>640)return;
  const obj=spots.find(o=>o.box&&Math.abs(o.box.x-x)<=o.box.w/2+5&&Math.abs(o.box.y-y)<=o.box.h/2+6)||
   spots.filter(o=>Math.abs(o.x-x)<(o.tone==='npc'?23:o.id==='lodge'?133:50)&&y<o.y+20&&y>o.y-(o.tone==='npc'?47:78)).sort((l,r)=>distance(l,{x,y})-distance(r,{x,y}))[0];
  walk(obj?{x:obj.x,y:obj.y+(obj.tone==='npc'?20:27)}:{x,y},obj?.id);
 });
 modal.addEventListener('cancel',e=>{
  e.preventDefault();if(lock)return;
  if(key==='start'||key==='lost'){quit();}
  else if(key)goBack();else quit();
 });
 modal.addEventListener('keydown',e=>{
  e.stopPropagation();const k=e.key.toLowerCase();
  if(key||lock||e.altKey||e.ctrlKey||e.metaKey)return;
  if(k==='e'){e.preventDefault();const nearest=spots.filter(o=>distance(o,view)<88).sort((a,b)=>distance(a,view)-distance(b,view))[0];if(nearest)visit(nearest);else notify('Walk closer to a sign or a resident.');}
  if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'].includes(k)){
   e.preventDefault();held.add(k);
  }
 });
 modal.addEventListener('keyup',e=>held.delete(e.key.toLowerCase()));
 modal.addEventListener('focusout',()=>held.clear());
 modal.addEventListener('click',async e=>{
  if(lock)return;
  if(e.target===sheet){see('');return;}
  const element=e.target.closest('button[data-do]');
  if(!element||element.disabled)return;
  const [type,opt,arg]=element.dataset.do.split('/');
  if(type==='go'||type==='zoom'||type==='see')api.play?.(type==='go'?'map':'select');
  if(type==='close'){api.play?.('close');see('');}
  if(type==='film')api.watch?.();
  if(type==='back')goBack();
  if(type==='see')visitPanel(opt,element.dataset.do);
  if(type==='exit')quit(opt);
  if(type==='go')go(opt);
  if(type==='zoom'){focus=!focus;pan=drag=null;render();topBar.querySelector('[data-do=zoom]').focus({preventScroll:true});}
  if(type==='upgrade'){
   clearTimeout(shareTimer);
   const energyRank=opt==='Energy';
   const n=4*(energyRank?me().maxEnergy:me().stats[opt]);
   await commit({type:'upgrade',playerId:id,stat:opt},()=>{api.play?.('reward');notify((energyRank?'Energy segments':opt)+'  +1   ·   '+n+' → '+(n+1)+(energyRank?'':' / 16'));});
  }
  if(type==='do'){
   clearTimeout(shareTimer);
   const level=me().level,progress=s.fronts?.progress,clues=s.fronts?.evidence.length;
   await commit(F.quote(s,me(),opt,arg),()=>{
    if(['hire','trade','job','scout'].includes(opt))trail.length=0;
    if(['start','force','leave','station'].includes(opt)){
     restore();if(opt==='force'||opt==='station')view.zone='base';
    }
    if(['start','force','station','leave','boost'].includes(opt)){key='';sheet.hidden=true;}
    if(opt==='hire')key='npc'+(s.fronts.npcs.length-1);
    if(['lot','post','build'].includes(opt)){key='';sheet.hidden=true;go('base');}
    if(opt==='job')key='crew';
    if(opt==='trade')key='garage';
    if(opt==='scout')key='log';
    const row=s.fronts.log[0];
    const cue={start:'checkin',trade:'depart',station:'gate',force:'horn',job:'tap',rumor:'radio',hire:'knock',build:'repair',lot:'boards',post:'repair',leave:'leave',give:'crate',meal:'spoon',boost:'repair'};
    api.play?.(me().level>level?'level':cue[opt]||'reward');
    if(opt==='start')return;
    const summary={leave:'Post released',station:'Post saved · You’ll defend offline',force:'Invasion incoming · Choose a post',job:'Duty assigned',boost:'Wave braced · +4 defense'};
    // A level-up can write its own entry after the work receipt. Use
    // the club's settled text so full stores and partial loads are accurate.
    const advanced=me().level>level;
    const result=advanced?s.fronts.log[1]:row;
    const extra=[advanced?'Level '+me().level+' · Energy refilled':'',
     opt==='scout'&&s.fronts.evidence.length>clues?'Clue '+s.fronts.evidence.length+'/6 · '+F.evidence[+arg>>1][0]:'',
     s.fronts.progress>progress?'+'+(s.fronts.progress-progress)+' base XP':''].filter(Boolean).join(' · ');
    const caption=summary[opt]||(['work','give','take','trade','scout','meal'].includes(opt)?result?.text:result?.head);
    notify([caption||'Saved in the settlement journal',extra].filter(Boolean).join(' · '));   });
  }
 });
 function frame(now){
  if(stopped)return;
  raf=requestAnimationFrame(frame);
  if(!ctx||!s.fronts||document.hidden||window.VacancyCinema?.active()||now-last<(key?180:32))return;
  // A stationary reduced-motion scene only needs a new frame on a state,
  // viewport, command or keyboard change.
  if(calm&&!dirty&&prior===view.zone&&!held.size&&!view.dest&&
    canvas.width===Math.round(stage.clientWidth*Math.min(2,window.devicePixelRatio||1))&&
    canvas.height===Math.round(stage.clientHeight*Math.min(2,window.devicePixelRatio||1)))return;
  dirty=false;
  const dt=Math.min(.1,(now-last)/1000);last=now;
  if(!key){
   if(held.size&&now-lastTap>55&&!post()){
    lastTap=now;
    const axis=(a,b)=>Number(held.has(a)||held.has(b));
    const dx=axis('d','arrowright')-axis('a','arrowleft'),dy=axis('s','arrowdown')-axis('w','arrowup');
    if(dx||dy)walk({x:view.x+dx*24,y:view.y+dy*24});
   }
   const elapsed=goal?Math.max(0,now-walkTime)/1000:dt;
   walkTime=Math.max(walkTime,now);
   let budget=calm?Infinity:elapsed*stride;
   while(route.length&&budget>0){
    const a=route[0],d=distance(view,a);
    if(d<=budget){budget-=d;Object.assign(view,route.shift());}
    else{view.x+=(a.x-view.x)*budget/d;view.y+=(a.y-view.y)*budget/d;budget=0;}
   }
   if(view.dest&&!route.length){
    view.dest=null;const which=goal;goal='';share();
    if(which)visit({id:which});
   }
  }
  const width=stage.clientWidth,height=stage.clientHeight,ratio=Math.min(2,window.devicePixelRatio||1);
  if(!width||!height)return;
  if(canvas.width!==Math.round(width*ratio)||canvas.height!==Math.round(height*ratio)){
   canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);
  }
  const camera=yardCamera(width,height,top,bottom,focus,pan||view);
  scale=camera.scale;
  offsetX=camera.x;offsetY=camera.y;
  ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,width,height);
  ctx.imageSmoothingEnabled=false;
  if(!focus||offsetY>0||offsetY+640*scale<height){
   const boundary=[view.zone,width,height,light,scale].join('/');
   if(painted!==boundary){
    const density=Math.min(1.5,ratio,1900/Math.max(width,height));
    fringe.width=Math.round(width*density);fringe.height=Math.round(height*density);
    A.horizon(fringe.getContext('2d'),fringe.width,fringe.height,scale*density,light,view.zone);
    painted=boundary;
   }
   ctx.drawImage(fringe,0,0,width,height);
  }
  ctx.translate(offsetX,offsetY);ctx.scale(scale,scale);
  ctx.save();ctx.beginPath();ctx.rect(0,0,960,640);ctx.clip();
  view.light=light;view.label=cap(Math.round(12.5/scale),12,29);view.t=calm?0:now;
  if(prior!==view.zone){
   A.draw(layer.getContext('2d'),s,{zone:view.zone,terrain:true});prior=view.zone;
  }
  view.layer=layer;spots=A.draw(ctx,s,view);ctx.restore();
  aimCompass(width);
 }
 render();raf=requestAnimationFrame(frame);
}
globalThis.VacancyFrontUI={open,active:()=>!!dispose,close:()=>dispose?.(),panel,course,fieldGoal,yardCamera};
})();
