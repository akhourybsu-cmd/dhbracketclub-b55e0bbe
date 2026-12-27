(() => {
  'use strict';
  const L=window.VacancyLoot,R=window.VacancyRaids,W=window.VacancyWorld;
  const art=id=>'<svg class="find-art" viewBox="0 0 64 64" aria-hidden="true"><use href="assets/finds.svg#'+id+'"/></svg>';
  const count=p=>Object.values(p.pack).reduce((sum,n)=>sum+n,0);
  const amount=n=>(Math.floor(n)||'')+(['','¼','½','¾'][Math.round(n%1*4)]||'')||'0';
  const badge=(id,label)=>'<span>'+art(id)+label+'</span>';
  // The cart and field guide show the full effect. The pack can also show
  // exactly how much its owner would recover before spending a provision.
  function description(id){
    if(!Object.hasOwn(L.items,id))return '';
    const item=L.items[id];
    if(item.energy)return 'Restores up to '+item.energy+' energy.';
    if(item.kind==='gear')return 'Pledge for +'+item.bonus+' on a watch or raid. Reusable.';
    switch(id){
      case 'bandage':return 'Restores up to 2 health.';
      case 'map':return 'Adds 1 to the carrier’s checks on the next risky trip.';
      case 'padding':return 'Prevents 1 wound on the next risky trip. Used up even if nobody gets hurt.';
      case 'winch':return 'Install at Bob’s depot to shorten new shifts for everyone. Stops if the depot breaks.';
      case 'bell':return 'Install at the office. Each new watch with volunteers gets +1 for the whole crew.';
      default:return item.desc;
    }
  }
  function status(p){
    return '<div class="field-status">'+badge('heart','Health '+p.health+'/'+L.healthCap)+badge('scrap',p.salvage+' scrap')+'</div>'+
      (L.weak(p)&&p.condition!=='Lost'?'<p class="wound">Wounded · −1 on risky mission checks until health reaches 2. A first aid roll helps. Recover 1 health at noon and 1 at midnight.</p>':'');
  }
  function prepared(p){
    if(p.condition==='Lost'||(!p.prepared.map&&!p.prepared.padding))return '';
    return '<div class="packed-buffs"><small>Prepared for the next risky mission</small>'+
      (p.prepared.map?badge('map','Route notes · +1 to skill checks'):'')+
      (p.prepared.padding?badge('padding','Quilted lining · blocks 1 wound'):'')+'</div>';
  }
  function training(p,ready,{trigger,icon,state,esc}){
    const icons={Energy:'lightning',Charisma:'users',Intelligence:'book',Strength:'tool',Dexterity:'compass',Composure:'shield'};
    // Use visible dispatches only. Routine work grants practice but has no
    // skill roll. On a crossing, the lookout only affects the journey home.
    const engine=window.ColonyEngine;
    const field=state?engine.MISSIONS.filter(m=>m.difficulty&&engine.status(state,m.id).phase!=='locked'):[];
    function notes(stat){
      if(stat==='Energy')return 'Each point adds ¼ to both current and maximum energy. Energy refills at noon and midnight.';
      const jobs=[];
      if(stat==='Composure'||stat==='Dexterity'){
        if(field.some(m=>m.tier===3))jobs.push('On a crossing, two different survivors cover Dexterity and Composure for the trip home.');
      }
      for(const m of field){
        const role=m.roles.find(r=>r.stat===stat&&!(m.tier===3&&r.id==='lookout'));
        if(!role)continue;
        jobs.push(esc(m.name)+' · '+esc(role.name));
        if(jobs.length===2)break;
      }
      return jobs.join('<br>')||'Counts toward the crew’s roll when a risky assignment calls for '+stat+'.';
    }
    const rows=['Energy',...engine.STATS].map(stat=>{
      const energy=stat==='Energy',value=energy?p.maxEnergy:p.stats[stat],maxed=!energy&&value>=L.skillCap;
      const pips=Array.from({length:4},(_,n)=>'<i style="--fill:'+Math.min(100,Math.max(0,100*(value-n)))+'%"></i>').join('');
      const key=Number.isSafeInteger(p.keyNo)?p.keyNo:0;
      return '<div class="crew-stat"><details name="training-notes" data-project="training-'+key+'-'+stat+'">'+
        '<summary>'+icon(icons[stat])+'<span>'+(energy?'Max energy':stat)+'</span>'+
        '<span class="crew-pips" aria-hidden="true">'+(energy?art('energy'):pips)+'</span><strong>'+amount(value)+'</strong>'+icon('chevron')+'</summary>'+
        '<div class="crew-examples">'+(ready&&!maxed?'<b>Next · '+amount(value)+' → '+amount(value+.25)+'</b>':'')+notes(stat)+'</div></details>'+
        (ready&&!maxed?trigger('upgrade','+¼',{id:stat,cls:'btn crew-upgrade',label:'Increase '+stat+' to '+amount(value+.25)}):maxed?'<small>Max</small>':'')+'</div>';
    }).join('');
    return '<section class="crew-section-skills"><h3 tabindex="-1">Training<span class="crew-count">'+p.points+' point'+(p.points===1?'':'s')+'</span></h3>'+
      (ready?'<div class="training-award">'+art('skill')+'<span><b>Choose an upgrade</b><small>Each +¼ spends 1 point. The change is permanent.</small></span></div>':'')+
      '<div class="stat-grid crew-skills">'+rows+'</div>'+
      '<details class="guide-chapter"><summary>How training works'+icon('chevron')+'</summary><p>Every 6 XP earns a level, a full energy refill and 1 point. Raising max energy also restores ¼ energy right away.</p>'+
      '<p>Skills go up to '+L.skillCap+'. The crew adds its skills together before the roll. A total of 3¼ has a 25% chance of counting as 4. At 3½ the chance is 50%, and at 3¾ it’s 75%.</p></details></section>';
  }
  function lockNote(s,p,why){
    if(p.condition==='Lost')return 'This pack is closed.';
    if(p.condition==='Stranded')return 'Wait for rescue to use this pack.';
    switch(why){
      case 'Energy full':return 'Energy is full. Save this for later.';
      case 'Health full':return 'Health is full. Save the roll for later.';
      case 'Already packed':return 'Already prepared. Save the spare for another trip.';
      case 'Already installed':return 'The motel already has one. Keep the spare.';
      case 'Reopen the depot first.':return W.broken(s,'depot')?'Repair Bob’s depot in Town first.':'Restore the materials delivery first.';
      case 'Finish or leave your assignment first.':{
        if(R.busy(s,p.id))return 'Use the pack once your pledge ends.';
        const assigned=Object.values(s.runs).find(r=>r.crew.some(row=>row.playerId===p.id)||r.assistants.includes(p.id));
        return assigned?.phase==='recruiting'?'Withdraw before departure to use the pack.':'Wait for this shift to finish.';
      }
      default:return why;
    }
  }
  function provision(p,item){
    const energy=!!item.energy,limit=energy?item.energy:2;
    const room=energy?p.maxEnergy-p.energy:L.healthCap-p.health;
    return 'Restores '+amount(Math.min(room,limit))+(energy?' energy':' health')+' now.'+
      (room<limit?' The rest is lost.':'');
  }
  function emptyPack(s,p,selected){
    if(!selected||p.condition==='Lost')return 'No finds in this pack.';
    if(s.colony.displaced)return 'No finds yet. Your pack travels with you to the next motel.';
    return 'Look for finds on trips outside the motel. '+
      (W.level(s,'trade')<2?'Upgrade the trading post to level 2 to buy provisions.':
        W.open(s,'trade')?'The trading post sells provisions for scrap.':'Restore the materials delivery to reopen the trading post.');
  }
  function bag(s,p,selected,ui,{trigger,esc}){
    const ids=Object.keys(L.items).filter(id=>p.pack[id]);
    // Pin the initial choice. A spent stack or a remote update must never
    // put a different item under the same Use button on the next tap.
    if(!ui.find&&ids.length)ui.find=ids[0];
    const pick=ids.includes(ui.find)?ui.find:null;
    let detail=ids.length?'<p class="find-label" role="status">Choose another item to inspect.</p>':
      '<p class="no-finds">'+emptyPack(s,p,selected)+'</p>';
    if(pick){
      const item=L.items[pick],why=L.useReason(s,p,pick);
      const verb=item.kind==='buff'?'Prepare 1':item.kind==='fixture'?'Install':'Use 1';
      let act,desc=description(pick),note='',preview='';
      if(item.kind==='gear'){
        const event=R.busy(s,p.id)||R.events(s)[0];
        const label=event?.mode==='defense'?'View watch':event?'View raid':'County raids';
        note=R.member(event,p.id)?.gear===pick?'Pledged for this '+(event.mode==='defense'?'watch.':'raid.'):'One piece of gear per pledge.';
        act=trigger('raids',label,{id:event?.id,cls:'btn secondary'});
      }else{
        if(selected&&why)note=lockNote(s,p,why);
        else if(selected&&item.kind==='buff')note='Prepare before signing up. Notes and lining work together.';
        else if(selected&&(item.energy||item.kind==='heal')){
          desc=provision(p,item);
          const before=item.energy?p.energy:p.health,cap=item.energy?p.maxEnergy:L.healthCap;
          const after=Math.min(cap,before+(item.energy||2));
          preview='<span class="provision-preview">'+(item.energy?'Energy':'Health')+' '+amount(before)+' → '+amount(after)+' / '+amount(cap)+'</span>';
        }
        act=trigger('item',verb,{id:pick,disabled:!!why,label:verb+' '+item.name});
      }
      detail='<div class="find-label" aria-live="polite">'+art(pick)+'<span><strong>'+esc(item.name)+'</strong><small>'+esc(desc)+'</small>'+
        preview+(note?'<small class="find-block">'+esc(note)+'</small>':'')+'</span>'+(selected?act:'')+'</div>';
    }
    const cells=ids.map(id=>'<button type="button" data-action="inspect-find" data-id="'+id+'" aria-label="'+esc(L.items[id].name)+' × '+p.pack[id]+'" aria-pressed="'+(pick===id)+'">'+
      art(id)+(p.pack[id]>1?'<b>×'+p.pack[id]+'</b>':'')+'</button>').join('');
    return '<section class="finds">'+detail+(cells?'<div class="find-grid">'+cells+'</div>':'')+'</section>';
  }
  function fixtures(s){
    const f=s.colony.town.fixtures;
    if(!f.winch&&!f.bell)return '';
    return '<div class="packed-buffs"><small>Installed at the motel</small>'+
      (f.winch?badge('winch',s.colony.displaced||W.broken(s,'depot')?'Yard winch offline':'Yard winch · faster new shifts'):'')+
      (f.bell?badge('bell',s.colony.displaced?'Night bell offline':'Night bell · +1 on new watches with volunteers'):'')+'</div>';
  }
  function tabs(p,opened){
    const finds=count(p);
    return '<div role="group" class="pack-tabs" aria-label="Survivor details">'+
      '<button type="button" data-action="crew-tab" data-id="train" aria-pressed="'+!opened+'">'+art('skill')+'Skills'+(p.points?' · '+p.points:'')+'</button>'+
      '<button type="button" data-action="crew-tab" data-id="pack" aria-pressed="'+opened+'">'+art('meal')+'Pack'+(finds?' · '+finds+(finds===1?' find':' finds'):'')+'</button></div>';
  }
  window.VacancyPack={art,amount,description,status,prepared,training,bag,fixtures,tabs};
})();
