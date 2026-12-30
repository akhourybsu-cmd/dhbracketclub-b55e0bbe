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
  // A paid project still occupies its slot until the next refill opens it.
  // Count completed construction from installed levels, never the rolling log.
  function works(s){
    const t=s.colony.town;
    const sites=s.fronts?[...W.facilities,W.place('perimeter')]:W.facilities;
    const started=sites.filter(v=>t.work[v.id]);
    const built=sites.reduce((n,v)=>n+t.levels[v.id]-1,0);
    const total=sites.reduce((n,v)=>n+v.stages.length-1,0);
    const slots=t.levels.depot>=3&&W.open(s,'depot')?2:1;
    return {started,built,total,slots};
  }
  function projectNote(s,id,time){
    const t=s.colony.town;
    if(!t.work[id])return '';
    if(W.broken(s,'depot'))return 'Paused for repairs';
    if(t.pending[id])return 'Opens '+time(t.pending[id]);
    const cost=W.projectCost(s,id),v=W.place(id);
    if(t.levels[id]===4&&!t.found[id]&&t.work[id]===cost-1)return 'Needs '+v.signature;
    return t.work[id]+'/'+cost+' paid';
  }
  // Reopening upgraded food or water storage can change the whole bill.
  // A new crate may also replace a later one without lowering the total.
  // Quote the actual delivery rules on a private copy of Bob’s shelves.
  function previewDelivery(s,key){
    const t=s.colony.town, restored=t.short.includes(key);
    if(s.colony.displaced||!W.goods.includes(key)||locked(s,key)||(!restored&&t.stock[key]>=W.capacity(s,key)))return null;
    const copy={...s,colony:{...s.colony,town:{...t,short:[...t.short],stock:{...t.stock},overflow:{...t.overflow}}}};
    W.deliver(copy,key);
    const before=E.night(s),after=E.night(copy);
    return {restored,covered:after.due<before.due,held:before.crates.find(k=>!after.crates.includes(k)),
      due:after.due,short:after.short,clearsAtMidnight:restored&&!before.short};
  }
  // Both the counter and the walk-up slip describe the same change in
  // tonight's bill, including a crate displaced by the delivery order.
  function deliveryNote(plan){
    if(!plan)return '';
    const effect=plan.restored?'Restores service now'+(plan.covered?' and saves 1 supply':
      plan.clearsAtMidnight?' · Otherwise reopens after payment':' · Bill unchanged'):
      plan.covered?'Saves 1 supply tonight':plan.held?'Bob saves 1 '+plan.held+' crate for later':'Stores it for later';
    const bill=plan.short?'Still short by '+plan.short:plan.due?plan.due+' due':'Nothing due';
    return effect+' · '+bill;
  }
  const balance=b=>b.short?'short by '+b.short:b.left?b.left+' left':'covered exactly';
  function shiftQuote(s,p,m,role,esc){
    if(!p||!m)return '';
    const after=E.quoteNight(s,{missionId:m.id,playerId:p.id,role});
    if(!after)return '';
    const before=E.night(s),late=after.end>after.midnight,more=after.base-before.base;
    const same=after.short===before.short&&after.left===before.left;
    if(same&&!more&&!after.understaffed&&m.id!=='pantry'&&!m.delivery&&after.shelter===before.shelter)return '';
    const risk=after.short>before.short||after.shelter<before.shelter;
    const note=after.understaffed?'Without a partner the shift won’t leave. ':
      m.id==='resettle'?'The first night at the new motel. ':
      (more>0?'Another worker adds '+plural(more)+' to upkeep. ':'')+
      (late?'This crew returns after midnight. ':m.delivery?'The first crate restores service. ':'')+
      (after.shelter<before.shelter?'We’d lose a room. ':after.shelter>before.shelter?'Shelter improves by 1. ':'');
    const result=m.id==='resettle'?(late?'Move finishes after midnight':'Next bill · '+plural(after.due)+' due · '+balance(after)):
      same?'Midnight balance unchanged · '+balance(after):
      'Midnight · '+balance(before)+' without you → '+balance(after)+' with you';
    return '<p class="shift-forecast'+(risk?' notice':'')+'"><strong>'+esc(result)+'</strong><br>'+
      esc(note+'Only signed crews count'+(after.uncertain?'. Risky returns are excluded.':'.'))+'</p>';
  }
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
    const helps=id=>canFinish(id)&&E.quoteNight(s,{missionId:id,playerId:p.id}).short<b.short;
    const repair=()=>link('hub-place','depot',fieldArt('tool'),'Repair Bob’s depot',
      t.damage.depot.paid+'/'+t.damage.depot.cost+' paid · Use scrap or shared supplies to unlock parts and materials','danger');
    function cover(){
      const result=c.displaced?'Shelter lost':!b.base?'No upkeep':b.short?'Short by '+plural(b.short):'Covered tonight';
      const outcome=c.displaced?'The last room flooded. Find dry rooms to reopen Town.':!b.base?'Bob starts the nightly bill when a survivor checks in.':
        b.damage?(b.shelter===0?'Falling short tonight will cost us the motel.':'We came up short last night. Cover the gap by midnight or lose 1 shelter.'):
        b.short?'A missed delivery limits service. A second short night costs 1 shelter.':
        b.plate?'The staff supper covers the last supply.':b.left===0?'Nothing spare. Save shared supplies for tonight.':
        plural(b.left)+' left after upkeep.';
      const windows=Array.from({length:5},(_,i)=>'<i class="'+(i<c.shelter?'lit':'dark')+'"></i>').join('');
      return '<section class="motel-banner'+(b.short||c.displaced?' danger':'')+'">'+
        '<span class="eyebrow">'+icon('clock')+(b.base?'Midnight in '+esc(duration(midnight-s.minute)):'Upkeep paused')+'</span>'+
        '<h3 class="upkeep-result">'+esc(result)+'</h3><p>'+esc(outcome)+'</p>'+
        '<div class="room-row shelter-status"><strong>Shelter</strong><progress aria-label="Shelter condition" max="5" value="'+c.shelter+'"></progress><span aria-hidden="true">'+windows+'</span><b aria-hidden="true">'+c.shelter+' / 5</b></div></section>';
    }
    function essentials(){
      const crew=link('nav','survivors',fieldArt('users'),'Crew',free+' of '+roster.length+' free');
      const services=c.displaced?'':link('ledger','town',fieldArt('board'),'Services',open+'/'+W.facilities.length+' open');
      return '<div class="motel-vitals"><div class="motel-pair">'+crew+services+'</div></div>';
    }
    function actions(){
      const list=[];
      if(watch)list.push(link('raids',watch.id,fieldArt('shield'),'Defend the motel',watch.crew.length+' pledged · No energy needed · Ends '+time(watch.endsAt),'danger'));
      if(rescue){
        const {open}=E.windowFor(s,'rescue');
        list.push(link('mission','rescue',fieldArt('plus'),(open?'Rescue ':'Rescue status · ')+rescue.name,
          window.VacancyGuidance.rescueTime(s),open?'danger':''));
      }
      if(c.displaced){
        list.push(link('mission','resettle',fieldArt('home'),'Find a new foothold',s.runs.resettle?'Move ends '+time(s.runs.resettle.endsAt):
          Object.keys(s.runs).length?'Wait for the last crew to return':'Keep your packs and county records. Rebuild Town at the new motel.','danger'));
        return list.join('');
      }
      const key=b.short&&atHome&&W.goods.find(k=>p.goods[k]&&previewDelivery(s,k)?.covered);
      if(b.short){
        const remaining=W.tradeLimit(s)-(t.tradeAt===W.period(s)?t.tradeCount:0);
        if(key)list.push(link('hub-place',counters[key],goodsArt(key),'Bring 1 '+key+' crate from your pack',
          t.short.includes(key)?'Reopen storage and save 1 supply tonight':'Donate at '+W.place(counters[key]).name+' to save 1 supply'));
        else if(helps('cistern'))list.push(link('mission','cistern',goodsArt('water'),'Work the cistern','Earn supplies before midnight'));
        else if(helps('pantry'))
          list.push(link('mission','pantry',goodsArt('food'),'Seal the pantry','Save 1 supply tonight'));
        else if(atHome&&W.open(s,'trade')&&remaining>0&&p.salvage>=W.rate(s))
          list.push(link('hub-place','trade',fieldArt('crate'),'Trade for supplies',W.rate(s)+' scrap buys 1 supply'));
        else list.push(link('nav','survivors',fieldArt('users'),'Check crew availability',
          atHome?'See who can help before midnight':'See who’s home to make a delivery'));
      }
      if(depotDown)list.push(repair());
      for(const k of t.short){
        if(k===key)continue;
        const services=W.facilities.filter(v=>v.supply===k&&!W.broken(s,v.id)).map(v=>v.name);
        const give=atHome&&p.goods[k]>0&&!locked(s,k);
        const run=s.runs['service-'+k];
        list.push(link(give?'hub-place':'mission',give?counters[k]:'service-'+k,goodsArt(k),
          give?'Deliver 1 '+k+' crate':run?names[k]+' due '+time(run.endsAt):'Restore '+k+' delivery',
          services.join(' & ')+(give?' · Reopen now':' · View recovery shift')+
          (b.short?'':' · Also reopens after a paid night'),'warning'));
      }
      if(c.shelter<5&&b.base)list.push(link('mission','clinic',fieldArt('tool'),'Patch the clinic roof',
        s.runs.clinic?'Shift ends '+time(s.runs.clinic.endsAt):
          b.damage&&!canFinish('clinic')?'Check the crew’s timing before midnight':'Restore 1 shelter',c.shelter===1?'warning':''));
      return list.join('');
    }
    function receipt(){
      if(!b.base)return '';
      const pantry=b.base-b.storage-b.crates.length-b.due;
      const entries=[['Base upkeep',plural(b.base)],['Sealed pantry',pantry?'−1':b.pantry?'At minimum':'—'],
        ['Storage discount',b.storage?'−1':'—'],['Crates used',b.crates.length?'−'+b.crates.length:'—'],
        ['Due at midnight',plural(b.due)],['Garden harvest','+'+b.production],
        ...(b.projected!==b.free?[['Free before harvest',b.projected]]:[]),
        ['Free after harvest',b.projected+b.production],['Paid from supplies',b.paid]];
      if(b.kitchen)entries.push([b.kitchen==='cooking'?'Supper cooking':'Supper ready',b.plate?'Covers 1':'Expires unused']);
      entries.push([b.short?'Still missing':'Left after upkeep',plural(b.short||b.left)]);
      const report=s.reports.find(r=>r.missionId==='upkeep');
      const history=report?link('report',report.id,fieldArt('journal'),'Last upkeep · '+report.outcome,time(report.minute)):'';
      return block('Midnight bill',rows(entries)+
        note('Bob counts signed shifts, including new workers and safe returns by midnight. He leaves out risky hauls and raid results.')+
        '<details class="motel-rules" data-project="motel-bill"><summary>How Bob counts the night</summary>'+
        note('The bill grows with the crew and the number of people who worked today. Sealing the pantry saves 1. Food and water storage at a combined level of 5 saves another 1. Bob always needs at least 1 before he counts crates.')+
        note('Bob counts the garden harvest before paying. If the shelves still come up short, a staff supper can cover 1. A hot meal on the Board protects against fatigue instead.')+
        note('One short night can limit services. Each short night after that costs 1 shelter until a paid night clears the shortages.')+'</details>'+history);
    }
    function stores(){
      const list=W.goods.map(k=>{
        const closed=locked(s,k), needed=t.short.includes(k), used=b.crates.includes(k);
        const badge=c.displaced?'Closed':closed?'Depot locked':needed?'Restock':used?'−1 tonight':t.stock[k]?'In reserve':'Empty';
        const dest=closed?'depot':counters[k];
        return '<button class="motel-store'+(needed||closed?' urgent':'')+'" data-action="hub-place" data-id="'+dest+'" type="button">'+goodsArt(k)+
          '<span><strong>'+inventory(k)+'</strong><progress class="shift-meter" aria-label="'+names[k]+' in storage" value="'+t.stock[k]+'" max="'+W.capacity(s,k)+'"></progress>'+
          '<small>'+(p?p.goods[k]+' in pack':'')+(t.overflow[k]?' · '+t.overflow[k]+(depotDown?' locked':' overflow'):'')+'</small></span>'+
          '<b class="'+(needed||closed?'warning':used?'good':'')+'">'+badge+'</b>'+icon('chevron')+'</button>';
      }).join('');
      return block('Shared supplies','<div class="motel-totals">'+rows([['On hand',c.supplies],['Held for missions',c.supplies-b.free],['Available',b.free]])+'</div>')+
        block('Stored crates',list+note('Bob takes up to one of each kind in this order. Each crate covers 1 supply. Tap a row to see where to donate from your pack.'))+
        (depotDown?repair():'')+
        (t.short.length?note('The first missing crate goes straight to the counter to restore service. No crate? Take a recovery shift on the Board.'):'')+
        receipt();
    }
    function town(){
      const {started,built,total}=works(s);
      const places=W.facilities.map(v=>{
        const id=v.id,level=t.levels[id],work=projectNote(s,id,time);
        const state=W.broken(s,id)?'Repair needed':!W.open(s,id)?'Needs '+v.supply:work||(!W.projectCost(s,id)?'Fully built':'Open');
        return link('hub-place',id,fieldArt(artwork[id]),v.name,'Lv '+level+' · '+state,W.open(s,id)?'':'warning');
      }).join('');
      const count=built===total&&!depotDown?'Every building restored':built+' / '+total+' upgrades built';
      const status=depotDown?'Repair Bob’s depot':started.length?started.length+' underway':'Building projects';
      return block('Town services',(built||started.length?link('hub-place','depot',fieldArt('tool'),count,status):'')+
        '<div class="motel-places">'+places+'</div>')+
        block('Around the motel',rows([['Pool garden',c.garden>=2?'+1 supply nightly':c.garden+'/2 shifts'],
          ['Supply van',c.van?'Shorter shifts':c.battery?(c.batteryDryAt>s.minute?'Dry at '+time(c.batteryDryAt):'Install battery'):'Needs battery'],
          ['Station filter',c.filter?(rescue?'Rescue before spillway':'Spillway open'):'At the pumps'],['Fatigue protection',c.wellFedUntil>s.minute?'Leave before '+time(c.wellFedUntil):'Inactive'],
          ['Ferry trust',c.trust>=3?c.trust+' · Ferry target −1':(c.trust||0)+' · Easier trades at 3'],['Favors',t.favors+' · +2 per pledge'],['Guest rooms',t.guests.length+'/'+(t.levels.housing+1)]]))+
        window.VacancyPack.fixtures(s)+
        (c.van?link('mission','ferry',fieldArt('ferry'),'Trade at the ferry','The van carries 1 extra load for the motel or county'):
          link('mission',c.battery?'install':'depot',fieldArt('tool'),c.battery?'Garage':'Find a battery',c.battery?'Check installation':'County depot'));
    }
    const selected=c.displaced?'tonight':tab;
    const tabs=c.displaced?'':'<div class="motel-tabs" role="group" aria-label="Motel status">'+
      [['tonight','Tonight','moon'],['stores','Stores','crate'],['town','Town','home']].map(([id,label,symbol])=>
        '<button type="button" data-action="ledger" data-id="'+id+'" aria-pressed="'+(selected===id)+'">'+fieldArt(symbol)+label+'</button>').join('')+'</div>';
    const urgent=!!(watch||rescue||c.displaced||b.short||depotDown||t.short.length||c.shelter===1);
    const summary=()=>cover()+(urgent?actions()+essentials():essentials()+actions())+(b.base?
      link('ledger','stores',fieldArt('crate'),'Tonight’s bill',plural(b.due)+' due · '+b.projected+' before harvest'+(b.production?' · Garden +1':'')+(b.plate?' · Supper +1':''))+
      link('raids',watch?.id||'',fieldArt('shield'),'Notoriety · '+c.awareness+'/'+R.threshold,
        watch?'Defend until '+time(watch.endsAt):'At '+R.threshold+' a patrol attacks. Below '+R.threshold+', lose one mark at midnight.',c.awareness>=R.threshold-1?'warning':'')+
      (c.garden<2?link('mission','garden',fieldArt('leaf'),'Tend the pool garden',c.garden+'/2 shifts · Then +1 supply each night'):'')+
      (t.short.length?note('Paying tonight’s bill clears delivery shortages. Depot repairs are separate.'):note('Tap Stores for the full bill. Crew returns and spending can change it.')):'');
    return {kicker:'Settlement '+c.settlement+' · Day '+E.day(s.minute,s),title:'Motel status',tabs,
      body:selected==='stores'?stores():selected==='town'?town():summary()};
  }
  window.VacancyMotel={sign,panel,previewDelivery,deliveryNote,shiftQuote,works,projectNote};
})();
