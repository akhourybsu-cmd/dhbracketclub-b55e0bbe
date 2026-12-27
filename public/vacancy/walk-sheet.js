// A station is a local lens on a room. It carries no inventory, timers or
// command payloads. Each time the club syncs we read the latest state again.
(() => {
  'use strict';
  const E=window.ColonyEngine,W=window.VacancyWorld,rooms=window.VacancyWalkRooms;
  const kindFor=action=>action==='nav'?'walk-nav':action==='hub-place'?'walk-service':action;
  function shell(s,p,d,{esc,icon,trigger,selection,notice,nested,sound,updating}){
    const {slot,room}=p.station;
    const label=rooms.titles[room]||'Motel grounds';
    const stations=room?'<nav class="walk-switch" aria-label="'+esc(label)+' stations">'+
      rooms.actions(room,s).map((item,i)=>
        '<button type="button" data-action="walk-switch" data-id="'+i+'"'+selection(slot===i&&p.kind===kindFor(item.action)&&(p.id||'')===(item.id||'')&&!p.order&&!p.receipt)+'>'+
        icon(item.icon)+'<span>'+esc(item.label)+'</span></button>').join('')+'</nav>':'';
    const back=nested?trigger('panel-back','Back',{icon:'chevron',cls:'walk-previous'}):'';
    return '<div class="scrim walk-window'+(updating?' updating':'')+'">'+
      '<section class="drawer walk-sheet" data-panel="'+esc(p.kind)+'" data-item="'+esc(p.id)+'" role="dialog" aria-modal="true" aria-labelledby="drawer-title">'+
      '<div class="walk-lens"><div data-counter-view="'+(slot<0?1:slot)+'" data-street-scene="Motel grounds" aria-hidden="true"></div>'+
      '<div class="walk-horizon">'+back+trigger('close','Walk',{icon:'chevron',label:'Close and keep walking',cls:'drawer-close'})+
      '<span>'+esc(label)+'</span>'+sound+'</div>'+stations+'</div>'+
      '<header class="drawer-head"><div><p class="eyebrow">'+esc(d.kicker)+'</p>'+
      '<h2 id="drawer-title" tabindex="-1">'+esc(d.title)+'</h2></div></header>'+
      '<div class="drawer-body">'+d.body+'</div>'+
      '<footer class="drawer-foot">'+(notice?'<p class="notice" role="alert">'+esc(notice)+'</p>':'')+(d.foot||'')+
      '</footer></section></div>';
  }
  function panel(s,me,p,t){
    const {esc,trigger,icon,attr,fieldArt,goodsArt}=t;
    const {kind,id,station}=p;
    const details=label=>trigger('walk-details',label,{icon:'chevron'});
    const go=(target,label,art)=>trigger('nav',label,{id:target,icon:art});
    const stub=(action,key,art,name,info,extra='')=>
      '<button class="walk-stub" type="button" data-action="'+action+'"'+attr(key)+'>'+art+
      '<span><strong>'+esc(name)+'</strong><small>'+esc(info)+'</small></span>'+extra+icon('chevron')+'</button>';
    const rack=items=>'<div class="walk-rack">'+items.join('')+'</div>';
    const card=(art,name,info)=>'<div class="walk-pass">'+art+'<span><strong>'+esc(name)+'</strong><small>'+esc(info)+'</small></span></div>';
    const c=s.colony;
    if(kind==='desk'){
      return t.front().counter?.()||{kicker:'Office',title:'Front desk',body:card(fieldArt('journal'),'The keys are behind the desk.',
        me?'Check the Crew register to see who can work.':'Sign the register to take a desk job.'),
        foot:me?go('survivors','Crew register','users'):trigger('create','Create survivor',{icon:'plus'})};
    }
    if(kind==='walk-service'&&!station.contact)return window.VacancyWalkService.panel(s,me,id,t,p);
    const kit={...t,stub,card,rack,details,go};
    if(kind==='place'||kind==='walk-nav')return window.VacancyWalkPages.panel(s,me,p,kit);
    if(kind==='character'||station.contact)return window.VacancyWalkContact.panel(s,me,p,kit);
    if(kind==='ledger'){
      const bill=E.night(s);
      if(id==='stores'){
        const crates=W.goods.map(k=>'<div>'+goodsArt(k)+'<b>'+esc(k)+'</b><span>'+c.town.stock[k]+' / '+W.capacity(s,k)+'</span></div>');
        return {kicker:'Bob’s depot · Shared stock',title:'Crate count',
          body:'<div class="walk-crates">'+crates.join('')+'</div>',foot:details('Open stores')};
      }
      const cost=bill.short?'Short by '+bill.short:bill.base?'Covered tonight':'No upkeep';
      const warning=bill.damage?'Shelter is at risk tonight.':bill.short?'Bring supplies before midnight.':bill.left+' supplies left after upkeep.';
      return {kicker:'Motel rounds · Shelter '+c.shelter+' / 5',title:cost,
        body:card(fieldArt('home'),c.supplies+' shared supplies',warning),foot:details('Check the bill')};
    }
    return null;
  }
  window.VacancyWalkSheet={panel,shell,kindFor};
})();
