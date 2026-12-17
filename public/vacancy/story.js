// A reading of the authenticated snapshot. No second save, guessed chronology or
// shared identity by display name. A room key keeps its own correspondence.
(() => {
  'use strict';
  const E=window.ColonyEngine, W=window.VacancyWorld, L=window.VacancyLine;
  const {chapter,homecoming,inn,yard}=window.VacancySpareData;
  const lastCall=window.VacancyLastCall;
  const missions=new Map(E.MISSIONS.map(m=>[m.id,m]));
  const voice=text=>'“'+text+'”';
  const go=(action,id,label)=>({action,id,label});
  const slip=(label,title,...lines)=>({label,title,lines:lines.filter(Boolean)});
  const earned=ends=>ends?.filter(n=>n>0).length||0;
  const townChoices=Object.entries(W.decisions);

  // Each caller hears about the setback. The first reply must leave the
  // discovery for a successful trip. The two later replies leave both routes open.
  const callbacks={
    lunchpail:[
      'I counted the spoons again while you were out. Eleven. Whoever eats out of that pail must set a pretty long table.',
      'Leave the stove on this bank for now. I’ll put a brick under that short leg before we try again.',
      'The stockmen say they’re booked solid. I can see three cows from here. I’ll have another word.'
    ],
    doublebill:[
      'Try the cutting room again when you’ve had a rest. I’d like to see who caught the bouquet.',
      'The bulb went out just as Daddy took my arm. Save me that seat on the aisle, will you?',
      'Put the lid back on the tin for tonight. I nearly gave the Wilkes boys somebody else’s mother.'
    ],
    shoes:[
      'Come down off that ladder. I can do a day’s business in left boots if I’m careful who I ask.',
      'There’s the first clerk back already. Leave the pairs where they are. I’ll remember where we got to.',
      'I heard the chime too. Trouble is, the clerks didn’t. The leather’s still here.'
    ],
    foulball:[
      'Lost sight of second base about the same time I lost sight of you. Glad you made it off the field.',
      'The ditch filled in behind you. Bea’s put a lantern in the tree where she wants the water to come out.',
      'All I got out of that fountain was a mouthful of rust. I’ll shut it off down here.'
    ],
    duet:[
      'Put the fork in your pocket. You need both hands on that ladder. I can hold the train.',
      'He heard the crowd and couldn’t get a breath. Next time we’ll start in the waiting room, just the two of us.',
      'The chapel wants Sundays off the repair schedule. Give me till I find a pencil.'
    ],
    drip:[
      'Turn your set down a little. I can hear that whistle coming back at me through your end of the phone.',
      'The station manager wants to know if they can do the tune in thirty seconds. I said I’d ask.',
      'Stop pulling. Something down there’s pulling back. Let them get to sleep first.'
    ],
    saucers:[
      'I swept up the pieces. Bring me another cup when you can. Even one without a handle will do.',
      'Hear that little ping? That’s a crack. We’ll have to let the next batch cool slower.',
      'The tall ones keep folding at the waist. I’ll work that clay back into a ball.'
    ],
    wakecall:[
      'The wire disappears behind the plaster, does it? I’ve still got the floor plan somewhere under this desk.',
      'Good thing you waited. There was one more bell down by the sheds. I’ll stay up with you.',
      'Anybody on the hotel switchboard could still hear us. I pulled the plug before we said any names.'
    ],
    afloat:[
      'I saw you throw that rope. Would’ve been a fine catch if the kitchen had stayed put.',
      'The post came right out again. This time we’ll dig down till we hit gravel.',
      'The pilots waved us off the shoal. One of them’s still holding his bowl.'
    ],
    linen:[
      'Leave the skylight be for a minute. There’s something caught in the hinge and I’d hate to tear it.',
      'The wheels won’t turn. I’ve got the stationmaster down here in his good suit looking for the brake.',
      'That cart shakes too much on the sleepers. I’ll borrow a quilt from the guard.'
    ],
    knuckles:[
      'Bring the kettle back another day, dear. I can’t have the whole diner going without tea on my account.',
      'They’ll give him a table if we find him the floor to put it on. I’ll ask the flower man.',
      'He was here all right. Took one look at the clerk’s bicycle and ran. We’ll wait till she goes home.'
    ],
    stars:[
      'I’ve got you back on the pavement and all your buttons still on. That’s good enough for tonight.',
      'They picked every last hook off the curtain and left us the cloth. Clever little thieves.',
      'The benches slide downhill. Best leave the kids on the ground till we can fix that.'
    ],
    static:[
      'I heard you on the bridge for half a second. Then the rain came through again, loud as a tin roof.',
      'That drum’s too narrow. Half the water’s still landing on the radio.',
      'The toll clerk found us on the new frequency. Nobody talk till I find another one.'
    ],
    glove:[
      'If you see him among the pears again, look which hand he’s got behind his back.',
      'He gave the new mitt a good long sniff and dropped it. Lu reckons it needs breaking in.',
      'Still in the thumb, every last one of them. I’ll rub a little wax inside the box.'
    ],
    greenrow:[
      'You can see the light from the road again. I’ll leave the key in the lock for you.',
      'The wind got under the first sheet. The potter and I are sitting on the rest.',
      'Leave the glass where it is. You can hear them through the soles of your shoes when they’re that angry.'
    ],
    forward:[
      'The clerk held out her hand for my guest list. I shook it. Bought us a little time.',
      'The stallholder wanted a name for the ledger. I took the cards back.',
      'She heard somebody breathing on the other extension. We hung up before he answered.'
    ],
    ashes:[
      'There’s a man with a clipboard at the flour car. I’ll let you know when he moves along.',
      'The foreman gave us ten minutes between trains. I asked him how he likes his bread.',
      'That flatcar’s spoken for. Some fellow’s got a whole house coming through on it.'
    ],
    bushel:[
      'Don’t go back on those boards yet. I just put my foot through one clear up to the knee.',
      'The first two posts sank out of sight. I’ve got a longer pair coming up from the wharf.',
      'Turns out the spot by the door belongs to the egg man. I’ll see what he’d take for it.'
    ],
    regatta:[
      'Couldn’t get up the bank either, could you? I’m still pouring river out of my shoes.',
      'They want paper with a seal on it. I can stamp a few sheets if you can keep my boss talking.',
      'There’s a plug missing from the trough. All the boats went down the drain in a neat little line.'
    ],
    pearbell:[
      'I can hear the bell again. Whatever’s ringing it has more wind than either of us.',
      'The gate man says he can’t hear a thing over the carts. I’ll have him come stand where I stand.',
      'The herd went round the end of the fence. Straight through the pears, single file.'
    ],
    porch:[
      'That street’s on the old chart somewhere. Fold it the other way. There’s half the town on the back.',
      'The boat lamp went out halfway past the church. I left the porch light on.',
      'The county wants a house number for the light. Give me a minute. I used to deliver their mail.'
    ],
    caption:[
      'I saved your stub. You can come back in on the same ticket. I won’t tell you how it ends.',
      'She got as far as the first kiss before the back row started yelling that they couldn’t hear.',
      'The cloth jammed just when he opened the letter. You never heard such a racket in a picture house.'
    ],
    halftime:[
      'She’s still listening. Every so often she holds the other earpiece out for you.',
      'Somebody on the line started reading names off a program. Coach cut the sound in time.',
      'That cart won’t go through the ward door. We’ll have to carry the reels in one at a time.'
    ],
    icebox:[
      'Leave the block on the dock. I’ve got a pan under it in case anything falls out.',
      'The owner’s holding the suite for a wedding. I asked him which year.',
      'The fan turned once and threw a belt. I’ll prop the door open till we get another.'
    ]
  };

  function decision(n){
    if(n.ending==='allied')return 'The motel offered shelter.';
    if(n.ending==='hostile')return 'The motel closed its gate.';
    const votes=n.counts;
    if(!votes?.trade&&!votes?.shelter&&!votes?.close)return 'No ballots came in. The motel stayed open for trade.';
    if(votes.trade>votes.shelter+votes.close)return 'The motel voted to trade. The families needed beds elsewhere.';
    return 'Neither shelter nor a closed gate had enough votes. The motel stayed open for trade.';
  }

  // Map by stable job and outcome, never by today's world state. The same
  // scene reads the same way in a postcard, a report or the story book.
  function report(r,s){
    const m=missions.get(r.missionId);
    if(r.missionId==='stays'&&r.outcome==='Answered'){
      // Each guest signs once. A matching title AND keepsake link an old
      // receipt to its signed choice, independent of today's guest.
      const stay=inn.stays.find(x=>x.title===r.title&&r.tokens?.includes(x.keepsake));
      const signed=stay&&s?.stays?.signed.find(x=>x.id===stay.id);
      const answer=signed&&stay.answers[signed.choice];
      if(answer)return voice(answer[0])+' '+answer[1];
    }
    const account=r.raidResult&&window.VacancyRaidStories[r.site];
    if(account){
      const damage=r.tokens?.some(item=>item.startsWith('Depot broken'))?' Bob finds the loading doors torn off their hinges.':'';
      return (r.outcome==='Failure'?account.lost:account.won)+damage;
    }
    if(m?.line){
      const call=L.story(m.line);
      if(r.outcome==='Failure'){
        const message=callbacks[m.line]?.[m.stage];
        return message?voice(message)+' — '+call.caller:r.story;
      }
      if(r.outcome?.endsWith('success')){
        const replay=r.tokens?.includes('Replay · First trip')||r.tokens?.includes('Return visit · '+m.name);
        return (replay?'Replay · ':'')+(m.stage?call.routes[m.stage-1][4]:call.first[3]);
      }
    }
    if(r.missionId==='north'){
      if(r.outcome==='Voting open')return 'Eight families are sleeping in the Marigold greenhouses. Della Shaw wants to know if we can take them in. '+voice(chapter.story.meeting);
      if(r.outcome==='Voting closed')return homecoming.opening.after;
    }
    if(r.missionId==='spillway'&&r.outcome==='Failure'){
      return r.story.replace('The beast returns before the intake can be opened.', 'The beast returns before the crew can reach the crates.');
    }
    if(r.outcome==='Complete'){
      switch(r.missionId){
        case 'cistern':
          if(r.firstPail)return 'Bob carries the first pail straight to the stove. The boy wakes to the smell of soup. He takes a spoonful, blows on the next one and offers it to his mother.';
          return 'The last pail runs clear. Bob takes it straight to the stove. By the time the crew gets the lids back on the barrels, the windows of the diner have steamed up.';
        case 'garden':
          if(r.tokens?.includes('Garden 1/2'))return 'The first bed takes up the shallow end. Bob leaves the depth marker showing. “I want to see how tall the beans get.”';
          if(r.tokens?.includes('Garden 2/2'))return 'A plank bridges the two beds. The first shoots are up. Bob kneels on the plank to count them.';
          break;
        case 'install': return 'The van turns over on the second try. Across the courtyard a curtain lifts, then another. Bob leaves it running just long enough for the cook to come out and hear it.';
        case 'pantry': return 'Rain taps at the pantry door. The flour sack beside it stays dry.';
        case 'meal': return 'The cook fills a row of jars with hot stew and wraps each one in a dish towel. “Bring the jars back. We’re down to six.”';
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
    const entries=[slip('Before the first shift','The last key',...lastCall.prologue)];
    if(p)entries.push(slip('Your first night','The end rooms',...lastCall.key));
    entries.push(slip('Bellwether County','The returns counter',...lastCall.county));
    if(c.settlement>1)entries.push(slip('Motel '+c.settlement,'A different stretch of road',
      'The water took the rooms. The county book came with us. Bob keeps it on the top shelf now.'));
    if(c.lastHaul!=null)entries.push(slip('Courtyard','Clean water','The crew strained the rainwater for the diner. Bob chalked the haul on the barrels.'));
    if(c.garden)entries.push(slip('Courtyard',c.garden===1?'The shallow end':'The pool garden',
      c.garden===1?'The first bed is in. There’s space for another beside the ladder.':'The cook picks greens from the old swimming pool. Both beds are producing.'));
    if(c.van||c.battery)entries.push(slip('County depot','A battery for the van',
      c.van?'The crew fitted the battery. Now the operator at Six Bells sets an extra crate aside when the van comes in.':
        c.batteryDryAt>s.minute?'The battery made it back wet. The garage can fit it at '+E.clock(c.batteryDryAt,s)+'.':'The battery is dry. The van is still waiting for someone to fit it.'));
    if(c.filter)entries.push(slip('Pumping station','Beyond the intake',
      'The filter is running. The crew can now reach the old service tunnel through the spillway.'));
    const missing=s.survivors.filter(x=>x.condition==='Stranded').sort((a,b)=>a.rescueBy-b.rescueBy);
    for(const person of missing)entries.push(slip(E.windowFor(s,'rescue').open?'Rescue needed':'Rescue status',person.name+' is still out there',
      'The crew marked the broken crossing. '+window.VacancyGuidance.rescueTime(s)));
    const next=missing.length?go('mission','rescue','See the rescue'):c.displaced?go('mission','resettle','Find shelter'):go('ledger','tonight','Motel status');
    return {entries,next,status:c.displaced?'Shelter lost':missing.length?(E.windowFor(s,'rescue').open?'Rescue needed':'Rescue status'):c.shelter+'/5 shelter',
      lead:!p?'There’s a place for you in the register.':c.displaced?'The rooms have flooded. The crew needs a new place to sleep.':
        missing.length?'Someone is missing at roll call.':E.night(s).short?'The storeroom will come up short tonight.':'Tonight’s bill is covered with what we have.'};
  }

  function north(s,p){
    const n=s.north, me=p?.north||{}, story=chapter.story, end=chapter.endings[n.ending];
    const entries=[slip('The ferry schedule','A tape from Inez Vale',homecoming.opening.free,voice(homecoming.opening.firstWords))];
    if(me.stop||me.ticket||p?.staff?.ticket||p?.staff?.radio||end){
      entries.push(slip(end&&!me.stop?'From the desk':'Your route book','Mile 9',story.intro,voice(story.call),
        (me.ticket||end)&&story.ticket+' '+story.times.join(' · ')));
    }
    const answer=window.VacancyNorth.option(me.answer);
    if(me.ticket||n.deadline)entries.push(slip('Marigold','Rooms for the families',
      me.ticket&&story.meetingPlace,story.families,story.driver,voice(story.meeting),
      n.deadline&&'The clerk passed a ballot around the motel. Anyone could answer Della. Only the survivors here when the vote opened could cast a ballot.'));
    const vote=chapter.votes.find(v=>v.id===me.vote);
    if(answer){
      entries.push(slip('Your conversation','What you told Della',voice(answer.line),'Della said, '+voice(answer.reply),
        me.apology&&(answer.id==='demand'?homecoming.closing.apology:homecoming.closing.withdrawal)));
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
      const entry=slip('Letter from '+row.voice+' · '+E.clock(n.mail[row.id],s),row.label,lastCall.between[row.id],voice(row.body),
        reply?'Your reply · '+voice(reply[0]):end?'Filed without a reply.':'You can still write back.',reply?.[1]);
      if(!reply&&!end)entry.go=go('road-page','mail:'+row.id,'Read and reply');
      entries.push(entry);
    }
    if(end){
      const result=slip('Club decision','The vote and the last bus',
        n.counts&&'Shelter '+n.counts.shelter+' · Trade '+n.counts.trade+' · Close the gate '+n.counts.close,
        decision(n),lastCall.decisionBridge,voice(story.last),story.loss,...lastCall.walk,story.reveal,homecoming.closing.safe,lastCall.vigil,
        end.body,end.speaker+' · '+voice(end.first),end.permanent);
      result.sealed=true;
      result.go=go('road-page','decision','Review the vote');
      entries.push(result);
      if(answer){
        const entry=slip('Under your key','A note from Della',chapter.personal[String(me.trust)],(answer.id!=='demand'||!me.apology)&&answer.callback);
        entry.go=go('story','letters/della','Read Della’s letter');
        entries.push(entry);
      }
      if(me.matched){
        const evidence=homecoming.outcome[n.ending];
        const entry=slip('Your evidence',evidence.keepsake,end.evidence,n.ending==='allied'&&homecoming.closing.coat,evidence.visit,evidence.morning);
        entry.go=go('story','letters/clue','Read the follow-up');
        entries.push(entry);
        if(me.relief)entries.push(slip('Your message','Mercy Hill',homecoming.closing.relief));
        for(const w of inn.witness)if(me.punches?.includes(w.id)||(w.id==='marta'&&me.aid?.status==='delivered'))
          entries.push(slip(w.name,w.item,w.line));
      }
      if(n.yard){
        const record=slip('Club record','Yard 17',lastCall.yardLead,story.yard,voice(homecoming.closing.witness));
        record.sealed=true;
        record.go=go('road-page','yard','Open the yard account');
        entries.push(record);
      }
      if(me.matched){
        const ending=slip('Epilogue · Six pages','The roll call',
          'Inez knows where the second punch came from. Stay at the desk to hear who answered the clerk.');
        ending.go=go('road-page','last:0','Read the ending');
        entries.push(ending);
      }
    }
    return {entries,...northStep(s,p)};
  }

  // The map and the register follow the same member's place on the road.
  // A club vote, a personal reply and a held crate can all be at different stages.
  function northStep(s,p){
    const n=s.north, me=p.north||{}, end=n.ending, answer=me.answer, vote=chapter.votes.find(v=>v.id===me.vote);
    const traced=me.stop||p.staff?.ticket||p.staff?.radio;
    let next=go('spare','north',end?'Open the register':
      answer?'Read the correspondence':me.ticket?'Meet Della':traced?'Check the fare':'Open the route book');
    const deadline=n.deadline?E.clock(n.deadline,s):'';
    const due=answer&&!end&&homecoming.middle.find(row=>n.mail[row.id]<=s.minute&&me.letters?.[row.id]==null);
    const held=window.VacancyNorth.held(p);
    if(end&&me.matched)next=go('road-page','yard','Hear the roll call');
    else if(!end&&held)next=go('road-page','relief','Review your promise');
    else if(!end&&answer&&me.eligible&&!vote)next=go('road-page','ballot','Review voting choices');
    else if(due)next=go('road-page','mail:'+due.id,'Read the letter');
    const ballot=vote?'You voted to '+vote.label.toLowerCase()+'. You can change your vote until '+deadline+'.':
      !me.eligible?'The vote began before you arrived. You can still '+(answer?'exchange letters with':'follow the tape and speak to')+' Della until '+deadline+'.':
      answer?'Della has your reply. Will the motel take in all eight families? Cast your vote by '+deadline+'.':
        'Eight families need beds. '+(!me.ticket?'Follow the call, then answer':'Answer')+' Della and vote by '+deadline+'.';
    const lead=end?me.matched?'The clerk kept the tape from Yard 17. Stay for the roll call to hear the end of North Road. No raid required.':
      decision(n)+' Play Della’s last call and follow the tracks back to Marigold. Look for “'+homecoming.outcome[end].action+'” in the register.':
      held?'Marta is waiting for the '+held+' you set aside. Deliver it by '+deadline+' or it goes back in your pack.'+
        (me.eligible&&!vote?' You still need to cast a separate vote by then.':''):
      due&&(vote||!me.eligible)?due.voice+' left a letter under your key. You can reply until '+deadline+'.':
      n.deadline?ballot:
      me.ticket?'Eight families are sleeping in the greenhouses. Your reply to Della opens a vote at the motel. You’ll cast your ballot separately.':
      traced?'The call came from the shelter at Mile 9. Check the fare to find out where the caller’s headed.':
        'Inez left a tape at the desk. Find the stop you hear on it to learn who needs a room. You can listen here without taking a ferry shift.';
    return {next,status:me.matched?'Epilogue · The roll call':window.VacancyNorth.label(s,p),lead,waiting:!!(answer&&!end&&!held&&!due&&(!me.eligible||vote))};
  }

  const routeAvailable=s=>slot=>slot.branch&&!L.jobs(slot.call).some(m=>s.runs[m.id]);
  function calls(s){
    const {channels,album}=s.colony.line,entries=[];
    let endings=0;
    const focus=channels.findIndex(routeAvailable(s));
    channels.forEach((slot,i)=>{
      const call=L.story(slot.call);
      if(!call)return;
      const run=L.jobs(slot.call).find(m=>s.runs[m.id]);
      const status=run?'Crew assigned':slot.branch?'Choose a route':'Incoming call';
      const greeting=window.VacancyCallerMemories.reply(call.id,album[call.id]);
      const entry=slip(L.channels[i]+' · '+status,call.title,
        greeting&&call.caller+' called back. '+voice(greeting),
        (greeting?'Original call':call.caller)+' · '+voice(call.intro),
        slot.branch&&call.first[3],slot.misses>0&&'The last crew turned back. The caller is still on the line.');
      entry.go=go('line',String(i),'Open '+L.channels[i]);
      entries.push(entry);
    });
    for(const page of window.VacancyLineUI.epilogues(s)){
      const entry=slip(page.label,page.title,...page.lines);
      entry.go=go('album',String(page.ch),'Open postcards');
      entries.push(entry);
    }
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
      lead:'The first trip opens two routes. The crew picks one for the return trip. When the caller rings again, you can try the other route and keep both endings.',
      next:go('line',String(Math.max(0,focus)),'Answer the Night Line')};
  }

  function county(s,p){
    const t=s.colony.town,entries=[];
    const attribution=row=>row&&E.clock(row.minute,s)+' · '+W.signedBy(row,p);
    const latest=t.passbook&&t.passbooks?.[0]?.choice===t.passbook?t.passbooks[0]:null;
    const pass={held:'The crew brought the list to the motel. The ferry keeper is waiting to hear what we’ll do.',
      keep:'The motel kept the list. The ferry keeper lost a little trust in us.',return:'We gave the list back. The ferry keeper offered a water run from Six Bells.'};
    if(pass[t.passbook]){
      const entry=slip('Six Bells','The passenger list',pass[t.passbook],attribution(latest));
      if(t.passbook==='held')entry.go=go('hub-place','bar','Decide at The Ice Machine');
      else entry.go=go('story','letters/list-'+t.passbook,'Read the ferryman’s note');
      entries.push(entry);
    }
    for(const [id,[title,left,right,one,two]] of townChoices){
      const answer=t.decisions[id];
      if(!answer)continue;
      const entry=slip(answer==='open'?'Waiting at the bar':'Club decision',title,
        answer==='open'?left+' or '+right+'?':answer==='favor'?left+'. '+one:right+'. '+two,
        attribution(t.signatures?.[id]));
      entry.go=answer==='open'?go('hub-place','bar','Decide at The Ice Machine'):go('story','letters/'+id,'Read the reply');
      entries.push(entry);
    }
    const previous=(t.passbooks||[]).slice(latest?1:0);
    if(previous.length)entries.push(slip('Six Bells · Earlier crossings','Passenger lists',
      ...previous.map(row=>attribution(row)+' · '+(row.choice==='keep'?'Kept the list. 2 personal scrap, −1 ferry trust.':'Returned the list. +1 favor, +1 ferry trust.'))));
    for(const m of W.missions){
      // Only a completed visit changes standing. Overheard rumours alone
      // must not reveal the resolution or imply that a lead was followed.
      if(m.faction!=='town-0'&&m.ending&&t.standing[m.faction]>0)
        entries.push(slip('Visited · '+m.location,m.name,m.ending));
    }
    const leads=W.missions.filter(m=>t.leads[m.id]>s.minute||s.runs[m.id]);
    for(const m of leads){
      const seat=E.windowFor(s,m.id);
      const entry=slip(seat.open?'Sign up by '+E.clock(seat.last,s):
        'Crew assigned · Back '+E.clock(seat.back,s),m.name,W.brief(s,m));
      entry.go=go('mission',m.id,'Review job');
      entries.push(entry);
    }
    for(const item of [...t.heard].sort((a,b)=>b.minute-a.minute))
      entries.push(slip(item.status+' · '+E.clock(item.minute,s),item.from+' / '+item.to,window.VacancyCountyProse.evidence(item),'Source · '+item.source));
    return {entries,next:go('hub-place','bar','Visit The Ice Machine'),status:t.heard.length+' field notes',
      lead:'People trade news at the diner bar. A lead gives the crew somewhere to go. A field note tells you who saw what, and how much of it we could verify.'};
  }

  function guestbook(s,p){
    const entries=[];
    for(const record of s.stays.signed){
      const letter=inn.stays.find(v=>v.id===record.id);
      const reply=letter?.answers[record.choice];
      if(reply){
        const entry=slip('Day '+record.date+' · Signed by '+W.signedBy(record,p),letter.title,voice(letter.letter),'The motel replied, '+voice(reply[0]),reply[1],'Left behind · '+letter.keepsake);
        if(window.VacancyStaysUI.letterBack(record))entry.go=go('story','letters/guest-'+record.id,'Read their letter');
        entries.push(entry);
      }
    }
    const finale=window.VacancyStaysUI.finale(s);
    if(finale)entries.push(slip('After the last stay',finale.title,...finale.lines));
    const stays=window.VacancyStays;
    const letter=stays.current(s);
    const remaining=stays.remaining(s);
    const waiting=letter&&Object.values(s.staff?.stays||{}).includes(letter.id);
    if(letter)entries.unshift(slip('At the desk',letter.title,voice(letter.letter),...s.stays.credits.map(c=>'Day '+c.date+' · '+c.label)));
    const ready=!!(letter&&!remaining&&!waiting&&!s.colony.displaced);
    return {entries,status:s.stays.signed.length+' / '+inn.stays.length+' letters signed',
      ready,lead:finale?'Marian came back to the diner. Read the last page to see where your three replies led.':
        !letter?s.stays.opens?'The next guest arrives '+E.clock(s.stays.opens,s)+'.':'The last guest checked out. The clerk kept their letters and the things they left behind.':
        remaining===2?'Help the guest twice. Then one free survivor signs a reply for the whole motel.':
        remaining?'One errand still needs a crew. Check the guest’s letter to see which shifts count.':
        waiting?'The clerk is waiting for the last staff slip before anyone can sign.':
        s.colony.displaced?'Find dry rooms before signing the guestbook.':'Both errands are done. A free survivor can sign the reply for everyone.',
      next:go('spare','stays','Read the guestbook')};
  }

  function people(s,p){
    const book=window.VacancyStaff.state(p),entries=[];
    for(const w of [...book.people,...book.alumni,...book.memorial]){
      if(w.history<3)continue;
      const {memory,scene,patch,exchange}=window.VacancyStaffUI.memory(w);
      entries.push(slip(w.trade+' · '+w.history+' duties',w.name,memory,scene,patch,...exchange));
    }
    if(book.parcel)entries.push(slip('Mile 9',inn.parcel.name,book.greenhouse?inn.parcel.success:inn.parcel.empty));
    if(book.coat)entries.push(slip('Bus lot','The driver’s coat',
      book.lotDay!=null&&'The clerk copied the number on the tag inside the sleeve.',inn.red.success));
    else if(book.lotDay!=null)entries.push(slip('Bus lot','The room tag',inn.red.first));
    for(const r of book.memorial)entries.push(slip('In memory · '+E.clock(r.minute,s),r.name,'The clerk put the key back on its hook. The name stays in the register.'));
    return {entries,status:book.people.length+' on staff',lead:'A worker shares a memory after three successful duties. At six, there’s another story. At ten, they earn a service patch.',next:go('spare','staff','My people')};
  }

  function watch(s){
    const t=s.colony.town,entries=[];
    if(s.north?.yard){
      const book=window.VacancyRaids.archive(s);
      const closing=lastCall.archive(s);
      if(closing)entries.push(slip('Yard 17 · All nine files',closing.title,...closing.lines));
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
    const pending=c.line?.channels.find(routeAvailable(s));
    const road=byId.north&&!p.north?.matched?byId.north:null;
    const focus=!p||p.condition==='Lost'||stranded||c.displaced?byId.motel:
      c.town.defense?byId.watch:road&&!road.waiting?road:byId.stays?.ready?byId.stays:
      pending?byId.line:road||byId.county;
    const next=!p?go('create','','Sign the register'):p.condition==='Lost'?go('my-character','','See your room key'):
      focus.next;
    const opening=!reports.length&&c.settlement===1&&!stranded&&!c.displaced&&!c.town.defense&&
      !c.lastHaul&&!c.garden&&!c.battery&&!c.van&&!c.filter&&!s.north?.deadline&&!s.stays?.signed?.length&&
      !c.town.visits&&!c.line?.channels.some(v=>v.cleared||v.branch);
    const lead=focus===byId.line?'The crew answered “'+L.story(pending.call).title+'”. One more trip will decide how the story ends.':focus.lead;
    return {topics,byId,reports,next,focus,opening,lead};
  }
  window.VacancyStory={book,report,category,decision,northStep};
})();
