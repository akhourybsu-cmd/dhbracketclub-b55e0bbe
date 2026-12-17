// The office slip is a view over the current club save. All destinations are
// previews. Nothing here signs a ballot, pledges a crate or reserves a seat.
(() => {
  'use strict';
  const E=window.ColonyEngine, W=window.VacancyWorld, R=window.VacancyRaids;
  const D=window.VacancyDesk, L=window.VacancyLine;
  const jobs=new Map(E.MISSIONS.map(m=>[m.id,m]));
  const view=(action,id,label)=>({action,id,label});
  const job=id=>view('mission',id,'Review · '+jobs.get(id).name);
  const status=view('ledger','tonight','Check tonight’s bill');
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

  function emergency(s,p){
    const c=s.colony, watch=c.town.defense;
    const missing=s.survivors.filter(x=>x.condition==='Stranded').sort((a,b)=>a.rescueBy-b.rescueBy);
    if(missing.length){
      const first=missing[0], self=first.id===p.id, active=s.runs.rescue;
      const due=E.clock(first.rescueBy,s);
      const reason=active?'The rescue crew is due back at '+E.clock(active.endsAt,s)+'. The deadline is '+due+'.':
        E.status(s,'rescue').phase==='locked'?'The rescue can no longer make it back by '+due+'. The clerk will update the register then.':
        (self?'Ask a teammate to take the rescue shift. You can’t rescue yourself. ':
          can(s,p,'rescue')?'One volunteer can bring '+first.name+' home. ':'Ask a free teammate with 2 energy to go. ')+
          'The crew must be back by '+due+'.';
      return home('Rescue',self?'You’re stranded':first.name+' is stranded','Return by '+due,reason,view('mission','rescue','View rescue'));
    }
    if(c.displaced)return home('Shelter lost','Find a new foothold','The rooms have flooded',
      'The water reached the last room. '+(s.runs.resettle?'A crew is finding dry rooms.':E.status(s,'resettle').phase==='locked'?
        'Wait for the last crew to return, then take the relocation shift.':'One survivor can move the motel.')+' Everyone keeps their pack and the county journal.',job('resettle'));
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

  function upkeep(s,p){
    const {short,damage}=E.night(s), t=s.colony.town;
    if(short)return home('Tonight’s bill','Short by '+short+(short===1?' supply':' supplies'),'Check what’s missing',
      (damage&&s.colony.shelter===1?'Cover the gap by midnight or the last room will flood.':damage?'Another short night will cost a point of shelter.':'A short night will cut deliveries.')+
      ' Check the bill for a crate you can spare or a shift that can help before midnight.',status);
    if(t.short.includes('water')&&canGive(s,p))return home('Missed delivery','Restore the water supply','One crate reopens services',
      'A crate from your pack reopens services right away. It goes to the water tanks and Housing. The next crate can go into storage for midnight.',view('hub-place','water','Visit the water tanks'));
    const missing=t.short.find(k=>can(s,p,'service-'+k));
    if(missing)return home('Missed delivery','Restore '+missing,'Check the overflow sheds',
      'Last night’s shortage interrupted the '+missing+' delivery. A camp shift can get it moving again.',job('service-'+missing));
    if(W.broken(s,'depot'))return home('After the raid','Reopen Bob’s depot','Building projects are on hold',
      'The shutter came off in the raid. Pay for repairs with your own scrap or the motel’s supplies. Everyone can chip in.',view('hub-place','depot','Check repairs'));
    if(canGive(s,p))return home('In your pack','Water for the motel','Visit the tanks in Town',
      'Shared supplies go straight to the motel. This water is yours. Leave a crate at the tanks for Bob to use at midnight, or keep it for a trade.',view('hub-place','water','Visit the water tanks'));
    if(E.availableEnergy(s,p.id)<1){
      const eat=Object.keys(p.pack).some(k=>p.pack[k]&&window.VacancyLoot.items[k]?.energy);
      const refill=E.clock(E.nextRefill(s.minute,s),s);
      return home('Low energy',eat?'Use a provision':'Play the switchboard','Refill at '+refill,
        'Energy refills at '+refill+'. '+(eat?'Check your pack for something to eat if you want to work sooner.':'The switchboard puzzle costs no energy. You can also read your mail.'),
        eat?view('my-character','pack','Open your pack'):view('patch','','Play switchboard'));
    }
    if(p.points>0)return home('Level '+p.level,'Choose your upgrade','Max energy or a skill',
      'You’ve earned a permanent quarter point. Spend it on your energy limit or a skill you use on the road.',view('my-character',p.id,'See your survivor'));
  }

  function project(s,p){
    const c=s.colony;
    const shift=(id,label,hint,why)=>home(label,jobs.get(id).name,hint,why,job(id));
    if(c.battery&&can(s,p,'install'))return shift('install','Garage','The battery is dry',
      'The depot crew got the battery home. Fit it to put the van back on the road. Successful ferry trades will bring home an extra supply.');
    if(c.garden<2&&can(s,p,'garden'))return shift('garden','Courtyard',c.garden?'Finish the second bed':'Plant the first bed',
      (c.garden?'One bed down, one to go.':'The swimming pool is empty. Plant two beds in the shallow end.')+' With both beds growing, the motel gets a supply every midnight.');
    if(c.battery&&c.batteryDryAt>s.minute)return home('Garage','The battery is drying','Ready '+E.clock(c.batteryDryAt,s),
      'Water got into the case. Fit the battery after '+E.clock(c.batteryDryAt,s)+'. You can take another shift while it dries.',view('nav','board','Find a shift'));
    if(can(s,p,'depot')&&E.night(s).left>=1)return shift('depot','County depot','Get the van running',
      'The van won’t start. Look for a battery at the county depot, then fit it in the garage. The trip costs one shared supply.');
    if(c.van&&c.trust<3&&can(s,p,'ferry'))return shift('ferry','Six Bells','Bring back an extra supply',
      'The van can carry more now. A clean trade earns the operator’s trust. At 3 trust the next deal gets easier.');
    const site=c.filter?'spillway':'pump';
    const partner=s.runs[site]?.crew.length||s.survivors.some(x=>x.id!==p.id&&can(s,x,site));
    if(partner&&can(s,p,site)&&(s.runs[site]||E.night(s).left>=2))
      return shift(site,'Pumping station','Two volunteers · Risk of loss',
        (c.filter?'The filter is running. There are crates in the old service tunnel.':'Recover the filter to open the spillway.')+' Take a partner. A bad crossing can leave someone stranded.');
  }

  function localStory(s,p){
    const {town:t,line}=s.colony;
    if(W.open(s,'bar')&&(t.passbook==='held'||Object.values(t.decisions).includes('open')))
      return slip('county','County leads','A decision at the bar','Visit The Ice Machine',
        t.passbook==='held'?'The ferry keeper wants the passenger list back. Read both offers before the motel decides.':
        'A crew brought back a question for the whole motel. Review the offers at the diner bar before anyone gives an answer.',
        view('hub-place','bar','Hear the offers'));
    if(window.VacancySpareUI.enabled(s,p)&&!window.VacancyStays.reason(s,p))
      return slip('stays','Guestbook',window.VacancyStays.current(s).title,'Both errands are done',
        'The guest is waiting for a reply. One survivor signs for the whole motel. Read the letter before you choose.',view('spare','stays','Read the letter'));
    const lead=W.missions.filter(m=>t.leads[m.id]>s.minute&&can(s,p,m.id))
      .sort((a,b)=>t.leads[a.id]-t.leads[b.id])[0];
    if(lead)return slip('county','County lead',lead.name,'Until '+E.clock(t.leads[lead.id],s),
      lead.description+' Sign up before '+E.clock(t.leads[lead.id],s)+' to keep your place.',job(lead.id));
    const channel=line?.channels.findIndex(slot=>slot.branch&&!L.jobs(slot.call).some(m=>s.runs[m.id])&&
      L.jobs(slot.call).some(m=>m.stage&&can(s,p,m.id)));
    if(channel>=0){
      const call=L.story(line.channels[channel].call);
      return slip('line','Night Line',call.title,'Choose the return route',
        call.caller+' is still on the line. The first volunteer picks a route for the whole crew. The postcard holds both endings. A repeat still pays the listed reward.',
        view('line',String(channel),'Compare the routes'));
    }
  }

  function beyond(s,p){
    const stays=window.VacancyStays, guest=window.VacancySpareUI.enabled(s,p)&&stays.current(s);
    if(guest&&stays.remaining(s)){
      const count=stays.remaining(s);
      return slip('stays','Guestbook',guest.title,count===2?'Two errands to go':'One errand left',
        'A guest left a letter at the desk. Check which jobs count. After two errands, one survivor can write back for the motel.',view('spare','stays','Read the guestbook'));
    }
    const lines=s.colony.line?.channels;
    const index=lines?.findIndex(slot=>!slot.branch&&!L.jobs(slot.call).some(m=>s.runs[m.id])&&can(s,p,L.jobs(slot.call)[0].id));
    if(index>=0){
      const call=L.story(lines[index].call);
      return slip('line','Night Line',call.title,'Listen to '+call.caller,
        'There’s a call for help at the desk. Help once to open two routes. Finish either route to earn its ending.',view('line',String(index),'Hear the call'));
    }
    return home('Motel office','Check today’s requests','Find a shift that helps',
      'Bob keeps a list of jobs the motel needs. Check which ones still need a hand before you head out.',view('requests','','See requests'));
  }

  function plan(s,p){
    const task=duty(s,p), thread=road(s,p);
    const crisis=p&&p.condition!=='Lost'&&emergency(s,p);
    const first=firstJob(s,p);
    const intro=first&&home('First shift',jobs.get(first).name,window.VacancyBriefing.benefit(s,jobs.get(first)),
      (first==='cistern'?'The diner needs clean water. Pick a role and sign up. You can do this alone.':
        'Start with a safe shift at the motel. '+jobs.get(first).description)+
      ' Work continues while you’re away. Look in the Journal when you get back.',job(first));
    // A signed shift keeps its return time visible. Shelter and rescue can’t
    // wait behind an optional story. Never let a closed vote bury the next job.
    if(task){
      const otherEmergency=crisis&&(crisis.next.action!==task.next.action||crisis.next.id!==task.next.id);
      return {now:task,also:otherEmergency?crisis:thread,immediate:true};
    }
    if(crisis)return {now:crisis,also:thread,immediate:true};
    if(thread?.timed)return {now:thread,also:intro||upkeep(s,p),immediate:true};
    if(intro)return {now:intro,also:thread,immediate:true};
    const local=upkeep(s,p)||localStory(s,p);
    if(local)return {now:local,also:thread};
    const suggestion=project(s,p)||beyond(s,p);
    if(thread&&!thread.waiting&&!thread.done)return {now:thread,also:suggestion};
    return {now:suggestion,also:thread};
  }
  window.VacancyGuidance={plan,firstJob,canGive,duty,emergency,road};
})();
