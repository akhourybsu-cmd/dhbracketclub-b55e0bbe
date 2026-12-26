// Embed the saved gate choreography only for outcomes that actually occurred.
(() => {
  let frame=0, current='', seconds=0, playing=false, token=0;
  const sources={gate:'gate.jpg',water:'water.png',assisted:'assisted.png'};
  const assets={};
  const images={};
  function image(key){
    if(!images[key]){
      const item=new Image();
      images[key]=new Promise((resolve,reject)=>{
        item.onload=()=>{assets[key]=item;resolve();};
        item.onerror=()=>{delete images[key];reject(new Error('Artwork unavailable'));};
        item.src='assets/'+sources[key];
      });
    }
    return images[key];
  }
  function markup(r){
    if(!['water','assisted'].includes(r.returnScene))return '';
    const label=r.returnScene==='water'?'A pair carries water through the motel gate.':'One survivor supports another on the walk home.';
    return '<figure class="gate"><canvas width="960" height="540" role="img" aria-label="'+label+'" data-scene="'+r.returnScene+'" data-report="'+r.id+'"></canvas><button type="button" class="btn secondary">Play return</button></figure>';
  }
  const preference=matchMedia('(prefers-reduced-motion: reduce)');
  let stop=()=>{};
  function attach(root){
    cancelAnimationFrame(frame);
    const canvas=root.querySelector('.gate canvas'),visit=++token;
    if(!canvas){current='';playing=false;stop=()=>{};return;}
    const kind=canvas.dataset.scene,btn=canvas.nextElementSibling;
    if(current!==canvas.dataset.report){
      current=canvas.dataset.report;playing=!preference.matches;seconds=playing?0:8;
    }
    Promise.all([image('gate'),image(kind)]).then(()=>{
      if(visit!==token)return;
      const ctx=canvas.getContext('2d');
      let start;
      function draw(){
        window.ScoutRenderer.draw(ctx,seconds,kind,assets);
        btn.textContent=playing?'Pause return':seconds>=8?'Replay return':'Play return';
      }
      function tick(t){
        if(!playing||visit!==token||!canvas.isConnected)return;
        if(start===undefined)start=t-seconds*1000;
        seconds=Math.min(8,(t-start)/1000);
        if(seconds>=8)playing=false;
        draw();
        if(playing)frame=requestAnimationFrame(tick);
      }
      stop=()=>{playing=false;cancelAnimationFrame(frame);draw();};
      btn.onclick=()=>{
        if(playing){stop();return;}
        if(seconds>=8)seconds=0;
        start=undefined;playing=true;frame=requestAnimationFrame(tick);
      };
      draw();
      if(playing)frame=requestAnimationFrame(tick);
    }).catch(()=>canvas.parentElement?.remove());
  }
  preference.addEventListener?.('change',e=>{if(e.matches){seconds=8;stop();}});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
  // Keep this view computed from the signed-in member's copy of the register.
  // Display names aren't unique, and a replacement inherits a different key.
  const mine=(p,r)=>!!p?.keyNo&&(r.crewKeys?.includes(p.keyNo)||r.rescuedKey===p.keyNo);
  const number=id=>Number(id.slice(1));
  function pending(s,p){
    if(!p)return [];
    const read=p.reportRead;
    if(!read)return s.reports;
    const seen=new Set(read.seen);
    const waiting=s.reports.filter(r=>number(r.id)>read.through&&!seen.has(r.id));
    if(read.saved)waiting.push(read.saved);
    return waiting;
  }
  function priority(r,p){
    if(r.outcome==='Survivor lost')return 10;
    if(r.missionId==='rescue'||r.missionId==='resettle')return 9;
    if(window.VacancyBriefing.crossing(r)==='Failure')return 8;
    if(r.missionId==='defense'||r.outcome==='Voting closed')return 7;
    if(mine(p,r))return 6;
    if(['Decision','Voting open','Town upgrade','New survivor','Shortfall','Repaired'].includes(r.outcome))return 5;
    if(r.raidResult||r.missionId==='stays'||r.outcome==='Failure')return 4;
    return 1;
  }
  function rank(rows,p){
    return [...rows].sort((a,b)=>priority(b,p)-priority(a,p));
  }
  // An invitation and its result have different report IDs. Retain both for
  // the day log, but never present a closed invitation as a fresh request.
  function closedNotice(s,r){
    if(r.missionId==='north'&&r.outcome==='Voting open'&&s.north?.ending)return 'Closed · Vote notice';
    if(r.eventId&&['Incoming raid','Crew forming'].includes(r.outcome)&&
      !window.VacancyRaids.events(s).some(event=>event.id===r.eventId))
      return r.missionId==='defense'?'Closed · Gate watch':'Closed · Raid notice';
    return '';
  }
  // Duty slips are on a separate private register. Date the latest one
  // explicitly, without counting it as an unread shared report.
  function staff(s,p,{esc,clock,icon}){
    const note=p?.staff?.reports?.[0];
    if(!note||!window.VacancySpareUI.enabled(s,p))return '';
    return '<button type="button" class="return-entry return-staff" data-action="staff-slips">'+
      '<span><small>Latest staff slip · '+esc(clock(note.minute))+'</small><strong>'+esc(note.title)+
      '</strong><span>Read the slips under your key</span></span>'+icon('chevron')+'</button>';
  }
  function panel(s,p,through,next,{trigger,esc,clock,day,icon,headline}){
    const unread=pending(s,p);
    const rows=unread.filter(r=>number(r.id)<=number(through));
    const fresh=unread.length-rows.length;
    const ranked=rank(rows.filter(r=>!closedNotice(s,r)),p);
    const focus=ranked.filter(r=>priority(r,p)>1).slice(0,3);
    if(!focus.length&&ranked.length)focus.push(ranked[0]);
    const saved=p.reportRead?.saved;
    // Reserve a headline for the last private copy, even when a larger
    // number of recent events would normally fill every slot.
    const own=ranked.find(r=>r.id===saved?.id)||ranked.find(r=>mine(p,r));
    if(own&&!focus.includes(own))focus[Math.min(focus.length,2)]=own;
    const details=r=>{
      const crossing=window.VacancyBriefing.crossing(r)==='Failure';
      if(r.missionId==='rescue'||r.missionId==='resettle'||crossing)return r.story;
      if(r.missionId==='upkeep')return r.tokens?.filter(t=>/^(Upkeep |Garden |Short by |Shelter |Needed · )/.test(t)).join(' · ')||r.story;
      const people=r.crew?.slice(0,3).map((by,i)=>window.VacancyWorld.signedBy({by,keyNo:r.crewKeys?.[i]},p)).join(', ');
      const effect=r.tokens?.find(t=>/shared suppl|Shelter|Notoriety|Short by|Depot broken|Garden \d|Archive|Vote/.test(t));
      return [people,effect].filter(Boolean).join(' · ')||r.story;
    };
    const entry=(r,lead)=>'<button type="button" class="return-entry'+(lead?' return-lead':'')+'" data-action="report" data-id="'+esc(r.id)+'" data-job="'+esc(r.missionId)+'">'+
      '<span><small>'+esc(clock(r.minute))+(saved?.id===r.id?' · Under your key':mine(p,r)?' · Your crew':'')+'</small>'+
      '<strong>'+esc(r.title)+' · '+esc(closedNotice(s,r)||headline(r))+'</strong>'+
      (lead?'<span>'+esc(details(r))+'</span>':'')+
      (saved?.id===r.id?'<span class="return-last-copy">Last copy. Marking it read removes this slip.</span>':'')+
      '</span>'+icon('chevron')+'</button>';
    const byDay=new Map();
    for(const r of rows)if(!focus.includes(r)){
      const d=day(r.minute);
      if(!byDay.has(d))byDay.set(d,[]);
      byDay.get(d).push(r);
    }
    const log=Array.from(byDay,([d,group])=>
      '<details class="guide-chapter return-day" data-project="return-'+d+'"><summary>Day '+d+' · '+
      group.length+(focus.length?' other':'')+(group.length===1?' report':' reports')+icon('chevron')+'</summary>'+
      group.map(r=>entry(r,false)).join('')+'</details>').join('');
    const action=next?'<button type="button" data-action="'+esc(next.next.action)+'" data-id="'+esc(next.next.id)+'" class="return-next">'+
      '<span><small>Right now</small><strong>'+esc(next.title)+'</strong>'+esc(next.why)+
      '<b>'+esc(next.next.label)+'</b></span>'+icon('chevron')+'</button>':'';
    const refresh=fresh?'<div class="return-refresh">'+trigger('dispatches','Refresh · '+fresh+' new',{id:unread[0].id,icon:'journal'})+'</div>':'';
    const highlights=focus.map(r=>entry(r,true));
    const first=highlights.shift()||(rows.length?'<p>These notices have closed. You can still read them below.</p>':
      !fresh?'<p>You’re caught up.</p>':'');
    return {title:'While you were away',kicker:p.name+' · Day '+day(s.minute),body:
      '<div class="return-sheet">'+refresh+first+action+highlights.join('')+staff(s,p,{esc,clock,icon})+
      (p.reportRead?.truncated?'<p>The Journal keeps the latest 120 reports. Some older pages are gone.</p>':'')+log+'</div>',
      foot:rows.length&&p.reportRead?trigger('read-reports','Mark '+rows.length+(rows.length===1?' report':' reports')+' read',{id:rows[0].id,icon:'check'}):
        trigger('story','The story so far',{id:'now',icon:'book'})};
  }
  // A mission name can already have another crew by the time a tab wakes.
  function result(before,after,drawer,p){
    const run=before.runs[drawer.id];
    const live=after.runs[drawer.id];
    const id=r=>r.dispatchId||'legacy-'+r.departsAt;
    if(!run||live&&id(run)===id(live))return;
    const match=r=>r.missionId===drawer.id&&r.dispatchId===id(run);
    const saved=p?.reportRead?.saved;
    return after.reports.find(match)||(saved&&match(saved)?saved:undefined);
  }
  function grouped(s,reports,entry,waiting,icon,story=false){
    const days=new Map();
    for(const r of reports){
      const d=window.ColonyEngine.day(r.minute,s);
      if(!days.has(d))days.set(d,[]);
      days.get(d).push(r);
    }
    return Array.from(days,([d,list],i)=>{
      const fresh=list.filter(r=>waiting.has(r.id)).length;
      const scope=story?'timeline':'journal';
      return '<details class="journal-day'+(story?' story-page':'')+'" data-project="'+scope+'-'+d+'"'+(i?'':' open')+'>'+
        '<summary><span>Day '+d+' · '+list.length+(list.length===1?' report':' reports')+
        (fresh?' · '+fresh+' new':'')+'</span>'+icon('chevron')+'</summary>'+
        '<section class="'+(story?'story-events':'panel journal-list')+'">'+list.map(entry).join('')+'</section></details>';
    }).join('');
  }
  window.MotelReturns={markup,attach,pending,rank,panel,result,priority,mine,grouped,staff,closedNotice};
})();
