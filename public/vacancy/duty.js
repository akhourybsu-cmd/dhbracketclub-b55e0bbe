(() => {
  'use strict';
  // Project the current club snapshot into the same itinerary for the register,
  // survivor record and clock. No browser time, presence guesses or local timers.
  const E = window.ColonyEngine, R = window.VacancyRaids, L = window.VacancyLoot;
  const filters = [['all','All'], ['free','Free'], ['busy','Busy'], ['off','Off duty']];
  window.VacancyDuty = (s, currentId, {esc, icon, trigger, attr, occupation, back, chargeText, shiftMeter, locationOf, time, duration}) => {
    const now = s.minute, refill = E.nextRefill(now,s);
    const camp = s.colony.displaced ? 'Temporary camp' : 'Motel';
    const people = new Map(s.survivors.map(p=>[p.id,p]));
    const name = id => people.get(id)?.name || 'Survivor';
    const until = t => time(t)+' · '+duration(Math.max(0,t-now))+' left';
    const itinerary = new Map();
    const jobs = [];
    for (const run of Object.values(s.runs)) {
      const m = E.MISSIONS.find(m=>m.id===run.missionId);
      if (!m) continue;
      const signing = run.phase==='recruiting';
      const place = locationOf(m);
      const short = m.minCrew-run.crew.length;
      const signup=E.windowFor(s,m.id);
      const need = signing&&!signup.open&&run.crew.length<m.maxCrew?'Sign-up closed':
        short>0?'Needs '+short+' more to leave · Sign by '+time(signup.last):
        signup.open?'Sign by '+time(signup.last):'';
      const departure = 'Departs '+time(run.departsAt);
      const schedule = (signing ? departure+' · ' : '')+'Returns '+until(run.endsAt);
      const job = {action:'mission', id:m.id, title:m.name, place, ends:run.endsAt, schedule,
        next:signing?run.departsAt:run.endsAt, meter:shiftMeter(m), need,
        members:run.crew.map(c=>name(c.playerId)).concat(run.assistants.map(id=>name(id)+' (camp assist)'))};
      jobs.push(job);
      for (const row of run.crew) {
        const role = m.roles.find(r=>r.id===row.role);
        itinerary.set(row.playerId, {job, status:signing?'Signed up':'On shift', symbol:'clock',
          place:signing?camp+' → '+place:place, role:role?.id==='worker'?'':role?.name, start:signing?(m.tier===1?'Starts '+time(run.departsAt):departure):'',
          label:m.tier===1?'Finishes':'Due back'});
      }
      for (const id of run.assistants) {
        itinerary.set(id,{job, status:'Camp assist', symbol:'home', place:camp,
          role:'Wrap the battery at camp', start:signing?'Starts '+time(run.departsAt):'', label:'Finishes'});
      }
    }
    for (const event of R.events(s)) {
      const watch = event.mode==='defense';
      const span = watch ? R.watchMinutes : R.raidMinutes;
      const place = watch?'Motel gate':event.place;
      const label = watch?'Watch ends':'Raid ends';
      const job = {action:'raids', id:event.id, title:watch?'Motel watch':'Raid · '+event.name, place,
        ends:event.endsAt, next:event.endsAt, schedule:label+' '+until(event.endsAt),
        meter:'<progress class="shift-meter" aria-label="Time on duty" max="'+span+'" value="'+Math.max(0,span-(event.endsAt-now))+'"></progress>',
        members:event.crew.map(c=>name(c.playerId))};
      jobs.push(job);
      for (const c of event.crew) {
        itinerary.set(c.playerId,{job, status:watch?'On watch':'Raiding', symbol:'shield', place, label,
          role:[c.stat,c.ally].filter(Boolean).join(' · ')});
      }
    }
    function entry(p) {
      if (p.condition==='Stranded') {
        const rescue = s.runs.rescue;
        const pending = rescue?.phase==='recruiting' && p.id===s.survivors.filter(v=>v.condition==='Stranded').sort((a,b)=>a.rescueBy-b.rescueBy)[0]?.id;
        const coming = rescue?.targetId===p.id || pending;
        return {kind:'off', status:'Stranded', symbol:'plus', place:'Pumping station',
          timing:'Rescue by '+until(p.rescueBy), note:coming?'Rescue due '+time(rescue.endsAt):window.VacancyGuidance.rescueTime(s)};
      }
      if (p.condition==='Lost') {
        return {kind:'off', status:'Lost', symbol:'book', place:'Motel register',
          timing:E.roomOffer(s,p.id).full?'Waiting for a room':E.canReplace(s,p.id)?'Successor available':'Successor from '+time(p.successorAt)};
      }
      const duty = itinerary.get(p.id);
      const empty = E.availableEnergy(s,p.id)<1;
      if (duty) {
        const {job} = duty;
        const note = [job.need, empty && job.ends<refill && 'Energy refills '+time(refill)].filter(Boolean).join(' · ');
        return {...duty, kind:'busy', timing:duty.label+' '+until(job.ends), note};
      }
      if (empty) return {kind:'off', status:'Low energy', symbol:'lightning', place:camp,
        timing:'Refill '+until(refill), note:s.colony.displaced?'Waiting for relocation':'Can still stand watch or work the switchboard'};
      return {kind:'free', status:'Free now', symbol:'check', place:camp, note:s.colony.displaced?'Relocation needed':''};
    }
    function details(d, expanded=false) {
      return '<span class="duty-info '+d.kind+'">'+
        '<span class="duty-place">'+icon('pin')+esc(d.place)+'</span>'+
        (d.job?'<strong>'+esc(d.job.title)+'</strong>':'')+
        (expanded && d.role?'<span>'+esc(d.role)+'</span>':'')+
        (d.start?'<span>'+esc(d.start)+'</span>':'')+
        (d.timing?'<span class="duty-time">'+icon('clock')+esc(d.timing)+'</span>':'')+
        (d.note?'<span class="duty-note">'+esc(d.note)+'</span>':'')+
        (d.job?.meter||'')+'</span>';
    }
    function card({p,d}) {
      const me = p.id===currentId;
      const points = me && p.condition==='Ready' && p.points>0;
      return '<button type="button" class="crew-pass '+d.kind+(me?' crew-current':'')+'" data-action="character"'+attr(p.id)+'>'+
        '<span class="crew-face"><span class="crew-badge">'+occupation(p.background)+'</span>'+
        '<span class="crew-name"><strong>'+esc(p.name)+(me?' <b>You</b>':'')+'</strong>'+
        '<small>'+esc(back(p.background)?.name||p.background)+' · Lv '+esc(p.level)+'</small></span>'+icon('chevron')+'</span>'+
        '<span class="crew-strip"><span class="crew-duty">'+icon(d.symbol)+esc(d.status)+'</span>'+
        (p.condition==='Lost'?'':'<span>'+icon('lightning')+'<span class="sr-feedback">Energy </span>'+esc(chargeText(p))+'</span>'+
        '<span class="'+(L.weak(p)?'hurt':'')+'">'+icon('plus')+'<span class="sr-feedback">Health </span>'+esc(p.health)+'/'+L.healthCap+'</span>')+'</span>'+
        details(d)+(points?'<span class="crew-points">'+icon('plus')+esc(p.points)+' level point'+(p.points===1?'':'s')+'</span>':'')+'</button>';
    }
    function row({p,d}) {
      const me=p.id===currentId;
      return '<button type="button" class="crew-pass duty-row '+d.kind+(me?' crew-current':'')+'" data-action="character"'+attr(p.id)+'>'+
        '<span class="crew-name"><strong>'+esc(p.name)+(me?' <b>You</b>':'')+'</strong><small>'+(p.condition==='Lost'?'In memory':icon('lightning')+esc(chargeText(p))+' energy')+'</small></span>'+
        '<span class="row-duty"><b>'+esc(d.status)+'</b>'+esc(d.place)+'</span>'+
        '<span class="row-job">'+(d.job?'<strong>'+esc(d.job.title)+'</strong>':'')+esc(d.timing||d.note)+
        (d.note&&(d.job||p.condition==='Stranded')?'<span class="duty-note">'+esc(d.note)+'</span>':'')+'</span>'+icon('chevron')+'</button>';
    }
    function roster(selected,compact,staffLinks='') {
      const all = s.survivors.map(p=>({p,d:entry(p)}));
      const counts = {all:all.length,free:0,busy:0,off:0};
      all.forEach(({d})=>counts[d.kind]++);
      const visible = all.filter(({d})=>selected==='all'||d.kind===selected);
      // Keep the member first, then flag rescue windows and show the next returns in order.
      const order = ({p,d})=>p.id===currentId?-2:p.condition==='Stranded'?-1:d.job?.ends??Number.MAX_SAFE_INTEGER;
      visible.sort((a,b)=>order(a)-order(b));
      const tabs = filters.map(([id,title])=>'<button type="button" data-action="crew-filter"'+attr(id)+
        ' aria-pressed="'+(id===selected)+'"><b>'+counts[id]+'</b>'+title+'</button>').join('');
      const offer=E.roomOffer(s,currentId);
      const newMember = !people.has(currentId)?trigger('create',offer.saved?'Pick up my key':offer.full?'Check rooms':'Create survivor',{icon:'plus'}):'';
      const empty = !all.length?'The register is open.':({free:'Nobody is free for a shift right now.',busy:'Nobody is on assignment.',off:'Nobody is off duty.'})[selected];
      return '<section class="page-view survivors-view">'+
        '<header class="crew-desk"><p class="eyebrow">Motel office</p><h1>Crew</h1>'+
        '<div class="desk-controls">'+trigger('clock','Schedule',{icon:'clock',cls:'duty-agenda'})+
        (all.length?trigger('crew-layout',compact?'Cards':'List',{icon:compact?'board':'menu',cls:'duty-agenda',label:compact?'Show crew cards':'Show compact crew list'}):'')+'</div></header>'+
        newMember+staffLinks+'<div class="crew-filters" role="group" aria-label="Filter crew">'+tabs+'</div>'+
        (visible.length?'<div class="card-grid survivor-grid'+(compact?' duty-list':'')+'">'+visible.map(compact?row:card).join('')+'</div>':
          '<div class="empty-card panel" role="status">'+esc(empty)+(all.length?trigger('crew-filter','Show all',{id:'all',cls:'text-link'}):'')+'</div>')+(s.register?trigger('register','Motel register',{icon:'book',cls:'btn secondary key-link'}):'')+'</section>';
    }
    function agenda() {
      const staff=people.get(currentId)?.staff;
      const schedule=[...jobs];
      for(const duty of staff?.jobs||[]){
        const names=staff.people.filter(w=>w.id===duty.id||w.id===duty.partner).map(w=>w.name);
        schedule.push({action:'spare',id:'staff',title:duty.name,place:'Staff duty',members:names,
          schedule:'Back '+until(duty.ends),next:duty.ends,meter:''});
      }
      if (!schedule.length) return '<p>No crews on assignment.</p>';
      const tickets = schedule.sort((a,b)=>a.next-b.next).map(j=>
        '<li class="clock-shift"><button type="button" data-action="'+j.action+'"'+attr(j.id)+'>'+
        '<strong>'+esc(j.title)+icon('chevron')+'</strong><span>'+esc(j.place)+'</span>'+
        '<span class="clock-crew">'+icon('users')+esc(j.members.join(', ')||'No volunteers yet')+'</span>'+
        '<span class="duty-time">'+esc(j.schedule)+'</span>'+
        (j.need?'<span class="duty-note">'+esc(j.need)+'</span>':'')+j.meter+'</button></li>').join('');
      return '<h3>Duty schedule</h3><ul class="schedule-list">'+tickets+'</ul>';
    }
    return {entry,details,roster,agenda};
  };
})();
