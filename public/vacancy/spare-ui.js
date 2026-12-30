// The open register is a view over the latest signed-in colony snapshot.
// Only draft choices and the current page live here. No local simulation.
(() => {
  'use strict';
  const data=window.VacancySpareData;
  const titles={staff:'My staff',north:'North Road',market:'Tool market',stays:'Guestbook'};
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
    // Ordinary returns belong in the drawer header. A choice like
    // “Discard plan” stays with the plan and serves as its only way back.
    let inlineReturn=false;
    const tools={...h,
      go:(target,label,cls='')=>{
        if(target==='home'&&ui.page!=='home'){
          inlineReturn=true;
          cls+=' menu-return';
        }
        return button('',target,label,cls);
      },
      act:(op,target,label,cls='')=>button(op,target,label,cls),
      art:(k,cls='')=>image(k,cls,esc),
      motif:k=>'<svg class="sk-motif" aria-hidden="true" viewBox="0 0 48 48"><use href="#sk-'+esc(k)+'"/></svg>',
    };
    // The four bindings are shortcuts to existing registers. Once a player
    // picks up a letter, role or offer, let that page own the whole surface.
    const bindings=[['staff','Staff','pencil'],['stays','Guests','bloom'],['north','North Road','ticket'],['market','Tools','cart']];
    const index=ui.page==='home'?'<nav class="sk-bindings" aria-label="Spare Keys registers">'+bindings.map(([key,name,mark])=>{
      const tag=tools.motif(mark)+'<span>'+name+'</span>';
      return id===key?'<span aria-current="page">'+tag+'</span>':
        '<button type="button" data-action="skTab" data-id="'+key+'" aria-label="'+titles[key]+'">'+tag+'</button>';
    }).join('')+'</nav>':'';
    const content=window['Vacancy'+modules[id]+'UI'](s,p,ui,tools);
    const caption=ui.cue?'<div role="status" class="sk-caption">'+esc(data.sound.cues[ui.cue].caption)+'</div>':'';
    return {kicker:'Spare Keys',inlineReturn,title:titles[id],body:index+'<div class="sk-view sk-view-'+id+'">'+caption+content+'</div>'};
  }
  // Both the opening and the in-game shortcuts point at the current page
  // of the story or register, even when another device has moved it along.
  function invitation(s,p,id,time){
    if(id==='north'){
      const photo=s.north.ending?'last-bus':p.north?.ticket?'della':'mile-nine';
      const first=!s.north.ending&&!p.north?.stop&&!p.staff?.radio&&!p.staff?.ticket;
      return {photo,label:first?'Trace the call':p.north?.matched?'Epilogue · The roll call':window.VacancyNorth.label(s,p)};
    }
    const staff=window.VacancyStaff;
    const {jobs,people,rooms}=staff.state(p);
    const photo='register';
    if(jobs.length)return {photo,label:'Next slip · '+time(Math.min(...jobs.map(j=>j.ends)))};
    if(people.length)return {photo,label:people.length+' on staff · '+rooms+(rooms===1?' key':' keys')};
    const label=rooms?'Interview applicants':p.level<2?'Staff keys at level 2':
      staff.nextKey(s,p).reason?'See key requirements':'Free staff key';
    return {photo,label};
  }
  function invitations(s,p,room,time){
    if(!enabled(s,p)||p.condition!=='Ready'||s.colony.displaced)return null;
    return {
      auto:!!(p.level>=2||p.staff?.rooms||p.north?.stop||s.north?.deadline),
      key:['vacancy:spare-welcome:1',room,s.colony.established].join(':'),
      north:invitation(s,p,'north',time),
      staff:invitation(s,p,'staff',time)
    };
  }
  function link(s,p,id,{esc,icon,time}){
    if(!enabled(s,p)||!valid(id))return '';
    let photo,label;
    if(id==='staff'||id==='north'){
      ({photo,label}=invitation(s,p,id,time));
    }else if(id==='stays'){
      photo='diner';
      label=window.VacancyStays.current(s)?s.stays.credits.length+' / 2 errands returned':
        s.stays?.opens!=null?'Next guest · '+time(s.stays.opens):'Read past stays';
    }else{
      photo='ferry';
      const inbox=s.market.offers.filter(o=>o.to===p.id).length;
      label=inbox?inbox+' incoming':window.VacancyWorld.level(s,'trade')>=2?'Trade with survivors':'Needs Trading post level 2';
    }
    return '<button class="sk-link sk-link-'+id+'" data-action="spare" data-id="'+id+'" type="button">'+
      image(photo,'sk-link-art',esc)+'<span><strong>'+titles[id]+'</strong><small>'+esc(label)+'</small></span>'+icon('chevron')+'</button>';
  }
  function welcome(s,p,room){
    if(!enabled(s,p)||p.condition!=='Ready'||p.staff?.rooms||s.colony.displaced)return null;
    try{
      if(p.level<2){
        if(!p.lastActive||s.north.ending||p.north?.stop||localStorage.getItem('vacancy:road:'+room))return null;
        return {id:'north',title:'Inez left you a tape',button:'Follow the call from Six Bells'};
      }
      if(localStorage.getItem('vacancy:register:'+room))return null;
      return {id:'staff',...data.copy.oldSave};
    }catch{return null;}
  }
  function open(id,room){
    if(id==='staff'||id==='north'){
      const key=id==='north'?'vacancy:road:':'vacancy:register:';
      try{localStorage.setItem(key+room,'1');}catch{ /* Optional device hint only. */ }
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
    const rollCall=id==='north' && p.north?.matched && s.north?.ending;
    const knock=rollCall && (page==='last:2' || page==='last:5');
    const gate=rollCall && page==='last:3' && s.north.ending==='hostile';
    window.VacancyAudio?.play(knock?'knock':gate?'gate':cue||'page');
    return {page,cue};
  }
  function after(id,op,target) {
    const page=module(id).after?.(op,target)||'home';
    const keepsake=(id==='north'&&op==='match')||(id==='stays'&&op==='sign');
    const cue=keepsake?'skHome':id==='staff'&&op==='hire'?'skKey':null;
    window.VacancyAudio?.play(cue||(op==='dispatch'?'depart':'page'));
    return {page,cue};
  }
  function guide(s,p,{trigger,icon},section){
    if(!enabled(s,p)||!['town','road'].includes(section))return '';
    const cards=[
      ['staff','Staff keys','You choose your staff’s duties. Your first key is free at survivor level 2 with Housing level 1. Pay one food or water crate per worker on duty. Each person can start once per club day, at least 12 hours after their last start.'],
      ['north','North Road','Open the route book at the desk. You can follow the bus without hiring anyone. Your reply affects Della’s trust. A separate club vote decides where the families go. Read missed letters here.'],
      ['stays','Guests','Help a guest twice. The motel can earn one errand per day from successful crew shifts. Staff errands count separately. Wait for any staff helping this guest to return. Then one free survivor can sign for the motel.'],
      ['market','Trading post','Upgrade the trading post to level 2. Reserve a tool for another member for up to 24 hours. Only an accepted offer changes hands.']
    ];
    return cards.filter(([id])=>section==='road'?id==='north':id!=='north').map(([id,name,body])=>
      '<details class="guide-chapter sk-handbook"><summary>'+icon('book')+'Spare Keys · '+name+icon('chevron')+'</summary>'+
      '<p>'+body+'</p>'+(id==='staff'?'<p>The marked road is safe. A red posting gives you five minutes to withdraw. Once it leaves, the lead can be injured, or lost if sent alone.</p>':'')+
      trigger('spare',titles[id],{id,cls:'btn secondary'})+'</details>').join('');
  }
  window.VacancySpareUI={panel,link,invitation,invitations,valid,enabled,welcome,open,turn,after,guide};
})();
