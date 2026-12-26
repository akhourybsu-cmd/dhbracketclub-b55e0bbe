/* Keep namesakes distinct and show only the public notes in the register.
   The server keeps checked-out packs, letters and staff under the owner's key. */
(() => {
  'use strict';
  const E = window.ColonyEngine;
  window.VacancyKeyBook = (state, currentId, {esc, trigger, clock, mission, back}) => {
    const offer = E.roomOffer(state, currentId);
    const owner = state.survivors.find(p => p.id === currentId);
    const pages = state.register?.pages || [];
    const key = p => esc(E.keyName(p));
    const date = minute => Number.isFinite(minute) ? esc(clock(minute)) : 'Earlier entry';
    const link = () => trigger('register', 'Motel register', {icon:'book', cls:'btn secondary key-link'});
    const closed = 'All 24 rooms are in use. A free survivor can leave their key here. Check back when a room opens.';
    const reserve = 'After seven days without an action, Bob can hold an idle survivor’s key for them if someone needs a room. Their belongings stay safe.';
    const shift = id => mission(id)?.name || 'The crossing';
    function entry(row) {
      if (row.note) return '<li><small>'+date(row.minute)+'</small><p>'+esc(row.note)+'</p></li>';
      const home = row.outcome==='Rescued';
      const detail = home
        ? key(row.rescuer)+' brought '+esc(row.name)+' home from the crossing.'
        : (row.lastJob?'Last shift · '+esc(shift(row.lastJob)):'Lost at the crossing.')+
          (row.successor?'<span class="key-succession">Successor · '+key(row.successor)+'<br>'+date(row.passedAt)+'</span>':'');
      return '<li'+(home?' class="key-home"':'')+'><small><b class="key-stamp'+(home?' rescued':'')+'">'+(home?'Rescued':'In memory')+'</b>'+date(row.minute)+'</small>'+
        '<strong>'+key(row)+'</strong><p>'+detail+'</p></li>';
    }
    function memorial(p) {
      const page = pages.find(row=>row.keyNo===p.keyNo && row.outcome==='Lost');
      const mine = currentId===p.id;
      const can = mine && !offer.full && E.canReplace(state,p.id);
      const world = window.VacancyWorld;
      const residents = can && state.colony.town.guests.length>0;
      const guest = residents && world.open(state,'housing') && world.availableResidents(state).length>0;
      const housing = !residents?'':guest?'Choosing a resident takes them out of the guest wing.':
        state.colony.displaced?'Residents can take over once the crew has a new home.':
        !world.open(state,'housing')?'Housing needs water before a resident can take over.':
        'All residents are away. You can still introduce someone new.';
      const name = esc(p.name);
      const lastJob = page?.lastJob || p.lastJob;
      const note = offer.full?closed:can?'A new room key is waiting.':'New room key · '+date(p.successorAt);
      return {kicker:'In memory · '+(p.keyNo?'Key '+p.keyNo:'Motel register'),title:p.name,
        body:'<section class="key-memorial"><div class="key-crossing"><img src="assets/sites/pump.webp" alt="">'+
          '<span>'+esc(back(p.background)?.name||p.background)+' · Level '+esc(p.level)+'</span></div>'+
          '<h3>'+date(page?.minute)+'</h3><p>When the rescue watch ended, Bob wrote '+name+'’s name in the register. He left the light on over the crossing.</p>'+
          (lastJob?'<small>Last shift · '+esc(shift(lastJob))+'</small>':'')+'</section>'+
          (mine?'<div class="key-dawn"><strong>'+note+'</strong><p>Start at level 1 with new skills and a fresh pack. Keep your staff, desk records and letters.</p>'+
            (housing?'<p>'+housing+'</p>':'')+'</div>':'')+link(),
        foot:can ? trigger('successor','Introduce a successor',{id:p.id,icon:'plus'})+
          (guest?trigger('hub-place','Choose a resident',{id:'housing',cls:'btn secondary'}):'') : ''};
    }
    function panel(mode) {
      const saved = offer.saved;
      if(mode==='confirm'&&owner&&owner.condition==='Ready'){
        return {kicker:key(owner), title:'Leave your room open?',
          body:'<p>Someone else can move in. Bob will keep your survivor, staff and pack together. You can return when a room opens.</p><p>Leaving today still counts toward tonight’s bill.</p>'+
            (offer.blocker?'<p class="notice">'+esc(offer.blocker)+'</p>':''),
          foot:trigger('register','Keep my room',{cls:'btn secondary'})+
            (offer.blocker?'':trigger('leave-key','Leave my key',{id:owner.keyNo}))};
      }
      const waiting = !owner || owner.condition==='Lost';
      const start = Math.max(0,Number(mode)||0);
      const list = pages.slice(start,start+12);
      const policy = state.register ? reserve : 'Ask a free survivor to check the register.';
      const main = saved?key(saved)+' · Your pack and staff are safe.':owner?key(owner):'Bob’s room keys';
      let body = '<section class="key-desk"><img alt="" src="assets/motel-key.svg"><div><h3>'+main+'</h3>'+
        '<p>'+offer.count+' of '+offer.capacity+' rooms occupied</p></div></section>'+
        (waiting&&offer.full?'<p class="notice" role="status">'+closed+'</p>':'')+
        (offer.rotate?'<p>Bob can hold an idle key to make room for you.</p>':'')+
        (waiting||offer.count>=20?'<p>'+policy+'</p>':'');
      let foot='';
      if(owner?.condition==='Lost'){
        const ready = E.canReplace(state,owner.id);
        if(!ready&&!offer.full)body+='<p>New room key · '+date(owner.successorAt)+'</p>';
        foot=trigger('character',ready&&!offer.full?'Choose a successor':'Remember '+owner.name,{id:owner.id});
      }
      else if(!owner){
        if(!offer.full)foot=saved?trigger('pick-key','Pick up my key',{id:saved.keyNo}):trigger('create','Sign the register');
        else foot=trigger('nav','Read the Journal',{id:'journal',icon:'journal'});
      }else if(state.register&&owner.condition==='Ready'){
        body+='<details class="key-policy"><summary>Make room for someone else</summary><p>'+policy+'</p>'+
          (offer.blocker?'<p>'+esc(offer.blocker)+'</p>':trigger('register','Leave my key…',{id:'confirm',cls:'btn secondary'}))+'</details>';
      }
      if(list.length)body+='<ol class="key-pages">'+list.map(entry).join('')+'</ol>'+
        (start?trigger('register','Newer entries',{id:start-12,cls:'btn secondary'}):'')+
        (pages.length>start+12?trigger('register','Older entries',{id:start+12,cls:'btn secondary'}):'');
      else body+='<p>Bob keeps a record of rescues, losses and the people who take up a key.</p>';
      return {title:'Motel register',kicker:'Front desk',body,foot};
    }
    return {offer,link,memorial,panel};
  };
})();
