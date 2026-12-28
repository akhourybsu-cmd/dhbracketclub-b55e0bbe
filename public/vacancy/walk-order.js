// The slip lives only while inspecting a counter. The host still owns every
// payment. Never substitute a fresh cart item, guest or price on a live sync.
(() => {
  'use strict';
  const W=window.VacancyWorld;
  function offer(s,p,id,key){
    const t=s.colony.town;
    if(!p||s.colony.displaced||W.broken(s,id)||(id!=='depot'&&!W.open(s,id)))return null;
    const busy=p.condition!=='Ready'||window.VacancyRaids.busy(s,p.id)||
      Object.values(s.runs).some(r=>r.crew.some(v=>v.playerId===p.id)||r.assistants.includes(p.id));
    function slip(verb,target,title,price,label,detail,reason=''){
      const blocked=busy?'You need to be ready and off duty.':reason||
        (price>p.salvage?'You need '+(price-p.salvage)+' more scrap.':'');
      return {key,verb,target,title,price,label,detail,blocked,
        balance:price?p.salvage:null,owner:p.keyNo};
    }
    if(id==='depot'&&W.goods.includes(key)){
      const plan=window.VacancyMotel.previewDelivery(s,key);
      const benefit=plan?.restored?'Reopens service immediately.':plan?.covered?'Saves 1 supply tonight.':'For the motel’s shared stores.';
      return slip('give',key,'One '+key+' crate',0,'Donate 1',
        benefit+' You’ll keep '+Math.max(0,p.goods[key]-1)+'.',
        !p.goods[key]?'No '+key+' crates in your pack.':!plan?'No space in the depot.':'');
    }
    if(id==='trade'&&W.level(s,id)>=2&&t.shop?.stock.includes(key)){
      const {item,reason,qty,wallet,effect,refund}=window.VacancyHub.cartOffer(s,p,key);
      return {...slip('buy',key+'/'+t.shop.rotation,item.name,item.price,'Buy · '+item.price+' scrap',effect,reason),
        wallet,qty,refund};
    }
    if(id==='armory'&&key==='kit'){
      const owns=p.items.includes(W.kit),max=W.maxUses(s,p);
      if(owns&&(p.kitUses>=max||W.level(s,id)<2))return null;
      const price=owns?1:5;
      return slip('kit',owns?'repair':'make',W.kit,price,owns?'Refill kit':'Make kit',
        max+' uses · '+price+' scrap');
    }
    if(id==='housing'&&!window.ColonyEngine.canReplace(s,p.id)){
      const guest=W.availableResidents(s).find(v=>v.id===key);
      if(!guest||p.support)return null;
      return slip('invite',key,guest.name,0,'Invite','+1 '+guest.strength+' on one risky trip. Shares the gear limit. Waits for two refills.');
    }
    if(id==='bar'&&key==='visitors'){
      const left=W.rumorLimit(s)-(t.heardAt===W.period(s)?t.rumors:0);
      if(left>0)return slip('listen','','Ask the visitors',0,'Ask around',
        'Free · Uses 1 of '+left+' conversations for the motel. Everyone gets the lead.');
    }
    return null;
  }
  function valid(s,p,panel){
    const order=panel.order;
    return order&&!order.blocked&&JSON.stringify(order)===JSON.stringify(offer(s,p,panel.id,order.key));
  }
  function result(s,p,order,before){
    const {verb,title,key}=order;
    const line={
      give:()=>before.colony.town.short.includes(key)?'Service restored':'In shared stores',
      kit:()=>p.kitUses+' uses left',
      invite:()=>'Ready to travel with you',
      buy:()=>'In your pack',
      listen:()=>'New lead on the Board'
    }[verb]();
    const report=verb==='listen'&&s.reports.find(r=>r.outcome==='Overheard'&&!before.reports.some(v=>v.id===r.id));
    const bought=verb==='buy';
    return {verb,key,title:report?.title||title,detail:line,report:report?.id,
      note:bought?p.pack[key]+' in pack · '+p.salvage+' scrap left':
        order.price?p.salvage+' scrap left':verb==='give'?p.goods[key]+' left in your pack':''};
  }
  function panel(s,p,drawer,{esc,trigger,fieldArt},art){
    const {order,receipt,id}=drawer,item=receipt||order;
    const stale=!receipt&&!valid(s,p,drawer);
    const pay=!receipt&&!stale;
    const note=receipt?receipt.note:stale?'The counter changed. Check it again.':
      (order.wallet|| (order.price?'Your purse · '+order.balance+' → '+(order.balance-order.price)+' scrap':''));
    const bought=receipt?.verb==='buy';
    const extra=pay&&order.qty?
      '<span class="walk-in-pack">'+esc(order.qty)+'</span>'+
      (order.refund?'<span>Includes '+order.refund+' scrap back from your escort refund.</span>':''):'';
    const back=trigger('walk-shelf',receipt?'Back to counter':'Cancel',{cls:'btn secondary'});
    const act=pay?trigger('walk-confirm',order.label,{icon:'check'}):
      bought?trigger('my-character','Open pack',{id:'pack:'+receipt.key,icon:'bag'}):
      receipt?.report?trigger('report','Read lead',{id:receipt.report,icon:'journal'}):'';
    const question={give:'Leave a crate?',buy:'Buy this item?',kit:'Check the work order',invite:'Travel together?',listen:'Pick up a lead?'};
    return {title:receipt?receipt.detail:stale?'Offer changed':question[order.verb],
      kicker:W.place(id).name+' · '+(bought?'Purchased':receipt?'Filed':'At the counter'),
      body:'<div class="walk-voucher'+(receipt?' filed':'')+'" role="status">'+(art||fieldArt('journal'))+
        '<div><strong>'+esc(item.title)+'</strong>'+(pay?'<span>'+esc(order.detail)+'</span>':'')+
        (note?'<span>'+esc(note)+'</span>':'')+extra+'</div></div>',
      // Confirm opposite Review so a quick second tap can only cancel.
      foot:receipt?back+act:act+back};
  }
  window.VacancyWalkOrder={offer,valid,result,panel};
})();
