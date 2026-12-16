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
    const refill=clock(E.nextRefill(s.minute,s));
    const choices=Object.entries(W.decisions).filter(([id])=>t.decisions[id]==='open');
    const pending=t.passbook==='held'?'The passenger list':choices[0]?.[1][0];
    const talks=Math.max(0,W.rumorLimit(s)-(t.heardAt===W.period(s)?t.rumors:0));
    const storageLevel=['food','water'].reduce((sum,key)=>sum+(W.open(s,key)?t.levels[key]:1),0);
    const remainingText=(n,item)=>extra(Math.max(0,n)+' '+item+(n===1?'':'s')+' left for the motel · Resets '+refill);
    function funding(verb,building,locked=false){
      const personal=p.salvage?'Pay 1 scrap':'No scrap';
      const shared=free>0?'Use 1 shared supply':'No supplies available';
      return '<div class="town-actions">'+cmd(verb,building+'/personal',personal,!p.salvage||locked,verb==='pledge')+
        cmd(verb,building+'/shared',shared,free<1||locked,true)+'</div>';
    }
    const selection=W.facilities.map(k=>{
      const limited=!W.open(s,k.id);
      const rare=k.id==='trade'&&!limited&&t.shop&&!t.shop.buyer&&t.shop.stock.includes(shop.legendary);
      const status=W.broken(s,k.id)?'Repairs needed':s.colony.displaced?'Find shelter first':limited?'Needs '+k.supply:
        k.id==='bar'&&pending?'Decision waiting':rare?'Legendary in stock':'Level '+t.levels[k.id];
      return `<button type="button" data-action="hub-place" data-id="${k.id}" aria-pressed="${k===b}" aria-label="${shortNames[k.id]} · ${esc(k.name)} · ${status}" class="${limited?'limited':rare?'rare-cart':''}">${fieldArt(icons[k.id])}<span class="town-label">${esc(k.name)}<small>${status}</small></span><span class="town-short">${shortNames[k.id]}</span></button>`;
    }).join('');
    function deposit(k){
      const count=p.goods[k],capacity=W.capacity(s,k),needed=t.short.includes(k),full=!needed&&t.stock[k]>=capacity;
      const badge=needed?'Needed now':current.crates.includes(k)?'−1 tonight':'';
      const name=k[0].toUpperCase()+k.slice(1);
      const purpose=needed?'Restores service now':!t.stock[k]&&current.due?'Saves 1 supply tonight':'Stores it for later';
      const receipt=delivery?.key===k
        ? '<div class="delivery-receipt" role="status">'+icon('check')+
          '<span><strong>'+name+' delivered</strong><small>'+
          (delivery.restored?'Service restored':delivery.covered?'Covers 1 supply tonight':'Stocked for later')+
          '</small></span>'+(k==='food'&&delivery.restored
            ?go('bar',pending?'Decide at the bar':'Visit The Ice Machine')
            :trigger('nav','Board',{id:'board',cls:'btn secondary',icon:'board'}))+'</div>'
        : '';
      return `<div class="stock-row delivery">${goodsArt(k)}
        <div><strong>${name} · ${t.stock[k]}/${capacity}</strong>${badge?`<small class="${needed?'needed':''}">${badge}</small>`:''}
        <progress class="shift-meter" value="${t.stock[k]}" max="${capacity}" aria-label="${name} in storage"></progress>
        ${extra(count+' in pack'+(t.overflow[k]?' · '+t.overflow[k]+(depotDown?' locked at depot':' at depot'):''))}
        ${count&&!full?'<small class="donation-use">'+purpose+'</small>':''}</div>
        ${cmd('give',k,full?'Store full':count?'Donate 1':'None in pack',!count||full,!count||full)}${receipt}</div>`;
    }
    function repairPanel(){
      const {paid,cost}=t.damage.depot;
      return `<section class="depot-repair" aria-label="Depot repairs">
        <div class="repair-counter"><strong>Depot closed</strong><span aria-live="polite">${paid} / ${cost} paid</span></div>
        <progress value="${paid}" max="${cost}" aria-label="Depot repair progress"></progress>
        ${extra('Repairs cost twice the build price · 2 × '+(cost/2)+' = '+cost+'. Each payment counts as one.')}
        ${funding('repair','depot')}
        ${extra('Parts, materials and overflow are locked away. Building projects resume after repairs.')}
        ${!p.salvage&&free<1?trigger('nav','Find work for scrap',{id:'board',cls:'btn secondary',icon:'board'}):''}
      </section>`;
    }
    function dispatches(){
      // The posting expires independently of a crew that already signed up.
      const close=m=>Math.min(t.leads[m.id],s.runs[m.id]?.departsAt??Infinity);
      const deadline=m=>close(m)>s.minute&&s.runs[m.id]?.crew.length!==m.maxCrew?close(m):Infinity;
      const posted=W.missions.filter(m=>W.visible(s,m)).sort((a,b)=>deadline(a)-deadline(b));
      if(!posted.length){
        const last=W.missions.filter(m=>t.leads[m.id]<=s.minute).sort((a,b)=>t.leads[b.id]-t.leads[a.id])[0];
        if(!last)return b.id==='news'?extra('No scouting jobs on the Board.'):'';
        return extra('“'+last.name+'” expired on '+clock(t.leads[last.id])+'. '+(last.id==='waterway'?'The ferryman’s offer has ended.':'You can still follow the next lead.'));
      }
      const first=posted[0];
      const context=!s.runs[first.id]?extra(first.description):'';
      return title('County dispatches')+context+posted.map(m=>{
        const run=s.runs[m.id];
        if(run?.phase==='active')return missionRow(m,true);
        if(close(m)<=s.minute)return trigger('mission',m.name+' · View crew',{id:m.id,cls:'btn secondary'})+
          extra('Sign-up closed. The crew keeps its places.');
        return missionRow(m,true)+extra(run?.crew.length===m.maxCrew?'Crew full · Leaves '+clock(run.departsAt):'Sign up by '+clock(close(m)));
      }).join('');
    }
    function fieldbook(){
      if(!t.heard.length)return extra(W.visible(s,W.missions.find(m=>m.id==='lead-town-0'))
        ?'The witness saw a road seal. We still need the ferryman to tell us who carried it.'
        :'No connections on file yet. A clean or exceptional visit can confirm who works with whom.');
      const meaning={
        Overheard:'A tip. The crew hasn’t confirmed it.',
        Corroborated:'Another source backs this up. The crew hasn’t seen it firsthand.',
        Verified:'The crew confirmed this connection.'
      };
      return extra('These notes stay here after a job closes. Open one to read the evidence.')+
        [...t.heard].sort((a,b)=>b.minute-a.minute).map(item=>{
          const key=JSON.stringify([item.from,item.to,item.kind]);
          return `<details class="field-note" data-project="${esc(key)}"><summary>${esc(item.from)} ${item.kind==='ally'?'works with':'clashes with'} ${esc(item.to)}<small>${esc(item.status)} · ${esc(item.source)}</small></summary>
            <p>${esc(window.VacancyCountyProse.evidence(item))}</p>${extra(meaning[item.status]||item.status)}${extra(clock(item.minute)+(item.crew.length?' · '+item.crew.join(', '):''))}</details>`;
        }).join('');
    }
    function decisions(){
      if(!pending)return '';
      const stakes={
        'enclave-0':'The manager’s envelope was in the school satchel. A tiny van beside the stamp points to a supply cache. The clerk will know if we break the seal.',
        'insurgent-0':'A buyer wants a copy of the tide log. Leave the pilots’ names in and a patrol could find them.',
        'bandit-0':'The driver paid twice for one crossing. These slips prove it. The toll office will pay to get them back.'
      };
      let out='<p class="eyebrow">You decide for the motel · Each choice is final</p>';
      if(t.passbook==='held')out+=title('The passenger list')+
        extra('The ferryman wants those names back. Return the list for a favor, +1 ferry trust and a water run open for 48 hours. Keep it and you pocket 2 scrap, but the motel loses 1 ferry trust.')+
        `<div class="town-actions">${cmd('passbook','return','Return the list',!open)}${cmd('passbook','keep',p.salvage>97?'Need room for 2 scrap':'Keep it · +2 scrap',!open||p.salvage>97,true)}</div>`;
      for(const [id,v] of choices){
        const place=W.missions.find(m=>m.faction===id).location;
        out+=title(v[0])+extra(stakes[id])+extra(place+' · Standing '+(t.standing[id]||0)+'. From 2 on, visits get +1 within the gear limit.')+
          '<div class="town-actions">'+cmd('decision',id+'/favor',v[1]+' · +1 standing, +1 favor',!open)+cmd('decision',id+'/stock',v[2]+' · +3 shared supplies, +1 notoriety',!open,true)+'</div>';
      }
      return out+extra('Spend favors on raids or defense. Notoriety brings a raid on the motel closer.');
    }
    function dutyNotice(){
      const job=assignment||raiding;
      if(job){
        const line=assignment?.phase==='recruiting'
          ?'You’re signed up. Withdraw before '+clock(job.departsAt)+' or wait until '+clock(job.endsAt)+' to use Town services.'
          :'You’re on duty until '+clock(job.endsAt)+'. Come back then to use Town services.';
        return '<p class="notice">'+esc(line)+'</p>'+
          trigger(assignment?'mission':'raids','Your assignment',{id:assignment?.missionId||raiding.id,icon:'clock',cls:'btn secondary'});
      }
      if(p.condition==='Stranded')return extra('You’re stranded. A teammate has to bring you back by '+clock(p.rescueBy)+'.')+
        trigger('mission','View rescue assignment',{id:'rescue',icon:'compass',cls:'btn secondary'});
      if(E.canReplace(s,who))return trigger('my-character','Choose a successor',{icon:'users',cls:'btn secondary'});
      if(p.condition==='Lost')return extra('The motel lost '+p.name+'. Choose a successor at '+clock(p.successorAt)+'.');
      return '';
    }
    function projects(selected){
      const active=Object.values(t.work).filter(Boolean).length,limit=t.levels.depot>=3&&W.open(s,'depot')?2:1;
      return W.facilities.filter(v=>!selected||v.id===selected).map(v=>{
        const i=v.id,lv=t.levels[i],need=W.projectCost(s,i),paid=t.work[i]||0;
        if(!need)return `<p class="stock-row">${esc(v.name)} · ${esc(v.stages[4])} complete</p>`;
        const blocked=!paid&&active>=limit,found=lv<4||t.found[i],waiting=t.pending[i];
        const cost=`${paid}/${need} paid`;
        const benefit={
          depot:'+3 parts and +3 materials storage.'+(lv===2?' Build two projects at once.':''),
          bar:lv===1?'One more lead per refill.':'New bar leads last 6 hours longer.'+(lv===4?' One more lead per refill.':''),
          housing:'Room for another motel resident.'+(lv<3?' Meets the Housing requirement for staff key '+(lv+1)+'.':''),
          water:'+2 water storage.'+(storageLevel===4&&W.open(s,i)?' Cuts nightly upkeep by 1, down to a minimum of 1.':''),
          food:'+2 food storage.'+(storageLevel===4&&W.open(s,i)?' Cuts nightly upkeep by 1, down to a minimum of 1.':''),
          armory:'One extra rack slot and one more use per fresh kit.'+(lv===1?' Unlock repairs.':lv===2?' Unlock custom fittings.':''),
          news:'New bar leads last 3 hours longer.'+(lv===3?' One more lead per refill.':''),
          trade:['','Unlock the hourly cart and tool locker. Exchange twice per refill at 3 scrap each.','Pay 2 scrap per shared supply.','+1 on ferry checks. Shares the gear bonus limit.','Exchange up to three times per refill.'][lv]
        }[i];
        let actions=waiting?extra('Opens '+clock(waiting)):blocked?extra('An upgrade must open before you can start another.'):funding('pledge',i,!found&&paid===need-1);
        if(!found&&!waiting)actions+=extra('Bring Bob the '+v.signature+' before the last payment.')+missionRow(E.MISSIONS.find(m=>m.id==='fetch-'+i));
        return `<details class="project" data-project="${i}" ${paid||selected?'open':''}><summary>${esc(v.name)}<small>${esc(v.stages[lv])} · ${cost}</small></summary><progress value="${paid}" max="${need}" aria-label="${esc(v.name)} project"></progress>${extra(benefit)}${actions}</details>`;
      }).join('');
    }
    function cart(){
      if(level<2)return '<section class="cart-project">'+title('Build the cart yard')+
        extra('Payments are final. Once funded, the yard opens at the next refill.')+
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
      housing:'Residents help on risky trips for free. Manage your own staff under My people.',
      water:'Haul a crate from the cistern. The first water crate in storage can cover 1 supply at midnight.',
      food:'Seal the pantry for a food crate. Donate it here to help feed the motel.',
      armory:'A kit adds 1 to checks you take part in and uses one charge per risky trip. Gear and companions together add at most 1.',
      depot:'At midnight Bob takes one crate of each kind at most, then pays the rest from shared supplies.'
    };
    let body='';
    if(!p)body=trigger('create','Create survivor',{icon:'plus'});
    else if(s.colony.displaced)body=dutyNotice()+extra('We lost the motel. Find shelter to reopen Town. The county fieldbook stays with us.')+
      missionRow(E.MISSIONS.find(m=>m.id==='resettle'));
    else {
      body+=dutyNotice();
      if(p.escortRefund)body+=extra('Escort refund · '+p.escortRefund+' scrap will return as you spend.');
      if(b.id==='depot'&&depotDown)body+=repairPanel();
      if(t.short.includes(b.supply)){
        const locked=depotDown&&['materials','parts'].includes(b.supply);
        const counter=['food','water'].includes(b.supply)?b.supply:'depot';
        const pair=W.facilities.filter(k=>k.supply===b.supply).map(k=>k.name).join(' and ');
        const action=locked?'Take this shift to restore the delivery. Bob’s depot still needs repairs.':
          'Take this shift or donate one '+b.supply+' crate. The first crate restores service instead of filling storage.';
        body+=`<p class="notice">${esc(pair+' are short of '+b.supply+'. '+action)}</p>`+
          missionRow(E.MISSIONS.find(m=>m.id==='service-'+b.supply));
        if(!locked&&counter!==b.id&&b.id!=='armory'&&p.goods[b.supply])body+=go(counter,'Bring '+b.supply+' to '+W.place(counter).name);
      }
      if(raiding&&p.support&&globalThis.VacancyRaids?.reserved(s,p.support.id))body+=extra(p.support.name+' · assigned to '+raiding.name);
      else if(p.support)body+=extra(p.support.name+' · +1 on '+p.support.stat+' checks for one risky trip. Shares the gear bonus limit.')+
        (!unavailable?cmd('release','',p.support.fee?'Release companion · '+p.support.fee+' scrap refund':'Release companion',false,true):'');
      switch(b.id){
        case 'depot':
          body+=rows([['Shared supplies',free+' available'],['Due tonight',current.due+' '+(current.due===1?'supply':'supplies')]]);
          if(current.due&&current.left<=0)body+='<p class="notice">Save supplies for tonight. Use personal scrap for '+(depotDown?'repairs':'upgrades')+'.</p>';
          body+=trigger('ledger',current.short?'Short by '+current.short+' · Motel status':'Motel status',{icon:'home',cls:'btn secondary'});
          if(depotDown)body+=extra('Take food and water straight to the food stores and water tanks.');
          else {
            if(!unavailable&&!W.goods.some(k=>p.goods[k])&&p.waterDay!==E.day(s.minute,s))body+=go('water','Get water at the cistern');
            body+=title('Deliveries')+'<div class="deliveries">'+W.goods.map(deposit).join('')+'</div>';
            body+=title('Building projects')+extra('Your scrap and the motel’s supplies count equally. Payments are final. Funded upgrades open at the next refill.')+projects();
          }
          if(t.ledger.length)body+='<details class="field-note"><summary>Receiving log</summary>'+t.ledger.slice(0,6).map(v=>extra(clock(v.minute)+' · '+v.name+' · '+v.text)).join('')+'</details>';
          break;
        case 'bar':{
          if(!open)body+=extra('The kitchen needs food before anyone here can help. Posted jobs are still on the Board.');
          body+=decisions()+dispatches();
          if(open&&talks){
            body+=extra('Ask around for free. A scouting job goes on the Board for everyone. Open it to pick a role before you commit.')+
              cmd('listen','','Ask around')+remainingText(talks,'conversation');
          }else if(open)body+=extra('Ask around again at '+refill+'.');
          body+=go('news','Read the fieldbook');
          if(t.offer)body+=title(t.offer.name)+extra('One risky trip · +1 on '+t.offer.stat+' checks. Withdraw before departure for a refund.')+cmd('hire','',p.support?'Release your companion first':'Reserve for '+t.offer.fee+' scrap',!!p.support||p.salvage<t.offer.fee||!open);
          break;
        }
        case 'housing':
          body+=tools.registerLink?.('staff')||'';
          body+=title('Motel residents · '+t.guests.length+'/'+(level+1));
          if(!t.guests.length)body+=extra('Ask around at the bar. A successful scouting visit can bring a resident home.')+go('bar','Visit The Ice Machine');
          else if(E.canReplace(s,who))body+=extra('Choose a resident to be your new survivor. They’ll leave the guest wing.');
          else if(!p.support)body+=extra('Invite one resident for +1 on matching checks. Gear and help together add at most 1.');
          for(const g of t.guests){
            const free=W.availableResidents(s).some(x=>x.id===g.id);
            body+=`<div class="stock-row"><span>${esc(g.name)}${extra(g.strength+' · '+g.background)}</span>`+
              (E.canReplace(s,who)?trigger('takeover','Continue as '+g.name,{id:g.id,disabled:!free||!open}):cmd('invite',g.id,p.support?.id===g.id?'With you':!free?'Away':p.support?'Party full':'Invite',!free||!open||!!p.support,true))+'</div>';
          }
          break;
        case 'water':case 'food':
          body+=deposit(b.id)+missionRow(E.MISSIONS.find(m=>m.id===(b.id==='water'?'cistern':'pantry')));
          body+=extra('Food + water levels · '+storageLevel+(storageLevel>=5?' · Nightly upkeep −1, minimum 1.':'/5 · Reach 5 to cut nightly upkeep by 1.')+(['food','water'].some(k=>t.short.includes(k))?' A service with a shortage counts as level 1.':''));break;
        case 'trade':{
          body+=tools.registerLink?.('market')||'';
          const remaining=W.tradeLimit(s)-(t.tradeAt===W.period(s)?t.tradeCount:0);
          body+=cart()+title('Supply exchange')+cmd('trade','','Trade '+W.rate(s)+' scrap for 1 shared supply',!open||p.salvage<W.rate(s)||remaining<=0);
          body+=remainingText(remaining,'exchange')+missionRow(E.MISSIONS.find(m=>m.id==='ferry'));
          break;
        }
        case 'armory':{
          const owns=p.items.includes(W.kit);
          body+=(depotDown?extra('Parts storage is locked until Bob’s depot is repaired.'):deposit('parts'))+title('Equipment bench');
          if(!owns)body+=cmd('kit','make','Make field kit · '+W.maxUses(s,p)+' uses · 5 scrap',!open||p.salvage<5);
          else body+=extra('Field kit · '+p.kitUses+' uses remaining')+cmd('kit','repair',p.kitUses>=W.maxUses(s,p)?'Kit full':'Restore kit · 1 scrap',!open||level<2||!p.salvage||p.kitUses>=W.maxUses(s,p))+cmd('kit','fit',p.fitted?'Already fitted':'Refill and add 2 uses · 3 scrap',!open||level<3||p.fitted||p.salvage<3,true);
          if(level<3)body+=extra(level===1?'Repairs at level 2 · Fittings at level 3':'Fittings at level 3');
          body+=title('Shared rack · '+t.rack.length+'/'+(level+1));
          if(t.rack.length||W.equipment.some(v=>p.items.includes(v)))body+=extra('Anyone can take a deposited item. It stays in their pack until they put it back.');
          for(const v of new Set(t.rack.map(i=>i.name))){
            const uses=v===W.kit?' · '+t.rack.find(item=>item.name===v).uses+' uses':'';
            body+=cmd('claim',v,p.items.includes(v)?'Already carrying '+v:'Take '+v+uses,!open||p.items.includes(v),true);
          }
          for(const v of W.equipment.filter(k=>p.items.includes(k)))body+=cmd('store',v,'Deposit '+v,!open||t.rack.length>=level+1,true);
          if(!t.rack.length)body+=extra('The shared rack is empty.');break;
        }
        case 'news':{
          const kitchen=W.open(s,'bar');
          if(pending)body+=title(pending)+extra('A decision at the bar will affect everyone at the motel.');
          if(!kitchen)body+=extra('The Ice Machine needs a food delivery. You can still follow posted leads.');
          else if(!pending)body+=extra(talks?'Ask around at the bar to post a scouting job for the motel.':'Ask around again at '+refill+'.');
          body+=go('bar',!kitchen?'Help reopen the bar':pending?'Decide at the bar':'Visit The Ice Machine')+dispatches()+
            title('Fieldbook')+trigger('story','Review the county story',{id:'county',icon:'book',cls:'btn secondary'})+fieldbook();
          break;
        }
      }
    }
    return `<section class="page-view town"><header class="page-heading"><div><p class="eyebrow">Settlement ${s.colony.settlement}</p><h1>Town</h1></div>${p?`<span class="town-purse">${icon('bag')}You · ${p.salvage} scrap</span>`:''}</header><div class="town-layout"><nav aria-label="Town services" class="town-places">${selection}</nav><section class="panel counter">
      <header class="town-sign ${b.id==='depot'?'receiving':''}">
        ${b.id==='depot'?'<img class="receiving-art" src="assets/receiving.webp" alt="Bob at the motel receiving table.">':fieldArt(icons[b.id])}
        <div><p class="eyebrow">Level ${level} · ${esc(b.stages[level-1])}</p><h2>${esc(b.name)}</h2></div>
      </header>
      ${p&&!s.colony.displaced&&guide[b.id]&&!W.broken(s,b.id)?extra(guide[b.id]):''}${body}${p&&!s.colony.displaced&&b.id!=='depot'?go('depot',depotDown?'Repair Bob’s depot':'Bob’s ledger and upgrades'):''}</section></div></section>`;
  }
  window.VacancyHub={view};
})();
