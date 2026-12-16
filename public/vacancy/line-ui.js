(() => {
  'use strict';
  const Line=window.VacancyLine, Requests=window.VacancyRequests;
  const art=(id,small=false)=>'<svg aria-hidden="true" class="'+(small?'phone-art':'line-art')+'" viewBox="0 0 '+(small?'64 64':'320 150')+'" preserveAspectRatio="xMidYMid slice"><use href="#nl-'+id+'"/></svg>';
  const unlocked=entry=>entry?.ends.filter(Boolean).length||0;
  const shortName=id=>({camp:'Camp',field:'Field',flex:'All'})[id];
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
      return slot.branch?'Pick a route':slot.misses?'Try again':book.album[slot.call]?'Back on air':'New call';
    }
    function desk(){
      if(!book)return '';
      const waiting=book.channels.filter(slot=>slot.branch&&!runFor(slot)).length;
      const open=book.channels.filter(slot=>!runFor(slot)).length;
      const total=Requests.cards(s).reduce((a,c)=>a+c.completed,0);
      const recruiting=book.channels.filter(slot=>s.runs[runFor(slot)?.id]?.phase==='recruiting');
      const active=waiting?book.channels.findIndex(slot=>slot.branch&&!runFor(slot)):
        open?book.channels.findIndex(slot=>!runFor(slot)):book.channels.indexOf(recruiting[0]);
      const rings=waiting?waiting+' to finish':open?open+(open===1?' call':' calls'):recruiting.length?recruiting.length+' forming':'Crews out';
      return '<div class="line-desk"><button type="button" data-action="line" data-id="'+Math.max(0,active)+'">'+
        art('handset',true)+'<span><strong>Night Line</strong><small>'+rings+'</small></span>'+icon('chevron')+'</button>'+
        '<button type="button" data-action="requests">'+fieldArt('journal')+'<span><strong>Requests</strong><small>'+total+' filled</small></span>'+icon('chevron')+'</button></div>';
    }
    function dial(ch,action){
      return '<div class="line-dial" role="group" aria-label="Switchboard lines">'+Line.channels.map((channel,i)=>{
        const n=track(i).cleared;
        return '<button type="button" data-action="'+action+'" data-id="'+i+'" aria-pressed="'+(i===ch)+'">'+
          '<i aria-hidden="true"></i>'+channel+'<small>'+(action==='album'?n+' solved':channelLabel(i))+'</small></button>';
      }).join('')+'</div>';
    }
    function picture(call,tag){
      return '<div class="line-print">'+art(call.id)+'<span>'+esc(tag)+'</span><h3>'+esc(call.title)+'</h3></div>';
    }
    function signal(m){
      const {mark,detail,clues,veteran}=Line.signal(s,m);
      return '<div class="line-signal">'+icon('radio')+'<span><b>'+mark.name+'</b> · '+detail+
        (veteran?' Repeat call. Target +1 for 1 extra scrap on success.':'')+(clues?' The last crew turned back. Their trail gives this crew +'+clues+' on the roll.':'')+'</span></div>';
    }
    // A second crew can pick up the story from the Board without ever seeing the first trip.
    function transcript(call,includeReport=false){
      return '<details class="project line-transcript" data-project="line-'+call.id+'"><summary>'+esc(call.caller)+
        (includeReport?' · Call and first trip':' · Read the original call')+'</summary><p class="line-message">“'+esc(call.intro)+'”</p>'+
        (includeReport?'<p class="line-message"><b>First trip</b> · '+esc(call.first[3])+'</p>':'')+'</details>';
    }
    function brief(m){
      return (m.stage?transcript(Line.story(m.line),true):'')+signal(m);
    }
    function route(m){
      const run=s.runs[m.id],slot=track(m.channel),call=Line.story(m.line);
      const entry=book.album[m.line],ended=entry?.ends[m.stage-1];
      const time=run?(run.phase==='active'?'':'Leaves '+stamp(run.departsAt)+' · ')+'Back '+stamp(run.endsAt):
        duration(shiftTime(m))+' total · '+m.energy+' energy';
      const hint=run?(onCrew(run)?'Your crew':channelLabel(m.channel)):
        slot.branch?(ended?'Revisit':entry?'Other ending · Bonus favor':'New ending'):slot.misses?'Retry trip':'Review job';
      return '<button type="button" class="line-job" data-action="mission" data-id="'+m.id+'"><span class="line-time">'+
        '<b>'+hint+'</b><span>'+esc(time)+'</span></span><strong>'+esc(m.name)+icon('chevron')+'</strong>'+
        (m.stage?'<span class="line-approach">'+esc(call.routes[m.stage-1][3])+'</span>':'')+
        '<small class="line-skills">'+esc(m.location)+' · '+m.roles.map(r=>r.stat).join(' / ')+'</small><small>'+esc(m.reward)+'</small></button>';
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
      if(slot.branch)return (slot.misses?'Try either route. ':'Preview both routes. ')+
        'The first sign-up picks one for the motel. A win saves the ending in Postcards.';
      return (slot.misses?'Try the first trip again. ':'Open the job and start a crew. ')+
        'On success, anyone at the motel can take the second trip.';
    }
    function panel(ch){
      const slot=track(ch),call=Line.story(slot.call),busy=runFor(slot);
      const jobs=Line.jobs(slot.call).filter(m=>Line.visible(s,m));
      const n=Line.decks[ch].length;
      const run=busy&&s.runs[busy.id];
      const label=(slot.branch?'Part 2':'Part 1')+' of 2 · '+channelLabel(ch);
      return {kicker:'Motel switchboard',title:'Night Line',body:dial(ch,'line')+
        picture(call,label)+(slot.branch?transcript(call):'')+'<p class="line-message"><b>'+(slot.branch?'First trip':esc(call.caller))+'</b> · '+
          (slot.branch?esc(call.first[3]):'“'+esc(call.intro)+'”')+'</p>'+
        '<p class="'+(s.colony.displaced?'notice':'line-hint')+'">'+esc(guidance(jobs[0],run))+'</p>'+
        '<div class="line-options">'+jobs.map(route).join('')+'</div>'+signal(jobs[0]),
        foot:'<div class="line-lap"><small>Circuit '+(Math.floor(slot.cleared/n)+1)+'</small><strong>'+slot.cleared%n+' / '+n+' solved</strong></div>'+
          btn('album','Postcards',ch,'book',true)+(person?.condition==='Ready'&&!s.colony.displaced?btn('patch','Switchboard',undefined,'bolt'):'')};
    }
    function album(ch){
      const total=window.VacancyCalls.length,slot=track(ch);
      const tiles=Line.decks[ch].map(call=>{
        const n=unlocked(book.album[call.id]);
        const current=track(ch).call===call.id;
        return '<button type="button" class="line-photo'+(n?'':' undiscovered')+'" data-action="postcard" data-id="'+call.id+'">'+art(call.id)+
          '<strong>'+esc(call.title)+'</strong><small>'+(current?'On air · ':'')+(n?n+'/2 endings':current?(slot.branch?'Second trip':'First trip'):'Undiscovered')+'</small></button>';
      }).join('');
      return {kicker:'The county collection',title:'Postcards',body:dial(ch,'album')+
        '<div class="line-summary">'+Object.keys(book.album).length+' / '+total+' cards <b>'+count()+' / '+total*2+' endings</b></div>'+
        '<p class="line-hint">The motel keeps one postcard per caller. Finish all eight calls on this line for a favor. When a caller rings again, finding their other ending earns one more.</p>'+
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
        (entry||slot.branch?'<p><b>First trip</b> · '+esc(call.first[3])+'</p>':'')+stories+
        '<h3>Postmarks · '+marks+' / '+Line.marks.length+'</h3>'+
        '<p class="line-hint">'+(current?'This call carries the '+Line.signal(s,first).mark.name+' postmark. ':'')+
        'Either ending earns the stamp. The mark changes each time this caller comes back.</p><div class="line-stamps">'+collector+'</div>',
        foot:btn('album','Postcards',ch,'book',true)+btn('line',current?'Open call':'Current call',ch,'radio')};
    }
    function requests(){
      const cards=Requests.cards(s);
      return {kicker:'At the front desk',title:'Motel requests',body:
        '<p class="line-hint">Each successful return stamps its Camp or Field card and the Any assignment card. A bonus earns two stamps. The motel collects automatically.</p>'+
        cards.map(c=>{
          const dots=Array.from({length:c.target},(_,i)=>'<i class="'+(i<c.progress?'signed':'')+'">'+(i<c.progress?icon('check'):'')+'</i>').join('');
          return '<button type="button" class="request-slip" data-action="request-board" data-id="'+c.id+'"><span class="line-time"><b>'+
            esc(c.person)+'</b><span>'+c.completed+' filled</span></span><strong>'+esc(c.title)+'</strong>'+
            '<span>'+esc(c.goal)+'</span><span class="request-dots"><span aria-hidden="true">'+dots+'</span><b>'+c.progress+'/'+c.target+'</b></span>'+
            '<small>'+icon('crate')+esc(c.reward)+'</small><span class="request-link">View '+shortName(c.id).toLowerCase()+' jobs '+icon('chevron')+'</span></button>';
        }).join(''),foot:btn('nav','Assignment board','board','board')};
    }
    return {desk,panel,album,postcard,requests,brief,art};
  };
})();
