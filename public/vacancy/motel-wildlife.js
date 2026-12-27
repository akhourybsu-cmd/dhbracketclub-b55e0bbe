// Courtyard wildlife shares the street mesh, reflection pass and paused clock.
// All the geometry of a crow is local to its feet. The joint's other three
// values carry its perch in world space, shared by body, head, feet and wings.
(() => {
  'use strict';
  const body=120,head=121,feet=122,wing=123,firefly=124;
  const coping=[-.04,.485,1.67],ladder=[-1.5,1.0285,1.72];

  // A paired flight always completes its current leg. Even if the player
  // turns around, the birds land before changing direction on the next leg.
  function flight(){
    const positions=new Float32Array(2);
    let last=0,elapsed=0,phase='pool',startled=false,delay=0,duration=0;
    function update(time,walker,reduced=false){
      if(!Number.isFinite(time))return false;
      const dt=Math.min(.16,time-last);
      last=time;
      if(reduced){
        positions.fill(0);
        phase='pool';
        elapsed=0;
        return false;
      }
      if(time<=0||dt<=0)return false;
      const d=walker&&!walker.room?Math.min(
        Math.hypot(walker.x-coping[0],walker.z-coping[2]),
        Math.hypot(walker.x-ladder[0],walker.z-ladder[2])
      ):Infinity;
      let flurry=false;
      elapsed+=dt;
      if(phase==='pool'){
        if(d>=2.65&&elapsed<16)return false;
        flurry=startled=d<2.65;
        phase='climb';
        delay=startled?.28:1.21;
        duration=startled?2.32:2.85;
        elapsed=dt;
      }else if(phase==='ridge'){
        // Leave more room for the landing than the launch. Hovering at the
        // edge of the trigger must never send the flock back and forth.
        if(d<3.35)elapsed=0;
        if(elapsed<(startled?2.45:6.3))return false;
        phase='return';
        delay=.83;
        duration=2.85;
        elapsed=dt;
      }
      for(let i=0;i<2;i++){
        const t=Math.max(0,Math.min(1,(elapsed-i*delay)/duration));
        positions[i]=phase==='climb'?t:1-t;
      }
      if(elapsed>=duration+delay){
        phase=phase==='climb'?'ridge':'pool';
        elapsed=0;
      }
      return flurry;
    }
    return {positions,update};
  }

  const shader=`
    if(joint>123.5){
      // Stagger the flashes. Scale both camera-facing halos around one point.
      float seed=pivot.x*3.7+pivot.z;
      float tick=seed+time*(1.24+.34*sin(seed));
      p+=vec3(.23*sin(tick),.14*cos(tick*1.33),.19*sin(.77*tick));
      n.xy*=.1+.9*smoothstep(-.36,.91,sin(seed*1.72+tick*1.94));
    }else{
      // The first crow goes up from the coping, the second from the ladder.
      // Rise ahead of forward travel to clear a fully planted garden. The
      // midpoint is above the festoon cable, even on a downstroke.
      float second=step(1.,pivot.y);
      float side=1.-2.*second;
      // The coping bird leads both ways. Equal progress means both have landed.
      bool climbing=flight.x>flight.y;
      float journey=mix(flight.x,flight.y,second);
      float along=smoothstep(0.,1.,journey);
      float lift=max(0.,sin(3.14159265*journey));
      float spread=smoothstep(0.,.32,lift);
      vec3 ridge=vec3(pivot.x+.89*side,2.212,-6.12);
      vec3 perch=mix(pivot,ridge,along);
      perch.y+=3.74*lift;
      float beat=sin(20.2*time+second*1.62);
      perch.y+=.031*spread*beat;

      float glance=sin(2.4*time+pivot.x)*cos(1.3*time);
      if(joint>122.5){
        // Fan the flight feathers from a folded position along the flank.
        float hand=sign(p.x);
        vec3 folded=vec3(hand*(.094+p.y-.217),.17+.51*p.z-.07*abs(p.x),.12-.68*abs(p.x));
        mat2 flap=rotate(hand*(.16+.94*beat));
        vec2 shoulder=vec2(.054*hand,.208);
        p.xy=shoulder+flap*(p.xy-shoulder);
        p=mix(folded,p,spread);
        n.xy=mix(vec2(hand,0.),flap*n.xy,spread);
      }else if(joint>121.5){
        p.y+=.094*spread;
        p.z-=.083*spread;
      }else if(joint>120.5){
        mat2 look=rotate(.66*glance*(1.-spread));
        p.xz=vec2(0.,.102)+look*(p.xz-vec2(0.,.102));
        n.xz=look*n.xz;
        p.y+=.013*glance-.058*spread;
        p.z+=.04*spread;
      }
      // Pitch into the climb, level out at the crest, then flare to land.
      float leg=climbing?journey:1.-journey;
      mat2 pitch=rotate(spread*(-.44*cos(3.14159265*leg)-.55*smoothstep(.79,.95,leg)));
      p.yz=vec2(.19,0.)+pitch*(p.yz-vec2(.19,0.));
      n.yz=pitch*n.yz;
      float heading=mix(-1.51,climbing?-3.028:.114,smoothstep(0.,.27,lift));
      mat2 turn=rotate(side*heading);
      p.xz=turn*p.xz;
      n.xz=turn*n.xz;
      p+=perch;
    }
  `;

  function crow({tube,quad,box},perch){
    const rig=joint=>[joint,...perch];
    const ink=0x19212e,blue=0x32445a,black=0x101720;
    function taper(a,b,r,s,colour,joint=body){
      tube(a,b,r,s,colour,6,0,rig(joint));
    }
    // Two facets of blue-black plumage, a wedge tail and an iridescent nape.
    taper([0,.185,-.17],[0,.18,0],.027,.106,ink);
    taper([0,.18,0],[0,.213,.117],.106,.066,black);
    taper([0,.171,-.043],[0,.247,.096],.08,.083,blue);
    quad([-.054,.18,-.07],[-.082,.133,-.325],[.082,.133,-.325],[.054,.18,-.07],black,0,rig(body));
    taper([0,.228,.09],[0,.304,.118],.077,.084,ink,head);
    taper([0,.304,.118],[0,.35,.111],.084,.043,black,head);
    taper([0,.288,.159],[0,.272,.31],.044,0,0x4d5260,head);
    for(const k of [-1,1]){
      box(.074*k,.303,.149,.016,.018,.018,0xf5be65,0,rig(head));
      box(.04*k,.052,0,.015,.1,.014,black,0,rig(feet));
      box(.04*k,.009,.005,.022,.018,.043,black,0,rig(feet));
      const feather=(a,b,c,d,colour)=>quad(
        ...[a,b,c,d].map(([x,y,z])=>[k*x,y,z]),colour,0,rig(wing),undefined,[0,1,0]);
      feather([.046,.206,.094],[.046,.206,-.108],[.31,.237,-.141],[.33,.24,.062],blue);
      // Open primaries overlap at the wrist and split at the tips.
      for(let i=0;i<5;i++){
        const x=.48+.091*Math.sin((i+1)*.65),z=.045-.058*i;
        feather([.26,.226,z+.026],[.26,.226,z-.038],
          [x-.012,.203,z-.092],[x,.203,z-.048],i%2?ink:black);
      }
    }
  }

  function build(kit,snapshot){
    if(snapshot.displaced||snapshot.interior)return;
    if(snapshot.sky!=='night'){
      crow(kit,coping);
      crow(kit,ladder);
    }
    if(snapshot.sky==='night'||snapshot.sky==='dusk'){
      // Along the pool and grass, well clear of the trail markers. Local
      // positions never advance the scenery's random stream or lamp budget.
      for(const [x,y,z] of [
        [-2.21,1.17,2.29],[-1.65,.88,2.73],[-2.54,.71,2.54],
        [2.58,1.29,2.06],[2.14,1.62,2.46],[2.37,.86,3.18],
        [-3.49,.95,8.82],[-3.63,1.11,8.17],[3.21,.87,8.5],[3.79,1.08,8.78],
        [-10.14,1.1,-.61],[-9.81,.74,-.86],[9.78,1.14,.18],[10.13,.83,.83],
      ]){
        const joint=[firefly,x,y,z];
        kit.glow(x,y,z,.26,0xa7b445,joint);
        kit.glow(x,y,z,.058,0xfffca4,joint);
      }
    }
  }
  window.VacancyMotelWildlife={build,shader,flight};
})();
