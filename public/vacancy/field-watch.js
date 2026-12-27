// A window onto one departed crew. The dispatch clock, posts and coats
// come from the same snapshot as the mission sheet. No extra game clock.
(() => {
  'use strict';
  const watch=window.VacancyShiftWatch;
  // Clear the intake wheel in front of the first mechanic and the courier
  // on the near end of the ferry dock. Keys are fixed posts, not signup order.
  const viewpoints={
    'Pumping station':[-.12],
    'Ferry landing':[null,.07]
  };
  // Match the left-to-right lineup in the opening shot, including crews
  // that signed up in a different order than the stations on the deck.
  function lineup(site,crew){
    const marks=watch.marks[site];
    const x=p=>marks?.[p.post]?.[0]??0;
    return crew.slice().sort((a,b)=>x(a)-x(b));
  }
  function panel(state,m,site,run,drawer,{esc,icon,time,duration,trigger,sound,updating}){
    const group=lineup(site,watch.roster(state,site,m.id));
    if(!group.length)return '';
    const helpers=m.id==='depot'?watch.roster(state,'Garage',m.id):[];
    const all=group.concat(helpers);
    const picked=all.find(p=>p.playerId===drawer.watching);
    const home=helpers.includes(picked);
    const place=home?'Garage':site;
    const focus=(home?helpers:group).indexOf(picked);
    const people=state.survivors;
    const name=p=>people.find(s=>s.id===p.playerId)?.name||'Survivor';
    const role=p=>{
      if(helpers.includes(p))return 'Camp assist';
      const id=run.crew.find(c=>c.playerId===p.playerId)?.role;
      return id==='worker'?'On shift':m.roles.find(r=>r.id===id)?.name||'Crew';
    };
    const options=all.map(p=>{
      const title=name(p)+' · '+role(p);
      return '<button type="button" data-action="watch-focus" data-id="'+esc(p.playerId)+'" aria-label="'+esc(title)+
        '" aria-pressed="'+(picked===p)+'" title="'+esc(title)+'">'+watch.jacket(p)+
        '<span>'+esc(name(p))+'</span>'+(helpers.includes(p)?icon('home'):'')+'</button>';
    }).join('');
    const left=Math.max(0,run.endsAt-state.minute);
    const span=Math.max(1,run.endsAt-run.departsAt);
    const position=picked?name(picked)+' · '+role(picked):'Choose a crew member';
    const groupButton='<button type="button" data-action="watch-focus" data-id="" aria-pressed="'+(!picked)+'" '+
      'aria-label="Show whole field crew" title="Show whole field crew">'+icon('users')+'</button>';
    return '<div class="scrim watching'+(updating?' updating':'')+'">'+
      '<section class="drawer field-watch" role="dialog" aria-modal="true" aria-labelledby="drawer-title" data-panel="mission" data-item="'+esc(m.id)+'">'+
      '<div class="drawer-body">'+
      '<div data-street-scene="'+esc(place)+'" data-frame="'+focus+'" aria-hidden="true"></div>'+
      '<header><button class="inspect-site" type="button" data-action="inspect-site" aria-expanded="true">'+icon('chevron')+'Shift</button>'+
      '<div class="field-call"><small>'+esc(place)+'</small><h2 id="drawer-title" tabindex="-1">'+esc(m.name)+'</h2></div>'+
      sound+trigger('close','',{label:'Close mission',icon:'close',cls:'drawer-close'})+'</header>'+
      '<div class="field-strip"><div class="field-timing">'+icon('clock')+
      '<span>'+esc(duration(left))+' left</span><progress aria-label="Time worked" value="'+Math.max(0,span-left)+'" max="'+span+'"></progress>'+
      '<span>'+(m.tier===1?'Ends ':'Back ')+esc(time(run.endsAt))+'</span></div>'+
      '<div class="field-track"><strong aria-live="polite">'+esc(position)+'</strong><small>Drag to turn</small></div>'+
      '<div class="field-crew" role="group" aria-label="Crew camera">'+groupButton+options+'</div></div>'+
      '</div></section></div>';
  }

  // Camera coordinates use the actual post under each actor, never the
  // order in which the players signed up. Include both boots and hat.
  function framing(model,index){
    const marks=watch.marks[model.place]||[];
    const crew=model.staff.map((p,i)=>marks[p.post??i]);
    const target=crew[index];
    const onScreen=target?[target]:crew;
    const midpoint=axis=>{
      const coords=onScreen.map(point=>point[axis]);
      return (Math.min(...coords)+Math.max(...coords))*.5;
    };
    const x=midpoint(0),y=midpoint(1),z=midpoint(2);
    const spread=Math.max(...onScreen.map(p=>Math.abs(p[0]-x)+.54));
    const depth=Math.max(...onScreen.map(p=>p[2]-z));
    // Approach from the worker's open side so the tool, face and bench
    // share the frame. Ease back to the straight-on group composition.
    const post=target?model.staff[index].post??index:-1;
    const angle=target?watch.bearings[model.place][post]:0;
    const bearing=viewpoints[model.place]?.[post]??Math.sign(angle)*Math.min(.64,(Math.PI-Math.abs(angle))*.59);
    return {crew,x,y,z,spread,depth,bearing,near:target?1:0};
  }
  function lens(model,index,previous,time){
    const goal=framing(model,index);
    // Cut between different sites. Ease within a site without a jump when
    // a player picks another member partway through a camera move.
    const before=previous?.place===model.place?previous.frame(time):null;
    const frame=t=>{
      if(!before||!t||t-time>=.38)return goal;
      const f=1-(1-(t-time)/.38)**3;
      const blended={crew:goal.crew};
      for(const key of ['x','y','z','spread','depth','bearing','near'])blended[key]=before[key]+(goal[key]-before[key])*f;
      return blended;
    };
    return {place:model.place,index,frame};
  }
  function camera(shot,aspect,time,pan,tilt){
    const {x,y,z,spread,depth,bearing,near,crew}=shot.frame(time);
    const f=Math.min(2.28,1.18+.76*aspect);
    const orbit=bearing+pan*.42+.043*Math.sin(time*.34);
    const radius=Math.max(f*(2.54-.66*near),spread*f/aspect*1.14)+depth;
    const pitch=.31+.18*tilt+.055*(1-near);
    const side=Math.sin(orbit),front=Math.cos(orbit);
    const rise=Math.sin(pitch),run=Math.cos(pitch);
    const forward=[-side*run,-rise,-front*run],right=[front,0,-side],up=[-side*rise,run,-front*rise];
    const eye=[x-forward[0]*radius,y+.81-forward[1]*radius,z-forward[2]*radius];
    function pick(u,v){
      let selected=-1,best=Infinity;
      crew.forEach(([a,b,c],i)=>{
        const dx=a-eye[0],dy=b+1-eye[1],dz=c-eye[2];
        const d=dx*forward[0]+dy*forward[1]+dz*forward[2];
        if(d<.3)return;
        const across=(u-.5)*2*aspect*d/f-dx*right[0]-dz*right[2];
        const height=(.5-v)*2*d/f-dx*up[0]-dy*up[1]-dz*up[2];
        const dist=(across/.59)**2+(height/1.12)**2;
        if(dist<1&&dist<best){best=dist;selected=i;}
      });
      return selected;
    }
    return {eye,forward,right,up,f,pick};
  }
  window.VacancyFieldWatch={panel,lineup,lens,camera};
})();
