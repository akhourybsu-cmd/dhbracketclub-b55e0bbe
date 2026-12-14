(() => {
  'use strict';
  const P=window.VacancyPatch;
  function key(s,p){
    return ['vacancy:patch',window.ColonyStore.roomId,s.colony.established,p.id,p.patch?.solved||0].join(':');
  }
  let draft;
  function read(s,p){
    const id=key(s,p);
    if(draft?.id===id)return draft;
    const b=P.board(s,p);
    let saved='';
    try{saved=sessionStorage.getItem(id)||'';}catch{/* Keep working in memory. */}
    const turns=/^[0-3]+$/.test(saved)&&saved.length===b.tiles.length?Array.from(saved,Number):b.tiles.map(()=>0);
    draft={id,b,turns};
    return draft;
  }
  function tile(i,b,info){
    const dirs=['up','right','down','left'].filter((_,d)=>info.tiles[i]&(1<<d));
    const source=i===b.source,on=info.lit.has(i),fixed=b.tiles[i]===15;
    return {
      label:'Row '+(Math.floor(i/b.size)+1)+', column '+(1+i%b.size)+(source?', power':on?', lit':', dark')+', '+dirs.join(' and ')+(fixed?'. Fixed junction.':'. Rotate clockwise.'),
      cls:'patch-tile'+(source?' power':'')+(on?' lit':'')
    };
  }
  const counter=(b,info)=>info.complete?'All lines lit':info.lit.size+' / '+b.tiles.length+' lit';
  function detail(s,p,{trigger,icon,channel}){
    const title='Switchboard',kicker='Motel office';
    if(!p||s.colony.displaced||p.condition!=='Ready'){
      return {kicker,title,body:'<p>Choose a ready survivor at a working motel to take the desk.</p>',foot:trigger('nav','View crew',{id:'survivors'})};
    }
    const {b,turns}=read(s,p);
    const info=P.trace(b,turns);
    const buttons=b.tiles.map((mask,i)=>{
      const t=tile(i,b,info);
      const traces=['n','e','s','w'].map((dir,d)=>mask&(1<<d)?'<i class="'+dir+'"></i>':'').join('');
      return '<button type="button" data-action="patch-turn" '+(mask===15?'disabled ':'')+'data-id="'+i+'" aria-label="'+t.label+'" class="'+t.cls+'">'+
        '<span style="transform:rotate('+turns[i]*90+'deg)">'+traces+'</span><b>'+(i===b.source?icon('lightning'):'')+'</b></button>';
    }).join('');
    const prize=P.payable(s,p)?'+1 scrap this board':p.salvage>=99?'Scrap full · Practice':'Next scrap at refill';
    const supply=b.tiles[b.source]===15?'':' and the '+icon('lightning')+' supply';
    const guide='Turn wires'+supply+' to light every socket.'+(b.tiles.includes(15)?' Bolted tiles stay fixed.':'');
    return {title,kicker,body:'<div class="patch-heading"><b>Board '+(b.serial+1)+'</b><span role="status" class="patch-counter">'+counter(b,info)+'</span></div>'+
      '<p class="line-hint">'+guide+'</p>'+
      '<div class="patch-grid" role="group" aria-label="Switchboard wires" style="--s:'+b.size+'">'+buttons+'</div>'+
      '<div class="patch-tools">'+trigger('patch-reset','Reset',{cls:'btn secondary'})+
      trigger('patch-hint','Trace one',{icon:'bolt',label:'Trace one wire from the power supply',cls:'btn secondary',disabled:info.complete})+'</div>'+
      '<p class="line-hint">'+prize+' · No energy needed</p>',
      foot:trigger('patch-submit','Connect',{id:b.serial,disabled:!info.complete,icon:'radio'})+
        trigger('line','Night Line',{id:channel??0,cls:'btn secondary'})};
  }
  // Animate only the touched bridge and changed lights. The map, report drawer
  // and keyboard focus stay mounted. Only a completed board goes to the server.
  function edit(s,p,button){
    const panel=button.closest('.drawer');
    const {b,id,turns}=read(s,p);
    const action=button.dataset.action;
    let i=Number(button.dataset.id);
    if(action==='patch-reset')turns.fill(0);
    else if(action==='patch-hint'){
      const fix=P.hint(b,turns);
      if(!fix)return;
      i=fix.i;
      turns[i]+=fix.steps;
    }else if(b.tiles[i]!==15)turns[i]++;
    const info=P.trace(b,turns);
    panel.querySelectorAll('.patch-tile').forEach((el,j)=>{
      const t=tile(j,b,info);
      el.className=t.cls;
      el.setAttribute('aria-label',t.label);
      el.firstElementChild.style.transform='rotate('+turns[j]*90+'deg)';
      if(action==='patch-reset')el.firstElementChild.getAnimations?.().forEach(animation=>animation.cancel());
      if(action==='patch-hint'&&i===j)el.classList.add('traced');
    });
    panel.querySelector('.patch-counter').textContent=counter(b,info);
    panel.querySelector('[data-action=patch-submit]').disabled=!info.complete;
    panel.querySelector('[data-action=patch-hint]').disabled=info.complete;
    if(info.complete&&action==='patch-hint')panel.querySelector('[data-action=patch-submit]').focus({preventScroll:true});
    try{sessionStorage.setItem(id,encode());}catch{/* Session storage is optional. */}
    window.VacancyAudio?.play(info.complete?'checkin':'tick');
  }
  const encode=()=>draft.turns.map(v=>v%4).join('');
  function submission(s,p){
    const {b}=read(s,p);
    return b.serial+'/'+encode();
  }
  function clear(s,p){
    try{sessionStorage.removeItem(key(s,p));}catch{/* No saved draft. */}
    draft=null;
  }
  window.VacancyPatchUI={detail,edit,submission,clear};
})();
