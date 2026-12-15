(() => {
  'use strict';
  const R=window.VacancyRaids, W=window.VacancyWorld, E=window.ColonyEngine;
  const skillArt={Charisma:'users',Intelligence:'book',Strength:'tool',Dexterity:'compass',Composure:'shield'};
  const percent=plan=>Math.round(plan.odds*100)+'%';
  const stories=window.VacancyRaidStories;

  window.VacancyRaidUI=(s,p,ui,{esc,icon,trigger,fieldArt,clock,duration})=>{
    const paths=window.VacancyRaidPaths(s,p,ui,{esc,icon,trigger,duration});
    const c=s.colony,t=c.town,events=R.events(s);
    const eventById=id=>events.find(e=>e.id===id);
    const broken=W.broken(s,'depot');
    const danger='A loss costs a third of each unreserved stockpile, rounded up.'+(broken?' Repairs stay safe.':' The depot has a 50% chance of breaking.');
    const guide=(title,copy)=>'<details class="guide-chapter"><summary>'+icon('book')+esc(title)+icon('chevron')+'</summary><p>'+esc(copy)+'</p></details>';
    const rule='Add a six-sided die to the crew’s points. Meet or beat the target to win. Gold numbers win outright. A striped number needs a fraction of a point to round up.';
    const clockwork='The roll happens at the deadline, even if everyone is offline. Check the Journal for the result.';
    const watch=()=>'<span class="watch-meter" aria-hidden="true">'+Array.from({length:R.threshold},(_,i)=>'<i class="'+(c.awareness>i?'lit':'')+'"></i>').join('')+'</span>';
    function banner(directoryOnly=false){
      if(c.displaced)return '';
      const action=(id,symbol,title,sub,cls='',end='')=>'<button type="button" class="watch-ticket '+cls+'" data-action="raids" data-id="'+esc(id)+'">'+
        fieldArt(symbol)+'<span><strong>'+esc(title)+'</strong><small>'+esc(sub)+'</small></span>'+end+icon('chevron')+'</button>';
      return '<div class="watch-board">'+events.map(e=>{
        const defending=e.mode==='defense',joined=R.member(e,p?.id);
        return action(e.id,defending?'home':'map',defending?(joined?'On watch':'Defend the motel'):'Raid · '+e.name,
          duration(e.endsAt-s.minute)+' left · '+(joined&&e.trails&&!R.trail(e,p.id)?.points?'Side route open':e.crew.length+' pledged'),defending?'alarm':'outbound','<b>'+percent(R.forecast(e))+'</b>');
      }).join('')+(broken?trigger('hub-place','Depot closed · Repair '+t.damage.depot.paid+'/'+t.damage.depot.cost,{id:'depot',icon:'tool',cls:'btn depot-warning'}):'')+
        (!events.length&&!directoryOnly?action('','map','County raids','Notoriety '+c.awareness+'/'+R.threshold+' · '+t.favors+(t.favors===1?' favor':' favors'),c.awareness>=3?'high':'',watch()):'')+'</div>';
    }
    function pin(){
      return '<button type="button" class="map-pin raid-pin" data-action="raids" style="--px:.26;--py:.35"><span class="pin-dot">'+icon('shield')+'</span><span class="pin-label">County bases</span></button>';
    }
    const crest=id=>id===R.yardId?'<b class="yard-stamp" aria-hidden="true">17</b>':
      '<svg class="raid-crest" viewBox="0 0 64 64" aria-hidden="true"><use href="assets/outposts.svg#'+esc(id)+'"/></svg>';
    const cover=(site,label)=>'<div class="raid-cover">'+paths.picture(site)+'<strong>'+label+'</strong></div>';
    function directory(){
      const rows=R.sites(s).map(b=>{
        const remaining=(t.raidedUntil?.[b.id]||0)-s.minute;
        const note=remaining>0?'Alert · '+duration(remaining):b.stat+' +1';
        const reward=b.id===R.yardId?paths.archiveLabel():'+'+b.loot+' supplies';
        return '<button type="button" class="raid-site" data-action="raids" data-id="'+esc(b.id)+'">'+
          paths.picture(b.id)+'<span class="site-plate">'+crest(b.id)+'<span><strong>'+esc(b.name)+'</strong><small>'+esc(b.place)+'</small></span>'+icon('chevron')+'</span>'+
          '<span class="site-labels"><span>'+esc(note)+'</span><b>Target '+b.target+'</b><b>'+reward+'</b></span></button>';
      }).join('');
      return {title:'County raids',kicker:'Bellwether · Choose a base',body:
        (events.length||broken?banner(true):'')+
        '<div class="watch-ledger"><div>Notoriety '+c.awareness+'/'+R.threshold+watch()+'</div><b>'+t.favors+(t.favors===1?' favor':' favors')+'</b></div>'+
        '<p class="trail-copy">Bring supplies back to the motel. Lose a raid and you leave a mark. Four marks bring a patrol to your door.</p>'+
        '<div class="raid-sites">'+rows+'</div>'+
        guide('How raids work','Spend 1 shared supply to open a crew for an hour. Pledge a skill, add help and take an optional side route. Each raider pays 1 energy at the roll. '+rule+' '+clockwork)+
        guide('Defending the motel','Failed and costly missions can also leave marks. At four, you have six hours to pledge at the gate for free. '+danger+' Repairs cost twice the build price. Personal gear stays safe.')};
    }
    function odds(event,preview){
      const plan=R.forecast(event,preview);
      const faces=[1,2,3,4,5,6].map(n=>'<i class="'+(n>=plan.need?'win':n+1>plan.need?'partial':'')+'">'+n+'</i>').join('');
      // On a six even a quarter point can round up to close the last gap.
      const shortfall=plan.need-7+0.25;
      const need=plan.need>=7?'Need '+shortfall+' more '+(shortfall===1?'pt':'pts')+' for a chance':plan.need<=1?'All rolls win':
        !Number.isInteger(plan.need)?Math.round((1-plan.need%1)*100)+'% on a '+Math.floor(plan.need)+(plan.need<6?' · Higher wins':''):'Roll '+plan.need+' or higher';
      return '<div class="raid-forecast" aria-live="polite"><div><small>'+(preview?'If pledged':'Crew odds')+'</small><strong>'+percent(plan)+'</strong></div>'+
        '<div><b>'+plan.points+' pts + die vs '+event.target+'</b><div class="raid-die" aria-hidden="true">'+faces+'</div><small>'+need+'</small></div></div>';
    }
    function launch(base){
      const error=R.launchReason(s,p,base,E.availableSupplies(s));
      const preview=p&&R.contribution(s,{...base,crew:[]},p,{stat:R.best(p,base)});
      const yard=base.id===R.yardId,spare=window.VacancySpareData;
      const prize=yard?(base.loot?'First win · +'+base.loot+' supplies':'Archive only · No loot'):'+'+base.loot+' shared supplies on a win';
      const risk=yard?spare.copy[base.loot?'yard':'replay'].body+' The yard closes for 24 hours.':'A loss adds 1 notoriety. The base goes on alert for 24 hours, win or lose.';
      const witness=yard?'<details class="guide-chapter yard-witness"><summary>'+icon('radio')+'Witness account · Free'+icon('chevron')+'</summary>'+
        '<img src="assets/spare/sweeper.webp" alt="A yellow machine wheels away a rack of coats." loading="lazy">'+
        '<p>'+esc(spare.chapter.story.yard)+'</p><p>“'+esc(spare.homecoming.closing.witness)+'”</p></details>':'';
      return {title:base.name,kicker:base.place,body:
        cover(base.id,icon(yard?'book':'crate')+' '+prize)+
        '<p class="report-story">'+esc(stories[base.id].intro)+'</p>'+
        (yard?witness+paths.archive():'')+
        '<div class="raid-cost"><span>'+icon('crate')+'<b>1 supply</b>to open</span><span>'+icon('clock')+'<b>1 hour</b>to join</span><span>'+icon('lightning')+'<b>1 energy</b>per raider</span></div>'+
        '<p class="raid-risk">'+esc(risk)+'</p>'+
        odds({...base,crew:[]},preview)+
        (preview?'<p class="trail-copy">You start pledged with <b>'+esc(preview.stat)+' +'+preview.points+'</b>. Add gear, bring friends or solve a side route before the roll.</p>':'')+
        guide('How to win',rule+' '+clockwork+' Withdraw before the roll to save energy. The opening supply stays spent.')+
        (error?'<p class="notice">'+esc(error)+'</p>':''),
        foot:(!p?trigger('create','Create survivor'):trigger('raid-start',yard&&!base.loot?'Archive trip · 1 supply':'Raid · 1 supply',{id:base.id,icon:'compass',disabled:!!error}))+trigger('raids','Bases',{cls:'btn secondary'})};
    }
    // Only the draft selection is local. Server state owns all reservations and scores.
    function selection(event){
      const row=R.member(event,p.id);
      const key=JSON.stringify([event.id,p.id,row]);
      if(ui.raidPick?.key!==key){
        const fields={stat:row?.stat||R.best(p,event)};
        for(const k of ['gear','support','favor'])if(row?.[k])fields[k]=row[k];
        ui.raidPick={key,fields};
      }
      return ui.raidPick.fields;
    }
    function toggle(field,id){
      const event=eventById(ui.drawer?.id);
      if(!p||!event)return;
      const draft=selection(event);
      if(field!=='stat'&&draft[field]===id)delete draft[field];
      else draft[field]=id;
    }
    function detail(id){
      const base=R.sites(s).find(b=>b.id===id);
      if(base)return launch(base);
      const event=eventById(id);
      if(!event)return directory();
      const defending=event.mode==='defense',row=R.member(event,p?.id);
      const error=R.reason(s,p,event),draft=!error&&selection(event);
      const choice=(field,id,label,value,symbol,hint='')=>
        '<button type="button" data-action="raid-'+field+'" data-id="'+esc(id)+'" aria-pressed="'+(draft[field]===id)+'">'+(field==='gear'&&window.VacancyLoot.items[id]?window.VacancyPack.art(id):icon(symbol))+
          '<span>'+esc(label)+(hint?'<small>'+esc(hint)+'</small>':'')+'</span><b>+'+value+'</b></button>';
      const crew=event.crew.map(v=>{
        const extra=R.trail(event,v.playerId)?.points||0;
        return '<li><button class="raid-person" type="button" data-action="character" data-id="'+esc(v.playerId)+'">'+icon('check')+'<span><b>'+esc(v.playerId===p?.id?'You':v.name)+'</b><small>'+
        esc([v.stat,R.gearLabel(v.gear),v.ally,v.favor&&'Favor',extra?'Side route +'+extra:''].filter(Boolean).join(' · '))+'</small></span><strong>+'+(v.points+extra)+'</strong>'+icon('chevron')+'</button></li>';
      }).join('');
      let preview,options='',foot='';
      if(draft){
        const allies=R.helpers(s,p,row),gear=R.gearOptions(p,event),favors=t.favors+Number(!!row?.favor);
        if(!allies.some(g=>g.id===draft.support))delete draft.support;
        if(!gear.some(g=>g.id===draft.gear))delete draft.gear;
        if(!favors)delete draft.favor;
        const plan=R.contribution(s,event,p,draft);
        const changed=plan.points!==row?.points||['stat','gear','support','favor'].some(key=>row?.[key]!==draft[key]);
        if(changed)preview=plan;
        const choices=E.STATS.map(stat=>choice('stat',stat,stat,R.effect(p,event,stat),skillArt[stat])).join('');
        const extras=gear.map(g=>choice('gear',g.id,g.id==='kit'?'Field kit':g.name,g.bonus,'bag',g.id==='kit'?'Uses 1 of '+p.kitUses:'Reusable')).join('')+
          allies.map(g=>choice('support',g.id,g.name,1+Number((g.stat||g.strength)===draft.stat),'users',g.stat||g.strength)).join('')+
          (favors?choice('favor','yes','Call in a favor',2,'radio','Spend 1 of '+favors):'');
        options='<section class="raid-select"><h3>Your skill <small>'+esc(event.stat)+' gets +1</small></h3><div>'+choices+'</div></section>'+
          '<section class="raid-select"><h3>Support <small>One of each</small></h3>'+(extras?'<div>'+extras+'</div>':'')+
          guide('How support works','Pick up to one item, one companion and one favor. Match a companion’s skill for an extra point. Follow leads at the bar to meet guests and earn favors. Pledged favors are reserved now. They and kit charges are spent at the roll.')+'</section>';
        foot=trigger('raid-pledge',row?(changed?'Update pledge':'Pledged'):defending?'Join the watch':'Join raid · 1 energy',{id,icon:'shield',disabled:!changed})+
          (row?trigger('raid-withdraw','Withdraw',{id,cls:'btn secondary'}):'');
      }else if(!p)foot=trigger('create','Create survivor');
      const reward=R.atYard(event)?(event.loot?'First win earns '+event.loot+' supplies.':'Archive trip only. No loot.'):'Win '+event.loot+' shared supplies.';
      const risk=defending?'Free to join. '+danger:reward+' A loss adds 1 notoriety. Each raider pays 1 energy at the roll.';
      const timeLeft=duration(event.endsAt-s.minute)+' left';
      const post=defending?'defense':event.baseId;
      return {kicker:(defending?'Motel defense':'County raid')+' · '+timeLeft,title:defending?'Hold the gate':event.name,body:
        cover(post,icon('clock')+'Rolls '+esc(clock(event.endsAt)))+
        (defending&&!row?'<p class="report-story">'+esc(stories.defense.intro)+'</p>':'')+
        odds(event,preview)+(event.bell?'<p class="shift-saving">'+window.VacancyPack.art('bell')+'Night bell · +1 with a volunteer</p>':'')+
        '<p class="raid-risk">'+esc(risk)+'</p>'+(error?'<p class="notice">'+esc(error)+'</p>':'')+
        paths.ticket(event)+
        (!row&&draft&&event.trails?'<p class="trail-copy">Join to unlock a side route. You can update your pledge or withdraw before the roll.</p>':'')+options+
        '<section class="raid-roster"><h3>On duty · '+event.crew.length+'</h3>'+(crew?'<ul>'+crew+'</ul>':'<p>No one has pledged yet.</p>')+'</section>'+
        (event.trails?paths.bonus(event):'')+guide('When the crew rolls',rule+' '+clockwork+
          ' Only the final crew counts. Withdraw to free your gear and favor. Rejoin to restore your side route.'+
          (defending?' The watch removes four marks. Depot repairs cost twice the build price.':' If everyone leaves, the raid is called off. The base stays on alert and the supply is spent.'))+
        trigger('raids','County bases',{cls:'btn secondary',icon:'compass'}),foot};
    }
    return {banner,pin,detail,toggle,selection,eventById};
  };
})();
