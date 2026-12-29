// A film is cut once, from the same viewer-filtered snapshot as the register.
// No server commands, writes, wall clock or guesses about another member's choices.
(()=>{
  'use strict';
  const E=window.ColonyEngine, F=window.VacancyFronts, L=window.VacancyLine;
  const story=window.VacancyStory, call=window.VacancyLastCall;
  const {inn,homecoming,yard:yardScenes}=window.VacancySpareData;
  const missions=new Map(E.MISSIONS.map(m=>[m.id,m]));
  const shots={
    cistern:['sites/cistern','sites/diner'],garden:['sites/garden'],pantry:['sites/diner'],
    depot:['sites/depot'],meal:['spare/diner'],clinic:['sites/clinic'],install:['sites/van'],
    pump:['sites/pump'],spillway:['sites/pump','ferry'],ferry:['ferry'],rescue:['crew','motel'],
    resettle:['arrival','motel'],defense:['gate'],raid:['gate','county'],succession:['check-in']
  };
  const topics={motel:'The motel',line:'Night Line',county:'Bellwether',watch:'The watch',
    stays:'Guestbook',north:'North Road',fronts:'Six Fronts',desk:'The red suitcase',staff:'Staff',mail:'Letters'};
  const numeric=Number.isFinite;
  const seq=r=>Number(r?.id?.slice(1))||0;
  const positive=r=>r.outcome==='Complete'||r.outcome?.endsWith('success');
  const photo=key=>key==='ferry'?'ferry':'spare/'+key;
  // Short, complete clauses on small screens. Do not discard the rest of a letter.
  function captions(lines){
    const result=[];
    for(const line of lines){
      if(typeof line!=='string'||!line.trim())continue;
      let rest=line.trim();
      while(rest.length>151){
        const part=rest.slice(0,151);
        const boundary=pattern=>Array.from(part.matchAll(pattern),m=>m.index+m[0].length).at(-1);
        const stop=boundary(/[.!?…][”’]?\s/g),pause=boundary(/[,;][”’]?\s/g);
        const split=stop>=40?stop:pause>=65?pause:part.lastIndexOf(' ');
        if(split<1)break;
        result.push(rest.slice(0,split).trimEnd());
        rest=rest.slice(split).trimStart();
      }
      if(rest)result.push(rest);
    }
    return result;
  }
  function cut(s,member){
    const p=s.survivors.find(v=>v.id===member);
    const {byId}=story.book(s,member);
    const rows=[...Object.values(s.register?.film||{}),...s.reports].filter(r=>numeric(r.minute)&&r.minute<=s.minute)
      .sort((a,b)=>a.minute-b.minute||seq(a)-seq(b));
    const first=(id,outcome)=>rows.find(r=>r.missionId===id&&(!outcome||outcome===r.outcome));
    const reel=[],used=new Set();
    // A filing position is independent of a date. For example an old, undated
    // clue belongs before the next known clue but must never inherit its date.
    function add(id,topic,title,lines,art,at,options={}){
      if(used.has(id)||numeric(at)&&at>s.minute)return;
      const copy=captions(lines);
      if(!copy.length)return;
      const day=options.day??(numeric(at)?E.day(at,s):null);
      const frames=copy.map((text,i)=>({text,art:art[i%art.length]}));
      const sort=options.sort??(at??Infinity);
      reel.push({id,topic,place:topics[topic],title,frames,minute:at??null,day,sort,
        order:options.order??0,mark:options.mark||'',cue:options.cue});
      used.add(id);
    }

    add('opening','motel','The last key',call.prologue,
      ['arrival','sites/bed','check-in','spare/diner','motel','sites/diner'],null,{day:1,sort:-3,cue:'checkin'});
    add('bellwether','county','The returns counter',call.county,
      ['county','spare/ruins','ferry','gate'],null,{day:1,sort:-2});
    if(p)add('key','motel','The end rooms',call.key,
      ['sites/bed','sites/office','check-in','motel'],p.firstKeyAt,{mark:'Your first night',sort:p.firstKeyAt??-1,cue:'knock'});

    // Keep the first actual outcome. A later repeat can't replace a first
    // pail, a lost crew or a different Night Line ending.
    const seenCalls=new Set(),seenRescues=new Set();
    for(const r of rows){
      const id=r.missionId,m=missions.get(id);
      if(['Closed','Did not depart','Called off','Crew forming','Overheard'].includes(r.outcome))continue;
      if(['north','town','stays','upkeep','succession'].includes(id))continue;
      if(id==='rescue'){
        if(!['Rescued','Survivor lost'].includes(r.outcome))continue;
        seenRescues.add(r.minute+'/'+r.outcome);
      }
      if(r.title?.startsWith('Invasion · ')||r.title==='The gate gave way')continue;
      const result=positive(r),loss=r.outcome==='Failure';
      if(m?.line){
        if(!result)continue;
        const voice=L.story(m.line);
        if(!voice)continue;
        const closing=m.stage>0;
        const intro=seenCalls.has(m.line)?'':voice.caller+' · “'+voice.intro+'”';
        add('call-'+id,'line',closing?voice.routes[m.stage-1][0]:voice.title,
          [intro,closing&&intro&&voice.first[3],story.report(r,s)],['sites/office','county','ferry'],
          r.minute,{order:seq(r),cue:'radio'});
        seenCalls.add(m.line);
        continue;
      }
      if(id==='cistern'&&!r.firstPail&&rows.some(v=>v.firstPail))continue;
      if(!m&&!['raid','defense','rescue','resettle'].includes(id))continue;
      if(!result&&!loss&&!['raid','defense','rescue','resettle'].includes(id))continue;
      if(id==='raid'&&r.site==='yard-17')continue;
      const second=r.tokens?.includes('Garden 2/2');
      const title=r.firstPail?'The first pail':id==='garden'?(second?'The first shoots':'The shallow end'):r.title;
      const distinct=['rescue','resettle','defense','raid'].includes(id)?r.id:id+(second?'-2':'')+(loss?'-lost':'');
      const account=r.raidResult&&window.VacancyRaidStories[r.site];
      const scenes=[];
      for(const t of r.raidResult?.trails||[]){
        const encounter=account?.routes[t.route]?.encounters[t.variant];
        const choice=encounter?.choices[t.choice];
        if(choice)scenes.push(encounter.scene,choice.end);
      }
      add('job-'+distinct,story.category(r),title,[account?.intro,...scenes,story.report(r,s)],
        shots[id]||['county','ferry'],r.minute,{order:seq(r),cue:loss?'trouble':id==='cistern'?'water':account?'gate':''});
    }
    for(const [i,r] of [...(s.register?.pages||[])].reverse().entries()){
      const lost=r.outcome==='Lost'||r.outcome==='Survivor lost';
      if(!seenRescues.has(r.minute+'/'+(lost?'Survivor lost':r.outcome))){
        add('room-'+i,'motel',lost?'The empty hook':'In the register',[r.note||
          (lost?r.name+' never made it back. Bob put the key on its hook. He left the name on the strip of tape.':
          r.outcome==='Rescued'&&r.rescuer?r.rescuer.name+' came back with '+r.name+'. There were two sets of footprints on the way home.':'')],
          ['check-in'],r.minute);
      }
      if(r.successor)add('next-'+i,'motel','A key changes hands',
        [r.successor.name+' took the room key. '+r.name+'’s name stayed in the register.'],['spare/register'],r.passedAt);
    }
    for(const r of rows.filter(v=>v.missionId==='succession')){
      if(!s.register?.pages?.some(row=>row.passedAt===r.minute))
        add(r.id,'motel',r.title,[r.story],['check-in'],r.minute,{order:seq(r)});
    }

    // A finished sign and a completed telephone route can outlast every slip.
    const sign=s.colony.roadSign?.payments?.at(-1);
    for(const [id,title,site,lines] of window.VacancyAlbum.scenes(s,p))
      add('sign-'+id,'motel',title,lines,['sites/'+site],sign?.minute);
    for(const [id,count] of Object.entries(s.colony.line?.album||{})){
      const voice=L.story(id);
      if(!voice)continue;
      count.ends.forEach((n,i)=>{
        if(!n||used.has('call-'+L.jobs(id)[i+1]?.id))return;
        add('postcard-'+id+i,'line',voice.title,[!seenCalls.has(id)&&voice.caller+' · “'+voice.intro+'”',
          !seenCalls.has(id)&&voice.first[3],voice.routes[i][4]],['sites/office','county','ferry']);
        seenCalls.add(id);
      });
    }
    // Postcard epilogues unlock with the last qualifying route, including
    // the two whole-motel scenes. A partial legacy album has no such time.
    for(const page of window.VacancyLineUI.epilogues(s)){
      const voices=page.shared?L.decks.flat():L.decks[page.ch];
      const both=page.id==='all-1'||page.label.endsWith(' endings');
      const times=voices.map(v=>{
        const visits=L.jobs(v.id).slice(1).map(m=>reel.find(r=>r.id==='call-'+m.id)?.minute).filter(numeric);
        if(visits.length<(both?2:1))return null;
        return both?Math.max(...visits):Math.min(...visits);
      });
      const at=times.every(numeric)?Math.max(...times):null;
      add('line-close-'+page.id,'line',page.title,page.lines,['sites/office','ferry'],at,{order:Infinity});
    }
    // Surviving flags on an older motel do not establish the day they were earned.
    for(const entry of byId.motel.entries){
      const source={'Clean water':'cistern','The shallow end':'garden','The pool garden':'garden',
        'A battery for the van':s.colony.van?'install':'depot','Beyond the intake':'pump'}[entry.title];
      if(source&&!rows.some(r=>r.missionId===source&&positive(r)))
        add('old-'+source,'motel',entry.title,entry.lines,shots[source]);
    }
    for(const item of s.colony.town.heard||[]){
      add('lead-'+item.from+'-'+item.to,'county',item.from+' · '+item.to,
        [window.VacancyCountyProse.evidence(item)],['county'],item.minute);
    }
    const town=s.colony.town;
    const countyMail=window.VacancyLetters.county(town);
    for(const [id,[title,left,right,one,two]] of Object.entries(window.VacancyWorld.decisions)){
      const choice=town.decisions[id];
      if(!['favor','stock'].includes(choice))continue;
      const reply=countyMail.find(letter=>letter.id===id);
      add('choice-'+id,'county',title,[choice==='favor'?left+'. '+one:right+'. '+two,...(reply?.lines||[])],
        ['spare/diner','county'],town.signatures?.[id]?.minute);
    }
    for(const record of [...(town.passbooks||[])].reverse()){
      const note=countyMail.find(x=>x.id==='list-'+record.choice);
      add('passbook-'+record.choice,'county','The passenger list',[record.choice==='keep'?
        'We kept the list. The ferry keeper stopped saving us a place in the morning queue.':
        'We gave the list back. The ferry keeper offered a water run from Six Bells.',...(note?.lines||[])],['ferry'],record.minute);
    }

    if(byId.north){
      const n=s.north,me=p.north||{},entries=byId.north.entries;
      const open=first('north','Voting open')?.minute,close=n.ending?n.deadline:null;
      const yardAt=first('north','Yard 17')?.minute;
      const anchor=open??me.answerAt??Object.values(n.mail||{})[0]??close;
      for(const [i,e] of entries.entries()){
        if(e.title==='The roll call')continue; // Play the actual pages below.
        const mail=homecoming.middle.find(row=>row.label===e.title);
        let at=me.matchAt,sort=at,art=['spare/register','spare/marigold'];
        if(i===0){at=null;sort=me.routeAt??anchor;art=['ferry','sites/office'];}
        else if(e.title==='Mile 9'){at=me.routeAt;sort=at??anchor;art=['spare/mile-nine','spare/diner'];}
        else if(e.title==='Rooms for the families'){at=open;sort=anchor;art=['spare/marigold','spare/della'];}
        else if(e.title==='What you told Della'){at=me.answerAt;sort=at??anchor;art=['spare/della'];}
        else if(mail){at=sort=n.mail[mail.id];}
        else if(e.label==='Club decision'){at=sort=close;art=['spare/marigold','spare/della','spare/last-bus','spare/ruins',photo(n.ending)];}
        else if(e.title==='Yard 17'){at=yardAt;sort=at??me.matchAt??close;art=['spare/yard','spare/sweeper'];}
        else if(e.title==='A note from Della'){at=sort=close;art=['spare/della'];}
        else if(['Your ballot','Your exchanges','Your promise'].includes(e.label))continue;
        else sort=at??yardAt??close;
        add('north-'+e.title,'north',e.title,e.lines.filter(t=>!['You can still write back.','Filed without a reply.'].includes(t)&&!t.startsWith('Shelter ')),
          art,at,{sort,cue:i===0?'radio':''});
      }
      for(const [i,page] of call.pages(s,p).entries()){
        add('ending-'+i,'north',page.title,[...page.lines,...(page.notes||[]),page.reply],
          [photo(page.art)],me.matchAt,{sort:me.matchAt??yardAt??close});
      }
      const yard=window.VacancyRaids.archive(s);
      if(n.yard){
        const raids=rows.filter(r=>r.site==='yard-17'&&r.raidResult);
        const images=['spare/yard','spare/sweeper'];
        const files=Object.entries(yard.files).map(([key,choice])=>{
          const route=Math.floor(Number(key)/3),variant=Number(key)%3;
          const time=yard.filedAt?.[key]??raids.find(r=>r.raidResult.trails?.some(t=>
            t.route===route&&t.variant===variant&&t.choice===choice))?.minute;
          return {key,time,choice,scene:yardScenes.routes[route]?.encounters[variant]};
        });
        const full=call.archive(s);
        const filed=files.map(f=>f.time).filter(numeric);
        const last=full&&filed.length?Math.max(...filed):null;
        for(const {key,time,scene,choice} of files){
          const pick=scene?.choices[choice];
          if(pick)add('yard-'+key,'watch',scene.title,[scene.scene,pick.label+'. '+pick.end],images,time,{sort:time??last});
        }
        if(yard.won)add('yard-win','watch','First victory',[yardScenes.won],images,yard.wonAt);
        if(full)add('umbrella','watch',full.title,full.lines,['spare/yard','county','spare/diner'],filed.length===files.length?last:null,
          {sort:last,order:Infinity});
      }
    }
    if(byId.stays){
      for(const row of s.stays.signed){
        const stay=inn.stays.find(item=>item.id===row.id);
        const answer=stay?.answers[row.choice];
        if(!answer)continue;
        const r=rows.find(rec=>rec.missionId==='stays'&&rec.title===stay.title);
        add('guest-'+row.id,'stays',stay.title,['“'+stay.letter+'”','“'+answer[0]+'”',answer[1],window.VacancyStaysUI.letterBack(row)?.body],
          ['spare/register','spare/diner'],r?.minute,{day:row.date,sort:r?.minute??(row.date-1)*1440});
      }
      const closing=window.VacancyStaysUI.finale(s);
      if(closing)add('guest-finale','stays',closing.title,closing.lines,['spare/diner','arrival']);
    }
    if(byId.people){
      const staff=window.VacancyStaff.state(p);
      const workers=[...staff.people,...staff.alumni,...staff.memorial].filter(w=>w.history>=3);
      // The Journal lists memories in worker order. A later promotion must
      // not move an earlier scene, even if two workers share a name.
      for(const [i,w] of workers.entries()){
        const {memory,scene,patch,exchange}=window.VacancyStaffUI.memory(w);
        const portrait=window.VacancySpareData.art[w.portrait]?.url;
        const art=[portrait?portrait.slice(7,-5):'crew','spare/diner'];
        const times=w.memoriesAt||{};
        const last=times[10]??w.minute;
        add('memory-'+i,'staff',w.name,[memory],art,times[3],{sort:times[3]??times[6]??last});
        add('return-'+w.id+'-'+i,'staff',w.name,[scene],art,times[6],{sort:times[6]??last});
        add('patch-'+i,'staff',w.name,[patch,...exchange],art,times[10],{sort:last});
      }
      for(const [i,e] of byId.people.entries.slice(workers.length).entries()){
        const loss=staff.memorial.find(w=>w.name===e.title);
        add('desk-note-'+i,'staff',e.title,e.lines,['crew','spare/diner'],loss?.minute);
      }
    }
    if(byId.suitcase){
      const pages=window.VacancyDeskUI.pages(p);
      pages.forEach((text,i)=>add('case-'+i,'desk','Page '+(i+1),[text],['spare/register'],p.desk.pageTimes?.[i+1],
        {sort:p.desk.pageTimes?.[i+1]??Object.values(p.desk.pageTimes||{})[0]}));
    }
    if(p){
      const {mine,shared}=window.VacancyLetters.read(s,p);
      const dates={della:s.north?.ending?s.north.deadline:null,marta:s.north?.ending?s.north.deadline:null,clue:p.north?.matchAt};
      for(const note of [...mine,...shared.filter(x=>['pail','van','move'].includes(x.id))])
        add('mail-'+note.id,'mail',note.title,[note.from+' · '+note.lines[0],...note.lines.slice(1)],
          ['spare/register','sites/office'],dates[note.id],{order:Infinity});
    }
    if(s.fronts)addFronts(add,s.fronts);
    return reel.sort((a,b)=>a.sort-b.sort||a.order-b.order);
  }

  function addFronts(add,f){
    const log=[...f.log].reverse();
    const when=(head,text)=>log.find(r=>r.head===head&&(!text||r.text===text))?.minute;
    const dates=f.evidence.map(i=>f.film?.['clue'+i]??when(...F.evidence[i]));
    const opened=f.film?.opened??when('The first night');
    const initial=F.chapter({evidence:[]});
    add('yard','fronts',initial[0],['Bob laid the key rack on its side. One hook for each person, a strip of tape for the job they’d do. Ruth took the garden. Cal took the saw.',initial[1]],
      ['motel','sites/neon'],opened,{sort:opened??dates.find(numeric)??f.history.at(-1)?.minute??f.last?.ended});
    f.evidence.forEach((id,i)=>{
      const [title,line]=F.evidence[id];
      const sort=dates[i]??dates.slice(i+1).find(numeric);
      add('clue-'+id,'fronts',title,[line],[['spare/register','spare/sweeper','sites/office','sites/yard','sites/garden','sites/garage'][id]],dates[i],{sort});
      if(i===2||i===5){
        const [name,text]=F.chapter({evidence:f.evidence.slice(0,i+1)});
        add('broadcast-'+i,'fronts',name,[text],['sites/office','check-in','ferry'],dates[i],{sort,cue:'radio'});
      }
    });
    for(const id of f.badges){
      const group=F.factions[id];
      const at=f.film?.['win'+id]??when('Motel held · '+group.name);
      add('relic-'+id,'fronts',group.relic,['We held the gate against '+group.name+'. Bob hung the '+group.relic.toLowerCase()+' above the south gate.'],
        ['gate'],at,{cue:'gate'});
    }
    for(const r of f.history)add('fall-'+r.season,'fronts','The last truck',[r.cause+'. The last truck out carried people and the register.'],['gate'],r.minute,{cue:'trouble'});
    for(const route of F.routes){
      const at=f.film?.['trip'+route.id]??when(route.name+' delivered');
      if(numeric(at)||f.partners?.[route.id])add('caravan-'+route.id,'fronts',route.name,[route.need,route.story],['sites/van','county'],at);
    }
    for(const r of log){
      if(r.head==='A new stretch of road')add('return-'+r.season,'fronts',r.head,[r.text],['arrival'],r.minute);
    }
  }
  window.VacancyReel={cut};
})();
