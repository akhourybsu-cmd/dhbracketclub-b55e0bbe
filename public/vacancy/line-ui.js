(() => {
  'use strict';
  const Line=window.VacancyLine, Requests=window.VacancyRequests;
  const art=(id,small=false)=>'<svg aria-hidden="true" class="'+(small?'phone-art':'line-art')+'" viewBox="0 0 '+(small?'64 64':'320 150')+'" preserveAspectRatio="xMidYMid slice"><use href="#nl-'+id+'"/></svg>';
  const unlocked=entry=>entry?.ends.filter(Boolean).length||0;
  const jobLink={camp:'View camp shifts',field:'View scouting jobs',flex:'View all assignments'};

  // A route can pay three favors on the same return. Make each source
  // visible before sign-up. Only a successful second trip fills a card.
  function reward(s,m){
    if(!m.stage)return 'Unlock two routes for the second trip';
    const entry=s.colony.line.album[m.line];
    const slot=s.colony.line.channels[m.channel];
    const prize=Line.story(m.line).routes[m.stage-1][5];
    const parts=[prize==='favor'?'1 favor':prize==='quiet'?
      '−1 notoriety, or 1 favor if none can be cleared'+(s.colony.town.defense?' (the patrol keeps its '+window.VacancyRaids.threshold+' marks)':''):
      '1 '+prize+' crate for the motel'];
    if(!entry)parts.push('New postcard');
    else if(!entry.ends[m.stage-1])parts.push('+1 favor for both endings');
    if((slot.cleared+1)%Line.decks[m.channel].length===0)parts.push('+1 favor for finishing the circuit');
    return parts.join(' · ');
  }

  // These pages stay true whichever route the crew chose first. The album
  // remembers distinct endings, not their order or who heard them.
  const notes=[
    [
      ['lunchpail','The twelfth spoon',
        'Remember the girl who brings her dad his dinner? She came running down the slip with a spoon. I told her I’d counted twice. Eleven spoons in the blue pail, one for each man.',
        '“I know,” she said. “This one’s yours.”'],
      ['forward','Many happy returns',
        'Marion Keyes brings a birthday card addressed to NIGHT SHIFT, CARE OF THE MOTEL. On the front, a kitten asleep across a switchboard.',
        '“Dad and I couldn’t agree on a birthday for you. We’ve picked today.”']
    ],
    [
      ['doublebill','Three steps',
        'There’s a jump in my wedding film. I get to the top of the church steps and I fly the last three.',
        'The boy in the booth offered to fix it. I told him to leave it. Every time we ran that film at home, my husband put out his hands to catch me.'],
      ['halftime','A word from our sponsor',
        'Lenny Price puts the girl in bed six on the phone. “We’re doing ads at half-time. Can we do one for the motel?”',
        'Bob starts to give her the number at the desk.',
        '“I know the number, Bob. I just called it. I need you to sing it.”']
    ],
    [
      ['porch','Across the cut',
        '“Every evening on my way down from the tower I flash my light twice. A woman across the cut flashes hers back. This morning I met her in the bread line.”',
        '“How’d you know it was her?” Bob asks.',
        '“She winked at me twice.”'],
      ['icebox','House rules',
        'Sal Kim sends over the ice crew’s new rules for the lunchroom, in case we’d like a copy.',
        'Wash your own cup. Leave the kettle full. A person asleep in the good chair is still using it.',
        'Bob underlines the last one and pins it above his folding chair.']
    ]
  ];
  const closing=[
    ['The other end of the line',
      'The phone rings while you’re fitting the last card into the album. Bob answers with a pencil ready. “What do you need, Inez?”',
      '“That’s what I was calling to ask you.”',
      'He runs the pencil down the list. Then he turns it over.',
      '“Company,” he says. “I’m here till six.”'],
    ['Outgoing',
      'The next time you hear Bob on the phone, he’s the one who dialed.',
      '“Nothing’s wrong, Inez. I had a good day and I thought I’d tell somebody.”',
      'Through the receiver you hear a chair scrape up close.',
      '“Start at breakfast.”']
  ];
  function epilogues(s){
    const album=s.colony.line?.album;
    if(!album)return [];
    const pages=[];
    // Repeated wins on one route never count as the other ending.
    for(const [tier,[title,...lines]] of closing.entries()){
      let all=true;
      for(const [ch,deck] of Line.decks.entries()){
        if(!deck.every(call=>unlocked(album[call.id])>tier)){all=false;continue;}
        const [art,name,...copy]=notes[ch][tier];
        const label=Line.story(art).caller+' · '+Line.channels[ch]+(tier?' endings':' circuit');
        pages.push({id:art,ch,label,title:name,lines:copy,art});
      }
      if(all)pages.push({id:'all-'+tier,ch:0,shared:true,label:tier?'All 48 endings':'All 24 callers',title,lines,art:'handset'});
    }
    return pages;
  }
  window.VacancyLineUI=(s,person,{esc,trigger,icon,fieldArt,duration,shiftTime,time:stamp})=>{
    const book=s.colony.line;
    const btn=(action,label,id,symbol='chevron',secondary=false)=>trigger(action,label,{id,icon:symbol,cls:secondary?'btn secondary':'btn'});
    const runFor=slot=>Line.jobs(slot.call).find(m=>s.runs[m.id]);
    const track=ch=>book.channels[ch];
    const count=()=>Object.values(book.album).reduce((a,b)=>a+unlocked(b),0);
    const onCrew=run=>run.crew.some(c=>c.playerId===person?.id);
    function channelLabel(ch){
      const slot=track(ch),job=runFor(slot);
      if(job){
        const run=s.runs[job.id];
        if(run.phase==='active')return 'Crew out';
        if(onCrew(run))return 'Signed up';
        return run.crew.length>=job.maxCrew?'Crew full':!person||window.ColonyEngine.canJoin(s,person.id,job.id)?'View crew':'Join crew';
      }
      if(s.colony.displaced)return 'On hold';
      return slot.branch?'Pick a route':slot.misses?'Try again':unlocked(book.album[slot.call])===2?'Replay':book.album[slot.call]?'Back on air':'New call';
    }
    function desk(){
      if(!book)return '';
      const waiting=book.channels.filter(slot=>slot.branch&&!runFor(slot)).length;
      const open=book.channels.filter(slot=>!runFor(slot)).length;
      const total=Requests.cards(s).reduce((a,c)=>a+c.completed,0);
      const recruiting=book.channels.filter(slot=>s.runs[runFor(slot)?.id]?.phase==='recruiting');
      const active=waiting?book.channels.findIndex(slot=>slot.branch&&!runFor(slot)):
        open?book.channels.findIndex(slot=>!runFor(slot)):book.channels.indexOf(recruiting[0]);
      const rings=s.colony.displaced?'On hold':waiting?waiting+(waiting===1?' route choice':' route choices'):open?open+(open===1?' call':' calls'):recruiting.length?recruiting.length+' forming':'Crews out';
      return '<div class="line-desk"><button type="button" data-action="line" data-id="'+Math.max(0,active)+'">'+
        art('handset',true)+'<span><strong>Night Line</strong><small>'+rings+'</small></span>'+icon('chevron')+'</button>'+
        '<button type="button" data-action="requests">'+fieldArt('journal')+'<span><strong>Requests</strong><small>'+total+' filled</small></span>'+icon('chevron')+'</button></div>';
    }
    function albumProgress(ch){
      const deck=Line.decks[ch];
      const ends=deck.map(call=>unlocked(book.album[call.id]));
      return ends.every(Boolean)?ends.reduce((n,v)=>n+v,0)+' / '+deck.length*2+' endings':
        ends.filter(Boolean).length+' / '+deck.length+' cards';
    }
    function dial(ch,action){
      return '<div class="line-dial" role="group" aria-label="Switchboard lines">'+Line.channels.map((channel,i)=>{
        return '<button type="button" data-action="'+action+'" data-id="'+i+'" aria-pressed="'+(i===ch)+'">'+
          '<i aria-hidden="true"></i>'+channel+'<small>'+(action==='album'?albumProgress(i):channelLabel(i))+'</small></button>';
      }).join('')+'</div>';
    }
    function picture(call,tag){
      return '<div class="line-print">'+art(call.id)+'<span>'+esc(tag)+'</span><h3>'+esc(call.title)+'</h3></div>';
    }
    function signal(m){
      const {mark,detail,clues,veteran,extra}=Line.signal(s,m);
      const effect=mark.stat?'+1 on the roll if anyone on this crew has '+mark.stat+' 2 or more.':
        mark.pair?'A two-person crew earns the motel 1 extra supply on success.':
        mark.clean?'A clean or exceptional success earns the motel 1 extra supply.':
        mark.rush?'':detail;
      const premium=extra?' '+(veteran?'Repeat call. ':'')+'Target +'+extra+'. On success each crew member gets '+extra+' extra scrap.':'';
      return '<div class="line-signal">'+icon('radio')+'<span><b>'+mark.name+'</b> · '+effect+premium+
        (clues?' The last crew turned back. Their trail gives this crew +'+clues+' on the roll.':'')+'</span></div>';
    }
    function memory(call){
      const line=window.VacancyCallerMemories.reply(call.id,book.album[call.id]);
      return line?'<p class="line-message line-memory"><b>'+esc(call.caller)+'</b> “'+esc(line)+'”</p>':'';
    }
    // A second crew can pick up the story from the Board without ever seeing the first trip.
    function transcript(call,includeReport=false,reply=''){
      return '<details class="project line-transcript" data-project="line-'+call.id+'"><summary>'+esc(call.caller)+
        (includeReport?' · Call and first trip':' · Read the original call')+'</summary><p class="line-message">“'+esc(call.intro)+'”</p>'+
        (includeReport?'<p class="line-message"><b>First trip</b> · '+esc(call.first[3])+'</p>':'')+reply+'</details>';
    }
    function incoming(call){
      const reply=memory(call);
      return reply?reply+transcript(call):'<p class="line-message"><b>'+esc(call.caller)+'</b> · “'+esc(call.intro)+'”</p>';
    }
    function brief(m){
      const call=Line.story(m.line);
      const message=m.stage?'<p class="line-message"><b>'+esc(call.caller)+'</b> · '+esc(m.description)+'</p>'+
        transcript(call,true,memory(call)):incoming(call);
      return message+signal(m);
    }
    function route(m){
      const run=s.runs[m.id],slot=track(m.channel),call=Line.story(m.line);
      const entry=book.album[m.line],ended=entry?.ends[m.stage-1];
      const time=run?(run.phase==='active'?'':'Leaves '+stamp(run.departsAt)+' · ')+'Back '+stamp(run.endsAt):
        duration(shiftTime(m))+' total';
      const cost=run?.phase==='active'||(run&&(onCrew(run)||run.crew.length>=m.maxCrew))?'':' · '+m.energy+' energy';
      const hint=run?(onCrew(run)?'Your crew':channelLabel(m.channel)):
        slot.branch?(ended?'Revisit':entry?'Other ending · Bonus favor':'New ending'):slot.misses?'Retry trip':entry?'Replay first trip':'Review job';
      return '<button type="button" class="line-job" data-action="mission" data-id="'+m.id+'"><span class="line-time">'+
        '<b>'+hint+'</b><span>'+esc(time+cost)+'</span></span><strong>'+esc(m.name)+icon('chevron')+'</strong>'+
        (m.stage?'<span class="line-approach">'+esc(call.routes[m.stage-1][3])+'</span>':'')+
        '<small class="line-skills">'+esc(m.location)+' · '+m.roles.map(r=>r.stat).join(' / ')+'</small>'+
        '<small>'+esc(reward(s,m))+'</small></button>';
    }
    function guidance(m,run){
      const E=window.ColonyEngine,slot=track(m.channel);
      if(run?.phase==='active')return 'Look in the Journal when the crew gets back. '+(slot.branch?
        'A successful trip saves the ending in Postcards.':'If they succeed, anyone at the motel can take the second trip.');
      if(s.colony.displaced)return 'The motel flooded. Take the relocation job on the Board before answering calls.';
      if(run){
        const alternate=slot.branch?' Both routes reopen if everyone withdraws before departure.':'';
        if(onCrew(run))return 'You’re signed up. The crew leaves automatically. You can withdraw until then.'+alternate;
        if(run.crew.length>=m.maxCrew)return 'Both seats are taken. Check the Journal when the crew gets back.';
        if(person&&!E.canJoin(s,person.id,m.id))return 'One seat left. Open the job to join before the crew leaves.'+alternate;
      }
      if(!person)return 'Open a job to create your survivor and join the crew.';
      if(person.condition==='Stranded')return 'You’re stranded. Another survivor can take the rescue job on the Board.';
      if(person.condition==='Lost')return 'Open Crew to see when you can sign in a new survivor.';
      const blocked=E.canJoin(s,person.id,m.id);
      if(blocked){
        if(person.energy<m.energy)return 'You need '+m.energy+' energy. Check your pack or wait for the refill at '+stamp(E.nextRefill(s.minute,s))+'.';
        return blocked;
      }
      const retry=!person.health?'At zero health a miss earns no XP. ':
        !Line.canPractice(s,person,m)?'Another miss earns you no XP. ':'';
      if(slot.branch)return retry+(slot.misses?'Try either route. ':'Preview both routes. ')+
        'The first sign-up picks one for the motel. A win saves the ending in Postcards.';
      if(book.album[m.line])return retry+(slot.misses?'Retry':'Repeat')+' the first trip to reopen both routes. '+
        (unlocked(book.album[m.line])===2?'Both endings are in the album. The jobs still pay.':'Finish the other ending to earn a favor for the motel.');
      return retry+(slot.misses?'Try the first trip again. ':'Review the job, then start a crew of one or two. ')+
        'On success, anyone at the motel can take the second trip.';
    }
    function panel(ch){
      const slot=track(ch),call=Line.story(slot.call),busy=runFor(slot);
      const jobs=Line.jobs(slot.call).filter(m=>Line.visible(s,m));
      if(jobs.length===2&&book.album[call.id]?.ends[0]&&!book.album[call.id]?.ends[1])jobs.reverse();
      const n=Line.decks[ch].length;
      const run=busy&&s.runs[busy.id];
      const label=(slot.branch?'Part 2':'Part 1')+' of 2 · '+channelLabel(ch);
      const extra=Line.signal(s,jobs[0]).extra, pay=jobs[0].energy+extra;
      return {kicker:s.colony.displaced?'Motel switchboard':'Motel switchboard · All hours',title:'Night Line',body:dial(ch,'line')+
        picture(call,label)+(slot.branch?transcript(call,false,memory(call))+
          '<p class="line-message"><b>'+(book.album[call.id]?'Replay · ':'')+'First trip</b> · '+esc(call.first[3])+'</p>':incoming(call))+
        '<p class="'+(s.colony.displaced?'notice':'line-hint')+'">'+esc(guidance(jobs[0],run))+'</p>'+
        '<div class="line-options">'+jobs.map(route).join('')+'</div>'+signal(jobs[0])+
        '<p class="line-hint">On success each crew member brings home '+pay+' scrap and 1 materials crate, space permitting.'+(extra?' Bonus scrap included.':'')+'</p>',
        foot:'<div class="line-lap"><small>Circuit '+(Math.floor(slot.cleared/n)+1)+'</small><strong>'+slot.cleared%n+' / '+n+' calls</strong></div>'+
          btn('album','Postcards',ch,'book',true)+(person?.condition==='Ready'&&!s.colony.displaced?btn('patch','Switchboard',undefined,'bolt'):'')};
    }
    function scenes(){
      const pages=epilogues(s);
      const read=pages.map(page=>'<article>'+art(page.art,page.shared)+'<small>'+esc(page.label)+'</small><h3>'+
        esc(page.title)+'</h3>'+page.lines.map(line=>'<p>'+esc(line)+'</p>').join('')+'</article>').join('');
      const next=pages.length===8?window.VacancyGuidance?.finish?.(s,'All eight scenes are here. The switchboard stays open for return visits.')||'':
        '<p class="line-hint">Each line has a scene for reaching all eight callers and another for finding both endings. The whole motel gets two more when the three lines are complete.</p>';
      return {kicker:'Night Line · '+pages.length+' / 8 scenes',title:'After the calls',
        body:'<div class="reading-room">'+read+next+'</div>',
        foot:btn('album','Postcards',0,'book',true)+btn('line','Night Line',0,'radio')};
    }
    function album(ch){
      const total=window.VacancyCalls.length,slot=track(ch);
      const pages=epilogues(s);
      const local=pages.filter(page=>page.ch===ch&&!page.shared);
      const shared=pages.filter(page=>page.shared);
      const hint=!local.length?'Finish both trips to keep a postcard. Help all eight callers on this line for a favor and a scene at the desk.':
        local.length===1?'Try the other routes when callers return. Each second ending earns a favor. Find all 16 endings on this line for another scene.':
        !shared.length?'Both endings are here for every caller on this line. Collect all 24 cards to hear from the motel.':
        shared.length===1?'You’ve heard every caller. Find all 48 endings for the last scene at the desk.':
        'Every ending is here. The lines stay open for repeat trips and new postmarks.';
      const scenes=[...local,...shared];
      const letters=scenes.length?'<details class="line-mail" data-project="night-mail-'+ch+'"><summary>'+
        art('handset',true)+'<span><small>Read '+scenes.length+(scenes.length===1?' scene':' scenes')+'</small>After the calls</span>'+icon('chevron')+'</summary>'+
        scenes.map(page=>'<section>'+art(page.art,page.shared)+'<small>'+esc(page.label)+'</small><h3>'+esc(page.title)+'</h3>'+
          page.lines.map(line=>'<p>'+esc(line)+'</p>').join('')+'</section>').join('')+'</details>':'';
      const tiles=Line.decks[ch].map(call=>{
        const n=unlocked(book.album[call.id]);
        const current=track(ch).call===call.id;
        return '<button type="button" class="line-photo'+(n?'':' undiscovered')+'" data-action="postcard" data-id="'+call.id+'">'+art(call.id)+
          '<strong>'+esc(call.title)+'</strong><small>'+(current?'On air · ':'')+(n?n+'/2 endings':current?(slot.branch?'Second trip':'First trip'):'Undiscovered')+'</small></button>';
      }).join('');
      return {kicker:'The county collection',title:'Postcards',body:dial(ch,'album')+
        '<div class="line-summary">'+Object.keys(book.album).length+' / '+total+' cards <b>'+count()+' / '+total*2+' endings</b></div>'+
        (pages.length?btn('album','All scenes · '+pages.length+' / 8','scenes','radio',true):'')+
        letters+'<p class="line-hint">'+esc(hint)+'</p>'+
        '<div class="line-photos">'+tiles+'</div>',
        foot:btn('line','Night Line',ch,'radio')};
    }
    function postcard(id){
      const call=Line.story(id);
      if(!call)return null;
      const first=Line.jobs(id)[0],ch=first.channel,entry=book.album[id],slot=track(ch),current=slot.call===id;
      const line=Line.channels[ch];
      if(!entry&&!current)return {kicker:line+' · Undiscovered',title:call.title,body:
        '<div class="line-print">'+art(id)+'</div><p>Keep answering calls on '+line+'. Each time the motel finishes one, another caller gets through.</p>',
        foot:btn('album','Postcards',ch,'book',true)+btn('line','Current call',ch,'radio')};
      const progress=current?'On air · '+channelLabel(ch):unlocked(entry)===2?
        'Both endings are here. The motel earned a favor for finding the second one.':
        'Keep answering calls on '+line+'. When this caller returns, finish the other route to earn a favor.';
      const marks=entry?Line.marks.filter((_,i)=>entry.stamps&(1<<i)).length:0;
      const collector=Line.marks.map((mark,i)=>{
        const earned=entry?.stamps&(1<<i);
        return '<span class="'+(earned?'stamped':'')+'">'+icon(earned?'check':'lock')+
          '<b class="sr-feedback">'+(earned?'Stamped':'Missing')+' · </b>'+mark.name+'</span>';
      }).join('');
      const stories=call.routes.map(([title,,,,story],i)=>entry?.ends[i]?
        '<section class="line-ending"><strong>'+icon('check')+esc(title)+'</strong><p>'+esc(story)+'</p></section>':
        '<p class="line-hint">'+icon('lock')+' Ending '+(i+1)+' · Unheard</p>').join('');
      return {kicker:line+' · '+call.caller,title:call.title,body:
        '<div class="line-print">'+art(call.id)+'</div><p class="line-hint">'+esc(progress)+'</p><p class="line-message">“'+esc(call.intro)+'”</p>'+
        (entry||slot.branch?'<p><b>First trip</b> · '+esc(call.first[3])+'</p>':'')+stories+memory(call)+
        '<h3>Postmarks · '+marks+' / '+Line.marks.length+'</h3>'+
        '<p class="line-hint">'+(current?'This call carries the '+Line.signal(s,first).mark.name+' postmark. ':'')+
        'Finish either route to earn a postmark. It changes when the caller returns.</p><div class="line-stamps">'+collector+'</div>',
        foot:btn('album','Postcards',ch,'book',true)+btn('line',current?'Open call':'Current call',ch,'radio')};
    }
    function requests(){
      const cards=Requests.cards(s);
      const items=window.VacancyLoot.items;
      const prize=card=>[items.mint,items.bandage].find(item=>card.reward===item.name+' per finisher');
      const packs=cards.some(prize)?' If nobody on the finishing crew can carry the item, the motel gets 1 favor instead.':'';
      return {kicker:'At the front desk',title:'Motel requests',body:
        '<p class="line-hint">A successful shift stamps its Camp or Field card and the Any assignment card. Each card lists a way to earn double. Full cards pay out automatically.</p>'+
        cards.map(c=>{
          const item=prize(c);
          const label=item?item.name+' per finisher · '+item.desc:c.reward;
          const dots=Array.from({length:c.target},(_,i)=>'<i class="'+(i<c.progress?'signed':'')+'">'+(i<c.progress?icon('check'):'')+'</i>').join('');
          return '<button type="button" class="request-slip" data-action="request-board" data-id="'+c.id+'"><span class="line-time"><b>'+
            esc(c.person)+'</b><span>'+c.completed+' filled</span></span><strong>'+esc(c.title)+'</strong>'+
            '<span>'+esc(c.goal)+'</span><span class="request-dots"><span aria-hidden="true">'+dots+'</span><b>'+c.progress+'/'+c.target+'</b></span>'+
            '<small>'+icon('crate')+esc(label)+'</small><span class="request-link">'+jobLink[c.id]+' '+icon('chevron')+'</span></button>';
        }).join('')+
        '<p class="line-hint">Scouting and station trips both count as Field.'+packs+' Pledge a favor for 2 extra points on a raid or motel watch.</p>',
        foot:btn('nav','Assignment board','board','board')};
    }
    return {desk,panel,album,scenes,postcard,requests,brief,art};
  };
  window.VacancyLineUI.epilogues=epilogues;
  window.VacancyLineUI.reward=reward;
})();
