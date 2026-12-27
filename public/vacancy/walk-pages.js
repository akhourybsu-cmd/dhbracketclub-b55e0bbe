// A leaf holds only presentation state. Rebuild the rows from the club on
// every sync, and reuse the existing mission, report and survivor controls.
(() => {
  'use strict';
  const size=3;
  function leaf(p,t,{title,kicker,rows,foot}){
    const count=Math.max(1,Math.ceil(rows.length/size));
    const page=Math.max(0,Math.min(count-1,Number.isSafeInteger(p.page)?p.page:0));
    p.page=page;
    const body=t.rack(rows.slice(page*size,(page+1)*size).map(draw=>draw()));
    if(count===1)return {title,kicker,body,foot};
    const step=next=>{
      const key=next?'ArrowRight':'ArrowLeft';
      const label=(next?'Next':'Previous')+' page';
      return '<button type="button" data-action="walk-page" data-id="'+(next?'+1':'-1')+
        '" data-pages="'+count+'" aria-keyshortcuts="'+key+'" aria-label="'+label+'" title="'+label+
        '" class="walk-page-step"'+((next?page===count-1:page===0)?' disabled':'')+'>'+t.icon('chevron')+'</button>';
    };
    return {title,kicker:kicker+' · '+(page+1)+' / '+count,
      body:'<div class="walk-leaf" data-page="'+page+'" role="group" aria-label="Page '+(page+1)+' of '+count+'">'+body+'</div>',
      foot:'<div class="walk-pager">'+step(false)+foot+step(true)+'</div>'};
  }
  function panel(s,me,p,t){
    const {fieldArt,time,clock,duration,phaseText,missionIcons,shiftTime,currentId,duty,
      chargeText,unread,priority,stub,card,go,details}=t;
    const {kind,id}=p;
    if(kind==='place'||(kind==='walk-nav'&&id==='board')){
      const board=kind==='walk-nav';
      const rank=({m,status})=>{
        const run=s.runs[m.id];
        if(run?.crew.some(v=>v.playerId===currentId)||run?.assistants.includes(currentId))return 0;
        if(m.id==='rescue'&&s.survivors.some(v=>v.condition==='Stranded'))return 1;
        if(priority?.action==='mission'&&priority.id===m.id)return 2;
        if(run)return run.phase==='recruiting'?3:5;
        return status.phase==='open'?4:6;
      };
      const jobs=t.missions.filter(m=>(board||t.pin(m)===id)&&(!m.line||s.runs[m.id]))
        .map(m=>({m,status:window.ColonyEngine.status(s,m.id)}));
      const rows=jobs.sort((a,b)=>rank(a)-rank(b)).map(({m,status:st})=>()=>{
        const timing=st.phase==='locked'?'':st.departsAt!=null?
          (st.phase==='active'?' · Back '+time(st.endsAt):' · Leaves '+time(st.departsAt)):
          ' · '+duration(shiftTime(m))+' · '+m.energy+' energy';
        // Open is the state of the shift. The survivor may still be on duty.
        const status=st.phase==='open'?'Open':phaseText(st);
        return stub('mission',m.id,fieldArt(missionIcons[m.id]||'board'),m.name,status+timing);
      });
      if(!rows.length)rows.push(()=>card(fieldArt('board'),'No local jobs','New work is posted at the office.'));
      return leaf(p,t,{kicker:board?'Office · Pinned today':window.VacancyWalkRooms.titles[id]+' · Jobs',
        title:board?'The noticeboard':'Work nearby',rows,foot:board?go('board','All assignments','board'):details('All jobs & services')});
    }
    if(kind==='walk-nav'&&id==='journal'){
      // An unread personal handover may outlive the 120 recent motel reports.
      const saved=me?.reportRead?.saved;
      const waiting=new Set(unread.map(r=>r.id));
      // Keep the newest report in place, but surface that handover beside it
      // rather than asking someone just back from a break to turn 40 pages.
      const slips=new Map();
      const latest=unread[0]||s.reports[0];
      if(latest)slips.set(latest.id,latest);
      if(saved)slips.set(saved.id,saved);
      for(const r of [...unread,...s.reports])slips.set(r.id,r);
      const rows=[()=>stub('story','now',fieldArt('journal'),'The story so far',t.directions().now.title)];
      for(const r of slips.values())rows.push(()=>stub('report',r.id,fieldArt(missionIcons[r.missionId]||'journal'),r.title,
        (waiting.has(r.id)?'New · ':'')+clock(r.minute)+' · '+r.outcome));
      if(!slips.size)rows.push(()=>card(fieldArt('board'),'First page','Crews leave their reports here when they get back.'));
      return leaf(p,t,{kicker:waiting.size?waiting.size+' unread':'Motel office',title:'The daybook',rows,
        foot:go('journal','Open journal','journal')});
    }
    if(kind==='walk-nav'&&id==='survivors'){
      const crew=s.survivors.map(person=>({person,job:duty.entry(person)}));
      const rank=({person,job})=>person.condition==='Stranded'?0:person.id===currentId?1:job.job?2:3;
      const rows=crew.sort((a,b)=>rank(a)-rank(b)).map(({person,job})=>()=>{
        const sameName=crew.some(c=>c.person!==person&&c.person.name===person.name);
        const label=person.name+(person.id===currentId?' · You':sameName?' · Key '+person.keyNo:'');
        const print=window.VacancyWalkContact.portrait(person,t.occupation);
        return stub('character',person.id,print,label,job.status+' · '+(job.timing||job.place));
      });
      if(me?.condition==='Ready'&&rows.length<3){
        rows.push(()=>stub('my-character','pack',fieldArt('bag'),'Your pack',chargeText(me)+' energy · '+me.salvage+' scrap'));
        if(rows.length<3)rows.push(()=>stub('my-character','training',fieldArt('plus'),'Training',
          me.points?me.points+' unspent '+(me.points===1?'point':'points'):'Level '+me.level+' · '+me.xp+'/6 XP'));
      }
      if(!rows.length)rows.push(()=>card(fieldArt('users'),'No one checked in','The register is open.'));
      return leaf(p,t,{kicker:'Clinic · '+crew.length+' on file',title:'Rounds',rows,foot:go('survivors','Full roster','users')});
    }
    return null;
  }

  // Never direct a gesture to a work order, a report or the central exit.
  // The same page button owns all three inputs, so turning is always local.
  const root=document.getElementById('app');
  function turn(sheet,next){
    if(!sheet?.isConnected||sheet.closest('[inert],[aria-busy="true"]'))return;
    sheet.querySelector('.walk-page-step[data-id="'+(next?'+1':'-1')+'"]:enabled')?.click();
  }
  root.addEventListener('keydown',e=>{
    if(e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||e.isComposing)return;
    if(!['ArrowLeft','ArrowRight'].includes(e.key)||!e.target.closest('.walk-leaf,.walk-pager,#drawer-title'))return;
    const sheet=e.target.closest('.walk-sheet');
    if(!sheet?.querySelector('.walk-leaf'))return;
    e.preventDefault();
    if(!e.repeat)turn(sheet,e.key==='ArrowRight');
  });
  // Only animate deliberate turns. The app rebuilds this same panel on sync.
  root.addEventListener('click',e=>{
    const step=e.target.closest('.walk-page-step:enabled');
    if(!step||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    const before=step.closest('.walk-sheet').querySelector('.walk-leaf');
    requestAnimationFrame(()=>{
      const after=root.querySelector('.walk-leaf');
      if(!after||before.dataset.page===after.dataset.page)return;
      const direction=Number(step.dataset.id);
      after.animate?.([{opacity:.75,transform:'perspective(600px) translateX('+(14*direction)+'px) rotateY('+(10*direction)+'deg)'},
        {opacity:1,transform:'none'}],{duration:170,easing:'ease-out'});
    });
  },true);
  let swipe;
  root.addEventListener('touchstart',e=>{
    swipe=null;
    const hit=e.touches[0];
    if(e.touches.length!==1||hit.clientX<22||hit.clientX>window.innerWidth-22)return;
    const page=e.target.closest('.walk-leaf');
    if(page)swipe={page,x:hit.clientX,y:hit.clientY,id:hit.identifier};
  },{passive:true});
  root.addEventListener('touchcancel',()=>{swipe=null;},{passive:true});
  root.addEventListener('touchend',e=>{
    const start=swipe;
    swipe=null;
    const hit=e.changedTouches[0];
    if(!start||!hit||hit.identifier!==start.id||e.touches.length)return;
    const dx=hit.clientX-start.x,dy=hit.clientY-start.y;
    if(Math.abs(dx)<40||Math.abs(dx)<2*Math.abs(dy))return;
    if(e.cancelable)e.preventDefault();
    turn(start.page.closest('.walk-sheet'),dx<0);
  },{passive:false});
  window.VacancyWalkPages={panel};
})();
