// One read-only view of the club's latest snapshot. Every shortcut opens an
// existing screen. Nothing here signs up a player or spends colony supplies.
(() => {
  'use strict';
  const E=window.ColonyEngine, W=window.VacancyWorld, R=window.VacancyRaids;
  const names={food:'Food',water:'Water',parts:'Parts',materials:'Materials'};
  const counters={food:'food',water:'water',parts:'armory',materials:'depot'};
  const artwork={depot:'board',bar:'journal',housing:'home',water:'wave',food:'meal',armory:'tool',trade:'crate',news:'radio'};
  const locked=(s,key)=>W.broken(s,'depot')&&['parts','materials'].includes(key);
  const plural=n=>n+(n===1?' supply':' supplies');
  function sign(s,{esc,icon,fieldArt}){
    const c=s.colony, t=c.town, b=E.night(s);
    const issue=c.displaced?'Shelter lost':t.defense?'Under attack':
      s.survivors.some(p=>p.condition==='Stranded')?'Rescue needed':
      b.short?'Short by '+b.short:W.broken(s,'depot')?'Depot closed':
      t.short.length?t.short.length+(t.short.length===1?' delivery due':' deliveries due'):
      c.shelter<=1?'Roof critical':c.awareness>=R.threshold-1?'High notoriety':'';
    return '<button type="button" data-action="ledger" data-id="map" class="motel-sign'+(issue?' attention':'')+'">'+
      fieldArt('home')+'<span>Motel status<small>'+esc(issue||(b.base?'Tonight covered':'No upkeep'))+'</small></span>'+icon('chevron')+'</button>';
  }

  function panel(s,p,tab,{esc,icon,fieldArt,goodsArt,time,duration,rows,shiftTime}){
    const c=s.colony, t=c.town, b=E.night(s), depotDown=W.broken(s,'depot');
    const watch=t.defense, midnight=window.ColonyCalendar.next(s.minute,s,1440);
    const roster=s.survivors.filter(v=>v.condition!=='Lost');
    const rescue=roster.filter(v=>v.condition==='Stranded').sort((a,b)=>a.rescueBy-b.rescueBy)[0];
    const open=W.facilities.filter(v=>W.open(s,v.id)).length;
    const busy=who=>R.busy(s,who.id)||Object.values(s.runs).some(r=>r.crew.some(v=>v.playerId===who.id)||r.assistants.includes(who.id));
    const free=roster.filter(v=>v.condition==='Ready'&&!busy(v)&&E.availableEnergy(s,v.id)>=1).length;
    const atHome=p?.condition==='Ready'&&!busy(p)&&!c.displaced;
    const note=copy=>'<p class="motel-note">'+esc(copy)+'</p>';
    const block=(name,body)=>'<section class="motel-block"><h3>'+esc(name)+'</h3>'+body+'</section>';
    const link=(action,id,art,title,detail,tone='')=>'<button type="button" class="motel-link '+tone+'" data-action="'+action+'" data-id="'+esc(id)+'">'+
      art+'<span><strong>'+esc(title)+'</strong><small>'+esc(detail)+'</small></span>'+icon('chevron')+'</button>';
    const inventory=(key)=>names[key]+' · '+t.stock[key]+'/'+W.capacity(s,key);
    const trip=id=>E.MISSIONS.find(m=>m.id===id);
    const canFinish=id=>p&&!E.canJoin(s,p.id,id)&&(s.runs[id]?.endsAt??s.minute+shiftTime(trip(id)))<=midnight;
    const repair=()=>link('hub-place','depot',fieldArt('tool'),'Repair Bob’s depot',
      t.damage.depot.paid+'/'+t.damage.depot.cost+' paid · Parts and materials locked','danger');
    function cover(){
      const result=c.displaced?'Shelter lost':!b.base?'No upkeep':b.short?'Short by '+b.short:'Covered tonight';
      const outcome=c.displaced?'Move to a new motel to restore town services.':!b.base?'Upkeep starts with a living survivor.':
        b.damage?(c.shelter===1?'Falling short tonight will cost us the motel.':'We came up short last night. Cover the gap by midnight or lose 1 shelter.'):
        b.short?'Services may close tomorrow. Two short nights in a row cost 1 shelter.':
        b.plate?'Supper covers the last supply.':b.left===0?'Nothing spare. Save shared supplies for tonight.':
        plural(b.left)+' left after upkeep.';
      return '<section class="motel-banner'+(b.short||c.displaced?' danger':'')+'">'+
        '<span class="eyebrow">'+icon('clock')+(b.base?'Midnight in '+esc(duration(midnight-s.minute)):'Upkeep paused')+'</span>'+
        '<h3 class="upkeep-result">'+esc(result)+'</h3><p>'+esc(outcome)+'</p></section>';
    }
    function essentials(){
      const crew=link('nav','survivors',fieldArt('users'),'Crew',free+' of '+roster.length+' free');
      const services=c.displaced?'':link('ledger','town',fieldArt('board'),'Services',open+'/'+W.facilities.length+' open');
      const shelter='<div class="shelter-status">'+fieldArt('home')+
        '<span>Shelter<progress class="shift-meter" value="'+c.shelter+'" max="5" aria-label="Shelter condition"></progress></span>'+
        '<strong>'+c.shelter+' / 5</strong></div>';
      return '<div class="motel-vitals">'+shelter+'<div class="motel-pair">'+crew+services+'</div></div>';
    }
    function actions(){
      const list=[];
      if(watch)list.push(link('raids',watch.id,fieldArt('shield'),'Defend the motel',watch.crew.length+' pledged · Ends '+time(watch.endsAt),'danger'));
      if(rescue)list.push(link('mission','rescue',fieldArt('plus'),'Rescue '+rescue.name,'Return by '+time(rescue.rescueBy),'danger'));
      if(c.displaced){
        list.push(link('mission','resettle',fieldArt('home'),'Find a new foothold',s.runs.resettle?'Move ends '+time(s.runs.resettle.endsAt):
          Object.keys(s.runs).length?'Wait for the last crew to return':'Keep your packs and county records','danger'));
        return list.join('');
      }
      if(b.short){
        // A donation to reopen a service is consumed immediately. An extra
        // crate of an already-stocked kind cannot reduce the same bill twice.
        const key=W.goods.find(k=>p?.goods[k]&&!locked(s,k)&&!t.short.includes(k)&&!t.stock[k]);
        const remaining=W.tradeLimit(s)-(t.tradeAt===W.period(s)?t.tradeCount:0);
        if(atHome&&key)list.push(link('hub-place',counters[key],goodsArt(key),'Bring 1 '+key+' from your pack','Donate at '+W.place(counters[key]).name+' to save 1 supply'));
        else if(canFinish('cistern'))list.push(link('mission','cistern',goodsArt('water'),'Work the cistern','Earn supplies before midnight'));
        else if(canFinish('pantry')&&b.due+b.crates.length>1)
          list.push(link('mission','pantry',goodsArt('food'),'Seal the pantry','Save 1 supply tonight'));
        else if(atHome&&W.open(s,'trade')&&remaining>0&&p.salvage>=W.rate(s))
          list.push(link('hub-place','trade',fieldArt('crate'),'Trade for supplies',W.rate(s)+' scrap buys 1 supply'));
        else list.push(link('nav','survivors',fieldArt('users'),'Check crew availability',
          atHome?'See who can help before midnight':'See who’s home to make a delivery'));
      }
      if(depotDown)list.push(repair());
      for(const k of t.short){
        const services=W.facilities.filter(v=>v.supply===k&&!W.broken(s,v.id)).map(v=>v.name);
        const give=atHome&&p.goods[k]>0&&!locked(s,k);
        const run=s.runs['service-'+k];
        list.push(link(give?'hub-place':'mission',give?counters[k]:'service-'+k,goodsArt(k),
          give?'Deliver 1 '+k:run?names[k]+' due '+time(run.endsAt):'Restore '+k+' delivery',services.join(' & ')+' · Limited hours','warning'));
      }
      if(c.shelter<5&&b.base)list.push(link('mission','clinic',fieldArt('tool'),'Patch the clinic roof',
        s.runs.clinic?'Shift ends '+time(s.runs.clinic.endsAt):
          b.damage&&!canFinish('clinic')?'Check the crew’s timing before midnight':'Restore 1 shelter',c.shelter===1?'warning':''));
      return list.join('');
    }
    function receipt(){
      if(!b.base)return '';
      const saving=b.base-b.crates.length-b.due;
      const entries=[['Base upkeep',plural(b.base)],['Pantry & storage',saving?'−'+saving:'—'],
        ['Crates used',b.crates.length?'−'+b.crates.length:'—'],['Due at midnight',plural(b.due)],
        ['Shared supplies',c.supplies],['Held for missions',c.supplies-b.free],['Garden harvest','+'+b.production],
        ['Free after harvest',b.free+b.production]];
      if(b.kitchen)entries.push([b.kitchen==='cooking'?'Supper cooking':'Supper ready',b.plate?'Covers 1':'Expires unused']);
      entries.push(['Paid from supplies',b.paid],[b.short?'Still missing':'Left after upkeep',b.short||b.left]);
      const report=s.reports.find(r=>r.missionId==='upkeep');
      const history=report?link('report',report.id,fieldArt('journal'),'Last upkeep · '+report.outcome,time(report.minute)):'';
      return block('Midnight bill',rows(entries)+note('Based on current stores and signed supper duty. Crew returns and spending can change the bill.')+
        note('One short night can limit services. Each short night in a row after that costs 1 shelter. A paid night clears shortages and breaks the streak.')+history);
    }
    function stores(){
      const list=W.goods.map(k=>{
        const closed=locked(s,k), needed=t.short.includes(k), used=b.crates.includes(k);
        const badge=c.displaced?'Closed':closed?'Depot locked':needed?'Restock':used?'−1 tonight':t.stock[k]?'In reserve':'Empty';
        const dest=closed?'depot':counters[k];
        return '<button class="motel-store" data-action="hub-place" data-id="'+dest+'" type="button">'+goodsArt(k)+
          '<span><strong>'+inventory(k)+'</strong><progress class="shift-meter" aria-label="'+names[k]+' in storage" value="'+t.stock[k]+'" max="'+W.capacity(s,k)+'"></progress>'+
          '<small>'+(p?p.goods[k]+' in pack':'')+(t.overflow[k]?' · '+t.overflow[k]+(depotDown?' locked':' overflow'):'')+'</small></span>'+
          '<b class="'+(needed||closed?'warning':used?'good':'')+'">'+badge+'</b>'+icon('chevron')+'</button>';
      }).join('');
      return block('Shared supplies','<div class="motel-totals">'+rows([['On hand',c.supplies],['Held for missions',c.supplies-b.free],['Available',b.free]])+'</div>')+
        block('Stored crates',list+note('Bob takes one crate of each kind at most, in this order. Each pays for one supply.'))+
        (depotDown?repair():'')+
        (t.short.length?note('The first missing crate restores service immediately. It won’t go into storage. A recovery shift also works.'):'')+
        receipt();
    }
    function town(){
      const places=W.facilities.map(v=>{
        const id=v.id, level=t.levels[id], paid=t.work[id], cost=W.projectCost(s,id);
        const state=c.displaced?'Closed':W.broken(s,id)?'Repair needed':!W.open(s,id)?'Needs '+v.supply:'Open';
        const work=paid?' · '+(depotDown?'Paused':t.pending[id]?'Opens '+time(t.pending[id]):paid+'/'+cost+' funded'):'';
        return link('hub-place',id,fieldArt(artwork[id]),v.name,'Lv '+level+' · '+state+work,W.open(s,id)?'':'warning');
      }).join('');
      return block('Town services','<div class="motel-places">'+places+'</div>')+
        block('Around the motel',rows([['Pool garden',c.garden>=2?'+1 each midnight':c.garden+'/2 shifts'],
          ['Supply van',c.van?'+1 on ferry trips':c.battery?(c.batteryDryAt>s.minute?'Ready at '+time(c.batteryDryAt):'Install battery'):'Needs battery'],
          ['Station filter',c.filter?'Spillway open':'At the pumps'],['Fatigue protection',c.wellFedUntil>s.minute?'Until '+time(c.wellFedUntil):'Inactive'],
          ['Ferry trust',c.trust>=3?c.trust+' · Easier trades':(c.trust||0)+' / 3'],['Favors',t.favors],['Guest rooms',t.guests.length+'/'+(t.levels.housing+1)]]))+
        window.VacancyPack.fixtures(s)+
        (c.van?link('mission','ferry',fieldArt('ferry'),'Trade at the ferry','The van brings back 1 extra supply on success'):
          link('mission',c.battery?'install':'depot',fieldArt('tool'),c.battery?'Garage':'Find a battery',c.battery?'Check installation':'County depot'));
    }
    const selected=c.displaced?'tonight':tab;
    const tabs=c.displaced?'':'<div class="motel-tabs" role="group" aria-label="Motel status">'+
      [['tonight','Tonight'],['stores','Stores'],['town','Town']].map(([id,label])=>
        '<button type="button" data-action="ledger" data-id="'+id+'" aria-pressed="'+(selected===id)+'">'+label+'</button>').join('')+'</div>';
    const summary=()=>cover()+essentials()+actions()+(b.base?
      link('ledger','stores',fieldArt('crate'),'Tonight’s bill',plural(b.due)+' due · '+b.free+' free'+(b.production?' · Garden +1':'')+(b.plate?' · Supper +1':''))+
      link('raids',watch?.id||'',fieldArt('shield'),'Notoriety · '+c.awareness+'/'+R.threshold,
        watch?'Defend until '+time(watch.endsAt):'At '+R.threshold+' the motel comes under attack',c.awareness>=R.threshold-1?'warning':'')+
      (c.garden<2?link('mission','garden',fieldArt('leaf'),'Tend the pool garden',c.garden+'/2 shifts · Then +1 supply each night'):'')+
      (t.short.length?note('Paying tonight’s bill clears delivery shortages. Depot repairs are separate.'):note('Tap Stores for the full bill. Crew returns and spending can change it.')):'');
    return {kicker:'Settlement '+c.settlement+' · Day '+E.day(s.minute,s),title:'Motel status',tabs,
      body:selected==='stores'?stores():selected==='town'?town():summary()};
  }
  window.VacancyMotel={sign,panel};
})();
