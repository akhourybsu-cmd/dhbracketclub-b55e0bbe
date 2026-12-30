(() => {
  'use strict';
  // Project the current club snapshot into the same itinerary for the register,
  // survivor record and clock. No browser time, presence guesses or local timers.
  const E = window.ColonyEngine, R = window.VacancyRaids, L = window.VacancyLoot;
  const filters = [['all','All'], ['free','Free'], ['busy','Busy'], ['off','Off duty']];
  // The register's permanent key identifies the pack, including when a player
  // changes rooms. The stitched badge uses the same art as character creation.
  const tools = {
    mechanic: '<path d="M13 49V25Q3 19 10 8l2 10 6-1 1-9q8 8 1 17v25z" fill="#93acad"/><path d="M13 12v6h5m-2 7v17" stroke="#fdf6d8"/>',
    cook: '<path d="M14 48V28C-1 11 19 0 22 16q1 6-4 11l2 22" fill="#e6ac68"/><path d="M10 19q2-13 9-3" fill="none" stroke="#ffe5a4"/><path d="M12 22q-1-10 6-4l-1 5z" fill="#ac693d" stroke="none"/>',
    medic: '<path d="M12 49l8-30m-3 31-7-25" fill="none" stroke="#e5edf0" stroke-width="4"/><g fill="#b75232"><ellipse cx="10" cy="20" rx="5" ry="7"/><ellipse cx="21" cy="14" rx="5" ry="7"/></g><path d="M10 18v4m11-11v5" stroke="#322622" stroke-width="4"/>',
    guide: '<path d="M10 49V26Q2 13 9 10h4q5-9 8 0l3 11-6 10v18z" fill="#91a998"/><path d="M13 9l5 18M9 13l4 12" stroke="#fff2d5"/><path fill="#a05330" d="M9 37h11v11H9z"/>',
    dispatcher: '<path d="M14 37L8 3" stroke-width="4"/><path d="M14 11v15" stroke="#ffe8b6"/><rect x="6" y="22" width="18" height="34" rx="4" fill="#3e4e49"/><path d="M10 28h10" stroke="#e0ae57" stroke-width="4"/><path d="M11 35h8m-8 4h7" stroke="#9bb1aa"/>',
    carpenter: '<path d="M17 48l-6-34 7-1 5 35" fill="#c18753"/><path d="M1 13l10-4 19-2-1 10-9 1-6-3-11 3z" fill="#a5bdbc"/><path d="M4 13l23-4" stroke="#fff3c4"/>'
  };
  const canvas = ['#b66339','#567f83','#899354','#927d9f','#b18a42','#508976'];
  function fieldKit(p, occupation) {
    const key = Number.isSafeInteger(p.keyNo) && p.keyNo>0 ? p.keyNo : 0;
    return '<span class="crew-badge crew-kit" style="--canvas:'+canvas[key%canvas.length]+'">'+
      '<svg aria-hidden="true" viewBox="0 0 96 92" class="kit-bag" stroke="#211f1b" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round">'+
      '<ellipse cx="48" cy="83" rx="40" ry="6" fill="#101511" opacity=".52" stroke="none"/>'+
      '<path d="M34 18C33-1 62-1 62 18" stroke="#be9365" stroke-width="6" fill="none"/>'+
      (Object.hasOwn(tools,p.background)?tools[p.background]:'')+
      '<g fill="#775037"><rect x="4" y="42" width="22" height="35" rx="6"/><rect x="69" y="39" width="23" height="36" rx="6"/></g>'+
      '<path d="M6 46l16-2m51 1 17-2M5 54l18-2m50-1h18" stroke="#dcaa6c"/>'+
      '<path d="M21 26Q25 17 70 21Q79 22 79 43l2 31q-2 10-13 10H25q-11-1-10-11z" fill="var(--canvas)"/>'+
      '<path d="M20 43l-2 32q0 8 48 7l10-2 2-31-5 22H25z" stroke="none" fill="#181615" opacity=".4"/>'+
      '<path d="M17 39l10 12 44-1 9-9-2-12-58-2z" fill="var(--canvas)"/>'+
      '<path d="M23 39l7 7 38-1 6-6M24 73v-9" fill="none" stroke="#ffe8ac" stroke-dasharray="2 3" stroke-width="1.2"/>'+
      '<path d="M19 15Q7 17 16 32l62 1Q97 22 80 12z" fill="#9c865f"/>'+
      '<ellipse cx="78" cy="22" rx="9" ry="10" fill="#dbc397"/><path d="M80 29q-11-4-5-11 6-5 7 3 0 6-5 2M21 20l43-2" stroke="#5a3c29" fill="none"/>'+
      '<path d="M25 14l-2 43h8l3-43zm36 0 1 42h8l-1-42" fill="#88572b"/>'+
      '<path d="M25 16v28m39-27 1 27" stroke="#e7ae65" stroke-width="1.8"/>'+
      '<path d="M23 45h9v6h-9zm39-1h9v6h-9z" fill="#ffda88"/>'+
      '<path d="M29 65q0-13 8-13h23q6 0 6 10v13l-37 1z" fill="#424037"/>'+
      '</svg>'+occupation(p.background)+(key?'<span class="kit-tag"><span>Key </span>'+key+'</span>':'')+'</span>';
  }
  window.VacancyDuty = (s, currentId, {esc, icon, trigger, attr, occupation, back, chargeText, shiftMeter, locationOf, time, duration}) => {
    const kit = p => fieldKit(p,occupation);
    const now = s.minute, refill = E.nextRefill(now,s);
    const camp = s.colony.displaced ? 'Temporary camp' : 'Motel';
    const people = new Map(s.survivors.map(p=>[p.id,p]));
    const name = id => people.get(id)?.name || 'Survivor';
    const until = t => time(t)+' · '+duration(Math.max(0,t-now))+' left';
    // The earliest deadline sets the destination at sign-up. The crew locks
    // onto its actual target at departure, even if another crossing fails.
    const rescue = s.runs.rescue;
    const rescueJob = E.MISSIONS.find(m=>m.id==='rescue');
    const rescueName = p => s.survivors.some(other=>other!==p && other.name===p.name) ? E.keyName(p) : p.name;
    const target = people.get(rescue?.targetId) ||
      s.survivors.filter(v=>v.condition==='Stranded').sort((a,b)=>a.rescueBy-b.rescueBy)[0];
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
      const job = {action:'mission', id:m.id, title:m===rescueJob&&target?'Bring '+rescueName(target)+' home':m.name, place, ends:run.endsAt, schedule,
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
        const volunteer = people.get(rescue?.crew[0]?.playerId);
        let note;
        if (target && target.id!==p.id) note = 'First rescue · '+rescueName(target);
        else if (volunteer) note = rescueName(volunteer)+(rescue.phase==='recruiting'?' signed up':' is on the way')+' · Rescue due '+time(rescue.endsAt);
        else {
          const {last,open} = E.windowFor(s,'rescue');
          note = open ? (p.id===currentId?'Ask another survivor':'One volunteer')+' · '+rescueJob.energy+' energy · Sign by '+time(last):
            'Too late to reach the crossing and return in time.';
        }
        return {kind:'off', status:'Stranded', symbol:'plus', place:locationOf(rescueJob),
          timing:'Rescue by '+until(p.rescueBy), note};
      }
      if (p.condition==='Lost') {
        return {kind:'off', status:'Lost', symbol:'book', place:'Motel register',
          timing:E.roomOffer(s,p.id).full?'Waiting for a room':E.canReplace(s,p.id)?'Successor available':'Successor from '+time(p.successorAt)};
      }
      const attack=s.fronts?.attack,post=attack?.crew.find(v=>v.key===p.keyNo);
      if(post)return {kind:'busy',status:'Defending',symbol:'users',place:window.VacancyFronts.posts[post.post][0],
        timing:'Wave '+(attack.wave+1)+' · '+until(attack.at),note:'On watch through '+time(attack.at+10*(2-attack.wave))+'. Leave at Six Fronts.'};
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
      const profile='<button type="button" class="crew-pass '+d.kind+(me?' crew-current':'')+'" data-action="character"'+attr(p.id)+'>'+
        '<span class="crew-face">'+kit(p)+
        '<span class="crew-name"><strong>'+esc(p.name)+(me?' <b>You</b>':'')+'</strong>'+
        '<small>'+esc(back(p.background)?.name||p.background)+' · Lv '+esc(p.level)+'</small></span>'+icon('chevron')+
        '<span class="crew-strip"><span class="crew-duty">'+icon(d.symbol)+esc(d.status)+'</span>'+
        (p.condition==='Lost'?'':'<span>'+icon('lightning')+'<span class="sr-feedback">Energy </span>'+esc(chargeText(p))+'</span>'+
        '<span class="'+(L.weak(p)?'hurt':'')+'">'+icon('plus')+'<span class="sr-feedback">Health </span>'+esc(p.health)+'/'+L.healthCap+'</span>')+'</span></span>'+
        details(d)+(points?'<span class="crew-points">'+icon('plus')+esc(p.points)+' level point'+(p.points===1?'':'s')+'</span>':'')+'</button>';
      // Independent buttons keep the whole profile easy to tap. These open
      // existing sheets only, even when a volunteer is needed immediately.
      const links=[];
      if(me&&p.condition!=='Lost')links.push(trigger('my-character','My pack',{id:'pack',icon:'bag',cls:'crew-jump'}));
      if(d.job){
        const title=d.job.action==='mission'?'Assignment':d.status==='Raiding'?'Raid':'Watch';
        links.push(trigger(d.job.action,title,{id:d.job.id,icon:d.symbol,cls:'crew-jump',label:title+' · '+d.job.title}));
      }else if(p.condition==='Stranded'){
        links.push(trigger('mission','Rescue',{id:'rescue',icon:'compass',cls:'crew-jump',label:rescueJob.name}));
      }
      return links.length?'<div class="crew-ticket">'+profile+'<div class="crew-stubs">'+links.join('')+'</div></div>':profile;
    }
    function row({p,d}) {
      const me=p.id===currentId;
      return '<button type="button" class="crew-pass duty-row '+d.kind+(me?' crew-current':'')+'" data-action="character"'+attr(p.id)+'>'+
        '<span class="crew-name"><strong>'+esc(p.name)+(me?' <b>You</b>':'')+'</strong><small>'+(p.condition==='Lost'?'In memory':icon('lightning')+esc(chargeText(p))+' energy')+'</small></span>'+
        '<span class="row-duty"><b>'+icon(d.symbol)+esc(d.status)+'</b>'+esc(d.place)+'</span>'+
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
      const next = jobs.reduce((a,b)=>!a||b.next<a.next?b:a,null);
      const call = next && '<button type="button" class="crew-call" data-action="'+next.action+'"'+attr(next.id)+'>'+
        '<span>'+icon('clock')+esc((next.next===next.ends?'Ends ':'Due to start ')+time(next.next))+'</span>'+
        '<strong>'+esc(next.title)+icon('chevron')+'</strong>'+next.meter+'</button>';
      const newMember = !people.has(currentId)?trigger('create',offer.saved?'Pick up my key':offer.full?'Check rooms':'Create survivor',{icon:'plus'}):'';
      const empty = !all.length?'The register is open.':({free:'Nobody is free for a shift right now.',busy:'Nobody is on assignment.',off:'Nobody is off duty.'})[selected];
      return '<section class="page-view survivors-view">'+
        '<header class="crew-desk"><p class="eyebrow">Motel office</p><h1>Crew</h1>'+
        '<div class="desk-controls">'+trigger('clock','Schedule',{icon:'clock',cls:'duty-agenda'})+
        (all.length?trigger('crew-layout',compact?'Cards':'List',{icon:compact?'board':'menu',cls:'duty-agenda',label:compact?'Show crew cards':'Show compact crew list'}):'')+'</div>'+(call||'')+'</header>'+
        newMember+staffLinks+'<div class="crew-filters" role="group" aria-label="Filter crew">'+tabs+'</div>'+
        (visible.length?'<div class="card-grid survivor-grid'+(compact?' duty-list':'')+'">'+visible.map(compact?row:card).join('')+'</div>':
          '<div class="empty-card panel" role="status">'+esc(empty)+(all.length?trigger('crew-filter','Show all',{id:'all',cls:'text-link'}):'')+'</div>')+(s.register?trigger('register','Motel register',{icon:'book',cls:'btn secondary key-link'}):'')+'</section>';
    }
    function agenda() {
      const player=people.get(currentId),staff=player?.staff;
      const schedule=[...jobs];
      // Show deadlines with somewhere to act on them. Don't put private
      // events from another member's register on the shared clock.
      const attack=s.fronts?.attack,trip=s.fronts?.trip;
      const yard=player&&player.condition!=='Lost'&&!s.colony.displaced;
      if(yard&&attack){
        const faction=window.VacancyFronts.factions[attack.who];
        const post=window.VacancyFronts.posts[faction.waves[attack.wave]][0];
        schedule.push({action:'fronts',id:'watch',title:'Defense · Wave '+(attack.wave+1)+' of 3',
          place:faction.name+' → '+post,members:attack.crew.map(v=>v.name),
          schedule:'Contact '+until(attack.at),next:attack.at});
      }
      if(yard&&trip)schedule.push({action:'fronts',id:'garage',title:'Caravan · '+window.VacancyFronts.routes[trip.id].name,
        place:window.VacancyFronts.list(trip.pay),schedule:'Back '+until(trip.at),next:trip.at});
      if(s.north?.deadline>now&&!s.north.ending&&window.VacancySpareUI.enabled(s,player))
        schedule.push({action:'spare',id:'north',title:'North Road',place:'Club vote',
          schedule:'Closes '+until(s.north.deadline),next:s.north.deadline});
      for(const duty of staff?.jobs||[]){
        const names=staff.people.filter(w=>w.id===duty.id||w.id===duty.partner).map(w=>w.name);
        schedule.push({action:'spare',id:'staff',title:duty.name,place:'Staff duty',members:names,
          schedule:'Back '+until(duty.ends),next:duty.ends,meter:''});
      }
      if (!schedule.length) return '<p>No crews on assignment.</p>';
      const tickets = schedule.sort((a,b)=>a.next-b.next).map(j=>
        '<li class="clock-shift"><button type="button" data-action="'+j.action+'"'+attr(j.id)+'>'+
        '<strong>'+esc(j.title)+icon('chevron')+'</strong><span>'+esc(j.place)+'</span>'+
        (j.members?'<span class="clock-crew">'+icon('users')+esc(j.members.join(', ')||'No volunteers yet')+'</span>':'')+
        '<span class="duty-time">'+esc(j.schedule)+'</span>'+
        (j.need?'<span class="duty-note">'+esc(j.need)+'</span>':'')+(j.meter||'')+'</button></li>').join('');
      return '<ul class="schedule-list" aria-label="Upcoming duties and deadlines">'+tickets+'</ul>';
    }
    return {entry,details,roster,agenda,kit};
  };
})();
