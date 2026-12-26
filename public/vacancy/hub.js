(function townModule(){
  'use strict';
  const W=window.VacancyWorld, E=window.ColonyEngine, shop=window.VacancyShop;
  function view(s,who,id,tools){
    const {esc,trigger,icon,fieldArt,goodsArt,missionRow,clock,delivery}=tools;
    const t=s.colony.town,p=s.survivors.find(v=>v.id===who);
    const b=W.place(id)||W.place('depot'),level=t.levels[b.id],open=W.open(s,b.id);
    const depotDown=W.broken(s,'depot');
    const assignment=Object.values(s.runs).find(r=>r.crew.some(v=>v.playerId===who)||r.assistants.includes(who));
    const raiding=p&&globalThis.VacancyRaids?.busy(s,p.id);
    const unavailable=p?.condition!=='Ready'||!!assignment||raiding;
    const cmd=(verb,target,label,disabled=false,quiet=false,context='')=>`<button type="button" class="btn ${quiet?'secondary':''}" data-action="hub-command" data-id="${esc(verb)}" data-target="${esc(target)}" ${context?'aria-label="'+esc(label+' · '+context)+'"':''} ${disabled||unavailable?'disabled':''}>${esc(label)}</button>`;
    const go=(id,label)=>trigger('hub-place',label,{id,cls:'btn secondary'});
    const extra=(text)=>`<p class="fine">${esc(text)}</p>`;
    const title=(text)=>`<h3>${esc(text)}</h3>`;
    const icons={bar:'journal',housing:'home',water:'wave',food:'meal',armory:'tool',trade:'crate',news:'radio',depot:'board'};
    const shortNames={bar:'Bar',housing:'Rooms',water:'Water',food:'Food',armory:'Armory',trade:'Trade',news:'News',depot:'Depot'};
    const current=E.night(s),free=current.free;
    const refill=clock(E.nextRefill(s.minute,s));
    const bookingEnds=until=>clock(until>W.period(s)+1
      ?E.nextRefill(E.nextRefill(s.minute,s),s):E.nextRefill(s.minute,s));
    const choices=Object.entries(W.decisions).filter(([id])=>t.decisions[id]==='open');
    const pending=t.passbook==='held'?'The passenger list':choices[0]?.[1][0];
    const talks=Math.max(0,W.rumorLimit(s)-(t.heardAt===W.period(s)?t.rumors:0));
    const storageLevel=['food','water'].reduce((sum,key)=>sum+(W.open(s,key)?t.levels[key]:1),0);
    const remainingText=(n,item)=>extra(Math.max(0,n)+' '+item+(n===1?'':'s')+' left for the motel · Resets '+refill);
    const needScrap=cost=>p.salvage<cost?'Need '+(cost-p.salvage)+' more scrap':'';
    const spendingNote=()=>{
      // A final repair unlocks stores immediately. Don't claim a shortage
      // based on the still-locked shelves in this snapshot.
      if(free<1||current.left||unavailable)return '';
      const repair=t.damage?.depot;
      const line=repair&&repair.paid+1===repair.cost
        ?'The final payment unlocks the shelves. Check tonight’s bill again after repairs.'
        :current.kitchen&&!current.plate?'Spend 1 shared supply and the staff supper will have to cover the gap.':
          'Spend 1 shared supply and we’ll be short by '+(current.short+1)+' tonight. Use personal scrap to keep the shelves stocked.';
      return '<p class="notice">'+esc(line)+'</p>';
    };
    function funding(verb,building,locked=false){
      const personal=p.salvage?'Pay 1 scrap':'No scrap';
      const shared=free>0?'Use 1 shared supply':'No supplies available';
      const project=W.place(building).name+(verb==='repair'?' repairs':' upgrade');
      return '<div class="town-actions">'+cmd(verb,building+'/personal',personal,!p.salvage||locked,verb==='pledge',project)+
        cmd(verb,building+'/shared',shared,free<1||locked,true,project)+'</div>';
    }
    const selection=W.facilities.map(k=>{
      const limited=!W.open(s,k.id);
      const rare=k.id==='trade'&&!limited&&t.shop&&!t.shop.buyer&&t.shop.stock.includes(shop.legendary);
      const choice=k.id==='bar'&&pending;
      const funding=t.work[k.id]?(depotDown?'Paused':t.pending[k.id]?'Opens '+clock(t.pending[k.id]):t.work[k.id]+'/'+W.projectCost(s,k.id)+' paid'):'';
      const status=W.broken(s,k.id)?'Repairs needed':s.colony.displaced?'Find shelter first':limited?'Needs '+k.supply:
        choice?'Decision waiting':rare?'Legendary in stock':funding||'Level '+t.levels[k.id];
      const mark=limited||choice?'!':rare?'✦':funding?'↑':'';
      return `<button type="button" data-action="hub-place" data-id="${k.id}" aria-pressed="${k===b}" aria-label="${shortNames[k.id]} · ${esc(k.name)} · ${esc(status)}" class="${limited?'limited':rare?'rare-cart':''}"><span class="town-badge">${fieldArt(icons[k.id])}</span><span class="town-label">${esc(k.name)}<small>${esc(status)}</small></span><span class="town-short">${shortNames[k.id]}</span>${mark?'<b class="town-flag" aria-hidden="true">'+mark+'</b>':''}</button>`;
    }).join('');
    function deposit(k){
      const count=p.goods[k],capacity=W.capacity(s,k),needed=t.short.includes(k),full=!needed&&t.stock[k]>=capacity;
      const badge=needed?'Needed now':current.crates.includes(k)?'−1 tonight':'';
      const name=k[0].toUpperCase()+k.slice(1);
      const plan=count&&!full?window.VacancyMotel.previewDelivery(s,k):null;
      const purpose=plan?.restored?'Restores service now'+(plan.covered?' and saves 1 supply tonight':
        plan.clearsAtMidnight?'. No saving. Paying tonight also reopens it at midnight.':'. Bill unchanged.'):
        plan?.covered?'Saves 1 supply tonight':plan?.held?'Bob uses this tonight and saves 1 '+plan.held+' crate for later.':'Stores it for later';
      const receipt=delivery?.key===k
        ? '<div class="delivery-receipt" role="status">'+icon('check')+
          '<span><strong>'+name+' delivered</strong><small>'+
          (delivery.restored?'Service restored'+(delivery.covered?' · Saves 1 supply tonight':' · Bill unchanged'):
            delivery.covered?'Covers 1 supply tonight':t.stock[k]===1&&current.crates.includes(k)?
              'Used tonight · Another crate stays in reserve':'Stocked for later · Bill unchanged')+
          '</small></span>'+(k==='food'&&delivery.restored
            ?go('bar',pending?'Decide at the bar':'Visit The Ice Machine')
            :trigger('nav','Board',{id:'board',cls:'btn secondary',icon:'board'}))+'</div>'
        : '';
      return `<div class="stock-row delivery">${goodsArt(k)}
        <div><strong>${name} · ${t.stock[k]}/${capacity}</strong>${badge?`<small class="${needed?'needed':''}">${badge}</small>`:''}
        <progress class="shift-meter" value="${t.stock[k]}" max="${capacity}" aria-label="${name} in storage"></progress>
        ${extra(count+' in pack'+(t.overflow[k]?' · '+t.overflow[k]+(depotDown?' locked at depot':' at depot'):''))}
        ${plan?'<small class="donation-use">'+purpose+' · '+(plan.short?'Still short by '+plan.short:plan.due+' due tonight')+'</small>':''}</div>
        ${cmd('give',k,full?'Store full':count?'Donate 1 crate':'None in pack',!count||full,!count||full,name)}${receipt}</div>`;
    }
    function roadsidePanel(){
      const plan=W.roadSign(s,who,free);
      if(!plan.visible)return '';
      const {payments,cost,done,reason,reserve,total,target,next}=plan;
      const map=window.VacancyMap,stage=map.signStage(s);
      const tally=payments.length*cost+' / '+total;
      const names=payments.map(entry=>'<li>'+esc(entry.choice)+' · '+esc(W.signedBy(entry,p))+'</li>').join('');
      const pay=reason?extra(reason):unavailable?extra('Come back with a ready survivor to sign for the work.'):
        '<details data-project="sign-cost-'+target+'"><summary>Review · '+cost+' shared supplies</summary>'+
        extra('Payments are final. After crew reservations, '+(free-cost)+' supplies remain. Two nights need '+reserve+'.')+
        cmd('roadSign',target,'Spend '+cost+' shared supplies')+'</details>';
      return '<details class="field-note road-sign" data-project="road-sign">'+
        '<summary><svg viewBox="0 0 270 100" aria-hidden="true">'+map.signFace(stage)+'</svg>'+
        'Roadside sign<small>'+tally+' · '+(done?'Lights on':'Next · '+esc(next))+'</small></summary>'+
        extra(done?'The sign will follow us if we move.':'Optional. Every two payments restore part of the sign on the map. No bonuses. Each member can spend up to '+cost+' shared supplies a day.')+
        (done?'':pay)+(names?'<ol aria-label="Signed for at Bob’s depot">'+names+'</ol>':'')+'</details>';
    }
    function repairPanel(){
      const {paid,cost}=t.damage.depot;
      return `<section class="depot-repair" aria-label="Depot repairs">
        <div class="repair-counter"><strong>Depot closed</strong><span aria-live="polite">${paid} / ${cost} paid</span></div>
        <progress value="${paid}" max="${cost}" aria-label="Depot repair progress"></progress>
        ${extra('Twice the build price · 2 × '+(cost/2)+' = '+cost+'. Anyone can chip in with 1 scrap or 1 shared supply.')}
        ${spendingNote()}
        ${funding('repair','depot')}
        ${extra('The last payment unlocks parts, materials and overflow. Fully funded upgrades open at the next refill.')}
        ${!p.salvage&&free<1?trigger('nav','Find work for scrap',{id:'board',cls:'btn secondary',icon:'board'}):''}
      </section>`;
    }
    function dispatches(){
      // The posting expires independently of a crew that already signed up.
      const close=m=>E.windowFor(s,m.id).last;
      const deadline=m=>close(m)>=s.minute&&s.runs[m.id]?.crew.length!==m.maxCrew?close(m):Infinity;
      const posted=W.missions.filter(m=>W.visible(s,m)).sort((a,b)=>deadline(a)-deadline(b));
      if(!posted.length){
        const last=W.missions.filter(m=>t.leads[m.id]<=s.minute).sort((a,b)=>t.leads[b.id]-t.leads[a.id])[0];
        if(!last)return b.id==='news'?extra('No scouting jobs on the Board.'):'';
        return extra('“'+last.name+'” expired on '+clock(t.leads[last.id])+'. '+(last.id==='waterway'?'The ferryman’s offer has ended.':'You can still follow the next lead.'));
      }
      const first=posted[0];
      const context=!s.runs[first.id]?extra(W.brief(s,first)):'';
      return title('County dispatches')+context+posted.map(m=>{
        const run=s.runs[m.id];
        if(run?.phase==='active')return missionRow(m,true);
        if(close(m)<s.minute)return trigger('mission',m.name+' · View crew',{id:m.id,cls:'btn secondary'})+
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
      if(t.passbook==='held'&&t.passbooks?.length){
        const last=t.passbooks[0];
        out+=extra('Last crossing · '+W.signedBy(last,p)+(last.choice==='return'?' returned the list.':' kept the list.')+' This is a new passenger list.');
      }
      if(t.passbook==='held')out+=title('The passenger list')+
        extra('The ferryman wants those names back. Return the list for a favor, +1 ferry trust and 48 hours to sign up for a water run. Keep it and you pocket 2 scrap, but the motel loses 1 ferry trust.')+
        `<div class="town-actions">${cmd('passbook','return','Return the list',!open)}${cmd('passbook','keep',p.salvage>97?'Need room for 2 scrap':'Keep it · +2 scrap',!open||p.salvage>97,true)}</div>`;
      for(const [id,v] of choices){
        const place=W.missions.find(m=>m.faction===id).location;
        out+=title(v[0])+extra(stakes[id])+extra(place+' · Standing '+(t.standing[id]||0)+'. At 2 standing, the locals lend a hand. Their +1 shares the gear limit.')+
          '<div class="town-actions">'+cmd('decision',id+'/favor',v[1]+' · +1 standing, +1 favor',!open)+cmd('decision',id+'/stock',v[2]+' · +3 shared supplies, +1 notoriety',!open,true)+'</div>';
      }
      return out+extra('Pledge a favor for +2 on a raid or defense. At 4 notoriety a patrol attacks the motel.');
    }
    function dutyNotice(){
      const job=assignment||raiding;
      if(job){
        const line=raiding?'You’re pledged to '+raiding.name+'. Withdraw or wait until '+clock(job.endsAt)+' to use Town services.':
          assignment?.phase==='recruiting'
          ?'You’re signed up. Withdraw before '+clock(job.departsAt)+' or wait until '+clock(job.endsAt)+' to use Town services.'
          :'You’re on duty until '+clock(job.endsAt)+'. Come back then to use Town services.';
        return '<p class="notice">'+esc(line)+'</p>'+
          trigger(assignment?'mission':'raids','Your assignment',{id:assignment?.missionId||raiding.id,icon:'clock',cls:'btn secondary'});
      }
      if(p.condition==='Stranded')return extra('You’re stranded. '+(E.windowFor(s,'rescue').open?
        'A teammate has to bring you back by '+clock(p.rescueBy)+'. Sign by '+clock(E.windowFor(s,'rescue').last)+'.':
        window.VacancyGuidance.rescueTime(s)))+
        trigger('mission','View rescue assignment',{id:'rescue',icon:'compass',cls:'btn secondary'});
      if(E.canReplace(s,who))return trigger('my-character','Choose a successor',{icon:'users',cls:'btn secondary'});
      if(p.condition==='Lost')return extra('The motel lost '+p.name+'. Choose a successor at '+clock(p.successorAt)+'.');
      return '';
    }
    function projects(selected,local=false){
      const active=Object.values(t.work).filter(Boolean).length,limit=t.levels.depot>=3&&W.open(s,'depot')?2:1;
      return W.facilities.filter(v=>!selected||v.id===selected).map(v=>{
        const i=v.id,lv=t.levels[i],need=W.projectCost(s,i),paid=t.work[i]||0;
        if(!need)return `<p class="stock-row">${esc(v.name)} · ${esc(v.stages[4])} complete</p>`;
        const blocked=!paid&&active>=limit,found=lv<4||t.found[i],waiting=t.pending[i];
        const cost=`${paid}/${need} paid`;
        const benefit={
          depot:'+3 parts and +3 materials storage.'+(lv===2?' Build two projects at once.':'')+' Faster battery runs and installation.',
          bar:(lv===1?'One more lead per refill.':'New bar leads last 6 hours longer.'+(lv===4?' One more lead per refill.':''))+' Faster hot meals.',
          housing:'Room for another motel resident.'+(lv<3?' Meets the Housing requirement for staff key '+(lv+1)+'.':'')+' Faster rescues and roof repairs.',
          water:'+2 water storage. Faster cistern and ferry water runs.',
          food:'+2 food storage. Faster pantry and garden shifts.',
          armory:'One extra rack slot and one more use per fresh kit.'+(lv===1?' Unlock repairs.':lv===2?' Unlock custom fittings.':'')+' Faster pump and spillway trips.',
          news:'New bar leads last 3 hours longer.'+(lv===3?' One more lead per refill.':'')+' Faster county and Night Line trips.',
          trade:['','Unlock the hourly cart and tool locker. Exchange twice per refill at 3 scrap each.','Pay 2 scrap per shared supply.','+1 on ferry checks. Shares the gear bonus limit.','Exchange up to three times per refill.'][lv]+' Faster ferry trades and recovery shifts.'
        }[i]+(['water','food'].includes(i)&&storageLevel===4&&W.open(s,i)?' Cuts nightly upkeep by 1, down to a minimum of 1.':'');
        let actions=waiting?extra('Opens '+clock(waiting)):blocked?extra('An upgrade must open before you can start another.'):funding('pledge',i,!found&&paid===need-1);
        if(!found&&!waiting)actions+=extra('Bring Bob the '+v.signature+' before the last payment.')+missionRow(E.MISSIONS.find(m=>m.id==='fetch-'+i));
        const terms=local&&!waiting&&!blocked?extra('Payments are final. Opens at '+refill+' once fully funded.')+spendingNote():'';
        return `<details class="project town-blueprint" data-project="${i}" ${!local&&(paid||selected)?'open':''}>
          <summary>${fieldArt(local?'tool':icons[i])}<span>${local?'Upgrade · '+esc(v.stages[lv]):esc(v.name)}<small>Level ${lv+1}${local?'':' · '+esc(v.stages[lv])} · ${waiting?'Opens '+esc(clock(waiting)):cost}</small></span>${icon('chevron')}</summary>
          <progress value="${paid}" max="${need}" aria-label="${esc(v.name)} project"></progress>${extra(benefit)}${terms}${actions}</details>`;
      }).join('');
    }
    function cart(){
      if(level<2)return '<section class="cart-project">'+title('Build the cart yard')+
        (depotDown?extra('Repair Bob’s depot to resume construction.'):
          extra('Payments are final. Fully funded upgrades open at '+refill+'.')+spendingNote()+projects('trade'))+'</section>';
      const offer=t.shop;
      if(!offer)return extra('The trader is on her way.');
      const loot=globalThis.VacancyLoot;
      const goods=offer.stock.map(itemId=>{
        const item=loot.items[itemId],rare=itemId===shop.legendary;
        const sold=rare&&!!offer.buyer,packed=p.pack[itemId]||0,full=!loot.canGive(p,itemId);
        const canBuy=open&&!unavailable&&!sold&&!full&&p.salvage>=item.price;
        const limit=rare?'Owned':'Limit 9';
        const label=sold?'Sold':full?limit:item.price+' scrap';
        const verb=sold?'Sold':full?limit:!open?'Closed':unavailable?'Busy':p.salvage<item.price?'Need '+(item.price-p.salvage)+' more':'Buy';
        const action=canBuy?'Buy '+item.name+' for '+label+' from your purse':item.name+' · '+verb;
        return `<article class="cart-good${rare?' legend':''}">
          <span class="cart-art" aria-hidden="true">${globalThis.VacancyPack.art(itemId)}</span>
          <div>${rare?'<span class="eyebrow">Legendary · One only</span>':''}<strong>${esc(item.name)}</strong>
          <small>${esc(globalThis.VacancyPack.description(itemId))}</small>${packed?'<small class="cart-owned">'+packed+' packed</small>':''}</div>
          <button type="button" class="btn" data-action="hub-command" data-id="buy" data-target="${esc(itemId+'/'+offer.rotation)}" aria-label="${esc(action)}" ${canBuy?'':'disabled'}>
            ${esc(label)}${sold||full?'':'<small>'+esc(verb)+'</small>'}
          </button></article>`;
      }).join('');
      return `<section class="cart-stock" aria-label="Trading depot">
        <div class="cart-head"><h3>Trader’s cart · Your pack</h3><span>${icon('clock')} ${60-s.minute%60} min left</span></div>
        <div class="cart-shelf">${goods}</div>
        <div class="cart-head">${extra('Each cart has a 0.05% chance to carry one legendary item. Only one person can buy it.')}
          ${trigger('my-character','Open pack',{id:'pack',icon:'bag',cls:'btn secondary'})}</div>
        </section>`;
    }
    const guide={
      housing:'Guests can come along for free on a risky trip. Your hired staff take their own shifts under My people.',
      water:'A cistern shift earns supplies for the motel. Leave room in your pack for a water crate to trade or donate.',
      food:'Sealing the pantry helps with upkeep. Leave room in your pack for a food crate to keep, trade or donate.',
      armory:'A field kit adds 1 to checks you take part in. It spends one use per risky trip, even if another bonus fills the +1 gear limit.',
      depot:'Bob takes up to one of each kind of crate at midnight. He pays the rest from the motel’s shared supplies.'
    };
    let body='';
    if(!p){
      const offer=E.roomOffer(s,who);
      body=trigger('create',offer.full||offer.saved?'Check the register':'Create survivor',{icon:'plus'});
    }
    else if(s.colony.displaced)body=dutyNotice()+extra('We lost the motel. Find shelter to reopen Town. The county fieldbook stays with us.')+
      missionRow(E.MISSIONS.find(m=>m.id==='resettle'));
    else {
      body+=dutyNotice();
      if(p.escortRefund)body+=extra('Escort refund · '+p.escortRefund+' scrap held until you spend some of your 99.');
      if(b.id==='depot'&&depotDown)body+=repairPanel();
      if(t.short.includes(b.supply)){
        const locked=depotDown&&['materials','parts'].includes(b.supply);
        const counter=['food','water'].includes(b.supply)?b.supply:'depot';
        const pair=window.VacancyHandbook.services(b.supply);
        const action=locked?'Take this shift to restore the delivery. Bob’s depot still needs repairs.':
          'Take this shift or donate one '+b.supply+' crate. The first crate restores service instead of filling storage.';
        body+=`<p class="notice">${esc(pair+' are short of '+b.supply+'. '+action)}</p>`+
          missionRow(E.MISSIONS.find(m=>m.id==='service-'+b.supply));
        if(!locked&&counter!==b.id&&b.id!=='armory'&&p.goods[b.supply])body+=go(counter,'Bring '+b.supply+' to '+W.place(counter).name);
      }
      if(raiding&&p.support&&globalThis.VacancyRaids?.reserved(s,p.support.id))body+=extra(p.support.name+' · assigned to '+raiding.name);
      else if(p.support){
        const signed=assignment&&E.MISSIONS.some(m=>m.id===assignment.missionId&&m.difficulty);
        const timing=signed?(p.support.departed?'Traveling with your crew.':'Reserved for your crew.'):
          'Sign up by '+bookingEnds(p.support.until)+(p.support.fee?' or get your scrap back.':'.');
        body+=extra(p.support.name+' · +1 on '+p.support.stat+' checks for one risky trip. Shares the gear limit. '+timing)+
          (!unavailable?cmd('release','',p.support.fee?'Release companion · '+p.support.fee+' scrap refund':'Release companion',false,true):'');
      }
      switch(b.id){
        case 'depot':
          body+=`<button type="button" class="town-bill${current.short?' due':''}" data-action="ledger" aria-label="Motel status · ${free} available · ${current.due} due tonight${current.short?' · Short by '+current.short:''}">
            ${fieldArt('crate')}<span>Shared supplies<strong>${free} available</strong></span>
            <span>Due tonight<strong>${current.due} ${current.due===1?'supply':'supplies'}</strong></span>
            <span>${current.short?'Short by '+current.short:'Motel status'}${icon('chevron')}</span></button>`;
          if(depotDown)body+=go('food','Deliver food to the pantry')+go('water','Deliver water to the tanks');
          else {
            const underway=W.facilities.filter(v=>t.work[v.id]);
            const plans=W.facilities.filter(v=>W.projectCost(s,v.id)).length;
            body+=`<details class="town-plans" data-project="building-list">
              <summary>${fieldArt('tool')}<strong>Building projects</strong><span>${underway.length?underway.length+' active':plans?plans+(plans===1?' plan':' plans'):'All built'}</span>${icon('chevron')}</summary>
              ${extra('One payment takes 1 scrap from you or 1 supply from the motel. Payments are final. Fully funded upgrades open at '+refill+'.')}
              ${spendingNote()}${projects()}</details>`;
            if(!unavailable&&!W.goods.some(k=>p.goods[k])&&p.waterDay!==E.day(s.minute,s))body+=go('water','Get water at the cistern');
            body+=roadsidePanel();
            body+=title('Deliveries')+'<div class="deliveries">'+W.goods.map(deposit).join('')+'</div>';
            body+='<details class="field-note" data-project="packing-list"><summary>Where do I get crates?</summary>'+
              extra('Water from the cistern. Food from the pantry or garden. Parts from the county depot or the pumps. Materials from the clinic roof or a county visit.')+
              extra('Finish the job successfully with room in your pack. You can keep the crate or donate it here. Extra crates at the depot replace stored ones as Bob uses them.')+
              trigger('nav','See shifts',{id:'board',cls:'btn secondary'})+'</details>';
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
          if(t.passbook==='keep'||t.passbook==='return')body+=trigger('story','Read the ferryman’s note',{id:'letters/list-'+t.passbook,icon:'book',cls:'btn secondary'});
          body+=go('news','Read the fieldbook');
          if(t.offer)body+=title(t.offer.name)+extra('One risky trip · +1 on '+t.offer.stat+' checks. Sign up by '+bookingEnds(t.offer.until)+'. Withdraw before departure for a refund.')+
            cmd('hire','',p.support?'Release your companion first':'Reserve for '+t.offer.fee+' scrap',!!p.support||p.salvage<t.offer.fee||!open);
          break;
        }
        case 'housing':
          body+=tools.registerLink?.('staff')||'';
          body+=title('Motel residents · '+t.guests.length+'/'+(level+1));
          if(!t.guests.length)body+=extra('Ask around at the bar. A successful scouting visit can bring a resident home.')+go('bar','Visit The Ice Machine');
          else if(E.canReplace(s,who))body+=extra('Choose a resident to be your new survivor. They’ll leave the guest wing.');
          else if(!p.support)body+=extra('Invite one guest for +1 on matching checks. Gear and help together add at most 1. Guests wait for two refills.');
          for(const g of t.guests){
            const free=W.availableResidents(s).some(x=>x.id===g.id);
            body+=`<div class="stock-row"><span>${esc(g.name)}${extra(g.strength+' · '+g.background)}</span>`+
              (E.canReplace(s,who)?(E.roomOffer(s,who).full?trigger('register','Check rooms',{icon:'book'}):trigger('takeover','Continue as '+g.name,{id:g.id,disabled:!free||!open})):cmd('invite',g.id,p.support?.id===g.id?'With you':!free?'Away':p.support?'Already paired':'Invite',!free||!open||!!p.support,true))+'</div>';
          }
          break;
        case 'water':case 'food':
          body+=deposit(b.id)+missionRow(E.MISSIONS.find(m=>m.id===(b.id==='water'?'cistern':'pantry')));
          body+=extra('Food + water levels · '+storageLevel+(storageLevel>=5?' · Nightly upkeep −1, minimum 1.':'/5 · Reach 5 to cut nightly upkeep by 1.')+(['food','water'].some(k=>t.short.includes(k))?' A service with a shortage counts as level 1.':''));break;
        case 'trade':{
          body+=tools.registerLink?.('market')||'';
          const remaining=W.tradeLimit(s)-(t.tradeAt===W.period(s)?t.tradeCount:0);
          body+=cart()+title('Supply exchange');
          if(open){
            const price=W.rate(s);
            body+=cmd('trade','','Trade '+price+' scrap for 1 shared supply',p.salvage<price||remaining<=0)+
              (remaining>0&&needScrap(price)?extra(needScrap(price)+' for this exchange.'):'')+remainingText(remaining,'exchange');
          }else body+=extra('Restore materials to trade scrap. You can still work the ferry.');
          body+=missionRow(E.MISSIONS.find(m=>m.id==='ferry'));
          break;
        }
        case 'armory':{
          const owns=p.items.includes(W.kit);
          body+=(depotDown?extra('Parts storage is locked until Bob’s depot is repaired.'):deposit('parts'))+title('Equipment bench · Your gear');
          const max=W.maxUses(s,p);
          if(!open)body+=extra('Restore parts service to use the bench and shared rack.');
          else if(!owns)body+=cmd('kit','make','Make field kit · '+max+' uses · 5 scrap',p.salvage<5)+
            (needScrap(5)?extra(needScrap(5)+'. Earn scrap on successful shifts.'):'');
          else body+=extra('Field kit · '+p.kitUses+' uses remaining')+
            cmd('kit','repair',p.kitUses>=max?'Kit full':'Refill to '+max+' uses · 1 scrap',level<2||!p.salvage||p.kitUses>=max)+
            cmd('kit','fit',p.fitted?'Already fitted':'Raise capacity by 2 and refill · 3 scrap',level<3||p.fitted||p.salvage<3,true);
          if(level<3&&open)body+=extra(level===1?'Repairs at level 2 · Fittings at level 3':'Fittings at level 3');
          body+=title('Shared rack · '+t.rack.length+'/'+(level+1));
          if(t.rack.length||W.equipment.some(v=>p.items.includes(v)))body+=extra('Anyone can take a deposited item. You lose its bonus while it’s out of your pack.');
          if(t.rack.length>=level+1)body+=extra('Rack full. '+(level<5?'Take an item or upgrade the Armory at Bob’s depot to make room.':'Someone needs to take an item first.'));
          for(const v of new Set(t.rack.map(i=>i.name))){
            const uses=v===W.kit?' · '+t.rack.find(item=>item.name===v).uses+' uses':'';
            body+=cmd('claim',v,p.items.includes(v)?'Already carrying '+v:'Take '+v+uses,!open||p.items.includes(v),true);
            if(!p.items.includes(v))body+=extra(window.VacancyHandbook.gear(v));
          }
          for(const v of W.equipment.filter(k=>p.items.includes(k)))body+=cmd('store',v,'Deposit '+v+(v===W.kit?' · '+p.kitUses+' uses':''),!open||t.rack.length>=level+1,true);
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
    const canUpgrade=p&&open&&!depotDown&&b.id!=='depot'&&level<5&&!(b.id==='trade'&&level<2);
    const status=s.colony.displaced?'Closed':W.broken(s,b.id)?'Repair needed':!open?'Needs '+b.supply:'';
    return `<section class="page-view town"><header class="page-heading"><div><p class="eyebrow">Settlement ${s.colony.settlement}</p><h1>Town</h1></div>${p?`<span class="town-purse">${icon('bag')}You · ${p.salvage} scrap</span>`:''}</header><div class="town-layout"><nav aria-label="Town services" class="town-places">${selection}</nav><section class="panel counter">
      <header class="town-sign receiving" data-service="${b.id}">
        <div class="counter-scene" aria-hidden="true"></div>
        <div class="counter-name"><p class="eyebrow">Level ${level} · ${esc(b.stages[level-1])}</p><h2>${esc(b.name)}</h2>
          ${status?'<span class="counter-closed">'+esc(status)+'</span>':'<span class="town-rank" aria-hidden="true">'+b.stages.map((_,i)=>'<i class="'+(i<level?'lit':'')+'"></i>').join('')+'</span>'}
        </div><div class="counter-emblem" aria-hidden="true">${fieldArt(icons[b.id])}</div>
      </header>
      ${p&&!s.colony.displaced&&guide[b.id]&&!W.broken(s,b.id)?extra(guide[b.id]):''}${canUpgrade?projects(b.id,true):''}${body}${p&&!s.colony.displaced&&b.id!=='depot'?go('depot',depotDown?'Repair Bob’s depot':'Bob’s ledger and upgrades'):''}</section></div></section>`;
  }
  window.VacancyHub={view};
})();
