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
    function channelLabel(ch){
      const job=runFor(track(ch));
      if(job){
        const run=s.runs[job.id];
        if(run.crew.some(c=>c.playerId===person?.id))return 'Your crew';
        if(run.phase==='active')return 'Crew out';
        return run.crew.length>=job.maxCrew?'Full':person&&window.ColonyEngine.canJoin(s,person.id,job.id)?'View crew':'Join crew';
      }
      return track(ch).branch?'Choose':'Call';
    }
    function desk(){
      if(!book)return '';
      const waiting=book.channels.filter(slot=>slot.branch&&!runFor(slot)).length;
      const open=book.channels.filter(slot=>!runFor(slot)).length;
      const total=Requests.cards(s).reduce((a,c)=>a+c.completed,0);
      const recruiting=book.channels.filter(slot=>s.runs[runFor(slot)?.id]?.phase==='recruiting');
      const active=waiting?book.channels.findIndex(slot=>slot.branch&&!runFor(slot)):
        open?book.channels.findIndex(slot=>!runFor(slot)):book.channels.indexOf(recruiting[0]);
      const rings=waiting?waiting+' to finish':open?open+' open':recruiting.length?recruiting.length+' forming':'Crews out';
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
    function brief(m){
      const {mark,detail,clues,veteran}=Line.signal(s,m);
      return '<div class="line-signal">'+icon('radio')+'<span><b>'+mark.name+'</b> · '+detail+
        (veteran?' Return circuit · +1 target for 1 extra scrap.':'')+(clues?' Trail +'+clues+' on retry.':'')+'</span></div>';
    }
    function route(m){
      const run=s.runs[m.id],slot=track(m.channel),call=Line.story(m.line);
      const ended=book.album[m.line]?.ends[m.stage-1];
      const time=run?(run.phase==='active'?'':'Leaves '+stamp(run.departsAt)+' · ')+'Back '+stamp(run.endsAt):
        duration(shiftTime(m))+' · '+m.energy+' energy';
      const hint=run?run.crew.some(c=>person?.id===c.playerId)?'Your crew':'View crew':
        slot.branch?(ended?'Revisit':'New ending'):'Part 1 of 2';
      return '<button type="button" class="line-job" data-action="mission" data-id="'+m.id+'"><span class="line-time">'+
        '<b>'+hint+'</b><span>'+esc(time)+'</span></span><strong>'+esc(m.name)+icon('chevron')+'</strong>'+
        (m.stage?'<span class="line-approach">'+esc(call.routes[m.stage-1][3])+'</span>':'')+
        '<small class="line-skills">'+esc(m.location)+' · '+m.roles.map(r=>r.stat).join(' / ')+'</small><small>'+esc(m.reward)+'</small></button>';
    }
    function panel(ch){
      const slot=track(ch),call=Line.story(slot.call),busy=runFor(slot);
      const jobs=Line.jobs(slot.call).filter(m=>Line.visible(s,m));
      const n=Line.decks[ch].length;
      const label=slot.branch?'Part 2 · '+(busy?'Route reserved':'Choose a route'):'Incoming call';
      return {kicker:'Motel switchboard',title:'Night Line',body:dial(ch,'line')+
        picture(call,label)+'<p class="line-message"><b>'+esc(call.caller)+'</b> · '+(slot.branch?esc(call.first[3]):'“'+esc(call.intro)+'”')+'</p>'+
        (s.colony.displaced?'<p class="notice">Relocate before taking calls.</p>':'')+
        '<div class="line-options">'+jobs.map(route).join('')+'</div>'+brief(jobs[0])+
        '<p class="line-hint">'+(slot.branch?'The first crew to sign up reserves the route. Withdraw before departure to reopen both.':'Solve the first job, then choose how it ends. Calls stay open until your colony finishes them.')+'</p>',
        foot:'<div class="line-lap"><small>Circuit '+(Math.floor(slot.cleared/n)+1)+'</small><strong>'+slot.cleared%n+' / '+n+' solved</strong></div>'+
          btn('album','Postcards',ch,'book',true)+(person?.condition==='Ready'&&!s.colony.displaced?btn('patch','Switchboard',undefined,'bolt'):'')};
    }
    function album(ch){
      const total=window.VacancyCalls.length;
      const tiles=Line.decks[ch].map(call=>{
        const n=unlocked(book.album[call.id]);
        const current=track(ch).call===call.id;
        return '<button type="button" class="line-photo'+(n?'':' undiscovered')+'" data-action="postcard" data-id="'+call.id+'">'+art(call.id)+
          '<strong>'+esc(call.title)+'</strong><small>'+(current?'On air · ':'')+(n?n+'/2 endings':'Undiscovered')+'</small></button>';
      }).join('');
      return {kicker:'The county collection',title:'Postcards',body:dial(ch,'album')+
        '<div class="line-summary">'+Object.keys(book.album).length+' / '+total+' cards <b>'+count()+' / '+total*2+' endings</b></div>'+
        '<div class="line-photos">'+tiles+'</div><p class="line-hint">Find both endings for a favor. Every eight calls earn another favor and bring the stories back in a different order with new conditions.</p>',
        foot:btn('line','Night Line',ch,'radio')};
    }
    function postcard(id){
      const call=Line.story(id);
      if(!call)return null;
      const ch=Line.jobs(id)[0].channel,entry=book.album[id],current=track(ch).call===id;
      const collector=Line.marks.map((mark,i)=>'<span class="'+(entry?.stamps&(1<<i)?'stamped':'')+'">'+
        icon(entry?.stamps&(1<<i)?'check':'lock')+mark.name+'</span>').join('');
      const stories=call.routes.map(([title,,,,story],i)=>entry?.ends[i]?
        '<section class="line-ending"><strong>'+icon('check')+esc(title)+'</strong><p>'+esc(story)+'</p></section>':
        '<p class="line-hint">'+icon('lock')+' Ending '+(i+1)+' · Unheard</p>').join('');
      return {kicker:Line.channels[ch]+' · '+call.caller,title:call.title,body:
        '<div class="line-print">'+art(call.id)+'</div><p class="line-message">“'+esc(call.intro)+'”</p>'+
        (entry?'<p>'+esc(call.first[3])+'</p>':'')+stories+'<h3>Postmarks</h3><div class="line-stamps">'+collector+'</div>'+
        '<p class="line-hint">Finish this story under different conditions to collect all eight.</p>',
        foot:btn('album','Postcards',ch,'book',true)+(current?btn('line','Open call',ch,'radio'):'')};
    }
    function requests(){
      const cards=Requests.cards(s);
      return {kicker:'At the front desk',title:'Motel requests',body:
        '<p class="line-hint">Each successful assignment earns stamps for the whole motel. Finish a card to collect automatically. No deadlines.</p>'+
        cards.map(c=>{
          const dots=Array.from({length:c.target},(_,i)=>'<i class="'+(i<c.progress?'signed':'')+'">'+(i<c.progress?icon('check'):'')+'</i>').join('');
          return '<button type="button" class="request-slip" data-action="request-board" data-id="'+c.id+'"><span class="line-time"><b>'+
            esc(c.person)+'</b><span>'+c.completed+' filled</span></span><strong>'+esc(c.title)+'</strong>'+
            '<span>'+esc(c.goal)+'</span><span class="request-dots"><span aria-hidden="true">'+dots+'</span><b>'+c.progress+'/'+c.target+'</b></span>'+
            '<small>'+icon('crate')+esc(c.reward)+'</small><span class="request-link">'+shortName(c.id)+' jobs '+icon('chevron')+'</span></button>';
        }).join(''),foot:btn('nav','Assignment board','board','board')};
    }
    return {desk,panel,album,postcard,requests,brief,art};
  };
})();
