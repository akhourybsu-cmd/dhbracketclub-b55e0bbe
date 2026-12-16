(function townModule(){
  'use strict';
  const W=window.VacancyWorld, E=window.ColonyEngine, shop=window.VacancyShop;
  function view(s,who,id,tools){
    const {esc,trigger,icon,fieldArt,goodsArt,missionRow,clock,rows,delivery}=tools;
    const t=s.colony.town,p=s.survivors.find(v=>v.id===who);
    const b=W.place(id)||W.place('depot'),level=t.levels[b.id],open=W.open(s,b.id);
    const depotDown=W.broken(s,'depot');
    const assignment=Object.values(s.runs).find(r=>r.crew.some(v=>v.playerId===who)||r.assistants.includes(who));
    const raiding=p&&globalThis.VacancyRaids?.busy(s,p.id);
    const unavailable=p?.condition!=='Ready'||!!assignment||raiding;
    const cmd=(verb,target,label,disabled=false,quiet=false)=>`<button type="button" class="btn ${quiet?'secondary':''}" data-action="hub-command" data-id="${esc(verb)}" data-target="${esc(target)}" ${disabled||unavailable?'disabled':''}>${esc(label)}</button>`;
    const go=(id,label)=>trigger('hub-place',label,{id,cls:'btn secondary'});
    const extra=(text)=>`<p class="fine">${esc(text)}</p>`;
    const title=(text)=>`<h3>${esc(text)}</h3>`;
    const icons={bar:'journal',housing:'home',water:'wave',food:'meal',armory:'tool',trade:'crate',news:'radio',depot:'board'};
    const shortNames={bar:'Bar',housing:'Rooms',water:'Water',food:'Food',armory:'Armory',trade:'Trade',news:'News',depot:'Depot'};
    const current=E.night(s),free=current.free;
    const selection=W.facilities.map(k=>{
      const limited=!W.open(s,k.id);
      const rare=k.id==='trade'&&!limited&&t.shop&&!t.shop.buyer&&t.shop.stock.includes(shop.legendary);
      const status=W.broken(s,k.id)?'Repairs needed':limited?'Limited hours':rare?'Legendary in stock':'Level '+t.levels[k.id];
      return `<button type="button" data-action="hub-place" data-id="${k.id}" aria-pressed="${k===b}" aria-label="${shortNames[k.id]} · ${esc(k.name)} · ${status}" class="${limited?'limited':rare?'rare-cart':''}">${fieldArt(icons[k.id])}<span class="town-label">${esc(k.name)}<small>${status}</small></span><span class="town-short">${shortNames[k.id]}</span></button>`;
    }).join('');
    function deposit(k){
      const count=p.goods[k],capacity=W.capacity(s,k),needed=t.short.includes(k),full=!needed&&t.stock[k]>=capacity;
      const badge=needed?'Restock':current.crates.includes(k)?'Tonight':'';
      const name=k[0].toUpperCase()+k.slice(1);
      const receipt=delivery?.key===k
        ? '<div class="delivery-receipt" role="status">'+icon('check')+
          '<span><strong>'+name+' delivered</strong><small>'+
          (delivery.restored?'Service restored':delivery.covered?'Covers 1 supply tonight':'Stocked for later')+
          '</small></span>'+trigger('nav','Board',{id:'board',cls:'btn secondary',icon:'board'})+'</div>'
        : '';
      return `<div class="stock-row delivery">${goodsArt(k)}
        <div><strong>${name} · ${t.stock[k]}/${capacity}</strong>${badge?`<small class="${needed?'needed':''}">${badge}</small>`:''}
        <progress class="shift-meter" value="${t.stock[k]}" max="${capacity}" aria-label="${name} in storage"></progress>
        ${extra(count+' in pack'+(t.overflow[k]?' · '+t.overflow[k]+(depotDown?' locked at depot':' at depot'):''))}</div>
        ${cmd('give',k,full?'Full':'Donate 1',!count||full,!count||full)}${receipt}</div>`;
    }
    function repairPanel(){
      const {paid,cost}=t.damage.depot;
      return `<section class="depot-repair" aria-label="Depot repairs">
        <div class="repair-counter"><strong>Depot closed</strong><span aria-live="polite">${paid} / ${cost} paid</span></div>
        <progress value="${paid}" max="${cost}" aria-label="Depot repair progress"></progress>
        ${extra('Repairs cost twice the build price · 2 × '+(cost/2)+' = '+cost+'.')}
        <div class="town-actions">${cmd('repair','depot/personal','Give 1 scrap',!p.salvage)}${cmd('repair','depot/shared','Use 1 shared supply',free<1,true)}</div>
        ${extra('Parts, materials and overflow are locked away. Building projects resume after repairs.')}
        ${!p.salvage&&free<1?go('water','Earn supplies at the cistern'):''}
      </section>`;
    }
    const leads=()=>W.missions.filter(m=>W.visible(s,m)).map(m=>missionRow(m)+(s.runs[m.id]?'':extra('Sign up by '+clock(t.leads[m.id])))).join('');
    function fieldbook(){
      if(!t.heard.length)return extra('Ask around at the bar to learn who’s working together.');
      return t.heard.map(item=>`<details class="field-note"><summary>${esc(item.from)} ${item.kind==='ally'?'works with':'clashes with'} ${esc(item.to)}<small>${esc(item.status)} · ${esc(item.source)}</small></summary><p>${esc(item.note)}</p>${extra(clock(item.minute)+(item.crew.length?' · '+item.crew.join(', '):''))}</details>`).join('');
    }
    function projects(selected){
      const active=Object.values(t.work).filter(Boolean).length,limit=t.levels.depot>=3&&W.open(s,'depot')?2:1;
      return W.facilities.filter(v=>!selected||v.id===selected).map(v=>{
        const i=v.id,lv=t.levels[i],need=W.projectCost(s,i),paid=t.work[i]||0;
        if(!need)return `<p class="stock-row">${esc(v.name)} · ${esc(v.stages[4])} complete</p>`;
        const blocked=!paid&&active>=limit,found=lv<4||t.found[i],waiting=t.pending[i];
        const cost=`${paid}/${need} pledged`;
        const benefit={
          depot:'+3 parts and +3 materials storage.'+(lv===2?' Build two projects at once.':''),
          bar:lv===1?'One extra conversation per shift.':'Leads stay open 6 hours longer.'+(lv===4?' One more conversation per shift.':''),
          housing:'Room for another resident to stay or accompany a crew.',
          water:'+2 water storage.'+(t.levels.water+t.levels.food===4?' Save 1 supply a night.':''),
          food:'+2 food storage.'+(t.levels.water+t.levels.food===4?' Save 1 supply a night.':''),
          armory:'One extra rack slot and one more use per fresh kit.'+(lv===1?' Unlock repairs.':lv===2?' Unlock custom fittings.':''),
          news:'Leads remain open 3 hours longer.'+(lv===3?' One extra conversation per shift.':''),
          trade:['','Unlock the trader’s hourly cart. Trade twice per shift at 3 scrap each.','Trade at 2 scrap each.','Add 1 to ferry checks within the equipment cap.','Trade three times per shift.'][lv]
        }[i];
        let actions=waiting?extra('Opens '+clock(waiting)):blocked?extra('Finish an active project first.'):`<div class="town-actions">${cmd('pledge',i+'/personal','Give 1 scrap',!p.salvage||(!found&&paid===need-1),true)}${cmd('pledge',i+'/shared','Use 1 shared supply',free<1||(!found&&paid===need-1),true)}</div>`;
        if(!found&&!waiting)actions+=missionRow(E.MISSIONS.find(m=>m.id==='fetch-'+i));
        return `<details class="project" data-project="${i}" ${paid||selected?'open':''}><summary>${esc(v.name)}<small>${esc(v.stages[lv])} · ${cost}</small></summary><progress value="${paid}" max="${need}" aria-label="${esc(v.name)} project"></progress>${extra(benefit)}${actions}</details>`;
      }).join('');
    }
    function cart(){
      if(level<2)return '<section class="cart-project">'+title('Build the cart yard')+
        extra('Give the trader a place to park. She’ll bring a fresh load every hour.')+
        (depotDown?extra('Repair Bob’s depot to resume construction.'):projects('trade'))+'</section>';
      const offer=t.shop;
      if(!offer)return extra('The trader is on her way.');
      const loot=globalThis.VacancyLoot;
      const goods=offer.stock.map(itemId=>{
        const item=loot.items[itemId],rare=itemId===shop.legendary;
        const sold=rare&&!!offer.buyer,packed=p.pack[itemId]||0,full=!loot.canGive(p,itemId);
        const canBuy=open&&!unavailable&&!sold&&!full&&p.salvage>=item.price;
        const label=sold?'Sold':full?'Full':item.price+' scrap';
        const verb=sold?'Sold':full?'Pack full':!open?'Closed':unavailable?'Busy':p.salvage<item.price?'Need '+(item.price-p.salvage)+' more':'Buy';
        const action=canBuy?'Buy '+item.name+' for '+label:item.name+' · '+verb;
        return `<article class="cart-good${rare?' legend':''}">
          <span class="cart-art" aria-hidden="true">${globalThis.VacancyPack.art(itemId)}</span>
          <div>${rare?'<span class="eyebrow">Legendary · One only</span>':''}<strong>${esc(item.name)}</strong>
          <small>${esc(item.desc)}</small>${packed?'<small class="cart-owned">'+packed+' packed</small>':''}</div>
          <button type="button" class="btn" data-action="hub-command" data-id="buy" data-target="${esc(itemId+'/'+offer.rotation)}" aria-label="${esc(action)}" ${canBuy?'':'disabled'}>
            ${esc(label)}${sold||full?'':'<small>'+esc(verb)+'</small>'}
          </button></article>`;
      }).join('');
      return `<section class="cart-stock" aria-label="Trading depot">
        <div class="cart-head"><h3>Trader’s cart</h3><span>${icon('clock')} ${60-s.minute%60} min left</span></div>
        <div class="cart-shelf">${goods}</div>
        <div class="cart-head">${extra('Each hour · 0.05% chance of a legendary. One for the whole motel.')}
          ${trigger('my-character','Open pack',{id:'pack',icon:'bag',cls:'btn secondary'})}</div>
        </section>`;
    }
    const guide={
      bar:'A little gossip can open a new assignment for the whole crew.',
      housing:'Invite a companion on your next trip. After a loss, a resident can take your place.',
      water:'Haul a crate from the cistern. The first water crate in storage can cover 1 supply at midnight.',
      food:'Seal the pantry for a food crate. Donate it here to help feed the motel.',
      armory:'Borrow gear or make a kit. Gear and companions add at most +1 per check.',
      news:'Follow a lead or check the crew’s notes.',
      depot:'Bob uses stored crates first, then shared supplies at midnight.'
    };
    let body='';
    if(!p)body=trigger('create','Create survivor',{icon:'plus'});
    else if(s.colony.displaced)body=missionRow(E.MISSIONS.find(m=>m.id==='resettle'));
    else {
      if(p.escortRefund)body+=extra('Escort refund · '+p.escortRefund+' scrap will return as you spend.');
      if(b.id==='depot'&&depotDown)body+=repairPanel();
      if(t.short.includes(b.supply))body+=`<p class="notice">${depotDown&&b.id==='depot'?'Separate shortage':'Limited hours'} · restore the ${esc(b.supply)} delivery.</p>`+missionRow(E.MISSIONS.find(m=>m.id==='service-'+b.supply));
      if(raiding&&p.support&&globalThis.VacancyRaids?.reserved(s,p.support.id))body+=extra(p.support.name+' · assigned to '+raiding.name);
      else if(p.support)body+=extra(p.support.name+' · +1 on '+p.support.stat+' checks during your next expedition')+cmd('release','','Release companion',false,true);
      if(assignment||raiding){
        const job=assignment||raiding;
        body+='<p class="notice">Town services reopen when your duty ends · '+esc(clock(job.endsAt))+'</p>'+
          trigger(assignment?'mission':'raids','Your assignment',{id:assignment?.missionId||raiding.id,icon:'clock',cls:'btn secondary'});
      }
      else if(p.condition!=='Ready'&&!E.canReplace(s,who))body+=extra('You’ll need a ready survivor to use town services.');
      switch(b.id){
        case 'depot':
          body+=rows([['Shared supplies',free+' available'],['Due tonight',current.due+' '+(current.due===1?'supply':'supplies')]]);
          if(current.due&&current.left<=0)body+='<p class="notice">Save supplies for tonight. Use personal scrap for '+(depotDown?'repairs':'upgrades')+'.</p>';
          body+=trigger('ledger',current.short?'Short by '+current.short+' · Motel status':'Motel status',{icon:'home',cls:'btn secondary'});
          if(depotDown)body+=extra('Take food and water straight to the food stores and water tanks.');
          else {
            if(!unavailable&&!W.goods.some(k=>p.goods[k])&&p.waterDay!==E.day(s.minute,s))body+=go('water','Get water at the cistern');
            body+=title('Deliveries')+'<div class="deliveries">'+W.goods.map(deposit).join('')+'</div>';
            body+=title('Building projects')+extra('Pledges are final. Finished buildings open at the next refill.')+projects();
          }
          if(t.ledger.length)body+='<details class="field-note"><summary>Receiving log</summary>'+t.ledger.slice(0,6).map(v=>extra(clock(v.minute)+' · '+v.name+' · '+v.text)).join('')+'</details>';
          break;
        case 'bar':{
          const remaining=W.rumorLimit(s)-(t.heardAt===W.period(s)?t.rumors:0);
          body+=cmd('listen','','Ask around',!open||remaining<=0)+extra(remaining>0?remaining+' conversation'+(remaining===1?'':'s')+' left this shift.':'More visitors at '+clock(E.nextRefill(s.minute,s))+'.');
          if(t.passbook==='held')body+=title('The passenger list')+extra('Return it for a water lead and a favor, or keep it for 2 scrap at the cost of the ferryman’s trust.')+`<div class="town-actions">${cmd('passbook','return','Return the list',!open)}${cmd('passbook','keep',p.salvage>97?'Need room for 2 scrap':'Keep it',!open||p.salvage>97,true)}</div>`;
          for(const [id,v] of Object.entries(W.decisions)){
            if(t.decisions[id]!=='open')continue;
            body+=title(v[0])+extra('Choose once for the club. Two points of local standing add 1 to future visits, within the equipment cap.')+
              '<div class="town-actions">'+cmd('decision',id+'/favor',v[1]+' · +1 standing, +1 favor',!open)+cmd('decision',id+'/stock',v[2]+' · +3 supplies, +1 notoriety',!open,true)+'</div>';
          }
          if(t.offer)body+=title(t.offer.name)+extra('One expedition · +1 on '+t.offer.stat+' checks. The fee is refunded if you withdraw before departure.')+cmd('hire','','Reserve for 4 scrap',!!p.support||p.salvage<4||!open);
          if(leads())body+=title('Open leads')+leads();
          body+=go('news','Read the fieldbook');
          break;
        }
        case 'housing':
          body+=tools.registerLink?.('staff')||'';
          body+=title('Resident keys · '+t.guests.length+'/'+(level+1));
          if(!t.guests.length)body+=extra('Follow a rumor and complete a visit to welcome a resident.');
          for(const g of t.guests){
            const free=W.availableResidents(s).some(x=>x.id===g.id);
            body+=`<div class="stock-row"><span>${esc(g.name)}${extra(g.strength+' · '+g.background)}</span>`+
              (E.canReplace(s,who)?trigger('takeover','Continue as '+g.name,{id:g.id,disabled:!free||!open}):cmd('invite',g.id,free?'Invite':'Away',!free||!open||!!p.support,true))+'</div>';
          }
          break;
        case 'water':case 'food':
          body+=deposit(b.id)+missionRow(E.MISSIONS.find(m=>m.id===(b.id==='water'?'cistern':'pantry')));
          body+=extra('Food and water save 1 supply at a combined level of 5. A service on limited hours counts as level 1.');break;
        case 'trade':{
          body+=tools.registerLink?.('market')||'';
          const remaining=W.tradeLimit(s)-(t.tradeAt===W.period(s)?t.tradeCount:0);
          body+=cart()+title('Supply exchange')+cmd('trade','','Trade '+W.rate(s)+' scrap for 1 shared supply',!open||p.salvage<W.rate(s)||remaining<=0);
          body+=extra(remaining>0?remaining+' trade'+(remaining===1?'':'s')+' left this shift.':'Trades reset at '+clock(E.nextRefill(s.minute,s))+'.')+missionRow(E.MISSIONS.find(m=>m.id==='ferry'));
          break;
        }
        case 'armory':{
          const owns=p.items.includes(W.kit);
          body+=(depotDown?extra('Parts storage is locked until Bob’s depot is repaired.'):deposit('parts'))+title('Equipment bench');
          if(!owns)body+=cmd('kit','make','Make field kit · 5 scrap',!open||p.salvage<5);
          else body+=extra('Field kit · '+p.kitUses+' uses remaining')+cmd('kit','repair','Restore kit · 1 scrap',!open||level<2||!p.salvage||p.kitUses>=W.maxUses(s,p))+cmd('kit','fit','Add two uses · 3 scrap',!open||level<3||p.fitted||p.salvage<3,true);
          if(level<3)body+=extra(level===1?'Repairs at level 2 · Fittings at level 3':'Fittings at level 3');
          body+=title('Shared rack · '+t.rack.length+'/'+(level+1));
          for(const v of new Set(t.rack.map(i=>i.name)))body+=cmd('claim',v,'Borrow '+v,!open||p.items.includes(v),true);
          for(const v of W.equipment.filter(k=>p.items.includes(k)))body+=cmd('store',v,'Deposit '+v,!open||t.rack.length>=level+1,true);
          if(!t.rack.length)body+=extra('The shared rack is empty.');break;
        }
        case 'news':
          body+=title('County dispatches')+(leads()||extra('No open leads.'))+go('bar','Visit The Ice Machine')+title('Fieldbook')+fieldbook();break;
      }
    }
    return `<section class="page-view town"><header class="page-heading"><div><p class="eyebrow">Settlement ${s.colony.settlement}</p><h1>Town</h1></div>${p?`<span class="town-purse">${icon('bag')}${p.salvage} scrap</span>`:''}</header><div class="town-layout"><nav aria-label="Town services" class="town-places">${selection}</nav><section class="panel counter">
      <header class="town-sign ${b.id==='depot'?'receiving':''}">
        ${b.id==='depot'?'<img class="receiving-art" src="assets/receiving.webp" alt="Bob at the motel receiving table.">':fieldArt(icons[b.id])}
        <div><p class="eyebrow">Level ${level} · ${esc(b.stages[level-1])}</p><h2>${esc(b.name)}</h2></div>
      </header>
      ${p&&!s.colony.displaced&&guide[b.id]&&!W.broken(s,b.id)?extra(guide[b.id]):''}${body}${b.id!=='depot'?go('depot',depotDown?'Repair Bob’s depot':'Bob’s ledger and upgrades'):''}</section></div></section>`;
  }
  window.VacancyHub={view};
})();
