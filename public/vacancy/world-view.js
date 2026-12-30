// Camera destinations only. The colony snapshot and existing buttons remain
// the authority for every shift, payment, reservation and result.
(() => {
  'use strict';
  const rooms=['Dispatch room','Bunkhouse','Records room','Front desk'];
  const districts=['Motel grounds','Bellwether county'];
  const counters={depot:'Courtyard',food:'Diner',bar:'Diner',water:'Cistern',housing:'Bunkhouse',
    armory:'Garage',trade:'Garage',news:'Front desk'};
  const pages={board:'Dispatch room',survivors:'Bunkhouse',journal:'Records room'};
  // The walkthrough opens the same tabs and drawers as the regular controls.
  const route=[
    ['Front desk','desk','','Work the desk'],
    ['Dispatch room','nav','board','Find a shift'],
    ['Bunkhouse','nav','survivors','Meet the crew'],
    ['Records room','nav','journal','Read the journal'],
    ['Courtyard','hub-place','depot','Open Bob’s depot'],
    ['Diner','hub-place','bar','The Ice Machine'],
    ['Cistern','hub-place','water','Water tanks'],
    ['Garage','hub-place','armory','Open armory']
  ];
  function step(place,direction){
    const index=route.findIndex(([name])=>name===place);
    return route[(index+route.length+(direction==='next'?1:-1))%route.length][0];
  }
  function walkthrough(place){
    const [,action,id,label]=route.find(([name])=>name===place);
    const arrow='<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 5 8 12l7 7"/></svg>';
    const turn=direction=>'<button type="button" data-action="world-step" data-id="'+direction+'" aria-label="'+
      (direction==='next'?'Next':'Previous')+' location, '+step(place,direction)+'">'+arrow+'</button>';
    return '<div class="street-controls world-travel"><span class="street-drag">Drag to look around</span>'+
      turn('prev')+'<button type="button" class="world-enter" data-action="'+action+'" data-id="'+id+'">'+
      '<small>'+place+'</small><strong>'+label+'</strong>'+arrow+'</button>'+turn('next')+'</div>';
  }
  const panels={
    'desk':'Front desk','desk-task':'Front desk','desk-book':'Front desk','desk-receipt':'Front desk',
    'register':'Front desk','create':'Front desk','patch':'Front desk','line':'Front desk',
    'character':'Bunkhouse','album':'Records room','postcard':'Records room','story':'Records room',
    'recommendations':'Dispatch room','requests':'Dispatch room','dispatches':'Records room',
    'freight':'Garage','ledger':'Motel office','guide':'Front desk','clock':'Motel office','game-menu':'Motel office'
  };
  // Anchors are in metres, at the approaches to the buildings.
  const anchors={
    'Motel office':[-7,1,-4.2],Clinic:[7,1,-4.2],Courtyard:[0,.45,.3],
    Diner:[-7,.5,6],Garage:[7,.5,6],Motel:[-7,.65,5],
    'County depot':[-1,.45,.65],'Ferry landing':[7,.4,4.3],'Pumping station':[5.65,.7,-6.4],
    bases:[-8,.6,-5.4],'County roads':[0,.2,6.4]
  };
  const preference='vacancy.painted';
  let painted=false;
  try{painted=localStorage.getItem(preference)==='1';}catch{/* Memory only. */}
  function toggle(){
    painted=!painted;
    try{localStorage.setItem(preference,painted?'1':'0');}catch{/* Memory only. */}
  }
  function control(){
    if(!window.WebGLRenderingContext)return '';
    return '<button type="button" class="btn secondary" data-action="world-mode">'+
      (painted?'Use 3D scenery':'Use painted scenery · Save battery')+'</button>';
  }
  function destination(state,ui){
    const {kind,id,receipt}=ui.drawer||{};
    const site=m=>{
      const place=window.VacancyStreet.siteFor(m);
      return m?.line?'Front desk':Object.hasOwn(anchors,place)||place==='Cistern'?place:'Bellwether county';
    };
    if(kind==='place')return id;
    if(kind==='mission')return site(window.ColonyEngine.MISSIONS.find(m=>m.id===id));
    if(kind==='report'){
      const m=window.ColonyEngine.MISSIONS.find(m=>m.id===receipt?.missionId);
      if(m)return site(m);
      if(receipt?.missionId==='raid')return 'Bellwether county';
      if(receipt?.missionId==='defense')return 'Motel office';
      return 'Records room';
    }
    if(['raids','raid-path','raid-task'].includes(kind)){
      if(id&&id===state.colony.town.defense?.id)return 'Motel office';
      return 'Bellwether county';
    }
    if(kind==='spare')return ({north:'Bellwether county',staff:'Bunkhouse',stays:'Records room',market:'Garage'})[id]||'Front desk';
    if(panels[kind])return panels[kind];
    if(!kind&&ui.look)return ui.look;
    if(ui.view==='town')return counters[ui.building]||'Courtyard';
    return pages[ui.view]||districts[Number(ui.region)];
  }
  function describe(state,place,sky,unread){
    const c=state.colony;
    if(rooms.includes(place)){
      const roster=state.survivors.filter(p=>p.condition!=='Lost').length;
      return {place,lens:'indoor',sky,dispatches:Object.keys(state.runs).length,
        unread,roster,occupied:roster>0&&!c.displaced};
    }
    if(districts.includes(place)){
      const s=window.VacancyStreet.snapshot(state,'Courtyard',sky);
      const closedSites=Object.entries(window.VacancyMap.services)
        .filter(([,service])=>!window.VacancyWorld.open(state,service)).map(([name])=>name);
      return {...s,place,lens:'district',staff:[],closed:false,closedSites};
    }
    return null;
  }
  // The same stage stays in the game when the viewport turns. A wide drawer
  // uses the space beside it. Narrow screens keep every action within reach.
  function position(root){
    const frame=root.querySelector('.world-side');
    if(!frame)return;
    const scrim=frame.closest('.scrim');
    const target=window.innerWidth>=760?scrim:scrim.querySelector('.street-preview,.shift-scene.job-site')||scrim.querySelector('.drawer-head');
    if(frame.parentElement!==target)target.prepend(frame);
  }
  function prepare(root,state,ui){
    if(painted||ui.drawer?.kind==='lamp'||!window.WebGLRenderingContext)return;
    const scrim=root.querySelector('.scrim');
    let place=destination(state,ui);
    if(place==='County roads')place='Bellwether county';
    if(place==='Motel')place='Motel grounds';
    if(!rooms.includes(place)&&!districts.includes(place)&&!Object.hasOwn(anchors,place)&&place!=='Cistern')return;
    const host=document.createElement('div');
    host.className='world-scene';
    host.dataset.worldScene=place;
    host.setAttribute('aria-hidden','true');
    if(!scrim&&ui.view==='map'){
      const map=root.querySelector('.map-canvas');
      if(!map)return;
      map.insertBefore(host,map.querySelector('.map-pins'));
    }else{
      const frame=document.createElement('div');
      frame.className=scrim?'world-side':'world-room';
      frame.append(host);
      if(scrim){
        scrim.prepend(frame);
        position(root);
      }else{
        const tag=document.createElement('span');
        tag.className='world-name';
        tag.textContent=place;
        const look=document.createElement('button');
        look.type='button';
        look.className='world-look';
        look.dataset.action='world-look';
        look.setAttribute('aria-expanded',String(!!ui.look));
        look.setAttribute('aria-keyshortcuts','ArrowLeft ArrowRight ArrowUp ArrowDown Escape');
        look.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6"/><circle cx="12" cy="12" r="3"/></svg>'+
          (ui.look?'Back':'Look around');
        if(ui.look)frame.insertAdjacentHTML('beforeend',walkthrough(place));
        else frame.append(tag);
        frame.append(look);
        root.querySelector('.main-view').prepend(frame);
      }
    }
    return host;
  }
  function pinMap(host,aspect){
    const map=host.closest('.map-canvas');
    if(!map)return;
    const {project}=window.VacancyStreetRenderer.districtCamera(aspect);
    for(const pin of map.querySelectorAll('.map-pin')){
      const point=anchors[pin.dataset.id||'bases'];
      if(!point)continue;
      const [x,y]=project(...point);
      pin.style.setProperty('--world-x',100*x+'%');
      pin.style.setProperty('--world-y',100*y+'%');
    }
    map.dispatchEvent(new Event('vacancy-pins'));
  }
  window.VacancyWorldView={prepare,describe,destination,pinMap,position,control,toggle,step,isPainted:()=>painted};
})();
