// The dispatch and the report supply the cast. This is distance-based
// playback, so a skipped frame or a saved camera still uses the same pose.
(() => {
  'use strict';
  const clamp=p=>Math.min(1,Math.max(0,p));
  const tau=2*Math.PI;
  const stride=1.02; // Metres per full cycle in neighbors-model.js.
  const dx=1.03,dz=5.6,yardLength=Math.hypot(dx,dz),roadLength=10;

  // Leave the loading bay in pairs behind the lead. Each row looks through
  // the gaps in the previous one, even with all five coats on the screen.
  const ranks=[
    [],
    [[0,0]],
    [[-.41,.13],[.41,-.13]],
    [[0,.3],[-.77,-.23],[.77,-.23]],
    [[.26,.39],[-.79,.34],[.83,-.36],[-.27,-.37]],
    [[0,.39],[-.98,.33],[.98,.33],[-.49,-.39],[.49,-.39]]
  ];
  // Ease only at the motel threshold. The crew crosses the cut between
  // the lot and the county road without braking, on the same foot.
  const ramp=.13;
  function yardFraction(t){
    return (t<ramp?t*t/(2*ramp):t-ramp/2)/(1-ramp/2);
  }

  // The cistern detail never crosses the highway. Round the diner porch
  // in a quarter circle, then walk straight up to the pool ladder.
  function cisternPath(p,home){
    const radius=2.66,bend=radius*Math.PI/2;
    const length=bend+1.21;
    const edge=Math.min(p,1-p);
    const eased=yardFraction(edge*2)/2;
    const travelled=(p<.5?eased:1-eased)*length;
    const distance=home?length-travelled:travelled;
    const angle=Math.min(distance,bend)/radius;
    return {
      x:-3.52+radius*Math.sin(angle),
      z:4.79+radius*Math.cos(angle)-Math.max(0,distance-bend),
      heading:Math.PI/2-angle+(home?Math.PI:0),
      pace:clamp(2*edge/ramp),travelled,
    };
  }

  function create(trip){
    const {home}=trip,sign=home?-1:1;
    const local=trip.missionId==='cistern';
    const models=trip.people.slice(0,5).map(({coat,tool})=>({coat,tool}));
    const poses=new Float32Array(20),motion=new Float32Array(10);
    const n=models.length;
    const tracks=models.map((_,i)=>{
      const [side,front]=ranks[n][i];
      const lane=n===1?0:i%2?-.4:.4;
      // Offset the far file a little to keep faces separated in profile.
      const along=((n-1)/2-i)*.635+lane*.3;
      return {side,front,lane,along,phase:i*2.37};
    });
    const greeter=models.findIndex(m=>!['crate','cloth','battery','rest'].includes(m.tool));

    function path(yard,p){
      if(local)return cisternPath(p,home);
      const out=home?1-p:p;
      const t=yard?yardFraction(out):p;
      const metres=yard?yardLength*t:roadLength*p;
      const travelled=home?(yard?roadLength+yardLength-metres:metres):
        (yard?metres:yardLength+metres);
      return {
        x:yard?-.95+dx*t:sign*roadLength*(t-.5),z:yard?3.45+dz*t:0,
        heading:yard?Math.atan2(sign*dx,-sign*dz):sign*Math.PI/2,
        pace:yard?clamp(out/ramp):1,travelled,
      };
    }

    function update(stage,progress){
      const yard=stage==='grounds',p=clamp(progress);
      const {x,z,heading,pace,travelled}=path(yard,p);
      for(let i=0;i<n;i++){
        const {side,front,lane,along,phase}=tracks[i];
        poses[i*4]=x+(yard?side:sign*along);
        poses[i*4+1]=z+(yard?sign*front:lane);
        poses[i*4+2]=heading;
        poses[i*4+3]=(phase+tau*travelled/stride)%tau;
        motion[i*2]=pace;
        // One free hand signals the office as the crew comes home.
        motion[i*2+1]=yard&&home&&i===greeter&&p>.61?Math.sin(Math.PI*(p-.61)/.39)**2:0;
      }
    }

    function camera(stage,progress,aspect){
      const yard=stage==='grounds',p=clamp(progress);
      const {x,z}=path(yard,p);
      // Crane over the pool ladder on the way home. From the roadside,
      // include the destination signs and keep leading feet above the HUD.
      const ease=p*p*(3-2*p);
      const eye=local?
        [x+sign*(home?.25+.42*ease:.7-.44*ease),2.38+.63*(home?1-ease:ease),z+3.68]:
        yard?
        [x+sign*(.16+.32*ease),1.94+(home?.92:.34)*ease,z+sign*(3.73+(home?-.2:.28)*ease)]:
        [x+sign*(1.55-.49*ease),1.94-.27*ease,4.55-.33*ease];
      const ax=x-eye[0],ay=(yard?.55:1.04-.03*(n-1))-eye[1],az=z-eye[2];
      const d=Math.hypot(ax,ay,az),h=Math.hypot(ax,az);
      const forward=[ax/d,ay/d,az/d],right=[-az/h,0,ax/h];
      const up=[-right[2]*forward[1],h/d,right[0]*forward[1]];
      // Keep room above and below for the two bands of the journey HUD.
      const halfWidth=yard?[.46,.46,.86,1.22,1.31,1.45][n]:.49+.325*(n-1);
      const f=Math.min(yard?2.82:2.21,(d-.55)*Math.max(.01,aspect)*.9/halfWidth);
      return {eye,forward,right,up,f};
    }
    return {models,poses,motion,update,camera};
  }
  window.VacancyJourneyMotion={create};
})();
