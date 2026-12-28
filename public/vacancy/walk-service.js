// Choosing a prop only inspects it. A separate slip handles confirmation.
(() => {
  'use strict';
  const W=window.VacancyWorld,E=window.ColonyEngine;
  const kitArt='<svg viewBox="0 0 48 48" aria-hidden="true" stroke="#18241e" stroke-width="2" stroke-linejoin="round">'+
    '<path d="M15 15V8h18v7h-5v-3h-8v3z" fill="#c89960"/>'+
    '<path d="M4 17l6-4h29l5 4v22l-4 3H8l-4-3z" fill="#9e502e"/>'+
    '<path d="M4 17h40v9H4z" fill="#da8450"/><path d="M9 20h30" stroke="#ffbf7d"/>'+
    '<path d="M11 23h6v8h-6zm20 0h6v8h-6z" fill="#f7d78e"/><path d="M8 37h32" stroke="#663c28"/></svg>';
  const services={
    bar:['Visit the bar','meal'],housing:['Visit the guest wing','home'],
    armory:['Open the armory','shield'],trade:['Full shop','crate'],depot:['Open Bob’s ledger','board']
  };
  const sources={water:'the cistern',food:'the pantry',parts:'the county depot',materials:'the clinic roof'};
  const capitalize=s=>s[0].toUpperCase()+s.slice(1);
  function panel(s,p,id,{esc,trigger,fieldArt,goodsArt,time},drawer={}){
    if(!Object.hasOwn(services,id))return null;
    const t=s.colony.town,b=W.place(id),level=W.level(s,id);
    const pack=window.VacancyPack;
    const tray=[];
    const add=(key,art,label,title,note)=>tray.push({key,art,label,title,note});
    const refill=()=>time(E.nextRefill(s.minute,s));
    let [visit,icon]=services[id];
    let kicker=b.stages[level-1]+' · Level '+level;
    let preferred;
    if(!p){
      add('room',fieldArt('journal'),'Register','Pick up a room key','Check in at the motel before using this counter.');
      visit='Visit the counter';
    }else if(W.broken(s,id)){
      const repair=t.damage.depot;
      kicker='Shuttered · Repairs needed';
      add('repair',fieldArt('tool'),'Shutter',repair.paid+' / '+repair.cost+' paid','Each payment costs 1 personal scrap or 1 shared supply.');
      add('stock',fieldArt('crate'),'Crates','Parts and materials locked','Food and water can still go to the pantry and tanks.');
      visit='Review repairs';
    }else if(!W.open(s,id)&&id!=='depot'){
      kicker='Delivery needed';
      const blocked=W.broken(s,'depot')&&['parts','materials'].includes(b.supply);
      add('restore',goodsArt(b.supply),capitalize(b.supply),'Missing '+b.supply,
        blocked?'Take a recovery shift. Bob can’t accept that crate until the depot is repaired.':
          'A recovery shift or a donated crate can reopen this counter.');
      visit='Find the recovery shift';
    }else if(id==='depot'){
      const night=E.night(s);
      kicker=night.free+' free · '+night.due+' due tonight';
      preferred=W.goods.find(k=>t.short.includes(k))||W.goods.find(k=>p.goods[k]);
      for(const k of W.goods){
        const count=p.goods[k],capacity=W.capacity(s,k);
        const waiting=t.overflow[k]?' · '+t.overflow[k]+' in reserve':'';
        const plan=window.VacancyMotel.previewDelivery(s,k);
        const effect=!plan?'Storage full.':plan.restored?'One crate restores service.':
          !count?'Try '+sources[k]+'.':plan.covered?'One crate saves 1 supply tonight.':
            plan.held?'Keeps one '+plan.held+' crate for later.':'Bob can store this for later.';
        add(k,goodsArt(k),capitalize(k),capitalize(k)+' · '+t.stock[k]+'/'+capacity+' stored'+waiting,count+' in your pack. '+effect);
      }
    }else if(id==='bar'){
      const choice=Object.keys(W.decisions).find(key=>t.decisions[key]==='open');
      const pending=t.passbook==='held'?'The passenger list':choice&&W.decisions[choice][0];
      if(pending)add('letter',fieldArt('journal'),'Decision',pending,'Your answer at the bar is final for the whole motel.');
      const talks=W.rumorLimit(s)-(t.heardAt===W.period(s)?t.rumors:0);
      add('visitors',pack.art('coffee'),'Visitors',talks?talks+' '+(talks===1?'conversation':'conversations')+' left':'Next visitors · '+refill(),
        'Ask around for free. New leads go on everyone’s Board.');
      const posts=W.missions.filter(m=>W.visible(s,m));
      add('leads',fieldArt('map'),'Leads','Scouting · '+posts.length+' posted',posts.length?posts.slice(0,2).map(m=>m.name).join(' · '):'No county assignments posted yet.');
      if(t.offer)add('escort',fieldArt('users'),'Escort',t.offer.name+' · '+t.offer.fee+' scrap','+1 on '+t.offer.stat+' checks for one risky trip. Shares the gear limit.');
    }else if(id==='housing'){
      const free=W.availableResidents(s);
      kicker='Guest wing · '+t.guests.length+'/'+(level+1)+' residents';
      if(!t.guests.length){
        add('room',fieldArt('home'),'Rooms','No guests yet','A successful scouting trip can bring a new resident home.');
        add('lead',pack.art('coffee'),'Leads','The Ice Machine','Ask around at the diner counter for a lead.');
      }
      for(const guest of t.guests){
        const status=p.support?.id===guest.id?'With you':free.includes(guest)?'Available':'Away';
        const letters=guest.name.split(' ').map(word=>word[0]).join('');
        const fob='<b class="walk-key-tag" aria-hidden="true">'+esc(letters)+'</b>';
        add(guest.id,fob,guest.name.split(' ')[0],guest.name+' · '+status,capitalize(guest.background)+' · +1 on '+guest.strength+' checks. Shares the gear limit.');
      }
    }else if(id==='armory'){
      const max=W.maxUses(s,p);
      kicker='Your purse · '+p.salvage+' scrap';
      const owns=p.items.includes(W.kit);
      const uses=owns?p.kitUses+'/'+max+' uses':max+' uses · 5 scrap';
      const refillKit=owns&&p.kitUses<max;
      add('kit',kitArt,'Field kit',uses,refillKit?(level>=2?'Refill the kit for 1 scrap.':'Refills unlock at armory level 2.'):'Adds 1 to your checks on risky trips. Uses one charge per trip.');
      add('rack',fieldArt('crate'),'Shared rack',t.rack.length+'/'+(level+1)+' on the rack',t.rack.length?t.rack.map(x=>x.name).join(' · '):'Leave gear here for another survivor to take.');
      add('parts',goodsArt('parts'),'Parts',p.goods.parts+' in your pack',W.broken(s,'depot')?'Repair Bob’s depot to unlock parts storage.':t.stock.parts+'/'+W.capacity(s,'parts')+' in shared storage.');
    }else if(id==='trade'){
      kicker=p.salvage+' scrap'+(t.shop&&level>=2?' · Next cart in '+(60-s.minute%60)+' min':'');
      if(level<2){
        const work=window.VacancyMotel.projectNote(s,'trade',time);
        add('yard',fieldArt('tool'),'Cart yard','Trading post · Level 2',W.broken(s,'depot')?'Repairs at Bob’s depot come first.':(work||W.projectCost(s,'trade')+' payments')+' · Opens the hourly cart.');
      }else if(!t.shop)add('cart',fieldArt('crate'),'Cart','On the road','The trader is on her way.');
      else for(const key of t.shop.stock){
        const {item,sold,packed,effect,rare}=window.VacancyHub.cartOffer(s,p,key);
        const price=sold?'Sold':item.price+' scrap';
        const count=packed?' · '+packed+' in pack':rare?' · One only':'';
        add(key,pack.art(key),price,item.name+count,effect);
      }
      const left=W.tradeLimit(s)-(t.tradeAt===W.period(s)?t.tradeCount:0);
      add('exchange',pack.art('scrap'),'Trade',W.rate(s)+' scrap for 1 shared supply',left?left+' left for the motel until '+refill()+'.':'Reopens at '+refill()+'.');
    }
    // Retain this inspection across a live snapshot, but never hold a stale
    // quote or keep a selection after a cart rotation removes the item.
    const orders=window.VacancyWalkOrder;
    const slip=drawer.order||drawer.receipt;
    if(slip)return orders.panel(s,p,drawer,{esc,trigger,fieldArt},tray.find(v=>v.key===slip.key)?.art);
    const last=document.querySelector('.walk-service[data-service="'+id+'"] input:checked')?.value??drawer.pick;
    const selected=tray.find(v=>v.key===last)||tray.find(v=>v.key===preferred)||tray[0];
    const objects=tray.map(v=>{
      const key='prop-'+id+'-'+esc(v.key);
      const order=orders.offer(s,p,id,v.key);
      const review=order&&!order.blocked?' data-slip':'';
      const note=order?.blocked&&order.verb!=='give'?
        (order.verb==='buy'?v.note+' ':'')+order.blocked:v.note;
      return '<input type="radio" name="walk-'+id+'-prop" id="'+key+'" value="'+esc(v.key)+'" aria-label="'+esc(v.title+' · '+v.label)+'" aria-describedby="'+key+'-note"'+review+(v===selected?' checked':'')+'>'+
        '<label for="'+key+'">'+v.art+'<span>'+esc(v.label)+'</span></label>'+
        '<div class="walk-slip"><strong>'+esc(v.title)+'</strong><span id="'+key+'-note">'+esc(note)+'</span></div>';
    }).join('');
    return {kicker,title:b.name,body:'<div class="walk-service" data-service="'+id+'" role="radiogroup" aria-label="Inspect the counter">'+objects+'</div>',
      foot:trigger('hub-place',visit,{id,icon,cls:'btn walk-full'})+
        trigger('walk-review',id==='trade'?'Review item':'Review',{icon:'chevron',cls:'btn walk-review'})};
  }
  document.getElementById('app')?.addEventListener('change',e=>{
    if(e.target.matches('.walk-service input:checked'))window.VacancyAudio?.play('select');
  });
  // Hand the exact object to Town's existing counter. A receipt, never a
  // spending button, receives focus. Re-read the current cart on every visit.
  function locate(root,id,key){
    if(!key||root.querySelector('.town-sign')?.dataset.service!==id)return;
    const buttons=[...root.querySelectorAll('.town [data-action=hub-command]')];
    const command=(verb,target)=>buttons.find(b=>b.dataset.id===verb&&b.dataset.target===target);
    let card;
    if(id==='trade'){
      const item=buttons.find(b=>b.dataset.id==='buy'&&b.dataset.target.split('/')[0]===key);
      card=key==='yard'?root.querySelector('.cart-project'):key==='exchange'?
        buttons.find(b=>b.dataset.id==='trade')?.closest('.cart-exchange'):item?.closest('.cart-good');
      if(card?.matches('.cart-good'))card.querySelector('details').open=true;
    }else if(['depot','water','food'].includes(id))card=command('give',key)?.closest('.delivery');
    else if(id==='housing')card=command('invite',key)?.closest('.stock-row');
    if(!card)return;
    card.classList.add('walk-found');
    card.tabIndex=-1;
    card.focus({preventScroll:true});
    card.scrollIntoView?.({block:'center',behavior:'instant'});
  }
  window.VacancyWalkService={panel,locate};
})();
