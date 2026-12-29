// Bob's clipboard reads one club snapshot. A route always opens the same
// preview as the map, roster or register. Only those screens can commit work.
(() => {
  'use strict';
  const E=window.ColonyEngine, W=window.VacancyWorld, R=window.VacancyRaids;
  const G=window.VacancyGuidance, N=window.VacancyNorth, L=window.VacancyLine;
  const jobs=new Map(E.MISSIONS.map(m=>[m.id,m]));
  const ready=(s,p)=>p?.condition==='Ready'&&N.free(s,p);
  const row=(group,priority,art,title,why,action,id,label)=>({
    group,priority,art,title,why,next:{action,id,label}
  });
  const fromSlip=(note,priority,group,art)=>({group,priority,art,note,title:note.title,why:note.why,next:note.next});
  const motel=(...args)=>row('motel',...args);
  const story=(...args)=>row('stories',...args);

  function urgent(s,p,rows){
    const c=s.colony,t=c.town;
    const emergency=G.emergency(s,p);
    if(emergency?.next.id==='rescue'){
      const self=p.condition==='Stranded',canHelp=!E.canJoin(s,p.id,'rescue');
      if(self||canHelp)rows.push({...fromSlip(emergency,canHelp?100:80,'motel','plus'),kind:self?'Rescue status':''});
    }
    if(c.displaced){
      const wait=E.status(s,'resettle').phase==='locked';
      const run=s.runs.resettle;
      rows.push(motel(98,'home',run?'The crew is moving us':'Find dry rooms',
        run?'The move ends at '+E.clock(run.endsAt,s)+'. Everyone keeps their pack and journal.':
        wait?'The motel flooded. The last crew must return before the move can start.':
        !ready(s,p)||E.canJoin(s,p.id,'resettle')?'A free survivor with 1 energy can move the motel. Everyone keeps their pack.':
        'The motel flooded. One shift reopens Town with 3 supplies and 3 shelter.',
        'mission','resettle',run||wait?'Check the move':'Review relocation'));
      return;
    }
    for(const event of R.events(s)){
      const watch=event.mode==='defense',joined=R.member(event,p.id);
      if(joined){
        const path=R.trail(event,p.id);
        if(event.trails&&!path?.points)rows.push(row('survivor',86,'map',path?'Finish your side route':'Choose a side route',
          'Solve a puzzle before '+E.clock(event.endsAt,s)+' to help the '+(watch?'gate watch':'raid crew')+'. It costs no extra energy.',
          'raid-open',event.id,path?'Resume route':'Review routes'));
        continue;
      }
      const blocked=R.reason(s,p,event);
      if(blocked&&!watch)continue;
      const when=E.clock(event.endsAt,s);
      rows.push(motel(blocked?36:watch?97:74,watch?'shield':'map',
        watch?(blocked?'Check the gate watch':'Defend the motel'):event.name,
        (watch?'A patrol reaches the gate at '+when+'. ':'The raid ends at '+when+'. ')+
        (blocked?'You’re unavailable. See who’s on watch.':watch?'Volunteer a skill or gear. The watch costs no energy.':
        'A pledge holds 1 energy and keeps you with the crew until the roll.'),
        'raids',event.id,watch?'Review the watch':'Review the raid'));
    }
    if(!t.defense&&c.awareness>=R.threshold-1&&ready(s,p)&&
      E.MISSIONS.some(m=>m.tier===1&&!E.canJoin(s,p.id,m.id)))rows.push(motel(79,'shield','Keep the patrol away',
      'One more mark brings a patrol. Camp shifts are safe. One mark clears at midnight.',
      'request-board','camp','See camp shifts'));
  }

  function north(s,p,rows){
    if(!window.VacancySpareUI.enabled(s,p))return;
    const n=s.north,me=p.north||{},step=G.road(s,p);
    if(!n.ending&&me.answer){
      const due=E.clock(n.deadline,s),free=ready(s,p);
      const held=N.held(p);
      if(held)rows.push(story(free?84:80,'crate','Your promise to Marta',
        'The '+held+' crate is still at the desk. '+(free?'Deliver it':'Return to deliver it')+' by '+due+' or it goes back in your pack. Helping Marta won’t count toward the separate vote.',
        'road-page','relief','Review your promise'));
      if(me.eligible&&!me.vote)rows.push(story(free?83:79,'journal','Where should the families stay?',
        'Your reply to Della was separate. '+(free?'Vote':'Return to vote')+' by '+due+'.'+(free?'':' Sign when you’re free.'),
        'road-page','ballot','Review the ballot'));
      const letter=window.VacancySpareData.homecoming.middle.find(l=>n.mail?.[l.id]<=s.minute&&me.letters?.[l.id]==null);
      // An unanswered letter has a deadline. A first camp shift can wait.
      if(letter)rows.push(story(82,'journal',letter.label,
        letter.voice+' left a letter. Write back for free by '+due+'.',
        'road-page','mail:'+letter.id,'Read and reply'));
      if(held||letter||(me.eligible&&!me.vote))return;
    }
    if(n.ending&&me.matched){
      if(n.ending==='hostile'&&!me.relief)rows.push(story(55,'journal','Write to Mercy Hill',
        'The families made it to the gym. A letter costs nothing and keeps the gate shut.',
        'road-page','end','Read Eddie’s message'));
      rows.push(fromSlip(step,26,'stories','radio'));
      return;
    }
    rows.push(fromSlip(step,step.timed?82:step.waiting?29:n.ending?68:54,'stories','radio'));
  }

  function guest(s,p,rows){
    const stays=window.VacancyStays;
    if(!window.VacancySpareUI.enabled(s,p))return;
    const letter=stays.current(s);
    if(!letter)return;
    const left=stays.remaining(s),done=s.stays.credits.length;
    let why,priority;
    if(!stays.reason(s,p)){
      why='Both errands are done. One survivor signs for the whole motel.';
      priority=69;
    }else if(!left){
      why=Object.values(s.staff?.stays||{}).includes(letter.id)?
        'The last worker still has to bring the slip back. Check the guestbook for the errands already covered.':
        'Both errands are done. A free survivor at the motel can sign the reply.';
      priority=32;
    }else{
      why=done+' of 2 errands done. '+(s.stays.lastHuman===E.day(s.minute,s)?
        'The crew earned today’s stamp. Send staff or try another shift tomorrow.':letter.human);
      priority=done?58:36;
    }
    rows.push(story(priority,'journal',letter.title,why,'spare','stays','Read the guestbook'));
  }

  // Favor a return trip, then an unfilled postcard, then the call that
  // benefits most from this survivor's skills. Show one call at a time.
  function calls(s,p,rows){
    const best=s.colony.line?.channels.flatMap((slot,i)=>{
      const all=L.jobs(slot.call);
      if(all.some(m=>s.runs[m.id]))return [];
      const route=all.find(m=>!E.canJoin(s,p.id,m.id));
      if(!route)return [];
      const {mark}=L.signal(s,route),boost=mark.stat&&p.stats[mark.stat]>=2;
      const entry=s.colony.line.album[slot.call];
      const count=entry?.ends.filter(Boolean).length||0;
      const call=L.story(slot.call);
      const goal=slot.branch?count===1?'The other ending earns the motel a favor.':
        count===2?'Both endings are filed. Either route still pays.':'Pick a route to finish the call and earn a postcard.':
        'Finish the first trip to open two routes.';
      return [story((slot.branch?63:39)+(2-count)*2+(boost?2:0),'radio',call.title,
        call.caller+' · '+goal+(boost?' Your '+mark.stat+' adds 1 to the roll.':'')+' Costs '+route.energy+' energy.',
        'line',String(i),slot.branch?'Compare routes':'Hear the call')];
    }).sort((a,b)=>b.priority-a.priority)[0];
    if(best)rows.push(best);
  }

  function county(s,p,rows){
    const t=s.colony.town;
    const decision=Object.keys(W.decisions).find(id=>t.decisions[id]==='open');
    if(W.open(s,'bar')){
      const rumors=t.heardAt===W.period(s)?t.rumors:0;
      if(t.passbook==='held'||decision)rows.push(story(70,'journal',t.passbook==='held'?'The passenger list':W.decisions[decision][0],
        'The crew left a decision at The Ice Machine. One answer settles it for the motel.',
        'hub-place','bar','Compare offers'));
      else if(rumors<W.rumorLimit(s))rows.push(story(34,'compass','Ask around at The Ice Machine',
        'A visitor at the bar can put a new lead on the Board. Following it is a separate shift.',
        'hub-place','bar','Visit the bar'));
    }
    if(s.colony.awareness>=R.threshold-1||window.VacancyLoot.weak(p))return;
    const lead=W.missions.filter(m=>!E.canJoin(s,p.id,m.id))
      .sort((a,b)=>E.windowFor(s,a.id).last-E.windowFor(s,b.id).last)[0];
    if(lead)rows.push(story(64,'compass',lead.name,lead.location+' · Sign up by '+E.clock(
      E.windowFor(s,lead.id).last,s)+'. A successful visit earns supplies and local standing.',
      'mission',lead.id,'Inspect lead'));
    calls(s,p,rows);
  }

  function teamwork(s,p,rows){
    const runs=Object.values(s.runs).filter(r=>r.phase==='recruiting'&&r.missionId!=='rescue')
      .sort((a,b)=>a.departsAt-b.departsAt);
    for(const run of runs){
      const m=jobs.get(run.missionId);
      if(!m||E.canJoin(s,p.id,m.id))continue;
      if(m.difficulty&&(s.colony.awareness>=R.threshold-1||window.VacancyLoot.weak(p)))continue;
      const seat=window.VacancyBriefing.openSeat(s,p,m);
      if(seat){
        // Keep the cheaper camp assist ahead of a second field seat at the depot.
        rows.push(motel(m.id==='depot'?60:66,'users',m.name,E.keyName(seat.lead)+' has an open seat. '+seat.role.name+
          ' ('+seat.role.stat+') by '+E.clock(seat.last,s)+'. '+seat.odds+'.'+
          (seat.bonus?' Earn 1 extra scrap on success.':''),'mission',m.id,'Review the role'));
        break;
      }
      const fit=m.roles.filter(role=>!run.crew.some(v=>v.role===role.id))
        .sort((a,b)=>p.stats[b.stat]-p.stats[a.stat])[0];
      const needs=run.crew.length<m.minCrew;
      rows.push(motel(needs?79:52,'users',m.name,(needs?'The crew needs a partner by ':'Sign up by ')+
        E.clock(E.windowFor(s,m.id).last,s)+'. '+(fit?'“'+fit.name+'” uses '+fit.stat+'. ':'')+(m.tier===3?'A failed crossing can strand a survivor.':''),
        'mission',m.id,'Check the crew'));
      break;
    }
    if(!E.canAssist(s,p.id,'depot'))rows.push({...motel(61,'tool','Keep the battery dry',
      'Wrap the battery from camp until the depot crew returns. If they find it, the garage can fit it right away.',
      'mission','depot','Review the assist'),assist:true});
    const nearly=window.VacancyRequests.cards(s).find(card=>card.progress===card.target-1&&
      E.MISSIONS.some(m=>(card.id==='flex'||(card.id==='camp')===(m.tier===1))&&!E.canJoin(s,p.id,m.id)));
    if(nearly)rows.push(motel(59,'board',nearly.title,'One stamp left. '+nearly.goal+'. Reward · '+nearly.reward+'.',
      'requests','','View requests'));
  }

  function list(s,p){
    if(!p||p.condition==='Lost'){
      const rooms=E.roomOffer(s,p?.id);
      if(rooms.full||rooms.saved)return [motel(60,'users',rooms.full?'The rooms are full':'Your key is in the office',
        rooms.full?'Open the register to check for a vacancy.':'Check your saved place before signing in.','register','','Check rooms')];
    }
    const duty=G.duty(s,p);
    if(!p||p.condition==='Lost')return [fromSlip(duty,75,'survivor','users')];
    const rows=[];
    urgent(s,p,rows);
    const f=s.fronts,a=f?.attack;
    if(f&&!s.colony.displaced&&p.condition==='Ready'){
      const yard=window.VacancyFronts;
      if(a){
        const d=yard.defense(s);
        rows.push(motel(d.held?80:96,'users',yard.factions[a.who].name+' · Wave '+(a.wave+1),
          yard.posts[d.post][0]+' needs '+d.target+' defense. We have '+d.power+'. Two breaches cost the motel.',
          'fronts','watch',yard.onWatch(s,p)?'Review your post':'Check the line'));
      }
      if(yard.yields(f).short)rows.push(motel(81,'meal','Residents need food',
        'Reassign a farmhand or bring in food before midnight. Two short nights can cost us a resident.','fronts','crew','Review duties'));
    }
    if(duty)rows.push({...fromSlip(duty,85,'survivor','clock'),kind:'On duty'});
    if(p.condition==='Stranded'){
      if(!s.runs.rescue&&E.status(s,'rescue').phase!=='locked')
        rows.push(motel(60,'users','Find a teammate','Check who’s free to help. You can’t bring yourself home.','nav','survivors','View crew'));
    }else if(!s.colony.displaced){
      rows.push(...window.VacancyMotelActions.list(s,p),...window.VacancySurvivorActions.list(s,p));
      if(ready(s,p)){
        if(G.canGive(s,p)&&!s.colony.town.short.includes('water')&&!E.night(s).short)
          rows.push(motel(63,'wave','Water for the tanks','This water is yours. Keep it for a trade or leave it at the tanks for Bob to use at midnight.',
            'hub-place','water','Visit the tanks'));
        const bill=E.night(s);
        if(!s.colony.town.defense&&!bill.short){
          if(s.colony.battery&&!s.colony.van&&s.colony.batteryDryAt>s.minute)
            rows.push(motel(53,'tool','The battery is drying','Review the schedule. The garage can fit the battery at '+E.clock(s.colony.batteryDryAt,s)+'.','clock','','View schedule'));
          teamwork(s,p,rows);
          if(p.lastActive)county(s,p,rows);
          const yard=s.north?.yard&&R.sites(s).find(site=>site.id===R.yardId);
          if(yard&&bill.left>=1&&s.colony.awareness<R.threshold-1&&!R.launchReason(s,p,yard,E.availableSupplies(s))){
            const count=Object.keys(R.archive(s).files).length;
            rows.push(story(37,'compass','The files at Yard 17',
              count+' of '+window.VacancySpareData.tune.yard.files+' accounts filed. The optional raid costs 1 shared supply and 1 energy. The story ending is free.',
              'raids',yard.id,'Review the yard'));
          }
        }
      }
      guest(s,p,rows);
    }
    // A crew can read mail away from the motel. Lost and stranded keys
    // cannot sign a reply. The ballot, the crate and the mail are separate choices.
    if(p.condition==='Ready')north(s,p,rows);
    if(!rows.length)rows.push(motel(25,'clock','No assignment due',
      'You can leave the motel here. The next energy refill is at '+E.clock(E.nextRefill(s.minute,s),s)+'.','clock','','See schedule'));
    const first=G.firstJob(s,p);
    for(const item of rows){
      const {action,id}=item.next;
      if(action==='fronts'){
        item.kind=id==='watch'?'Six Fronts · '+E.clock(a.at,s):'Six Fronts';
      }
      if(action==='mission'&&id===first&&item.priority===81){
        item.kind='First shift';
        item.hint='You can go alone';
        item.why+=' Work continues while you’re away. Look in the Journal when you get back.';
      }
      if(action==='hub-place'&&id==='water'&&s.colony.town.short.includes('water')&&G.canGive(s,p))
        item.why+=' Your delivery reopens services now.';
      if(action==='mission'&&id==='resettle'&&E.canJoin(s,p.id,id)){
        item.priority=45;
        item.kind='Move status';
      }
      if(action==='ledger'&&id==='tonight'){
        item.kind='Motel status';
        item.priority=60;
      }
    }
    const seen=new Set(),bill=E.night(s);
    const choices=rows.sort((a,b)=>b.priority-a.priority).filter(({next})=>{
      const key=next.action+'/'+next.id;
      if(seen.has(key))return false;
      seen.add(key);
      // A fifth worker's camp XP can cost the motel its last room. Leave
      // the choice on the Board with its quote, never recommend it blindly.
      if(next.action==='mission'&&window.VacancyFronts?.onWatch(s,p))return false;
      if(next.action==='mission'&&!E.canJoin(s,p.id,next.id)&&!['rescue','resettle'].includes(next.id)){
        const m=jobs.get(next.id);
        const role=m.tier===3?m.roles.find(v=>!E.canJoin(s,p.id,m.id,v.id))?.id:undefined;
        const result=E.quoteNight(s,{playerId:p.id,missionId:next.id,role});
        if(result&&result.short>bill.short)return false;
      }
      return true;
    });
    return choices.length?choices:[motel(50,'crate','Keep tonight covered',
      'A new shift could leave the motel short. Check the bill before booking.','ledger','tonight','See tonight’s bill')];
  }
  window.VacancyRecommendations={list};
})();
