(() => {
  'use strict';
  const R=window.VacancyRaids, W=window.VacancyWorld, E=window.ColonyEngine;
  const skillArt={Charisma:'users',Intelligence:'book',Strength:'tool',Dexterity:'compass',Composure:'shield'};
  const percent=plan=>Math.round(plan.odds*100)+'%';
  const art={ 'bandit-0':'14% 36%','bandit-2':'76% 66%','regime-0':'59% 16%' };

  window.VacancyRaidUI=(s,p,ui,{esc,icon,trigger,fieldArt,clock,duration,practice})=>{
    const c=s.colony,t=c.town,events=R.events(s);
    const eventById=id=>events.find(e=>e.id===id);
    const broken=W.broken(s,'depot');
    const danger='Defeat costs a third of each unreserved store, rounded up.'+(broken?' Repair progress stays safe.':' The depot may break (50%).');
    const watch=()=>'<span class="watch-meter" aria-hidden="true">'+Array.from({length:R.threshold},(_,i)=>'<i class="'+(c.awareness>i?'lit':'')+'"></i>').join('')+'</span>';
    function banner(directoryOnly=false){
      if(c.displaced)return '';
      const action=(id,symbol,title,sub,cls='',end='')=>'<button type="button" class="watch-ticket '+cls+'" data-action="raids" data-id="'+esc(id)+'">'+
        fieldArt(symbol)+'<span><strong>'+esc(title)+'</strong><small>'+esc(sub)+'</small></span>'+end+icon('chevron')+'</button>';
      return '<div class="watch-board">'+events.map(e=>{
        const defending=e.mode==='defense',joined=R.member(e,p?.id);
        return action(e.id,defending?'home':'map',defending?(joined?'On watch':'Defend the motel'):'Raid · '+e.name,
          duration(e.endsAt-s.minute)+' left · '+e.crew.length+' pledged',defending?'alarm':'outbound','<b>'+percent(R.forecast(e))+'</b>');
      }).join('')+(broken?trigger('hub-place','Depot closed · Repair '+t.damage.depot.paid+'/'+t.damage.depot.cost,{id:'depot',icon:'tool',cls:'btn depot-warning'}):'')+
        (!events.length&&!directoryOnly?action('','map','County raids','Notoriety '+c.awareness+'/'+R.threshold+' · '+t.favors+(t.favors===1?' favor':' favors'),c.awareness>=3?'high':'',watch()):'')+'</div>';
    }
    function pin(){
      return '<button type="button" class="map-pin raid-pin" data-action="raids" style="--px:.26;--py:.35"><span class="pin-dot">'+icon('shield')+'</span><span class="pin-label">County bases</span></button>';
    }
    const crest=id=>'<svg class="raid-crest" viewBox="0 0 64 64" aria-hidden="true"><use href="assets/outposts.svg#'+esc(id)+'"/></svg>';
    const baseArt=b=>'<span class="raid-art" style="--site:'+art[b.id]+'">'+crest(b.id)+'<b>'+icon('shield')+b.target+'</b></span>';
    function directory(){
      const rows=R.bases.map(b=>{
        const until=t.raidedUntil?.[b.id];
        const note=until>s.minute?'On alert · '+duration(until-s.minute):b.stat+' +1';
        return '<button type="button" class="raid-site" data-action="raids" data-id="'+esc(b.id)+'">'+baseArt(b)+
          '<span><strong>'+esc(b.name)+'</strong><small>'+esc(b.place)+'</small><small>'+esc(note)+'</small></span>'+
          '<b>+'+b.loot+icon('crate')+'</b>'+icon('chevron')+'</button>';
      }).join('');
      return {title:'County bases',kicker:'Bellwether · Raid map',body:
        (events.length||broken?banner(true):'')+
        '<div class="watch-ledger"><div>Notoriety '+c.awareness+'/'+R.threshold+watch()+'</div><b>'+t.favors+(t.favors===1?' favor':' favors')+'</b></div>'+
        '<p>Failed missions leave tracks. At four marks the patrol comes for the motel. You get six hours to respond.</p>'+
        '<div class="raid-sites">'+rows+'</div><p>Pick a base to see your odds. The shield is the target. The crate is the reward.</p>'+
        '<details class="guide-chapter"><summary>'+icon('shield')+'Defending the motel'+icon('chevron')+'</summary><p>'+danger+' Repairs cost twice the build price. Personal gear stays safe.</p></details>'};
    }
    function odds(event,preview){
      const plan=R.forecast(event,preview);
      const faces=[1,2,3,4,5,6].map(n=>'<i class="'+(n>=plan.need?'win':n+1>plan.need?'partial':'')+'">'+n+'</i>').join('');
      const need=plan.need>=7?'More help needed':plan.need<=1?'All rolls win':
        !Number.isInteger(plan.need)?Math.round((1-plan.need%1)*100)+'% on a '+Math.floor(plan.need):'Roll '+plan.need+' or higher';
      return '<div class="raid-forecast" aria-live="polite"><div><small>'+(preview?'If pledged':'Crew odds')+'</small><strong>'+percent(plan)+'</strong></div>'+
        '<div><b>'+plan.points+' + roll vs '+event.target+'</b><div class="raid-die" aria-hidden="true">'+faces+'</div><small>'+need+'</small></div></div>';
    }
    function launch(base){
      const error=R.launchReason(s,p,base,E.availableSupplies(s));
      const preview=p&&R.contribution(s,{...base,crew:[]},p,{stat:R.best(p,base)});
      return {title:base.name,kicker:base.place,body:
        '<div class="raid-cover" style="--site:'+art[base.id]+'">'+crest(base.id)+'<strong>'+icon('crate')+' +'+base.loot+' supplies</strong></div>'+
        odds({...base,crew:[]},preview)+
        '<p>Spend 1 shared supply to open the raid. Everyone has an hour to join. Each raider pays 1 energy at the end.</p>'+
        (preview?'<p>You’ll start with <b>'+esc(preview.stat)+' +'+preview.points+'</b>. Change it or call for help once the crew opens.</p>':'')+
        '<p>Failure adds 1 notoriety. This base goes on alert for 24 hours, even if everyone withdraws.</p>'+
        (error?'<p class="notice">'+esc(error)+'</p>':''),
        foot:(!p?trigger('create','Create survivor'):trigger('raid-start','Raid · 1 supply',{id:base.id,icon:'compass',disabled:!!error}))+trigger('raids','Bases',{cls:'btn secondary'})};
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
      const base=R.bases.find(b=>b.id===id);
      if(base)return launch(base);
      const event=eventById(id);
      if(!event)return directory();
      const defending=event.mode==='defense',row=R.member(event,p?.id);
      const error=R.reason(s,p,event),draft=!error&&selection(event);
      const choice=(field,id,label,value,symbol,hint='')=>
        '<button type="button" data-action="raid-'+field+'" data-id="'+esc(id)+'" aria-pressed="'+(draft[field]===id)+'">'+(field==='gear'&&window.VacancyLoot.items[id]?window.VacancyPack.art(id):icon(symbol))+
          '<span>'+esc(label)+(hint?'<small>'+esc(hint)+'</small>':'')+'</span><b>+'+value+'</b></button>';
      const crew=event.crew.map(v=>'<li>'+icon('check')+'<span><b>'+esc(v.playerId===p?.id?'You':v.name)+'</b><small>'+
        esc([v.stat,v.gear==='kit'?'Field kit':window.VacancyLoot.items[v.gear]?.name||v.gear,v.ally,v.favor&&'Favor'].filter(Boolean).join(' · '))+'</small></span><strong>+'+v.points+'</strong></li>').join('');
      let preview,options='',foot='';
      if(draft){
        const allies=R.helpers(s,p,row),gear=R.gearOptions(p),favors=t.favors+Number(!!row?.favor);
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
          '<details class="guide-chapter" '+(!extras?'open':'')+'><summary>Where to find help'+icon('chevron')+'</summary><p>Bring a field kit or lamp. Follow bar leads to recruit guests and earn favors on clean or exceptional runs. Match a guest’s skill for another point.</p></details></section>';
        foot=trigger('raid-pledge',row?(changed?'Update pledge':'Pledged'):defending?'Join the watch':'Join raid · 1 energy',{id,icon:'shield',disabled:!changed})+
          (row?trigger('raid-withdraw','Withdraw',{id,cls:'btn secondary'}):'');
      }else if(!p)foot=trigger('create','Create survivor');
      const risk=defending?danger:'Win +'+event.loot+' shared supplies. Failure adds 1 notoriety. Each raider spends 1 energy at the end.';
      return {kicker:(defending?'Motel defense':'County raid')+' · '+duration(event.endsAt-s.minute)+' left',title:defending?'Hold the gate':event.name,body:
        odds(event,preview)+(event.bell?'<p class="shift-saving">'+window.VacancyPack.art('bell')+'Night bell · +1 with a volunteer</p>':'')+'<div class="raid-time">'+icon('clock')+esc(clock(event.endsAt))+(practice?trigger('raid-skip',!row?'Skip without joining':'Resolve now',{id,cls:'text-link',disabled:!!(row&&preview)}):'')+'</div>'+
        '<p class="raid-risk">'+esc(risk)+'</p>'+(error?'<p class="notice">'+esc(error)+'</p>':'')+options+
        '<section class="raid-roster"><h3>On duty · '+event.crew.length+'</h3>'+(crew?'<ul>'+crew+'</ul>':'<p>No one has pledged yet.</p>')+'</section>'+
        trigger('raids','County bases',{cls:'btn secondary',icon:'compass'}),foot};
    }
    return {banner,pin,detail,toggle,selection,eventById};
  };
})();
