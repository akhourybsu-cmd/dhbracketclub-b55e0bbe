// A read-only view of the colony. All visits and assignments still go through
// the same place drawer and the same command path as the painted map.
(() => {
  'use strict';
  const services=window.VacancyMap.services;
  const stops=Object.keys(services);
  const county=['County depot','Ferry landing','Pumping station'];
  const names={'Motel office':'office',Diner:'diner',Garage:'garage',Clinic:'clinic',
    Courtyard:'yard','County depot':'depot','Ferry landing':'ferry','Pumping station':'pump',Cistern:'cistern'};
  function siteFor(m){
    return !m||m.line?'':m.id==='cistern'?'Cistern':window.VacancyMap.pin(m);
  }
  function photograph(place,c) {
    if(place==='Courtyard'&&c.garden)return c.garden>=2?'garden':'bed';
    if(place==='Garage'&&c.van)return 'van';
    if(place==='Motel office'&&c.restored)return 'neon';
    return names[place];
  }
  function print(state,place){
    if(!Object.hasOwn(names,place))return '';
    const id=photograph(place,place==='Motel office'?{restored:window.VacancyMap.signStage(state)===3}:state.colony);
    return id?'<img class="site-photo" src="assets/sites/'+id+'.webp" alt="" decoding="sync">':'';
  }
  function ticket(place,inspect,working){
    return (inspect?scene(place):'')+'<button type="button" class="inspect-site" data-action="inspect-site" aria-expanded="'+!!inspect+'">'+
      cube+(inspect?'Close view':working?'Watch crew':failed||!window.WebGLRenderingContext?'Enlarge':'Look around')+'</button>';
  }
  const cube='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10"/></svg>';
  const arrow='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 5-7 7 7 7"/></svg>';
  function open(){
    return '<button type="button" class="street-open" data-action="street" data-id="open" aria-label="Street view">'+cube+
      (!failed&&window.WebGLRenderingContext?'Street<span> view</span>':'Tour')+'</button>';
  }
  function move(place,id) {
    if(id==='map')return '';
    if(stops.includes(id)||county.includes(id))return id;
    if(!place)return stops[0];
    const delta=id==='next'?1:id==='prev'?-1:0;
    const route=county.includes(place)?county:stops;
    return route[(route.indexOf(place)+delta+route.length)%route.length];
  }
  function snapshot(state,place,sky,missionId) {
    const staff=window.VacancyShiftWatch.roster(state,place,missionId);
    const c=state.colony, w=window.VacancyWorld, service=services[place];
    if(!service)return {place,sky,staff,filter:!!c.filter,van:!!c.van,battery:!!c.battery,displaced:!!c.displaced};
    const signStage=window.VacancyMap.signStage(state);
    const occupied=!c.displaced&&state.survivors.some(p=>p.condition==='Ready'&&
      !Object.values(state.runs).some(run=>run.crew?.some(member=>member.playerId===p.id)||run.assistants?.includes(p.id))&&
      !window.VacancyRaids.busy(state,p.id));
    return {place,sky,staff,occupied,van:!!c.van,filter:!!c.filter,garden:c.garden,displaced:!!c.displaced,
      signStage,restored:signStage===3,broken:w.broken(state,'depot'),
      level:c.town.levels[service],closed:!w.open(state,service)};
  }
  function scene(place) {
    return '<div data-street-scene="'+place+'" aria-hidden="true"></div>';
  }
  function preview(place,state){
    if(!stops.includes(place)&&!county.includes(place))return '';
    return '<button type="button" class="street-preview" data-action="street" data-id="'+place+'">'+
      print(state,place)+'<span>'+cube+(county.includes(place)?' Explore site':' Street view')+'</span></button>';
  }
  function view(place,state,sign,target) {
    const field=county.includes(place);
    const service=!field&&window.VacancyWorld.place(services[place]);
    const detail=field?(place==='Pumping station'?'Flooded intake':'Scouting'):state.colony.displaced?'Relocate at the office':
      !window.VacancyWorld.open(state,service.id)?service.name+' closed':
      window.VacancyMap.caption(state,place).short||service.stages[state.colony.town.levels[service.id]-1];
    const guide=target!==place&&(stops.includes(target)||county.includes(target))
      ?'<button type="button" data-action="street" class="street-goal" data-id="'+target+'">Goal · '+target+arrow+'</button>'
      :'<span class="street-drag">Drag to look around</span>';
    return '<section class="map-stage street-stage" aria-label="'+(field?'County':'Motel')+' street view">'+scene(place)+
      '<button type="button" class="street-map" data-action="street" data-id="map">'+arrow+'Map</button>'+(field?'':sign)+
      '<div class="street-controls">'+guide+
      '<button type="button" data-action="street" data-id="prev" aria-label="Previous location, '+move(place,'prev')+'">'+arrow+'</button>'+
      '<button type="button" data-action="place" data-id="'+place+'" aria-label="Visit '+place+', '+detail+'">'+
      '<small>'+(target===place?'Current goal · ':'')+detail+'</small><strong>'+place+'</strong>'+arrow+'</button>'+
      '<button type="button" data-action="street" data-id="next" aria-label="Next location, '+move(place,'next')+'">'+arrow+'</button></div></section>';
  }

  // The shell replaces its markup on every authoritative snapshot. Move one
  // canvas between hosts and retain its GPU buffers, camera and motion clock.
  const motion=window.matchMedia?.('(prefers-reduced-motion: reduce)')||{matches:true};
  const vista=window.VacancyWorldView;
  const walk=window.VacancyWalk;
  const flock=window.VacancyMotelWildlife?.flight();
  let person,controls,crowd,voice;
  let shot,pick,projector,transit;
  const canvas=document.createElement('canvas');
  const clamp=n=>Math.max(-1,Math.min(1,n));
  let host,renderer,model,failed=false,signature='',lastPlace='',frame=0,drag;
  let warmup=0,slowFrames=0,budget=620000,still=false;
  let visible=false,paused=false,previous=0,elapsed=0,entry=0,pan=0,tilt=0;
  const intersection=window.IntersectionObserver&&new IntersectionObserver(entries=>{
    for(const item of entries)if(item.target===host&&visible!==item.isIntersecting){visible=item.isIntersecting;refresh();}
  });
  const resize=window.ResizeObserver&&new ResizeObserver(()=>refresh(true));
  // A promotion can take the foreground without rebuilding the game shell.
  const cover=new MutationObserver(()=>refresh());
  function stop(){
    controls?.dispose();
    controls=person=crowd=voice=null;
    pick=projector=transit=null;
    cancelAnimationFrame(frame);
    cancelAnimationFrame(warmup);
    warmup=frame=previous=0;
    intersection?.disconnect();
    resize?.disconnect();
    cover.disconnect();
    host=drag=null;
  }
  function fallback(){
    if(!host)return;
    if(projector){projector.paint();return;}
    if(host.dataset.worldScene){
      // The original image and controls stay mounted under the GPU layer.
      host.classList.remove('interactive');
      host.replaceChildren();
      host.parentElement.dispatchEvent(new Event('vacancy-pins'));
      return;
    }
    const image=document.createElement('img');
    image.alt='';
    image.src='assets/sites/'+photograph(model.place,model)+'.webp';
    host.classList.remove('interactive');
    host.parentElement.querySelector('.inspect-site')?.removeAttribute('aria-keyshortcuts');
    host.replaceChildren(image);
    const crew=window.VacancyShiftWatch.cutouts(model);
    if(crew)host.insertAdjacentHTML('beforeend',crew);
    if(shot?.index>=0)host.querySelectorAll('.watch-cutouts > g')[shot.index]?.classList.add('tracked');
  }
  function fail(){
    failed=true;
    controls?.dispose();
    controls=null;
    cancelAnimationFrame(frame);
    fallback();
  }
  function load(snapshot){
    const key=JSON.stringify(snapshot);
    if(key===signature)return;
    renderer.load(snapshot);
    signature=key;
  }
  function draw(step,dt=0,travelTime=dt){
    try{
      if(projector){
        projector.draw(renderer,load,canvas.width/canvas.height,dt,motion.matches,flock.positions);
        return;
      }
      const time=motion.matches||(still&&shot)?0:elapsed;
      if(transit){
        const {passage,restore}=transit;
        passage.seconds+=travelTime;
        if(motion.matches||passage.seconds>=passage.duration){
          transit=null;
          restore();
        }
      }
      const contact=crowd?.update(time,person,motion.matches);
      if(crowd&&model.sky!=='night'&&flock.update(time,person,motion.matches))window.VacancyAudio?.play('wings');
      const view=renderer.draw(time,pan,tilt,motion.matches||still?0:entry**3,person,crowd,flock?.positions,
        !!step&&!motion.matches&&!still,shot,undefined,motion.matches||still);
      pick=view?.pick;
      if(crowd&&person)controls?.checkIn(contact,view);
      if(view&&person?.room)controls?.position(view);
    }
    catch{fail();}
  }
  function animate(now){
    frame=0;
    if(!host?.isConnected||document.hidden||paused||failed||!visible)return;
    const delta=now-previous;
    // Ease the GPU load if the device cannot sustain the full-resolution view.
    if(!still&&previous&&delta>100&&!drag){
      // If whole touches can fit between frames, skip the intermediate
      // resolution. A single slow shader warmup never changes the budget.
      const stalled=delta>500;
      if(++slowFrames>=(stalled?2:3)){
        if(budget>160000)budget=stalled?155000:Math.floor(budget/2);
        else still=true; // Keep direct camera controls, retire idle animation on struggling GPUs.
        slowFrames=0;refresh();return;
      }
    }else if(delta>=32)slowFrames=0;
    // On slow hardware sample the short trip at a lower rate. Don't leave
    // the crew frozen halfway to the site when idle animation switches off.
    const step=drag||controls?.moving()?16:(projector||transit)&&still?250:entry>0?32:host.dataset.worldScene?48:32;
    // A cancelled path needs one last frame to clear its ground marks even
    // when battery saving or reduced motion has stopped idle rendering.
    if(!previous||delta>=step||(controls&&!controls.moving()&&(motion.matches||still))){
      const dt=previous?Math.min(projector?1:person ? .16 : .09,(now-previous)/1000):0;
      const footfall=controls?.update(dt,motion.matches);
      elapsed+=dt;
      entry=Math.max(0,entry-dt);
      previous=now;
      draw(footfall,dt,Math.min(1,delta/1000));
    }
    if(!failed&&moving())frame=requestAnimationFrame(animate);
  }
  function moving(){
    return projector?projector.playing():(!motion.matches&&(!still||!!transit))||controls?.moving();
  }
  function wake(){
    if(frame||failed||!visible||document.hidden||!host?.isConnected||host.closest('#app[inert],#app[hidden]'))return;
    previous=performance.now();
    frame=requestAnimationFrame(animate);
  }
  function refresh(resizing=false){
    if(!host?.isConnected||failed||!renderer||!visible||document.hidden||host.closest('#app[inert],#app[hidden]')){
      cancelAnimationFrame(frame);
      frame=0;
      controls?.pause();
      return;
    }
    const w=host.clientWidth,h=host.clientHeight;
    if(!w||!h)return;
    const scale=Math.min(window.devicePixelRatio||1,2,Math.sqrt(budget/(w*h)));
    const width=Math.round(w*scale),height=Math.round(h*scale);
    if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
    else if(resizing===true)return;
    if(!projector&&model.lens==='district'&&!person)vista.pinMap(host,width/height);
    cancelAnimationFrame(frame);
    frame=0;
    previous=performance.now();
    draw();
    if(!paused&&moving())wake();
  }
  function mount(){
    warmup=0;
    if(!host?.isConnected)return;
    host.classList.remove('preparing');
    const place=person?.room||(person?'Motel walk':model.memory?'Sign memory':model.place);
    if(failed||!window.WebGLRenderingContext||((shot||projector)&&vista?.isPainted())){fallback();return;}
    try{
      renderer??=window.VacancyStreetRenderer.create(canvas);
      if(!renderer){fail();return;}
      if(!projector)load(model);
      if(projector)lastPlace='';
      else if(lastPlace!==place){
        entry=1;pan=tilt=0;lastPlace=place;
        host.classList.add('camera-entry');
      }
      host.replaceChildren(canvas);
      visible=true;
      host.classList.add('interactive');
      if(person&&!host.hasAttribute('data-counter-view'))controls=walk.bind(host,canvas,person,wake,voice);
      host.parentElement.querySelector('.inspect-site')?.setAttribute('aria-keyshortcuts','ArrowLeft ArrowRight ArrowUp ArrowDown');
      intersection?.observe(host);
      resize?.observe(host);
      refresh();
    }catch{fail();}
  }
  // The GL canvas moves into the preview. Hold one small, still frame of
  // the actual district behind it instead of switching maps or running a
  // second renderer. The regular painting remains the fallback.
  let backdrop;
  function holdDistrict(root,ui,covered){
    const map=covered&&ui?.view==='map'&&root.querySelector('.map-stage');
    if(!map||!map.querySelector('.map-canvas')||ui.walk||vista?.isPainted()){
      backdrop=null;
      return;
    }
    if(!backdrop&&renderer&&!failed&&window.CanvasRenderingContext2D&&
        host?.matches('.map-canvas > .world-scene.interactive')&&model?.lens==='district'&&!person){
      const buffer=document.createElement('canvas');
      const ratio=Math.min(1,540/Math.max(canvas.width,canvas.height));
      buffer.width=Math.max(1,Math.round(canvas.width*ratio));
      buffer.height=Math.max(1,Math.round(canvas.height*ratio));
      const ctx=buffer.getContext('2d');
      if(ctx){
        try{
          renderer.draw(elapsed,pan,tilt,0,null,crowd,flock?.positions,false,undefined,undefined,true);
          ctx.drawImage(canvas,0,0,buffer.width,buffer.height);
          backdrop=buffer;
          buffer.setAttribute('aria-hidden','true');
          buffer.className='district-still';
        }catch{backdrop=null;}
      }
    }
    if(backdrop)map.append(backdrop);
  }
  function attach(root,state,sky,covered,ui,unread,actor,memberId,finishJourney){
    holdDistrict(root,ui,covered);
    stop();
    // Reuse the actual walking scene and its clock while reading a station.
    // The controls stay detached so arrow keys and taps only operate the sheet.
    const counter=ui?.walk&&root.querySelector('[data-counter-view]');
    const walking=ui?.walk&&(!covered||counter);
    const location=walking?ui.walk.room||'Motel walk':!covered&&root.querySelector('.street-stage [data-street-scene]')?.dataset.streetScene;
    const live=root.querySelector('.field-watch [data-street-scene]');
    window.VacancyAudio?.location?.(live?.dataset.streetScene||location||(ui&&vista?.destination(state,ui))||'');
    const explicit=root.querySelector('.drawer [data-street-scene]')||(!covered&&root.querySelector('[data-street-scene]'));
    host=explicit||(ui&&vista?.prepare(root,state,ui));
    if(!host){lastPlace='';shot=null;return;}
    cover.observe(root,{attributes:true,attributeFilter:['inert','hidden']});
    if(host.matches('.travel-window'))projector=window.VacancyJourney.projector(host,ui.drawer.reel,state,finishJourney,sky);
    paused=covered&&!counter&&!projector&&!host.dataset.worldScene&&!host.closest('.shift-scene,.keepsake-scene,.field-watch');
    const place=host.dataset.streetScene||host.dataset.worldScene;
    model=vista?.describe(state,place,sky,unread)||snapshot(state,place,sky,ui?.drawer?.kind==='mission'?ui.drawer.id:null);
    if(live){
      model.staff=window.VacancyFieldWatch.lineup(place,model.staff);
      const index=Number(live.dataset.frame);
      if(shot?.place!==place||shot?.index!==index)pan=tilt=0;
      shot=window.VacancyFieldWatch.lens(model,index,still||motion.matches?null:shot,elapsed);
    }else shot=null;
    const room=walking?ui.walk.room:
      ui?.drawer?.kind==='place'||(ui?.view==='town'&&!covered&&!ui.look)?place:null;
    if(!state.colony.displaced&&stops.includes(room)){
      model={...snapshot(state,room,sky),interior:true,lens:'indoor',unread,dispatches:Object.keys(state.runs).length};
    }
    if(place==='Motel grounds'&&!state.colony.displaced&&(counter||host.closest('.map-stage'))){
      if(walking){
        person=counter&&ui.walk.room?{...ui.walk,counter:Number(counter.dataset.counterView)}:ui.walk;
        model={...model,walk:true,coat:actor?window.VacancyShiftWatch.colourFor(actor):0x80979c};
      }
      if(person?.room)voice=window.VacancyCounterVoices.line(state,person.room,memberId,sky);
      else{
        const passage=ui.passage;
        if(passage&&(motion.matches||failed||!window.WebGLRenderingContext))ui.passage=null;
        crowd=window.VacancyMotelLife.create(state,memberId,sky,person,ui.passage);
        model={...model,people:crowd.models};
        if(ui.passage){
          const coat=model.coat;
          if(actor&&passage.trip.people.some(p=>p.keyNo===actor.keyNo))model.coat=0x80979c;
          host.dataset.crossing=passage.trip.home?'return':'departure';
          transit={passage,restore(){
            ui.passage=null;
            delete host.dataset.crossing;
            crowd=window.VacancyMotelLife.create(state,memberId,sky,person);
            model={...model,coat,people:crowd.models};
            load(model);
          }};
        }
      }
      if(!counter)walk.prepare(host,person,!!actor,state);
    }
    // The photograph recalls the night the sign came on, even after a move.
    if(host.closest('.keepsake-scene')&&model.restored){
      model={...model,sky:'night',memory:true,displaced:false,staff:[],occupied:true,closed:false};
    }
    // Give the first touch an immediate painted response. Shader compilation
    // can be expensive, particularly on software renderers. A quick exit
    // cancels both frames before allocating a graphics context.
    if(!renderer&&!failed&&intersection&&window.WebGLRenderingContext&&!(projector&&vista.isPainted())){
      fallback();
      host.classList.add('preparing');
      warmup=requestAnimationFrame(()=>{warmup=requestAnimationFrame(mount);});
    }else mount();
  }
  function turn(key){
    if(!host?.classList.contains('interactive')||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(key))return false;
    if(key==='ArrowLeft'||key==='ArrowRight')pan=clamp(pan+(key==='ArrowLeft'?-.24:.24));
    else tilt=clamp(tilt+(key==='ArrowDown'? .24 : -.24));
    entry=0;
    if(motion.matches||still)draw();
    return true;
  }
  canvas.addEventListener('pointerdown',e=>{
    if(!e.isPrimary||e.button!==0||paused||model.lens==='district'||!host?.closest('.street-stage,.shift-scene,.world-room,.world-side,.field-watch'))return;
    canvas.setPointerCapture(e.pointerId);
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,pan,tilt};
  });
  canvas.addEventListener('pointermove',e=>{
    if(drag?.id!==e.pointerId)return;
    if(shot&&!drag.moved&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<7)return;
    drag.moved=true;
    pan=clamp(drag.pan+(e.clientX-drag.x)*2.2/canvas.clientWidth);
    tilt=clamp(drag.tilt+(e.clientY-drag.y)*2/canvas.clientHeight);
    entry=0;
    if(motion.matches||still)draw();
  });
  canvas.addEventListener('pointerup',e=>{
    if(!pick||!shot||drag?.id!==e.pointerId||drag.moved)return;
    const r=canvas.getBoundingClientRect();
    const hit=pick((e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height);
    const id=model.staff[hit]?.playerId||'';
    if(!id&&shot.index<0)return;
    const button=[...host.closest('.field-watch').querySelectorAll('[data-action=watch-focus]')].find(el=>el.dataset.id===id);
    button?.focus({preventScroll:true});
    button?.click();
  });
  canvas.addEventListener('lostpointercapture',()=>{drag=null;});
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();fail();});
  canvas.addEventListener('webglcontextrestored',()=>{
    renderer=null;failed=false;signature='';
    if(host?.isConnected)mount();
  });
  document.addEventListener('visibilitychange',refresh);
  window.addEventListener('pagehide',()=>cancelAnimationFrame(frame));
  window.addEventListener('pageshow',refresh);
  motion.addEventListener?.('change',refresh);
  window.VacancyStreet={open,move,preview,view,attach,stop,snapshot,county,print,ticket,siteFor,turn};
})();
