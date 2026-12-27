// A short playback of a confirmed movement. The playhead belongs to an open
// sheet, not to a survivor. It never visits the store or advances a shift.
(() => {
  'use strict';
  const roster=window.VacancyJourneyRoster;
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  const yard=3.15,road=4.3;
  const stills=()=>motion.matches||!window.WebGLRenderingContext||window.VacancyWorldView.isPainted();
  const seen=new Set();
  function cut(reel){
    if(reel.local)return {stage:'grounds',progress:reel.seconds/yard,first:false,done:reel.seconds>=yard};
    const home=reel.trip.home;
    const turn=home?road:yard;
    const first=reel.seconds<turn;
    const grounds=home?!first:first;
    const stage=grounds?'grounds':'road';
    const fraction=first?reel.seconds/turn:(reel.seconds-turn)/(reel.length-turn);
    return {stage,progress:fraction,first,done:reel.seconds>=reel.length};
  }
  // Only cross the live courtyard on a fresh change in club state. Never
  // restage old trips on load, on a poll, or after a long absence.
  function transition(before,after,memberId){
    if(before.colony.displaced||after.colony.displaced||before.minute>after.minute)return null;
    const trips=[];
    for(const run of Object.values(before.runs)){
      const next=after.runs[run.missionId];
      if(next?.dispatchId===run.dispatchId){
        if(run.phase==='recruiting'&&next.phase==='active'&&after.minute-next.departsAt<=1)
          trips.push(roster.departure(after,next));
      }else{
        const receipt=after.reports.find(r=>r.dispatchId===run.dispatchId&&r.missionId===run.missionId&&after.minute-r.minute<=1);
        if(receipt)trips.push(roster.homecoming(after,receipt));
      }
    }
    const key=after.survivors.find(p=>p.id===memberId)?.keyNo;
    const trip=trips.find(t=>t?.people.some(p=>p.keyNo===key))||trips.find(Boolean);
    return trip?{trip,seconds:0,duration:yard}:null;
  }
  function prepare(panel,trip,minute,sky){
    if(!trip){delete panel.reel;return null;}
    if(panel.reel?.trip.key===trip.key&&panel.reel.trip.home===trip.home)return panel.reel;
    const tag=trip.key+(trip.home?':in':':out');
    const manual=stills();
    const play=!manual&&!seen.has(tag);
    seen.add(tag);
    if(seen.size>250)seen.delete(seen.values().next().value);
    const local=trip.missionId==='cistern';
    const length=local?yard:yard+road;
    const reel={trip,minute,sky,manual,local,length,seconds:play?0:length,paused:false,wide:play&&!!panel.follow};
    panel.reel=reel;
    return reel;
  }

  const marks={
    wide:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
    pause:'M8 5v14m8-14v14',resume:'M7 4v16l12-8z',next:'M5 5l10 7-10 7M19 5v14',
    replay:'M4 11a8 8 0 1 1 1 5M4 5v6h6'
  };
  const glyph=type=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+marks[type]+'"/></svg>';
  function playback(reel){
    if(cut(reel).done)return ['replay','Replay '+(reel.trip.home?'return':'departure')];
    return reel.manual?['next','Next view']:reel.paused?['resume','Resume journey']:['pause','Pause journey'];
  }
  function label(reel){
    const {stage,done}=cut(reel);
    if(reel.local)return done?(reel.trip.home?'Back at the diner':'At the cistern'):'Across the yard';
    if(done)return reel.trip.home?'Back at the motel':'On assignment';
    if(stage==='grounds')return reel.trip.home?'Coming home':'Leaving the motel';
    return reel.trip.home?'Road home':'On the road';
  }
  function markup(reel,{esc,icon,time,watch,seal,sound}){
    const {trip,wide}=reel;
    const [mode,tip]=playback(reel);
    const members=trip.people.map(p=>esc(p.name)).join(', ');
    const base=reel.local?'Diner':'Motel';
    const source=trip.home?trip.site:base,dest=trip.home?base:trip.site;
    const heading=esc(source)+' '+icon('chevron')+' '+esc(dest);
    const moment=esc(time(reel.minute));
    const play='<button type="button" class="travel-play" data-action="journey" data-id="play" aria-label="'+tip+'" title="'+tip+'">'+glyph(mode)+'</button>';
    const expand='<button type="button" class="travel-wide" data-action="journey" data-id="wide" aria-label="Full screen journey" title="Full screen journey">'+glyph('wide')+'</button>';
    const badge='<div class="travel-mark"><small>'+moment+'</small><span>'+label(reel)+'</span></div>';
    const scene='<div class="travel-window" data-street-scene="Motel grounds" role="img" aria-label="'+
      (trip.home?'Returning from ':'Leaving for ')+esc(trip.site)+' · '+members+'"></div>';
    const rail='<div class="travel-line" aria-hidden="true"><i style="transform:scaleX('+reel.seconds/reel.length+')"></i></div>';
    const pack=trip.cargo?'<div class="travel-haul">'+icon(trip.missionId==='rescue'?'users':'bag')+esc(trip.cargo)+'</div>':'';
    if(!wide)return '<section class="travel" aria-label="Crew journey">'+scene+
      '<div class="travel-top">'+badge+(watch||'')+'</div><div class="travel-controls">'+play+
      '<strong>'+heading+'</strong>'+expand+'</div>'+rail+
      (seal?'<div class="travel-result">'+seal+pack+'</div>':'')+'</section>';
    return '<div class="scrim en-route"><section class="drawer travel-full" data-panel="'+(trip.home?'report':'mission')+
      '" role="dialog" aria-modal="true" aria-labelledby="drawer-title"><div class="drawer-body travel">'+scene+
      '<div class="travel-top"><button type="button" data-action="journey" data-id="back">'+icon('chevron')+'Back</button>'+
      '<h2 tabindex="-1" id="drawer-title">'+heading+'</h2>'+sound+'</div>'+
      '<footer>'+badge+'<p>'+members+'</p>'+pack+rail+'<div class="travel-controls">'+play+
      '<button type="button" data-action="journey" data-id="skip">'+(trip.home?'Read report':watch?'Watch crew':'View shift')+icon('chevron')+'</button></div></footer>'+
      '</div></section></div>';
  }

  function toggle(reel){
    const {length}=reel;
    if(reel.seconds>=length){reel.seconds=0;reel.paused=false;}
    else if(reel.manual)reel.seconds=cut(reel).first?(reel.trip.home?road:yard)+.48:length;
    else reel.paused=!reel.paused;
  }

  // Reuse the street's WebGL context, visibility handling and frame budget.
  // The same playhead survives host refreshes and inline/full screen changes.
  function projector(host,reel,state,finished,currentSky){
    const {trip,sky,length}=reel;
    const party=window.VacancyJourneyMotion.create(trip);
    const wrap=host.closest('.travel');
    const bar=wrap.querySelector('.travel-line i'), caption=wrap.querySelector('.travel-mark span');
    const button=wrap.querySelector('.travel-play');
    const mission=window.ColonyEngine.MISSIONS.find(m=>m.id===trip.missionId);
    const field=window.VacancyStreet.siteFor(mission);
    const site=!trip.home&&window.VacancyShiftWatch.marks[field]?
      window.VacancyStreet.snapshot(state,field,currentSky,mission.id):null;
    const lens=site?.staff.length?window.VacancyFieldWatch.lens(site,-1,null,0):null;
    let stage='',lastFoot=-1;
    function update(){
      const [mode,tip]=playback(reel);
      caption.textContent=label(reel);
      button.title=tip;
      button.setAttribute('aria-label',tip);
      button.innerHTML=glyph(mode);
    }
    function still(){
      reel.manual=true;
      reel.paused=false;
      update();
    }
    function paint(){
      still();
      const {stage,done}=cut(reel);
      host.classList.remove('interactive');
      host.dataset.leg=stage;
      const image=new Image();
      image.alt='';
      image.src='assets/'+(stage==='grounds'?'motel.webp':'county.webp');
      const mounted=done&&site&&window.VacancyStreet.print(state,field);
      if(mounted)host.innerHTML=mounted;
      else host.replaceChildren(image);
      const cast=mounted?site.staff:trip.people;
      host.insertAdjacentHTML('beforeend',window.VacancyShiftWatch.cutouts({place:mounted?field:'Road',staff:cast}));
    }
    function draw(renderer,load,aspect,dt,frozen,flight){
      if(frozen&&!reel.manual)still();
      if(!frozen&&reel.manual) {reel.manual=false;update();}
      const active=!reel.manual&&!reel.paused&&reel.seconds<length;
      if(active){
        reel.seconds=Math.min(length,reel.seconds+dt);
        bar.style.transform='scaleX('+(reel.seconds/length)+')';
      }
      const frame=cut(reel);
      const next=frame.done&&lens?'site':frame.stage;
      if(stage!==next){
        stage=next;
        const grounds=stage==='grounds';
        const place=grounds?'Motel grounds':'Bellwether county';
        const snapshot=stage==='site'?site:{
          ...window.VacancyWorldView.describe(state,place,sky,0),people:party.models,
          convoy:grounds,cistern:reel.local,journey:grounds?null:{site:trip.site,missionId:trip.missionId,home:trip.home}
        };
        load(snapshot);
        host.dataset.leg=stage;
        window.VacancyAudio?.location?.(snapshot.place);
        update();
      }
      if(active&&frame.done){
        update();
        if(reel.wide)queueMicrotask(()=>{if(host.isConnected)finished(reel);});
      }
      const clock=reel.seconds;
      if(stage==='site'){
        renderer.draw(clock,0,0,0,null,null,null,false,lens);
        return;
      }
      party.update(stage,frame.progress);
      if(active&&dt&&!frame.done){
        const step=Math.floor(reel.seconds*3.8);
        if(lastFoot!==step){
          lastFoot=step;
          window.VacancyAudio?.step?.(stage==='grounds'&&step%4===2?'puddle':'gravel');
        }
      }
      renderer.draw(clock,0,0,0,null,party,flight,false,null,party.camera(stage,frame.progress,aspect));
    }
    return {draw,paint,playing:()=>!reel.manual&&!reel.paused&&reel.seconds<length};
  }

  window.VacancyJourney={...roster,prepare,cut,toggle,markup,projector,transition};
})();
