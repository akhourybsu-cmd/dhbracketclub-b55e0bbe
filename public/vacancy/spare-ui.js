// The open register is a view over the latest signed-in colony snapshot.
// Only draft choices and the current page live here. No local simulation.
(() => {
  'use strict';
  const data=window.VacancySpareData;
  const titles={staff:'My people',north:'North Road',market:'Trading post',stays:'Guestbook'};
  const modules={staff:'Staff',north:'North',market:'Market',stays:'Stays'};
  const valid=id=>Object.hasOwn(titles,id);
  const enabled=(s,p)=>s?.spareKeys===1 && !!p && p.condition!=='Lost';
  const module=id=>window['Vacancy'+modules[id]];
  const image=(key,cls,esc)=>{
    const meta=data.art[key];
    if(!meta)return '';
    const [x,y]=meta.focus||[50,50];
    return '<img class="'+esc(cls)+'" src="'+esc(meta.url)+'" alt="'+esc(meta.alt)+'" decoding="async" style="object-position:'+x+'% '+y+'%">';
  };
  function panel(s,p,id,ui,h){
    if(!enabled(s,p)||!valid(id))return null;
    const {esc}=h;
    function button(op,target,label,cls){
      return '<button type="button" class="sk-btn '+esc(cls)+'" data-action="'+(op?'skAct':'skGo')+
        '" data-id="'+esc(target)+'"'+(op?' data-op="'+esc(op)+'"':'')+'>'+esc(label)+'</button>';
    }
    const tools={...h,
      go:(target,label,cls='')=>button('',target,label,cls),
      act:(op,target,label,cls='')=>button(op,target,label,cls),
      art:(k,cls='')=>image(k,cls,esc),
      motif:k=>'<svg class="sk-motif" aria-hidden="true" viewBox="0 0 48 48"><use href="#sk-'+esc(k)+'"/></svg>',
    };
    const content=window['Vacancy'+modules[id]+'UI'](s,p,ui,tools);
    const caption=ui.cue?'<div role="status" class="sk-caption">'+esc(data.sound.cues[ui.cue].caption)+'</div>':'';
    return {kicker:'Spare Keys',title:titles[id],body:'<div class="sk-view sk-view-'+id+'">'+caption+content+'</div>'};
  }
  function link(s,p,id,{esc,icon,time}){
    if(!enabled(s,p)||!valid(id))return '';
    let photo,label;
    if(id==='staff'){
      const {jobs,people,rooms}=window.VacancyStaff.state(p);
      const next=Math.min(...jobs.map(j=>j.ends));
      photo='register';
      label=jobs.length?'Next slip · '+time(next):people.length?people.length+' on staff · '+rooms+' keys':
        rooms?'Interview applicants':p.level>=2?'Pick up your first key':'First key · Level 2';
    }else if(id==='north'){
      photo=s.north?.ending?'last-bus':p.north?.ticket?'marigold':'mile-nine';
      label=window.VacancyNorth.label(s,p);
    }else if(id==='stays'){
      photo='diner';
      label=window.VacancyStays.current(s)?s.stays.credits.length+' / 2 errands':'Read past stays';
    }else{
      photo='ferry';
      const inbox=s.market.offers.filter(o=>o.to===p.id).length;
      label=inbox?inbox+' incoming':window.VacancyWorld.level(s,'trade')>=2?'Tools & offers':'Unlock at level 2';
    }
    return '<button class="sk-link sk-link-'+id+'" data-action="spare" data-id="'+id+'" type="button">'+
      image(photo,'sk-link-art',esc)+'<span><strong>'+titles[id]+'</strong><small>'+esc(label)+'</small></span>'+icon('chevron')+'</button>';
  }
  function welcome(s,p,room){
    if(!enabled(s,p)||p.condition!=='Ready'||!p.lastActive&&p.level<2||p.staff?.rooms||s.colony.displaced)return null;
    try{if(localStorage.getItem('vacancy:register:'+room))return null;}catch{return null;}
    return data.copy[p.level>=2?'oldSave':'intro'];
  }
  function open(id,room){
    if(id==='staff'){
      try{localStorage.setItem('vacancy:register:'+room,'1');}catch{ /* Optional device hint only. */ }
    }
    return {page:'home'};
  }
  // Only explicit navigation can play a story cue. Refreshing a drawer or
  // receiving someone else's update must never ring a second bell.
  function turn(id,page,room,s,p) {
    let cue=null;
    if(id==='north' && page==='signal')cue='skAir';
    const bus=id==='north' && page==='bus' && s.north?.ending;
    const slip=id==='staff' && page==='slips' && p.staff?.reports?.[0];
    if(bus||slip){
      const key=['vacancy:spare',room,s.colony.established,bus?'bus':'slip'].join(':');
      const stamp=bus?s.north.deadline:slip.minute+' '+slip.title;
      try{
        if(localStorage.getItem(key)!==String(stamp)){
          cue=bus?'skBell':'skReceipt';
          localStorage.setItem(key,String(stamp));
        }
      }catch{ /* Storage is optional for sound preferences. */ }
    }
    window.VacancyAudio?.play(cue||'page');
    return {page,cue};
  }
  function after(id,op,target) {
    const page=module(id).after?.(op,target)||'home';
    const keepsake=(id==='north'&&op==='match')||(id==='stays'&&op==='sign');
    const cue=keepsake?'skHome':id==='staff'&&op==='hire'?'skKey':null;
    window.VacancyAudio?.play(cue||(op==='dispatch'?'depart':'page'));
    return {page,cue};
  }
  function guide(s,p,{trigger,icon}){
    if(!enabled(s,p))return '';
    const cards=[
      ['staff','Staff keys','Only you assign your staff. The first key is free at level 2 with Housing I. A duty costs one food or water per worker. Each needs a new club date and 12 hours between starts. Idle keys are free.'],
      ['north','North Road','Open the route book at the desk. You can follow the bus without hiring anyone. Your reply affects Della’s trust. A separate club vote decides where the families go. Read missed letters here.'],
      ['stays','Guests','Answer two errands together. A qualifying crew return counts once a day. You can also put staff on the guest’s errands. Any leader at home can sign.'],
      ['market','Trading post','Upgrade the trading post to level 2. Reserve a tool for another member for up to 24 hours. Only an accepted offer changes hands.']
    ];
    return '<details class="guide-chapter sk-handbook"><summary>'+icon('book')+'Spare Keys'+icon('chevron')+'</summary>'+
      cards.map(([id,name,body])=>'<p><strong>'+name+'</strong> · '+body+'</p>'+trigger('spare',titles[id],{id,cls:'btn secondary'})).join('')+
      '<p>The marked road is safe. A red posting gives you five minutes to withdraw. Once it leaves, the lead can be injured, or lost if sent alone.</p></details>';
  }
  window.VacancySpareUI={panel,link,valid,enabled,welcome,open,turn,after,guide};
})();
