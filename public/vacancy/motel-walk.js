// A local walk through the model, independent of game time. Only the ordinary
// place button opens a service. Moving or arriving never sends a club action.
(() => {
  'use strict';
  const paths=window.VacancyMotelPaths;
  const distance=(a,b)=>Math.hypot(b.x-a.x,b.z-a.z);
  const start=()=>({...paths.start,yaw:0,stride:0,pace:0,route:[],goal:'',steps:0,facingDoor:false});
  const speed=1.55;
  const stride=.576;
  const near=p=>paths.stops.find(stop=>distance(stop,p)<1.26&&paths.clear(p,stop));
  // Shortest visible route through the corners of the expanded collision
  // shapes. Reuse the fixed edges for successive trips and arbitrary taps.
  let edges;
  function plan(origin,target){
    if(!paths.valid(origin)||!paths.valid(target))return [];
    if(paths.clear(origin,target))return [target];
    const corners=paths.corners;
    edges??=corners.map(a=>corners.map(b=>paths.clear(a,b)?distance(a,b):Infinity));
    const nodes=[...corners,target],end=corners.length;
    const costs=nodes.map(v=>paths.clear(origin,v)?distance(origin,v):Infinity);
    const prev=new Int16Array(nodes.length).fill(-1);
    const seen=new Set();
    while(seen.size<nodes.length){
      let i=-1;
      for(let j=0;j<nodes.length;j++){
        if(!seen.has(j)&&costs[j]<(i<0?Infinity:costs[i]))i=j;
      }
      if(i<0)return [];
      if(i===end){
        const route=[];
        for(;i>=0;i=prev[i])route.unshift(nodes[i]);
        return route;
      }
      seen.add(i);
      for(let j=0;j<nodes.length;j++){
        if(seen.has(j))continue;
        const d=j===end?(paths.clear(nodes[i],target)?distance(nodes[i],target):Infinity):edges[i][j];
        if(costs[i]+d<costs[j]){prev[j]=i;costs[j]=costs[i]+d;}
      }
    }
    return [];
  }
  function cancel(p){p.route=[];p.goal='';p.facingDoor=false;}
  function travel(p,target){
    const route=plan(p,target);
    p.facingDoor=false;
    p.route=route;
    p.goal=route.length?target.place||'':'';
    return route.length>0;
  }
  function advance(p,dx,dz,dt,reduced){
    let next=p;
    const strength=Math.hypot(dx,dz);
    const limit=Math.min(.16,dt)*speed;
    if(strength){
      cancel(p);
      const amount=limit/Math.max(1,strength);
      next=paths.move(p,dx*amount,dz*amount);
    }else if(p.route.length){
      const target=p.route[0],left=distance(p,target);
      if(left<=limit){
        next=target;
        p.route.shift();
        if(!p.route.length){
          p.facingDoor=!!p.goal;
          p.goal='';
        }
      }else{
        next=paths.move(p,(target.x-p.x)*limit/left,(target.z-p.z)*limit/left);
        if(dt&&distance(next,p)<.00001)cancel(p);
      }
    }
    const d=distance(p,next);
    if(d>.00001){
      const heading=Math.atan2(next.x-p.x,p.z-next.z);
      const turn=heading-p.yaw;
      p.yaw+=Math.atan2(Math.sin(turn),Math.cos(turn))*Math.min(1,dt*18);
      p.x=next.x;p.z=next.z;
      p.stride=(p.stride+d*2*Math.PI/stride)%(2*Math.PI);
    }
    p.pace=reduced?0:Math.min(1,Math.max(0,p.pace+(d>.00001?1:-1)*dt*10));
    // Every porch faces the road. Turn toward the counter after arriving
    // from the side, without steering the player during manual movement.
    if(p.facingDoor){
      const angle=Math.atan2(Math.sin(p.yaw),Math.cos(p.yaw));
      p.yaw=reduced?0:angle*Math.exp(-17*dt);
      if(Math.abs(p.yaw)<.02){p.yaw=0;p.facingDoor=false;}
    }
    p.steps+=d;
    if(p.steps>=stride/2){
      p.steps%=stride/2;
      return Math.abs(p.x)<2.5&&p.z<4?'puddle':'gravel';
    }
  }

  const icon=id=>'<svg aria-hidden="true" class="icon"><use href="#i-'+id+'"></use></svg>';
  const boots='<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><g fill="currentColor" stroke="none" transform="rotate(-18 12 12)"><path d="M4 13C.8 7 2.1 1 5.6 1c3.4 0 4.7 6.4 3.6 12zM4.4 15h5v1.4a2.5 2.5 0 0 1-5 0zM14 17c-1.2-5.8.4-12 3.7-12 3.4 0 4.3 6.4 1.5 12zM14 19h5v1.4a2.5 2.5 0 0 1-5 0z"/></g></svg>';
  const signs={'Motel office':['radio','Radio & Night Line'],Clinic:['plus','Shelter & recovery'],Courtyard:['leaf','Water & garden'],Diner:['meal','Food & supplies'],Garage:['tool','Van & equipment']};
  function prepare(host,person,ownCoat){
    const stage=host.closest('.map-stage');
    if(!person){
      stage.insertAdjacentHTML('beforeend','<button class="walk-open" type="button" data-action="walk">'+boots+' Walk</button>');
      return;
    }
    const stops=paths.stops.map(({place})=>{
      const [art,hint]=signs[place];
      return '<button type="button" data-walk-to="'+place+'">'+icon(art)+'<span>'+place+'<small>'+hint+'</small></span>'+icon('chevron')+'</button>';
    }).join('');
    stage.insertAdjacentHTML('beforeend','<section class="walk-stage" tabindex="-1" aria-label="Walk the motel grounds" aria-describedby="walk-guide">'+
      '<button class="walk-map" type="button" data-action="walk">'+icon('map')+' Map</button>'+
      (ownCoat?'':'<small class="walk-tour">With the motel guide</small>')+
      '<button class="walk-routes" aria-controls="walk-list" aria-expanded="false" type="button">'+icon('pin')+' Walk to…</button>'+
      '<div id="walk-list" hidden>'+stops+'</div>'+
      '<div class="walk-stick" aria-hidden="true"><i></i></div>'+
      '<p id="walk-guide"><span>Drag to walk or tap a building</span><span>WASD · Arrows · Click to walk</span></p>'+
      '<div class="walk-cue" aria-live="polite"></div></section>');
  }
  function bind(host,canvas,p,wake){
    const stage=host.closest('.map-stage').querySelector('.walk-stage');
    const el=q=>stage.querySelector(q);
    const stick=el('.walk-stick'),cue=el('.walk-cue'),guide=el('#walk-guide');
    const menu=el('#walk-list'),routes=el('.walk-routes');
    const abort=new AbortController();
    const on=(node,type,fn)=>node.addEventListener(type,fn,{signal:abort.signal});
    const pressed=new Set();
    let finger,axisX=0,axisZ=0,shown,dismissed=false,porch;
    function stopInput(){
      pressed.clear();
      finger=null;
      axisX=axisZ=0;
      stick.classList.remove('held');
      stick.style.removeProperty('--dx');stick.style.removeProperty('--dz');
    }
    function show(){
      // Keep the sound at the doorway until we have stepped well away.
      // A small margin avoids restarting the same room fade at its edge.
      const close=near(p);
      const audible=close||(porch&&distance(p,porch)<1.65?porch:null);
      if(audible!==porch){
        porch=audible;
        window.VacancyAudio?.location?.(porch?.place||'Motel walk');
      }
      const door=!p.route.length&&close;
      const next=p.route.length?'to '+p.goal:door?.place||'';
      guide.hidden=!!next||dismissed;
      if(shown===next)return;
      shown=next;
      if(door){
        cue.innerHTML='<button class="walk-enter" type="button" data-action="place" data-id="'+door.place+'">'+
          icon(signs[door.place][0])+'<span><small>Visit</small>'+door.place+'</span>'+icon('chevron')+'</button>';
      }else if(p.route.length){
        cue.innerHTML='<button type="button" class="walk-stop">'+boots+'<span><small>Stop walking</small>'+(p.goal||'On foot')+'</span>'+icon('close')+'</button>';
      }else cue.replaceChildren();
    }
    function setMenu(open){
      stopInput();
      if(open){cancel(p);show();wake();}
      menu.hidden=!open;
      routes.setAttribute('aria-expanded',String(open));
      if(open)menu.querySelector('button').focus({preventScroll:true});
      else routes.focus({preventScroll:true});
    }
    function go(target){
      if(!target)return;
      if(!travel(p,target)){
        cancel(p);show();wake();
        if(!cue.children.length){
          cue.textContent='Path blocked';
          shown='blocked';guide.hidden=true;
        }
        return;
      }
      dismissed=true;
      show();wake();
    }
    on(routes,'click',()=>setMenu(menu.hidden));
    on(menu,'click',e=>{
      const place=e.target.closest('button')?.dataset.walkTo;
      if(place){setMenu(false);go(paths.stops.find(s=>s.place===place));}
    });
    on(cue,'click',e=>{
      if(e.target.closest('.walk-stop')){cancel(p);show();wake();stage.focus({preventScroll:true});}
    });
    const keys={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1],
      a:[-1,0],d:[1,0],w:[0,-1],s:[0,1]};
    const key=e=>e.key.length===1?e.key.toLowerCase():e.key;
    on(document,'keydown',e=>{
      if(e.defaultPrevented||stage.closest('[inert],[hidden]')||e.metaKey||e.altKey||e.ctrlKey||e.isComposing)return;
      const k=key(e);
      if(k==='Escape'){
        e.preventDefault();
        if(!menu.hidden)setMenu(false);
        else el('.walk-map').click();
        return;
      }
      if(!menu.hidden)return;
      if(k==='e'&&!e.repeat&&el('.walk-enter')){
        e.preventDefault();el('.walk-enter').click();return;
      }
      if(!Object.hasOwn(keys,k))return;
      e.preventDefault();pressed.add(k);dismissed=true;wake();
    });
    on(document,'keyup',e=>pressed.delete(key(e)));
    on(window,'blur',stopInput);
    function drag(e){
      if(e.pointerId!==finger?.id)return;
      const dx=e.clientX-finger.x,dz=e.clientY-finger.y;
      const len=Math.hypot(dx,dz);
      if(!finger.stick&&len<7&&!finger.dragging)return;
      dismissed=true;finger.dragging=true;
      axisX=len<4?0:dx/Math.max(len,29);
      axisZ=len<4?0:dz/Math.max(len,29);
      stick.style.setProperty('--dx',axisX*22+'px');
      stick.style.setProperty('--dz',axisZ*22+'px');
      stick.classList.add('held');wake();
    }
    for(const target of [canvas,stick]){
      on(target,'pointerdown',e=>{
        if(!menu.hidden){setMenu(false);return;}
        if(!e.isPrimary||e.button!==0||finger)return;
        const rect=stick.getBoundingClientRect(),pad=target===stick;
        finger={id:e.pointerId,stick:pad,x:pad?rect.x+rect.width/2:e.clientX,y:pad?rect.y+rect.height/2:e.clientY};
        target.setPointerCapture(e.pointerId);
        drag(e);
      });
      on(target,'pointermove',drag);
      on(target,'pointerup',e=>{
        if(finger?.id!==e.pointerId)return;
        if(!finger.dragging&&!finger.stick){
          const r=canvas.getBoundingClientRect();
          const hit=window.VacancyStreetRenderer.trailCamera(canvas.width/canvas.height,p)
            .target((e.clientX-r.x)/r.width,(e.clientY-r.y)/r.height);
          if(hit){
            const door=paths.stops.find(s=>distance(s,hit)<1.4);
            go(door||hit);
          }
        }
        stopInput();
      });
      on(target,'lostpointercapture',e=>{if(finger?.id===e.pointerId)stopInput();});
    }
    show();
    return {
      moving:()=>!!(pressed.size||axisX||axisZ||p.route.length||p.pace||p.facingDoor),
      update(dt,reduced){
        let x=axisX,z=axisZ;
        for(const k of pressed){x+=keys[k][0];z+=keys[k][1];}
        const step=advance(p,x,z,dt,reduced);
        if(step)window.VacancyAudio?.step?.(step);
        show();
      },
      pause:stopInput,
      dispose(){stopInput();abort.abort();}
    };
  }
  window.VacancyWalk={start,plan,near,advance,travel,prepare,bind};
})();
