// Story text and local puzzle drafts stay in the frame. Only an accepted
// encounter and its outcome are part of a survivor's saved watch.
(() => {
  'use strict';
  const R=window.VacancyRaids, stories=window.VacancyRaidStories;
  const puzzles=window.VacancyRaidPuzzleUI;
  const labels=['Crew','Haul','Goodwill'], marks=['compass','crate','radio'];
  const poses={relay:'lightning',cargo:'crate',signal:'radio'};
  const effects=[
    ['',''],
    ['+1 shared supply on a win','+1 personal scrap if you have room, win or lose'],
    ['Clear 1 extra notoriety mark, if any','+1 shared favor on a win']
  ];
  const reward=({route,choice,points})=>{
    const effect=effects[route][choice];
    return '+'+points+' crew '+(points===1?'point':'points')+(effect?' · '+effect:'');
  };
  const site=event=>event.baseId||'defense';
  function picture(id){
    if(!Object.hasOwn(stories,id))return '';
    if(id===R.yardId)return '<span class="raid-landscape yard-scene" aria-hidden="true"><img src="assets/spare/yard.webp" alt=""><i></i></span>';
    return '<span class="raid-landscape field-print" aria-hidden="true"><span>Field sketch</span><svg viewBox="0 0 400 144"><use href="assets/raid-scenes.svg#'+id+'"/></svg><i></i></span>';
  }
  const key=(s,event,p,trip)=>['vacancy:route',window.ColonyStore.roomId,s.colony.established,event.id,p.id,trip.seed].join(':');
  function task(s,event,p,ui){
    const trip=R.trail(event,p.id),choice=ui.raidChoice;
    if(!trip||trip.points||!R.member(event,p.id)||![0,1].includes(choice))return null;
    const {kind,seed}=R.challenge(trip,choice);
    const id=key(s,event,p,trip)+':'+choice;
    if(!ui.tasks?.[id]){
      let draft;
      try{draft=JSON.parse(sessionStorage.getItem(id));}catch{/* Storage is optional. */}
      ui.tasks??={};
      ui.tasks[id]=draft&&typeof draft==='object'&&!Array.isArray(draft)?draft:{};
    }
    const draft=ui.tasks[id];
    return {
      kind,seed,trip,choice,draft,
      answer:()=>puzzles.answer(kind,seed,draft),
      edit(button){
        puzzles.edit(kind,seed,draft,button);
        // Replace only the puzzle, keeping the drawer, map and sound controls mounted.
        const panel=button.closest('.drawer'),keyId=button.dataset.id;
        panel.querySelector('.rp-device').outerHTML=puzzles.render(kind,seed,draft);
        panel.querySelector('[data-action=raid-submit]').disabled=!puzzles.answer(kind,seed,draft);
        panel.querySelector('.drawer-foot .notice')?.remove();
        panel.querySelector('.rp-device :is(.rp-grid,.rp-tools) [data-id="'+keyId+'"]')?.focus({preventScroll:true});
        try{sessionStorage.setItem(id,JSON.stringify(draft));}catch{/* Keep this attempt in memory. */}
      },
      clear(){
        for(const i of [0,1]){
          const k=key(s,event,p,trip)+':'+i;
          delete ui.tasks[k];
          try{sessionStorage.removeItem(k);}catch{/* No disk draft. */}
        }
      }
    };
  }
  window.VacancyRaidPaths=(s,p,ui,{icon,trigger,esc,duration})=>{
    const archiveCount=()=>Object.keys(R.archive(s).files).length;
    const fileCount=()=>window.VacancySpareData.tune.yard.files;
    const archiveLabel=()=>archiveCount()+'/'+fileCount()+' files';
    const allFiled=()=>archiveCount()===fileCount();
    const archiveComplete=()=>R.archive(s).won&&allFiled();
    // Withdrawn raiders keep their route. Two can return with the same account,
    // but only one copy can go in the motel archive.
    const bookedFiles=(event,route)=>new Set(event.trails.filter(t=>t.route===route&&R.member(event,t.playerId)).map(t=>t.variant));
    function fileStatus(event,trip){
      if(!R.openFiles(s,trip.route).includes(trip.variant))return 'Already filed · Crew points only';
      if(event.trails.some(t=>t.playerId!==trip.playerId&&t.route===trip.route&&t.variant===trip.variant&&R.member(event,t.playerId))){
        return 'Shared file · The motel keeps one copy';
      }
      return trip.points?'New file due at the roll':'New file · Finish a puzzle to save it';
    }
    function archive(){
      const {files}=R.archive(s);
      const rows=stories[R.yardId].routes.map((route,r)=>{
        const num=3-R.openFiles(s,r).length;
        return '<section><h4>'+esc(route.name)+' <small>'+num+'/3</small></h4>'+
          route.encounters.map((scene,v)=>{
            const index=r*3+v;
            const label='<span>0'+(index+1)+'</span>';
            const choice=scene.choices[files[index]];
            if(!choice)return '<div class="yard-empty">'+label+'Missing</div>';
            return '<details class="guide-chapter yard-file"><summary>'+label+esc(scene.title)+icon('chevron')+'</summary>'+
              '<p>'+esc(scene.scene)+'</p><p><b>'+esc(choice.label)+'</b> '+esc(choice.end)+'</p></details>';
          }).join('')+'</section>';
      }).join('');
      const ending=window.VacancyLastCall.archive(s);
      const note=ending?(R.archive(s).won?'Every account is on the shelf.':'All nine accounts are safe. The first win is still worth '+window.VacancySpareData.tune.yard.rewardOnce+' shared supplies.'):
        'Pick a route with an unclaimed file. Solve one puzzle and stay on the crew until the roll. The motel keeps the account even on a loss. The first copy stays in the book.';
      const last=ending?'<details class="guide-chapter yard-afterword" data-project="yard-last"><summary>'+icon('book')+esc(ending.title)+icon('chevron')+'</summary>'+
        ending.lines.map(line=>'<p>'+esc(line)+'</p>').join('')+
        (window.VacancyGuidance?.finish(s,'All nine accounts are safe in the motel archive.')||'')+'</details>':'';
      return '<details class="guide-chapter yard-book"><summary>'+icon('book')+'Club archive · '+archiveLabel()+icon('chevron')+'</summary>'+
        '<p>'+note+'</p>'+last+rows+'</details>';
    }
    const bonus=event=>{
      if(R.atYard(event))return archive();
      const routes=new Set(R.activeTrails(event).map(v=>v.route));
      const missing=labels.filter((_,i)=>!routes.has(i));
      const note=missing.length===3?'Three different survivors must finish one route each.':missing.length?'Still needed · '+missing.join(', '):'All routes covered.';
      return '<div class="trail-bonus"><span>'+labels.map((name,i)=>'<i title="'+name+'" class="'+(routes.has(i)?'stamped-in':'')+'">'+icon(marks[i])+'</i>').join('')+
        '</span><small>'+routes.size+'/3 routes · <b>+2 supplies</b> on a win with all three.<br>'+note+'</small></div>';
    };
    function ticket(event){
      if(!event.trails||!R.member(event,p?.id))return '';
      const trip=R.trail(event,p.id);
      const name=trip&&stories[site(event)].routes[trip.route].name;
      return '<button type="button" class="trail-ticket" data-action="raid-open" data-id="'+esc(event.id)+'">'+
        icon(trip?.points?'check':trip?marks[trip.route]:'map')+'<span><strong>'+
        (!trip?'Choose a side route':trip.points?name+' complete':'Continue · '+name)+'</strong><small>'+
        (R.atYard(event)?trip?(trip.points?'Crew +2 · ':'')+fileStatus(event,trip):'Check the yard records · Solve one puzzle for +2 crew points':
          !trip?'Optional puzzle · Boost your crew for free':trip.points?reward(trip):'Pick a puzzle to earn a bonus')+'</small></span>'+icon('chevron')+'</button>';
    }
    const card=(action,i,mark,title,sub,tag)=>'<button type="button" class="trail-card" data-action="'+action+'" data-id="'+i+'"><i>'+icon(mark)+'</i><span><small>'+esc(tag)+'</small><strong>'+esc(title)+'</strong>'+esc(sub)+'</span>'+icon('chevron')+'</button>';
    function detail(event,playing){
      const id=event.id,trip=p&&R.trail(event,p.id);
      const yard=R.atYard(event);
      const place=stories[site(event)],route=trip&&place.routes[trip.route],scene=trip&&route.encounters[trip.variant];
      const benefit=i=>yard?'+2 crew points · '+scene.title:
        trip.route===0&&i===1?'Coin toss · Heads +3, tails +1':reward({route:trip.route,choice:i,points:trip.route===0?2:1});
      const kicker=duration(event.endsAt-s.minute)+' left · '+(event.mode==='defense'?'Motel watch':event.name);
      const back=trigger('raid-back','Crew',{id,icon:'users',cls:'btn secondary'});
      const step=trip?.points?3:playing?2:trip?1:0;
      const track='<ol class="trail-stages" aria-label="Side route">'+['Route','Choice','Puzzle',yard?'File':'Bonus'].map((label,i)=>
        '<li '+(i===step?'aria-current="step"':i<step?'class="visited"':'')+'>'+label+'</li>').join('')+'</ol>';
      const lead=picture(site(event))+track;
      // Preview a finished route with the saved pledge. No drafts or future recruits count.
      const preview=points=>{
        const row=R.member(event,p.id);
        return Math.round(100*R.forecast(event,{...row,points:row.points+points}).odds)+'%';
      };
      const stakes=()=>'<p class="trail-chance">Crew’s chance with saved pledges <b>'+preview(0)+'</b></p>';
      if(!trip){
        if(yard){
          const cards=place.routes.map((r,i)=>{
            const left=R.openFiles(s,i),booked=bookedFiles(event,i);
            const available=left.filter(variant=>!booked.has(variant)).length;
            const tag=!left.length?'All filed':!available?'Covered by crew':available+' unclaimed';
            return card('raid-explore',i,marks[i],r.name,
              ['Check the drivers’ paperwork.','Look through the things people left behind.','Follow the last bus route.'][i],tag);
          });
          return {title:'Choose a route',kicker,body:lead+
            '<p class="trail-copy">Your route is final. '+(allFiled()?'Every file is already in the archive.':'Pick an unclaimed file to add a new account to the archive.')+' Solve a puzzle and tap Finish route for +2 crew points and a '+preview(2)+' chance to win.</p>'+
            '<div class="trail-stack">'+cards.join('')+'</div>'+archive(),foot:back};
        }
        return {title:'Pick one route',kicker,body:lead+
          '<p class="trail-copy">Your route is final. Each has two puzzles. Finish one before the roll to help the crew.</p>'+stakes()+
          '<div class="trail-stack">'+place.routes.map((r,i)=>card('raid-explore',i,marks[i],r.name,
            ['Take +2 or flip for +1 or +3.','Shared supplies on a win or personal scrap either way.','Clear a notoriety mark or earn a shared favor on a win.'][i],
            labels[i]+' · '+(i===0?preview(2)+' with +2':preview(1)+' with +1'))).join('')+'</div>'+bonus(event),foot:back};
      }
      if(trip.points){
        const decision=scene.choices[trip.choice];
        const gamble=!yard&&trip.route===0&&trip.choice===1;
        const mark=gamble?'<span class="trail-coin">'+(trip.points===3?'H':'T')+'</span>':icon('check');
        const flip=gamble?(trip.points===3?'Heads · ':'Tails · '):'';
        return {title:route.name,kicker,body:lead+'<div class="trail-finish">'+mark+'<strong>'+flip+(yard?'Crew +2 · '+esc(scene.title):reward(trip))+'</strong></div>'+
          '<h3>'+esc(decision.label)+'</h3><p class="report-story">'+esc(decision.end)+'</p>'+
          '<p class="trail-copy"><b>Route saved.</b> '+(yard?fileStatus(event,trip)+'. ':'')+'Stay on the crew until the roll. Your points count now. The Journal will show what came home.</p>'+bonus(event),
          foot:trigger('raid-back','Back to crew',{id,icon:'users'})};
      }
      if(playing){
        const game=task(s,event,p,ui);
        if(game){
          const {kind,seed,choice,draft}=game;
          return {title:window.VacancyRaidPuzzles.titles[kind],kicker,
            body:track+'<div class="trail-aim"><b>'+esc(scene.choices[choice].label)+'</b><small>'+esc(benefit(choice))+'</small></div>'+
              puzzles.render(kind,seed,draft),
            foot:trigger('raid-submit','Finish route',{id,icon:'check',disabled:!game.answer()})+
              trigger('raid-open','Switch puzzle',{id,cls:'btn secondary'})};
        }
      }
      const choiceCard=(action,i)=>{
        const {kind}=R.challenge(trip,i);
        const chance=!yard&&trip.route===0&&i===1&&preview(3)!==preview(1)?preview(3)+' or '+preview(1):preview(yard||trip.route===0?2:1);
        return card('raid-choice',i,poses[kind],action.label,benefit(i),window.VacancyRaidPuzzles.titles[kind]+' · '+chance+' to win');
      };
      const cap=trip.route===1&&p.salvage>=99?' Your scrap is full (99).':'';
      const quiet=trip.route!==2?'':(!R.extraMarks(s)?' No extra marks to clear right now.':'')+
        (s.colony.town.defense?' The four marks that called the patrol clear when the watch ends.':' You can even clear the mark from losing this raid.');
      return {title:scene.title,kicker,body:lead+'<p class="report-story">'+esc(scene.scene)+'</p>'+stakes()+
        '<div class="trail-stack">'+scene.choices.map(choiceCard).join('')+'</div>'+
        '<p class="trail-copy">'+(yard?fileStatus(event,trip)+'. ':'')+'Try either puzzle for free. Tap <b>Finish route</b> to commit to one choice.'+(yard?'':cap+quiet)+'</p>',foot:back};
    }
    function report(r){
      const result=r.raidResult,place=stories[r.site];
      if(!place||!result)return '';
      const {points,credit,roll,total,target,trails=[]}=result;
      const faces=['','5','19','159','1379','13579','134679'];
      const dice='<span class="trail-dice" aria-hidden="true">'+Array.from({length:9},(_,i)=>'<i'+(faces[roll].includes(String(i+1))?' class="pip"':'')+'></i>').join('')+'</span>';
      const breakdown='<div class="trail-tally '+(total>=target?'won':'')+'"><span><b>'+credit+'</b>Crew</span>+<span>'+dice+'Roll '+roll+'</span>=<span><b>'+total+'</b>Total</span><span><b>'+target+'</b>Target</span></div>';
      const rounded=points===credit?'':'The crew’s '+points+' points rounded to '+credit+'. ';
      const gap=target-total;
      const outcome=gap>0?'We fell '+gap+' '+(gap===1?'point':'points')+' short.':gap===0?'We hit the target exactly.':'We beat the target by '+(-gap)+'.';
      const yard=r.site===R.yardId;
      const filed=r.tokens?.some(token=>token.startsWith('Filed · '));
      const resultNote=r.site==='defense'?(r.crew?.length?'':'Nobody took the watch. ')+'The patrol’s four marks cleared.':
        !yard?'':filed?'The new accounts are safe in the archive.':trails.length?'The motel already had these files.':'Only a finished route brings back a file.';
      const beats=trails.map(t=>{
        const path=place.routes[t.route],scene=path.encounters[t.variant],choice=scene.choices[t.choice];
        return '<li>'+icon(marks[t.route])+'<span><b>'+esc(t.name)+' · '+esc(path.name)+' +'+t.points+'</b>'+
          '<small>'+esc(choice.label)+'</small>'+esc(choice.end)+'</span></li>';
      });
      return breakdown+'<p class="trail-copy">'+rounded+outcome+(resultNote?' '+resultNote:'')+'</p>'+(beats.length?'<ul class="trail-receipt">'+beats.join('')+'</ul>':'')+(yard?archive():'');
    }
    return {picture,detail,report,ticket,bonus,archive,archiveLabel,archiveComplete,allFiled,task:event=>task(s,event,p,ui)};
  };
})();
