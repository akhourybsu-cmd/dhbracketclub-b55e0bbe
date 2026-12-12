(function townModule(){
  'use strict';
  const W=window.VacancyWorld, E=window.ColonyEngine;
  function view(s,who,id,tools){
    const {esc,trigger,icon,missionRow,clock,rows}=tools;
    const t=s.colony.town,p=s.survivors.find(v=>v.id===who);
    const b=W.place(id)||W.place('depot'),level=t.levels[b.id],open=W.open(s,b.id);
    const cmd=(verb,target,label,disabled=false,quiet=false)=>`<button type="button" class="btn ${quiet?'secondary':''}" data-action="hub-command" data-id="${esc(verb)}" data-target="${esc(target)}" ${disabled?'disabled':''}>${esc(label)}</button>`;
    const go=(id,label)=>trigger('hub-place',label,{id,cls:'btn secondary'});
    const extra=(text)=>`<p class="fine">${esc(text)}</p>`;
    const title=(text)=>`<h3>${esc(text)}</h3>`;
    const icons={bar:'meal',housing:'users',water:'leaf',food:'bag',armory:'tool',trade:'crate',news:'radio',depot:'board'};
    const current=E.upkeep(s),free=E.availableSupplies(s);
    const selection=W.facilities.map(k=>`<button type="button" data-action="hub-place" data-id="${k.id}" aria-pressed="${k===b}">${icon(icons[k.id])}<span>${esc(k.name)}<small>${W.open(s,k.id)?'Level '+t.levels[k.id]:'Limited hours'}</small></span></button>`).join('');
    const deposit=k=>`<div class="stock-row"><div><strong>${esc(k[0].toUpperCase()+k.slice(1))} · ${t.stock[k]}/${W.capacity(s,k)}</strong>${extra((p?.goods[k]||0)+' in your pack'+(t.short.includes(k)?' · needed now':'')+(t.overflow[k]?' · '+t.overflow[k]+' at receiving':''))}</div>${cmd('give',k,'Donate 1',!p?.goods[k]||(!t.short.includes(k)&&t.stock[k]>=W.capacity(s,k)),true)}</div>`;
    const leads=()=>W.missions.filter(m=>W.visible(s,m)).map(m=>missionRow(m)+(s.runs[m.id]?'':extra('Sign up by '+clock(t.leads[m.id])))).join('');
    function fieldbook(){
      if(!t.heard.length)return extra('Visit The Ice Machine to hear the first lead. Only discovered connections appear here.');
      return t.heard.map(item=>`<details class="field-note"><summary>${esc(item.from)} ${item.kind==='ally'?'works with':'clashes with'} ${esc(item.to)}<small>${esc(item.status)} · ${esc(item.source)}</small></summary><p>${esc(item.note)}</p>${extra(clock(item.minute)+(item.crew.length?' · '+item.crew.join(', '):''))}</details>`).join('');
    }
    function projects(){
      const active=Object.values(t.work).filter(Boolean).length,limit=t.levels.depot>=3&&W.open(s,'depot')?2:1;
      return W.facilities.map(v=>{
        const i=v.id,lv=t.levels[i],need=W.projectCost(s,i),paid=t.work[i]||0;
        if(!need)return `<p class="stock-row">${esc(v.name)} · ${esc(v.stages[4])} complete</p>`;
        const blocked=!paid&&active>=limit,found=lv<4||t.found[i],waiting=t.pending[i];
        const cost=`${paid}/${need} pledged`;
        const benefit={
          depot:'Space for 3 more parts and 3 more materials.'+(lv===2?' Two work crews can now build at once.':''),
          bar:lv===1?'One extra conversation per shift.':'Leads stay open 6 hours longer.'+(lv===4?' One more conversation per shift.':''),
          housing:'Room for another resident to stay or accompany a crew.',
          water:'Space for 2 more water crates. Combined storage level 5 reduces nightly upkeep by 1.',
          food:'Space for 2 more food crates. Combined storage level 5 reduces nightly upkeep by 1.',
          armory:'One extra rack slot and one more use per fresh kit.'+(lv===1?' Unlock repairs.':lv===2?' Unlock custom fittings.':''),
          news:'Leads remain open 3 hours longer.'+(lv===3?' One extra conversation per shift.':''),
          trade:['','Trade twice per shift at 3 salvage each.','Trade at 2 salvage each.','Add 1 to ferry checks within the equipment cap.','Trade three times per shift.'][lv]
        }[i];
        let actions=waiting?extra('Fully funded · opens '+clock(waiting)):blocked?extra('Finish a current project to free a work crew.'):`<div class="town-actions">${cmd('pledge',i+'/personal','Give 1 salvage',!p?.salvage||(!found&&paid===need-1),true)}${cmd('pledge',i+'/shared','Use 1 shared supply',free<1||(!found&&paid===need-1),true)}</div>`;
        if(!found&&!waiting)actions+=missionRow(E.MISSIONS.find(m=>m.id==='fetch-'+i));
        return `<details class="project" data-project="${i}" ${paid||i===id&&id!=='depot'?'open':''}><summary>${esc(v.name)}<small>${esc(v.stages[lv])} · ${cost}</small></summary><progress value="${paid}" max="${need}" aria-label="${esc(v.name)} project"></progress>${extra(benefit)}${actions}</details>`;
      }).join('');
    }
    const guide={
      bar:'Brass room keys serve as tabs. The bartender pours flat beer, old wine and the last clean water from the diner.',
      housing:'Residents can accompany a crew or take over a room key after a permanent loss.',
      water:'The tank crew and the guest wing share one water delivery.',
      food:'Pantry crates cover the kitchen shift and supper at the bar.',
      armory:'Check out shared field gear. Equipment and escort bonuses add up to one point per check.',
      trade:'A wagon waits beside the motel. Its driver accepts salvage for supplies until the next refill.',
      news:'The desk keeps the crew’s field notes. Stronger radio reception brings additional leads.',
      depot:'Bob keeps the night bill and building work on separate sheets. Funding is permanent. Each building shares a delivery with its neighbor. Stored crates count first, then general supplies. Completed projects open at the next refill.'
    };
    let body='';
    if(!p)body=trigger('create','Create survivor',{icon:'plus'});
    else if(s.colony.displaced)body=missionRow(E.MISSIONS.find(m=>m.id==='resettle'));
    else {
      if(!open)body+=`<p class="notice">Limited hours · restore the ${esc(b.supply)} delivery.</p>`+missionRow(E.MISSIONS.find(m=>m.id==='service-'+b.supply));
      if(p.support)body+=extra(p.support.name+' · +1 on '+p.support.stat+' checks during your next expedition')+cmd('release','','Release companion',false,true);
      if(p.condition!=='Ready'&&!E.canReplace(s,who))body+=extra('Your survivor is unavailable. You can still check the town ledger.');
      switch(b.id){
        case 'depot':
          body+=rows([['Shared supplies',free+' available'],['Due tonight',current.due+' general supplies'],['Crates toward upkeep',current.crates.join(', ')||'None'],['Your salvage',p.salvage]]);
          if(free+current.production<=current.due)body+=extra('Keep the remaining stock for tonight. Fund upgrades with personal salvage to avoid a shortage.');
          body+=title('Tonight’s deliveries')+W.goods.map(deposit).join('')+title('Building projects')+extra('One project at a time until the sorting shed opens. Earn salvage on assignments or contribute unpledged shared stock.')+projects();
          if(t.ledger.length)body+=title('Receiving log')+t.ledger.slice(0,6).map(v=>extra(clock(v.minute)+' · '+v.name+' · '+v.text)).join('');
          break;
        case 'bar':{
          const remaining=W.rumorLimit(s)-(t.heardAt===W.period(s)?t.rumors:0);
          body+=cmd('listen','','Ask around',!open||remaining===0)+extra(remaining?remaining+' new conversation'+(remaining===1?'':'s')+' this shift.':'The next visitors arrive at '+clock(E.nextRefill(s.minute,s))+'.');
          if(t.passbook==='held')body+=title('The passenger list')+extra('Return the list to the ferryman for a water lead, or keep it for 2 salvage at the cost of his trust.')+`<div class="town-actions">${cmd('passbook','return','Return the list',!open)}${cmd('passbook','keep','Keep it',!open,true)}</div>`;
          for(const [id,v] of Object.entries(W.decisions)){
            if(t.decisions[id]!=='open')continue;
            body+=title(v[0])+extra('Choose once for the club. Two points of local standing add 1 to future visits, within the equipment cap.')+
              '<div class="town-actions">'+cmd('decision',id+'/favor',v[1]+' · +1 standing',!open)+cmd('decision',id+'/stock',v[2]+' · +3 supplies, +1 awareness',!open,true)+'</div>';
          }
          if(t.offer)body+=title(t.offer.name)+extra('One expedition · +1 on '+t.offer.stat+' checks. The fee is refunded if you withdraw before departure.')+cmd('hire','','Reserve for 4 salvage',!!p.support||p.salvage<4||!open);
          body+=title('Open leads')+(leads()||extra('Talk to a regular to add an assignment for the club.'))+go('news','Read the fieldbook');
          break;
        }
        case 'housing':
          body+=title('Resident keys · '+t.guests.length+'/'+(level+1));
          if(!t.guests.length)body+=extra('Follow a rumor and complete a visit to welcome a resident.');
          for(const g of t.guests){
            const free=W.availableResidents(s).some(x=>x.id===g.id);
            body+=`<div class="stock-row"><span>${esc(g.name)}${extra(g.strength+' · '+g.background)}</span>`+
              (E.canReplace(s,who)?trigger('takeover','Continue as '+g.name,{id:g.id,disabled:!free||!open}):cmd('invite',g.id,free?'Invite':'Away',!free||!open||!!p.support,true))+'</div>';
          }
          break;
        case 'water':case 'food':
          body+=deposit(b.id)+extra('A stored crate covers one unit of upkeep. Raise the combined water and food level to five to save another supply nightly.');
          body+=missionRow(E.MISSIONS.find(m=>m.id===(b.id==='water'?'cistern':'pantry')));break;
        case 'trade':
          body+=rows([['Your salvage',p.salvage],['Exchange rate',W.rate(s)+' salvage for 1 supply']]);
          body+=cmd('trade','','Trade for one shared supply',!open||p.salvage<W.rate(s)||(t.tradeAt===W.period(s)&&t.tradeCount>=W.tradeLimit(s)))+missionRow(E.MISSIONS.find(m=>m.id==='ferry'));
          break;
        case 'armory':{
          const owns=p.items.includes(W.kit);
          body+=deposit('parts')+title('Equipment bench');
          if(!owns)body+=cmd('kit','make','Make field kit · 5 salvage',!open||p.salvage<5);
          else body+=extra('Field kit · '+p.kitUses+' uses remaining')+cmd('kit','repair','Restore kit · 1 salvage',!open||level<2||!p.salvage||p.kitUses>=W.maxUses(s,p))+cmd('kit','fit','Add two uses · 3 salvage',!open||level<3||p.fitted||p.salvage<3,true);
          body+=extra('A kit assists mission checks. Level 2 opens repairs and level 3 unlocks fittings.')+title('Shared rack · '+t.rack.length+'/'+(level+1));
          for(const v of new Set(t.rack.map(i=>i.name)))body+=cmd('claim',v,'Borrow '+v,!open||p.items.includes(v),true);
          for(const v of W.equipment.filter(k=>p.items.includes(k)))body+=cmd('store',v,'Deposit '+v,!open||t.rack.length>=level+1,true);
          if(!t.rack.length)body+=extra('The shared rack is empty.');break;
        }
        case 'news':
          body+=title('County dispatches')+(leads()||extra('The current board has no extra leads.'))+go('bar','Visit The Ice Machine')+title('Fieldbook')+fieldbook();break;
      }
    }
    return `<section class="page-view town"><header class="page-heading"><div><p class="eyebrow">Bellwether County · Settlement ${s.colony.settlement}</p><h1>Town</h1></div>${p?`<span class="town-purse">${p.salvage} salvage</span>`:''}</header><div class="town-layout"><nav aria-label="Town services" class="town-places">${selection}</nav><section class="panel counter">
      <p class="eyebrow">${esc(b.name)} · Level ${level}</p><h2>${esc(b.stages[level-1])}</h2>
      ${b.id==='depot'?'<img class="receiving-art" src="assets/receiving.webp" alt="Bob at the motel receiving table.">':''}
      <p>${esc(guide[b.id])}</p>${body}${b.id!=='depot'?go('depot','Bob’s ledger and upgrades'):''}</section></div></section>`;
  }
  window.VacancyHub={view};
})();
