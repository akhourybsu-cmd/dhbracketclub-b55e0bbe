// A reading of the authenticated snapshot. No second save, guessed chronology or
// shared identity by display name. A room key keeps its own correspondence.
(() => {
  'use strict';
  const E=window.ColonyEngine, W=window.VacancyWorld, L=window.VacancyLine;
  const {chapter,homecoming,inn,yard}=window.VacancySpareData;
  const missions=new Map(E.MISSIONS.map(m=>[m.id,m]));
  const crossing=window.VacancyBriefing.crossing;
  const voice=text=>'“'+text+'”';
  const go=(action,id,label)=>({action,id,label});
  const slip=(label,title,...lines)=>({label,title,lines:lines.filter(Boolean)});
  const earned=ends=>ends?.filter(n=>n>0).length||0;
  const clerk='By dawn there was one key left on the board. Bob took it down and handed it to a woman carrying a sleeping boy. That was the first night he slept in the office chair.';
  const townChoices=Object.entries(W.decisions);

  // Map by stable job and outcome, never by today's world state. The same
  // scene reads the same way in a postcard, a report or the story book.
  function report(r){
    const m=missions.get(r.missionId);
    const account=r.raidResult&&window.VacancyRaidStories[r.site];
    if(account){
      const damage=r.tokens?.some(item=>item.startsWith('Depot broken'))?' Bob finds the loading doors torn off their hinges.':'';
      return (r.outcome==='Failure'?account.lost:account.won)+damage;
    }
    if(m?.line){
      const call=L.story(m.line);
      if(r.outcome==='Failure')return 'The crew turns back. When the phone rings again, it’s '+call.caller+'. “I’ll stay by the phone.”';
      if(r.outcome?.endsWith('success'))return m.stage?call.routes[m.stage-1][4]:call.first[3];
    }
    if(r.missionId==='north'&&r.outcome==='Voting open')return 'Della Shaw, on the office phone. '+voice(chapter.story.meeting);
    if(r.missionId==='spillway'&&r.outcome==='Failure'){
      return r.story.replace('The beast returns before the intake can be opened.', 'The beast returns before the crew can reach the crates.');
    }
    if(r.outcome==='Complete'){
      switch(r.missionId){
        case 'cistern': return 'The last pail runs clear. Bob takes it straight to the stove. By the time the crew gets the lids back on the barrels, the windows of the diner have steamed up.';
        case 'garden':
          if(r.tokens?.includes('Garden 1/2'))return 'The first bed takes up the shallow end. Bob leaves the depth marker showing. “I want to see how tall the beans get.”';
          if(r.tokens?.includes('Garden 2/2'))return 'A plank bridges the two beds. The first shoots are up. Bob kneels on the plank to count them.';
          break;
        case 'install': return 'The van turns over on the second try. Across the courtyard a curtain lifts, then another. Bob leaves it running just long enough for the cook to come out and hear it.';
        case 'pantry': return 'Rain taps at the pantry door. The flour sack beside it stays dry.';
        case 'meal': return 'The cook fills a row of jars with hot stew and wraps each one in a dish towel. The crew can eat on the way to the pumps.';
      }
    }
    return window.VacancyCountyProse.report(r);
  }

  function category(r){
    const id=r.missionId,m=missions.get(id);
    if(id==='north'||id==='stays')return id;
    if(m?.line)return 'line';
    if(m?.faction||id==='town')return 'county';
    if(id==='raid'||id==='defense')return 'watch';
    return 'motel';
  }

  function history(s){
    // Reports are newest first, including the host's order for same-minute jobs.
    // Keep routine receipts in Journal. No uneventful midnights in the narrative.
    const routine=new Set(['cistern','meal','pantry','clinic']);
    const seen=new Set();
    return s.reports.filter(r=>{
      if(r.outcome==='Did not depart'||r.outcome==='Closed')return false;
      if(routine.has(r.missionId)){
        if(seen.has(r.missionId))return false;
        seen.add(r.missionId);
        return true;
      }
      if(r.missionId==='upkeep')return r.outcome==='Shortfall';
      return ['rescue','resettle','succession','garden','depot','ferry','install','pump','spillway','north','stays','town','defense','raid'].includes(r.missionId) ||
        Boolean(missions.get(r.missionId)?.line || missions.get(r.missionId)?.faction);
    });
  }

  function motel(s,p){
    const c=s.colony;
    const entries=[slip('Before the first shift','The last key',clerk,
      'The river had taken the power lines down. The diner still had a gas stove. That was how it started. A place to sleep, a bowl of soup, a few more bowls to wash each night.')];
    if(c.settlement>1)entries.push(slip('Motel '+c.settlement,'A different stretch of road',
      'The water took the rooms. The county book came with us. Bob keeps it on the top shelf now.'));
    if(c.lastHaul!=null)entries.push(slip('Courtyard','Clean water','The crew strained the rainwater for the diner. Bob chalked the haul on the barrels.'));
    if(c.garden)entries.push(slip('Courtyard',c.garden===1?'The shallow end':'The pool garden',
      c.garden===1?'The first bed is in. There’s space for another beside the ladder.':'The cook picks greens from the old swimming pool. Both beds are producing.'));
    if(c.van||c.battery)entries.push(slip('County depot','A battery for the van',
      c.van?'The crew fitted the battery. Now the operator at Six Bells sets an extra crate aside when the van comes in.':
        c.batteryDryAt>s.minute?'The battery made it back wet. The garage can fit it at '+E.clock(c.batteryDryAt,s)+'.':'The battery is dry. The van is still waiting for someone to fit it.'));
    if(c.filter)entries.push(slip('Pumping station','Beyond the intake',
      'The filter came home. At low tide the crew can get past the intake and down into the spillway.'));
    const missing=s.survivors.filter(x=>x.condition==='Stranded').sort((a,b)=>a.rescueBy-b.rescueBy);
    for(const person of missing)entries.push(slip('Rescue needed',person.name+' is still out there',
      'The crew marked the broken crossing. Someone else must bring '+person.name+' back by '+E.clock(person.rescueBy,s)+'.'));
    const next=missing.length?go('mission','rescue','See the rescue'):c.displaced?go('mission','resettle','Find shelter'):go('ledger','tonight','Motel status');
    return {entries,next,status:c.displaced?'Shelter lost':missing.length?'Rescue needed':'Day '+E.day(s.minute,s)+' · '+c.shelter+'/5 shelter',
      lead:!p?'There’s a place for you in the register.':c.displaced?'The rooms have flooded. The crew needs a new place to sleep.':
        missing.length?'Someone is missing at roll call.':E.night(s).short?'The storeroom will come up short tonight.':'Tonight’s bill is covered with what we have.'};
  }

  function north(s,p){
    const n=s.north, me=p?.north||{}, story=chapter.story, end=chapter.endings[n.ending];
    const entries=[slip('The ferry schedule','A tape from Inez Vale',homecoming.opening.free,voice(homecoming.opening.firstWords))];
    if(me.stop||me.ticket||p?.staff?.ticket||p?.staff?.radio){
      entries.push(slip('Your route book','Mile 9',story.intro,voice(story.call),me.ticket&&story.ticket));
    }
    const answer=window.VacancyNorth.option(me.answer);
    if(n.deadline)entries.push(slip('Club record','Rooms for the families',
      'Della Shaw needed beds for eight families sleeping between the seed beds at Marigold. '+voice(story.meeting),
      'The clerk passed a ballot around the motel. Anyone could answer Della, but only the people here when she called could vote.'));
    const vote=chapter.votes.find(v=>v.id===me.vote);
    if(answer){
      entries.push(slip('Your conversation','What you told Della',voice(answer.line),voice(answer.reply),
        me.apology&&'You sent an apology afterward.'));
      if(vote)entries.push(slip('Your ballot','Your recommendation',vote.label+'. '+vote.help));
      if(me.swaps)entries.push(slip('Your exchanges','At the roadside',me.swaps===1?'You traded provisions once.':'You and Della traded provisions '+me.swaps+' times.'));
      const aid=me.aid;
      if(aid){
        const fate={held:'Your crate is set aside. You still have to deliver it.',delivered:'You delivered the crate you promised.',
          broken:'You withdrew the promise. The clerk returned your crate.',returned:'The vote closed before delivery. The crate came back to your pack.'};
        entries.push(slip('Your promise','A crate of '+aid.crate,fate[aid.status]));
      }
    }
    if(answer||end)for(const row of homecoming.middle){
      if(!(n.mail?.[row.id]<=s.minute))continue;
      const reply=row.choices[me.letters?.[row.id]];
      entries.push(slip('Letter from '+row.voice,row.label,row.body,reply?'You wrote, '+voice(reply[0]):end?'No reply was sent.':'You can still write back.',reply?.[1]));
    }
    if(end){
      const result=slip('Club decision','The vote and the last bus',
        n.counts&&'Shelter '+n.counts.shelter+' · Trade '+n.counts.trade+' · Close the gate '+n.counts.close,
        n.ending==='wary'?'Neither shelter nor closing the gate carried the vote. The motel kept the road open for trade.':
          n.ending==='allied'?'The motel offered shelter.':'The motel closed the gate.',
        'Della called again. '+voice(story.last),story.loss,story.reveal,homecoming.closing.safe,end.body,end.permanent);
      result.sealed=true;
      entries.push(result);
      if(me.matched){
        entries.push(slip('Your evidence',homecoming.outcome[n.ending].keepsake,end.evidence));
        if(me.relief)entries.push(slip('Your message','Mercy Hill',homecoming.closing.relief));
        for(const w of inn.witness)if(me.punches?.includes(w.id)||(w.id==='marta'&&me.aid?.status==='delivered'))
          entries.push(slip(w.name,w.item,w.line));
      }
      if(n.yard)entries.push(slip('Club record','Yard 17',homecoming.closing.witness));
    }
    const next=go('spare','north','Open North Road');
    const ballot=vote?'You voted for “'+vote.label+'”. You can change your vote until '+E.clock(n.deadline,s)+'.':
      !me.eligible?'The vote began before you arrived. You can still '+(answer?'exchange letters with':'speak to')+' Della.':
      answer?'Della has your reply. The clerk still needs your vote on where the families should stay.':
        'Eight families need a place to sleep. Answer Della, then cast your vote by '+E.clock(n.deadline,s)+'.';
    const lead=end?me.matched?'You traced the evidence to the return yard. The witness accounts are at the desk.':
      'The vote is closed. The clerk saved the recording for you. You can listen even if you arrived late.':
      n.deadline?ballot:
      me.ticket?'You found the name under the fare. Della is waiting for an answer.':
      me.stop||p?.staff?.ticket||p?.staff?.radio?'The call came from the shelter at Mile 9. Check the fare to find out where the caller’s headed.':'Inez left a recording at the desk. Follow the stops on the tape to find out who needs a room.';
    return {entries,next,status:window.VacancyNorth.label(s,p),lead};
  }

  function calls(s){
    const {channels,album}=s.colony.line,entries=[];
    let endings=0;
    const focus=channels.findIndex(slot=>slot.branch);
    channels.forEach((slot,i)=>{
      const call=L.story(slot.call);
      if(!call)return;
      const run=L.jobs(slot.call).find(m=>s.runs[m.id]);
      const status=run?'Crew assigned':slot.branch?'Choose a route':'Incoming call';
      const entry=slip(L.channels[i]+' · '+status,call.title,call.caller+' · '+voice(call.intro),
        slot.branch&&call.first[3],slot.misses>0&&'The last crew turned back. The caller is still on the line.');
      entry.go=go('line',String(i),'Open '+L.channels[i]);
      entries.push(entry);
    });
    for(const [id,entry] of Object.entries(album)){
      const call=L.story(id),count=earned(entry.ends);
      if(!call||!count)continue;
      endings+=count;
      const item=slip('Postcard · '+call.caller,call.title,voice(call.intro),call.first[3]);
      call.routes.forEach(([title,,,,ending],i)=>{
        if(entry.ends[i])item.lines.push(title+' — '+ending);
      });
      item.go=go('postcard',id,'See postcard');
      entries.push(item);
    }
    return {entries,status:endings+' / '+window.VacancyCalls.length*2+' endings',
      lead:'Three phones ring at the motel. The first trip tells you what’s wrong. The second decides how it ends. When a caller rings again, both versions can live in the album.',
      next:go('line',String(Math.max(0,focus)),'Answer the Night Line')};
  }

  function county(s){
    const t=s.colony.town,entries=[];
    const pass={held:'The crew brought the list to the motel. The ferry keeper is waiting to hear what we’ll do.',
      keep:'The motel kept the list. The ferry keeper lost a little trust in us.',return:'We gave the list back. The ferry keeper offered a water run from Six Bells.'};
    if(pass[t.passbook])entries.push(slip('Six Bells','The passenger list',pass[t.passbook]));
    for(const [id,[title,left,right,one,two]] of townChoices){
      const answer=t.decisions[id];
      if(!answer)continue;
      entries.push(slip(answer==='open'?'Waiting at the bar':'Club decision',title,
        answer==='open'?left+' or '+right+'?':answer==='favor'?left+'. '+one:right+'. '+two));
    }
    for(const m of W.missions){
      // Only a completed visit changes standing. Overheard rumours alone
      // must not reveal the resolution or imply that a lead was followed.
      if(m.faction!=='town-0'&&m.ending&&t.standing[m.faction]>0)
        entries.push(slip('Visited · '+m.location,m.name,m.ending));
    }
    const leads=W.missions.filter(m=>t.leads[m.id]>s.minute||s.runs[m.id]);
    for(const m of leads){
      const entry=slip(s.runs[m.id]?'Crew assigned':'Lead · until '+E.clock(t.leads[m.id],s),m.name,m.description);
      entry.go=go('mission',m.id,'Review job');
      entries.push(entry);
    }
    for(const item of [...t.heard].sort((a,b)=>b.minute-a.minute))
      entries.push(slip(item.status+' · '+E.clock(item.minute,s),item.from+' / '+item.to,window.VacancyCountyProse.evidence(item),'Source · '+item.source));
    return {entries,next:go('hub-place','bar','Visit The Ice Machine'),status:t.heard.length+' field notes',
      lead:'People trade news at the diner bar. A lead gives the crew somewhere to go. A field note tells you who saw what, and how much of it we could verify.'};
  }

  function guestbook(s){
    const entries=[];
    for(const record of s.stays.signed){
      const letter=inn.stays.find(v=>v.id===record.id);
      const reply=letter?.answers[record.choice];
      if(reply)entries.push(slip('Day '+record.date+' · Signed by '+record.by,letter.title,voice(letter.letter),voice(reply[0]),reply[1],'Left behind · '+letter.keepsake));
    }
    const letter=window.VacancyStays.current(s);
    if(letter)entries.push(slip('At the desk',letter.title,voice(letter.letter),...s.stays.credits.map(c=>'Day '+c.date+' · '+c.label)));
    return {entries,status:s.stays.signed.length+' / '+inn.stays.length+' letters signed',
      lead:letter?'A guest left a request. Help twice and one person at the motel can sign the reply for everyone.':
        s.stays.opens?'The last guest checked out. The next letter arrives '+E.clock(s.stays.opens,s)+'.':'The last guest checked out. The clerk kept their letters and the things they left behind.',
      next:go('spare','stays','Read the guestbook')};
  }

  function people(s,p){
    const book=window.VacancyStaff.state(p),entries=[];
    for(const w of [...book.people,...book.alumni,...book.memorial]){
      if(w.history<3)continue;
      const bio=chapter.people.find(v=>v.id===w.portrait);
      const role=inn.roleNotes[w.trade];
      const named=bio&&w.name===bio.name;
      const patch=w.history>=10;
      const lines=named&&patch?inn.tenDutyScenes[w.portrait]||[]:[];
      entries.push(slip(w.trade+' · '+w.history+' duties',w.name,named?voice(bio.memory):role?.memory,patch&&role?.patch,...lines));
    }
    for(const r of book.memorial)entries.push(slip('In memory · '+E.clock(r.minute,s),r.name,'The clerk put the key back on its hook. The name stays in the register.'));
    return {entries,status:book.people.length+' on staff',lead:'After three completed duties, a worker shares a memory. After ten, they earn a service patch. These pages belong to your room key.',next:go('spare','staff','My people')};
  }

  function watch(s){
    const t=s.colony.town,entries=[];
    if(s.north?.yard){
      const book=window.VacancyRaids.archive(s);
      if(book.won)entries.push(slip('Yard 17','First victory',yard.won));
      for(const [index,pick] of Object.entries(book.files)){
        const route=yard.routes[Math.floor(Number(index)/3)];
        const scene=route?.encounters[Number(index)%3];
        const choice=scene?.choices[pick];
        if(choice)entries.push(slip('Yard 17 · '+route.name,scene.title,scene.scene,choice.label+'. '+choice.end));
      }
    }
    for(const r of s.reports){
      if(!r.raidResult||r.site==='yard-17')continue;
      const site=window.VacancyRaidStories[r.site];
      const lines=[];
      for(const trail of r.raidResult.trails||[]){
        const scene=site?.routes[trail.route]?.encounters[trail.variant];
        const choice=scene?.choices[trail.choice];
        if(choice)lines.push(trail.name+' · '+choice.label+'. '+choice.end);
      }
      entries.push(slip(E.clock(r.minute,s)+' · '+r.outcome,r.title,site?.intro,...lines,report(r)));
    }
    return {entries,status:t.defense?'Motel under attack':t.raid?'Raid underway':s.north?.yard?Object.keys(t.yard?.files||{}).length+' / 9 yard records':'Motel watch',
      lead:'When a patrol follows a crew home, the motel has to hold the gate. Out on a raid, each team brings back its own account of the route.',
      next:go('raids',t.defense?.id||t.raid?.id||'','Open county raids')};
  }

  function suitcase(s,p){
    const pages=window.VacancyDeskUI.pages(p);
    return {entries:pages.map((line,i)=>slip('Your front desk log','Page '+(i+1),line)),
      lead:pages.length===12?'The last letter is in the case. Read the clerk’s notes from the beginning.':
        'There’s a red suitcase in the lost property cupboard. Fill a card with three different front desk stamps to get another page.',
      status:pages.length+' / 12 pages',next:window.VacancyDesk.open(s,p)?go('desk','','Work the front desk'):go('nav','board','See the Board')};
  }

  const sections=[
    ['motel','The motel','motel',motel],
    ['north','North Road','mile-nine',north],
    ['line','Night Line','ferry',calls],
    ['county','County leads','county',county],
    ['suitcase','The red suitcase','register',suitcase],
    ['stays','Guestbook','diner',guestbook],
    ['people','Staff memories','crew',people],
    ['watch','Raids & defense','gate',watch]
  ];
  function book(s,member){
    const p=s.survivors.find(v=>v.id===member);
    const spare=window.VacancySpareUI.enabled(s,p);
    const topics=sections.filter(([id])=>{
      if(id==='line')return !!s.colony.line;
      if(id==='suitcase')return !!p&&!!s.colony.frontDesk;
      if(['north','stays','people'].includes(id))return spare;
      return true;
    }).map(([id,title,art,read])=>({id,title,art,...read(s,p)}));
    const byId=Object.fromEntries(topics.map(x=>[x.id,x]));
    const {colony:c}=s;
    const reports=history(s);
    const stranded=s.survivors.some(v=>v.condition==='Stranded');
    const pending=c.line?.channels.find(x=>x.branch);
    const focus=!p||p.condition==='Lost'||stranded||c.displaced?byId.motel:
      c.town.defense?byId.watch:byId.north&&!p.north?.matched?byId.north:pending?byId.line:byId.county;
    const next=!p?go('create','','Sign the register'):p.condition==='Lost'?go('my-character','','See your room key'):
      focus.next;
    const opening=!reports.length&&c.settlement===1&&!stranded&&!c.displaced&&!c.town.defense&&
      !c.lastHaul&&!c.garden&&!c.battery&&!c.van&&!c.filter&&!s.north?.deadline&&!s.stays?.signed?.length&&
      !c.town.visits&&!c.line?.channels.some(v=>v.cleared||v.branch);
    const lead=focus===byId.line?'The crew answered “'+L.story(pending.call).title+'”. One more trip will decide how the story ends.':focus.lead;
    return {topics,byId,reports,next,focus,opening,lead};
  }
  window.VacancyStory={book,report,category};
})();
