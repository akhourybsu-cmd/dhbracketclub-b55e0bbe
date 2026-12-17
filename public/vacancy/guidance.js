// The office slip is a view over the current club save. All destinations are
// previews. Nothing here signs a ballot, pledges a crate or reserves a seat.
(() => {
  'use strict';
  const E=window.ColonyEngine, W=window.VacancyWorld, R=window.VacancyRaids;
  const D=window.VacancyDesk;
  const jobs=new Map(E.MISSIONS.map(m=>[m.id,m]));
  const view=(action,id,label)=>({action,id,label});
  const slip=(topic,label,title,hint,why,next)=>({topic,label,title,hint,why,next});
  const home=(...args)=>slip('motel',...args);
  const can=(s,p,id)=>!E.canJoin(s,p.id,id);
  function firstJob(s,p){
    if(!p||p.lastActive||p.condition!=='Ready')return;
    return ['cistern','pantry','garden','clinic','meal'].find(id=>can(s,p,id));
  }
  function canGive(s,p){
    const t=s.colony.town;
    return p?.goods.water>0&&!s.colony.displaced&&window.VacancyNorth.free(s,p)&&
      (t.short.includes('water')||t.stock.water<W.capacity(s,'water'));
  }

  function duty(s,p){
    if(!p||p.condition==='Lost'){
      const rooms=E.roomOffer(s,p?.id);
      if(rooms.full||rooms.saved)return home('Motel register',rooms.full?'All rooms in use':'Your key is waiting',
        rooms.full?'Check for a vacancy':'Pick up your key',rooms.full?'A free survivor can leave their key at the desk.':
        'Bob kept your pack and staff together.',view('register','','Check rooms'));
    }
    if(!p)return home('Check in','A room for the night','Sign the register',
      'The river took the power lines down. Bob’s keeping the rooms open for anyone who gets this far. Choose a survivor to take a shift.',view('create','','Create survivor'));
    if(p.condition==='Lost'){
      const ready=E.canReplace(s,p.id);
      return home('Motel register',p.name+' was lost',ready?'Choose a successor':'New key at '+E.clock(p.successorAt,s),
        'The rescue window closed. '+(ready?'Bob has a key for the next survivor.':'Bob can give out a new key at '+E.clock(p.successorAt,s)+'.')+
        ' The journal and your letters stay with you.',view('my-character',p.id,'See your room key'));
    }
    const event=R.busy(s,p.id);
    if(event){
      const guard=event.mode==='defense';
      return slip('watch',guard?'On watch':'Out on a raid',event.name,'Ends '+E.clock(event.endsAt,s),
        (guard?'Your name is on the gate watch.':'You’re already on the crew.')+' Check your contribution before '+E.clock(event.endsAt,s)+'. The result goes in the Journal.',
        view('raids',event.id,guard?'Review the watch':'See your crew'));
    }
    const {run,minutes}=D.quote(s,p);
    if(!run)return;
    const m=jobs.get(run.missionId), waiting=run.phase==='recruiting';
    const needed=waiting?m.minCrew-run.crew.length:0;
    const assist=run.assistants.includes(p.id);
    const returnAt=E.clock(run.endsAt,s), start=E.clock(run.departsAt,s);
    const note=needed>0?'You need '+needed+' more '+(needed===1?'volunteer':'volunteers')+' by '+start+'. If the crew falls short, everyone gets their pledge back.':
      (assist?'You’re wrapping the battery for the depot crew. ':waiting?'You have a place on the crew. ':'')+
      (waiting?'Work starts at '+start+'. ':'')+'The report is due at '+returnAt+', even if you sign out.';
    const desk=D.open(s,p)&&minutes>0;
    return slip(m.line?'line':m.faction?'county':'motel',assist?'Camp assist':waiting?'Signed up':'On shift',m.name,
      needed>0?'Sign-up ends '+start:'Due '+returnAt,note+
      (desk?' A front desk puzzle can save up to '+minutes+(minutes===1?' minute.':' minutes.'):''),
      view('mission',m.id,'See your shift'));
  }

  function rescueTime(s){
    const {last,back,due,open}=E.windowFor(s,'rescue');
    if(due===null)return 'No rescue is pending.';
    if(s.runs.rescue)return 'The rescue crew is due back at '+E.clock(back,s)+'. The deadline is '+E.clock(due,s)+'.';
    if(!open)return 'The rescue can no longer make it back by '+E.clock(due,s)+'. The clerk will update the register then.';
    return 'Sign by '+E.clock(last,s)+' to return by '+E.clock(due,s)+'.';
  }
  function emergency(s,p){
    const c=s.colony, watch=c.town.defense;
    const missing=s.survivors.filter(x=>x.condition==='Stranded').sort((a,b)=>a.rescueBy-b.rescueBy);
    if(missing.length){
      const first=missing[0], self=first.id===p.id, active=s.runs.rescue;
      const {open,last,due}=E.windowFor(s,'rescue');
      const reason=(open?(self?'Ask a teammate to take the rescue shift. You can’t rescue yourself. ':
        can(s,p,'rescue')?'One volunteer can bring '+first.name+' home. ':'Ask a free teammate with 2 energy to go. '):'')+rescueTime(s);
      const hint=open?'Sign by '+E.clock(last,s)+' · Return by '+E.clock(due,s):
        active?'Due back '+E.clock(active.endsAt,s):'Sign-up closed';
      return home(open?'Rescue':'Rescue status',self?'You’re stranded':first.name+' is stranded',hint,reason,view('mission','rescue','View rescue'));
    }
    if(c.displaced)return home('Shelter lost','Find a new foothold','The rooms have flooded',
      'The water reached the last room. '+(s.runs.resettle?'A crew is finding dry rooms.':E.status(s,'resettle').phase==='locked'?
        'Wait for the last crew to return, then take the relocation shift.':'One survivor can move the motel.')+' Everyone keeps their pack and the county journal.',view('mission','resettle','Review relocation'));
    if(watch)return slip('watch','Motel watch','Help hold the gate','Until '+E.clock(watch.endsAt,s),
      'A patrol followed the crew home. The watch ends at '+E.clock(watch.endsAt,s)+'. A loss costs the motel supplies. Taking a place at the gate costs no energy.',
      view('raids',watch.id,'Review the watch'));
  }

  function road(s,p){
    if(!window.VacancySpareUI.enabled(s,p))return;
    const n=s.north, me=p.north||{};
    const step=window.VacancyStory.northStep(s,p);
    const busy=!window.VacancyNorth.free(s,p);
    const signing=!n.ending&&((me.ticket&&!me.answer)||['ballot','relief'].includes(step.next.id));
    const hint=n.deadline&&!n.ending?'Closes '+E.clock(n.deadline,s):
      n.ending?me.matched?'Read the last six pages':'Follow Della’s last call':
      me.ticket?'Your reply opens a club vote':me.stop||p.staff?.ticket||p.staff?.radio?'Trace the shelter call':'Inez left you a tape';
    const title=me.matched?'The roll call':step.next.id==='ballot'?'Cast your vote':
      step.next.id==='relief'?'A crate for Marta':step.next.id.startsWith('mail:')?'A letter under your key':
      step.waiting?'Waiting for the last bus':step.status;
    return {...slip('north','North Road',title,hint,step.lead+(busy&&signing?' You can read ahead. Sign when you’re free.':''),step.next),
      waiting:step.waiting,done:!!me.matched,timed:!!(n.deadline&&!n.ending&&!step.waiting)};
  }

  // One ranking drives the map, clipboard, Board and Journal. Topic folders
  // and catch-up prose are presentation details, never a second eligibility test.
  function describe(item){
    if(item.note)return item.note;
    const {group,next,title,why}=item;
    const topic=next.action==='line'?'line':
      ['raids','raid-open'].includes(next.action)?'watch':
      next.action==='road-page'?'north':
      next.action==='spare'?({north:'north',staff:'people',stays:'stays'}[next.id]||'motel'):
      next.action==='desk'?'suitcase':
      group==='stories'?'county':'motel';
    const tag=item.kind||(
      item.priority>=87?'Before midnight':
      group==='survivor'?'Your survivor':
      ({north:'North Road',watch:'County raids',county:'County leads',line:'Night Line',stays:'Guestbook'})[topic]||'Motel office');
    return slip(topic,tag,title,item.hint||next.label,why,next);
  }
  function plan(s,p,items=window.VacancyRecommendations.list(s,p)){
    const [first,second]=items;
    return {now:describe(first),also:second&&describe(second)};
  }

  function finish(s,text){
    const esc=val=>String(val).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
    const times=[[E.nextRefill(s.minute,s),'Next energy refill'],
      [window.ColonyCalendar.next(s.minute,s,1440),'Motel upkeep'],
      [s.stays?.opens,'Next guest'],[s.north?.deadline,'North Road vote closes']];
    for(const r of Object.values(s.runs))times.push([r.endsAt,jobs.get(r.missionId).name+' report']);
    for(const e of R.events(s))times.push([e.endsAt,e.name+' ends']);
    for(const p of s.survivors){
      if(p.condition==='Stranded')times.push([p.rescueBy,'Rescue deadline']);
      for(const j of p.staff?.jobs||[])times.push([j.ends,j.name+' report']);
    }
    const [minute,label]=times.filter(([at])=>at>s.minute).sort(([a],[b])=>a-b)[0];
    return '<section class="visit-end"><strong>'+esc(text)+'</strong>'+
      '<span>'+esc(label)+' · '+esc(E.clock(minute,s))+'</span>'+
      '<a href="/dh-games" target="_top">Return to DH Games</a></section>';
  }
  window.VacancyGuidance={plan,firstJob,canGive,duty,emergency,road,rescueTime,finish};
})();
