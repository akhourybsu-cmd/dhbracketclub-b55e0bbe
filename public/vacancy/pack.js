(() => {
  'use strict';
  const L=window.VacancyLoot;
  const art=id=>'<svg class="find-art" viewBox="0 0 64 64" aria-hidden="true"><use href="assets/finds.svg#'+id+'"/></svg>';
  const count=p=>Object.values(p.pack).reduce((sum,n)=>sum+n,0);
  const amount=n=>(Math.floor(n)||'')+(['','¼','½','¾'][Math.round(n%1*4)]||'')||'0';
  const badge=(id,label)=>'<span>'+art(id)+label+'</span>';
  function status(p){
    return '<div class="field-status">'+badge('heart','Health '+p.health+'/'+L.healthCap)+badge('scrap',p.salvage+' scrap')+'</div>'+
      (L.weak(p)?'<p class="wound">Wounded · −1 to mission checks. Use first aid or recover 1 health at each refill.</p>':'');
  }
  function prepared(p){
    const list=Object.keys(p.prepared).filter(id=>p.prepared[id]&&Object.hasOwn(L.items,id));
    return list.length?'<div class="packed-buffs"><small>Next risky mission</small>'+list.map(id=>badge(id,id==='map'?'+1 skill':'Wound cover')).join('')+'</div>':'';
  }
  function training(p,ready,{trigger,icon}){
    const icons={Energy:'lightning',Charisma:'users',Intelligence:'book',Strength:'tool',Dexterity:'compass',Composure:'shield'};
    const rows=['Energy',...window.ColonyEngine.STATS].map(stat=>{
      const energy=stat==='Energy',value=energy?p.maxEnergy:p.stats[stat],maxed=!energy&&value>=L.skillCap;
      const pips=Array.from({length:4},(_,n)=>'<i style="--fill:'+Math.min(100,Math.max(0,100*(value-n)))+'%"></i>').join('');
      return '<div>'+icon(icons[stat])+'<span>'+(energy?'Max energy':stat)+'</span>'+
        '<span class="crew-pips" aria-hidden="true">'+(energy?art('energy'):pips)+'</span><strong>'+amount(value)+'</strong>'+
        (ready&&!maxed?trigger('upgrade','+¼',{id:stat,cls:'btn crew-upgrade',label:'Increase '+stat+' to '+amount(value+.25)}):maxed?'<small>Max</small>':'')+'</div>';
    }).join('');
    return '<section class="crew-section-skills"><h3 tabindex="-1">Training<span class="crew-count">'+p.points+' point'+(p.points===1?'':'s')+'</span></h3>'+
      (ready?'<div class="training-award">'+art('skill')+'<span><b>Choose your upgrade</b><small>Spend 1 point for a permanent ¼ increase. Tap +¼ to apply it.</small></span></div>':'')+
      '<div class="stat-grid crew-skills">'+rows+'</div>'+
      '<details class="guide-chapter"><summary>How training works'+icon('chevron')+'</summary><p>Every 6 XP earns a level, a full energy refill and 1 point. Raising maximum energy also gives you ¼ energy now. Four quarters make one full unit.</p>'+
      '<p>Each quarter of a skill adds a 25% chance of rounding up on a check. Skills top out at '+L.skillCap+'.</p></details></section>';
  }
  function bag(s,p,selected,ui,{trigger,esc}){
    const ids=Object.keys(L.items).filter(id=>p.pack[id]);
    // Pin the initial choice. A spent stack or a remote update must never
    // put a different item under the same Use button on the next tap.
    if(!ui.find&&ids.length)ui.find=ids[0];
    const pick=ids.includes(ui.find)?ui.find:null;
    let detail=ids.length?'<p class="find-label" role="status">Choose another item from your pack.</p>':
      '<p class="no-finds">Search beyond the motel for provisions and equipment. Upgrade the trading post to spend your scrap.</p>';
    if(pick){
      const item=L.items[pick],why=L.useReason(s,p,pick);
      const verb=item.kind==='buff'?'Prepare':item.kind==='fixture'?'Install':'Use';
      let act;
      if(item.kind==='gear'){
        const event=window.VacancyRaids.busy(s,p.id)||window.VacancyRaids.events(s)[0];
        const label=event?.mode==='defense'?'View watch':event?'View raid':'County raids';
        act=trigger('raids',label,{id:event?.id,cls:'btn secondary'});
      }else act=trigger('item',verb,{id:pick,disabled:!!why,label:verb+' '+item.name});
      const missing=p.maxEnergy-p.energy;
      let desc=item.desc;
      if(item.energy&&missing>0&&missing<item.energy)desc='Restores '+amount(missing)+' energy now (up to '+item.energy+').';
      if(item.kind==='heal'&&p.health===L.healthCap-1)desc='Restores 1 health now, bringing you to full health.';
      detail='<div class="find-label" aria-live="polite">'+art(pick)+'<span><strong>'+esc(item.name)+'</strong><small>'+esc(desc)+'</small>'+
        (selected&&why&&item.kind!=='gear'?'<small class="find-block">'+esc(why)+'</small>':'')+'</span>'+(selected?act:'')+'</div>';
    }
    const cells=ids.map(id=>'<button type="button" data-action="inspect-find" data-id="'+id+'" aria-label="'+esc(L.items[id].name)+' × '+p.pack[id]+'" aria-pressed="'+(pick===id)+'">'+
      art(id)+(p.pack[id]>1?'<b>×'+p.pack[id]+'</b>':'')+'</button>').join('');
    return '<section class="finds">'+detail+(cells?'<div class="find-grid">'+cells+'</div>':'')+'</section>';
  }
  function fixtures(s){
    const f=s.colony.town.fixtures;
    if(!f.winch&&!f.bell)return '';
    return '<div class="packed-buffs"><small>Installed at the motel</small>'+
      (f.winch?badge('winch',window.VacancyWorld.broken(s,'depot')?'Winch offline':'Faster shifts'):'')+(f.bell?badge('bell','Defense +1'):'')+'</div>';
  }
  const tabs=(p,opened)=>'<div role="group" class="pack-tabs" aria-label="Survivor details">'+
    '<button type="button" data-action="crew-tab" data-id="train" aria-pressed="'+!opened+'">'+art('skill')+'Skills'+(p.points?' · '+p.points:'')+'</button>'+
    '<button type="button" data-action="crew-tab" data-id="pack" aria-pressed="'+opened+'">'+art('meal')+'Pack · '+count(p)+'</button></div>';
  window.VacancyPack={art,amount,status,prepared,training,bag,fixtures,tabs};
})();
