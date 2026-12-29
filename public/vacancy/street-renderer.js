// Bellwether street camera. One canvas, one mesh and one material atlas.
// World units are metres. Y points up, +Z faces the parking lot.
(() => {
  'use strict';
  // On 16-bit fragment hardware the two sun edges must round to
  // distinct values. A zero-width smoothstep produces invalid sky colors.
  const precision = `
    #ifdef GL_FRAGMENT_PRECISION_HIGH
      precision highp float;
    #else
      precision mediump float;
    #endif
  `;
  const vertex = `
    attribute vec3 position, normal, paint;
    attribute vec2 uv;
    attribute vec4 moving;
    attribute float surface;
    uniform vec3 eye, right, up, forward;
    uniform vec2 lens;
    uniform float time, mirror, water;
    uniform vec4 walker;
    uniform float walking, workLight;
    uniform vec4 neighbor[5];
    uniform vec2 activity[5];
    uniform vec2 flight;
    uniform vec2 sun;
    varying vec3 vColor, world;
    varying vec3 lightCoord;
    varying vec2 vUV;
    varying float material, distanceZ, cutaway;
    mat2 rotate(float angle) {
      float c=cos(angle), s=sin(angle);
      return mat2(c,s,-s,c);
    }
    void main(){
      vec3 p = position, n = normal, pivot = moving.yzw;
      float joint=moving.x;
      cutaway=1.-step(20.5,joint);
      if(joint>=119.5){
        ${window.VacancyMotelWildlife?.shader||''}
      }else if(joint>=20.5){
        ${window.VacancyNeighborsModel?.shader||''}
      }else if(joint>11.5){
        ${window.VacancyWalkerModel?.shader||''}
      } else if(joint>0.5){
        if(joint<1.5){ // extraction fan
          mat2 r=rotate(time*2.);
          p.xy=pivot.xy+r*(p.xy-pivot.xy);
          n.xy=r*n.xy;
        } else if (joint<2.5){ // laundry tethered to a wire
          float h=max(0.,pivot.y-p.y);
          p.z+=h*(.18+.23*sin(time*2.9+p.x*4.));
          p.x+=h*.06*sin(time*3.2+p.z);
        } else if (joint<3.5){ // porch light on its chain
          mat2 r=rotate(.09*sin(time*1.72+pivot.x));
          p.xy=pivot.xy+r*(p.xy-pivot.xy);
        } else if (joint<4.5){
          p.x+=max(0.,p.y-pivot.y)*.042*sin(2.*time+pivot.x);
        } else if (joint<5.5){ // hot chimney exhaust
          float a=fract(time*.18+pivot.x);
          p.y+=a*2.0;
          p.x+=a*a*1.2+sin(time*1.1+pivot.y)*.1;
        } else if (joint<6.5){
          p.y+=.024*sin(time*2.0);
        } else if (joint<7.5){ // resident looking over the lot
          p.xz=pivot.xz+rotate(.42*sin(time*.78))*(p.xz-pivot.xz);
          p.y+=.024*sin(time*2.0);
        } else if (joint<8.5) { // the ferry rises and rolls about the waterline
          mat2 roll=rotate(.022*sin(time*1.26));
          p.yz=pivot.yz+roll*(p.yz-pivot.yz);
          n.yz=roll*n.yz;
          p.y+=.063*sin(time*1.53);
          p.x+=.083*sin(time*.87);
        } else if (joint>10.5){ // Bob waves as the headlights pass.
          float wave=sin(time*5.3);
          mat2 hinge=rotate(.37*wave);
          p.xy=pivot.xy+hinge*(p.xy-pivot.xy);
          n.xy=hinge*n.xy;
          p.y+=.024*sin(time*2.);
        } else { // Arms and their tools share a shoulder joint.
          ${window.VacancyShiftWatch?.shader||''}
          p.y+=.024*sin(time*2.);
        }
      }
      #ifdef SILHOUETTE
      // Reuse the exact posed limbs, packs and props on the wet ground.
      gl_Position=vec4((p.xz-p.y*sun)/16.,0.,1.);
      return;
      #endif
      if(surface>5.5) {
        p.xy+=normal.xy; // lighting on a fixed pane of glass
      } else if(surface>3.5) {
        // Light spill and vapor are camera-facing, depth-tested quads.
        p+=right*normal.x+up*normal.y;
      }
      world=p;
      lightCoord=vec3(.5+(p.xz-p.y*sun)/32.,.07);
      p.y=water+(p.y-water)*mirror;
      if(water>0.&&mirror<0.){
        p.x+=.052*sin(7.*p.y+time*2.+p.z)*sin(p.y*5.7+p.x*.77);
      }
      vec3 d=p-eye;
      float z=dot(forward,d);
      gl_Position=vec4(dot(right,d)*lens.x,dot(up,d)*lens.y,z*1.002-.20,z);
      vColor=paint;
      if(surface<.5) {
        vec3 light=normalize(vec3(sun.x,1.,sun.y));
        float direct=clamp(dot(n,light),0.,1.);
        lightCoord.z+=.1*(1.-direct);
        vColor*=vec3(.65,.705,.76)+n.y*.15+direct*vec3(.52,.405,.255);
        // Pick out the edges of coats and packs against dark siding.
        if(joint>12.5 && joint<119.5){
          float rim=1.-clamp(abs(dot(n,normalize(eye-p))),0.,1.);
          vColor+=vec3(.19,.15,.083)*rim*rim*max(.0,n.y+.45);
        }
        // Reflected lantern light on faces, tools and sleeves. Leave the
        // far bank dark enough to keep each worker's silhouette legible.
        if(workLight>0. && joint>=6. && joint<10.5){
          float bounce=max(.0,dot(n,normalize(eye-p)));
          vColor+=workLight*(.34+.66*bounce)*(vColor+.06)*vec3(1.32,.83,.51);
        }
      }
      vUV=uv;
      distanceZ=z;
      material=surface;
    }`;
  const fragment = `
    precision highp float;
    varying vec3 vColor, world;
    varying vec3 lightCoord;
    varying vec2 vUV;
    varying float material, distanceZ, cutaway;
    uniform float mirror, time, night, amber, water, fogStart;
    uniform vec4 walker;
    uniform float onFoot;
    uniform vec3 waypoint;
    uniform vec4 ripples[2];
    uniform sampler2D atlas, grain, shadows;
    uniform vec3 keyLight;
    uniform vec4 setting;
    uniform vec3 haze;
    uniform vec3 lamps[4];
    float noise(vec2 p){ return texture2D(grain, p).r-.5; }
    float splash(vec4 print){
      float age=clamp((time-print.z)*2.,0.,1.);
      float radius=length(world.xz-print.xy);
      float wave=abs(radius-.072-.43*age);
      return print.w*(1.-age)*(1.-smoothstep(.008,.039,wave));
    }
    vec2 occluded(vec2 offset){
      // Fetch the static height and the moving silhouette together.
      vec3 h=texture2D(shadows,lightCoord.xy+offset*setting.z).rgb;
      float gap=dot(h.rg,vec2(255.,1.))/16.-world.y-lightCoord.z;
      return vec2(smoothstep(.0,.22,gap),h.b);
    }
    vec2 castShade(){
      vec2 edge=abs(lightCoord.xy-.5);
      float limit=max(edge.x,edge.y);
      if(setting.z<=0. || limit>=.5)return vec2(0.);
      vec2 shade=occluded(vec2(-.7,.34))+occluded(vec2(.7,-.34))+
        occluded(vec2(.34,.7))+occluded(vec2(-.34,-.7));
      return .25*shade*(1.-smoothstep(.43,.5,limit));
    }
    // Intersect the ray to the nearest side window with the glazing. Its
    // casing, bars and sill leave softened bands on the actual room geometry.
    float windowLight(){
      float wall=(4.2-world.x*setting.w);
      float z=mod(world.z+wall*.36+1.29+1.77,3.54)-1.77;
      float h=world.y+wall*(.74-.25*amber);
      float edge=min(1.24-abs(z),1.34-abs(h-2.11));
      float muntin=min(abs(mod(z+.311,.622)-.311),abs(h-2.26));
      return smoothstep(-.12,.09,edge)*(.28+.72*smoothstep(.0,.095,muntin))*
        (1.-smoothstep(2.8,5.85,wall));
    }
    void main(){
      vec3 c=vColor;
      float alpha=1.;
      // Cut away only the foreground between the player and the lens.
      // Keep the pavement, passing people and their handheld props intact.
      if(onFoot==1. && cutaway>.5 && world.y>.1 && world.z>walker.y+.42){
        float behind=world.z-walker.y;
        if(abs(world.x-walker.x)<.57+.28*behind && world.y>behind*.46-.31)discard;
      }
      float wet=noise(world.xz*vec2(.006,.014));
      if (material>3.5) {
        float v=max(0.,1.-length(vUV));
        if(material<4.5 || material>5.5){
          alpha=v*v*(.29+.22*night+.02*sin(time*4.+world.x));
        }else{
          alpha=v*.24*sin(3.14159*fract(time*.18+vColor.r));
          c=vec3(.8,.84,.78);
        }
      }else if (material>2.5) {
        // Broad wet patches let the mirrored geometry show through the gravel.
        float stone=noise(world.xz*.62);
        float dry=smoothstep(-.13,.12,wet+stone*.2+noise(world.xz*.003)*.7);
        c+=dry*.055+stone*.11;
        c*=texture2D(atlas,vUV).r;
        if(water>0.) {
          float waves=noise(world.xz*vec2(.004,.044)+time*vec2(.002,.01));
          c+=smoothstep(.17,.39,waves)*vec3(.35,.52,.52);
          alpha=.58+.21*waves;
        }else alpha=mix(.55,.94,dry);
        // Rings expand where the eaves drip onto the apron.
        vec2 lot=world.xz*vec2(.55,.66);
        float cycle=fract(time*.47+dot(floor(lot),vec2(.33,.17)));
        float radius=length(fract(lot)-.5);
        float ring=1.-smoothstep(.0,.024,abs(radius-.38*cycle));
        c+=vec3(.22,.24,.25)*ring*(1.-cycle)*(water>0.?1.:1.-dry);
        if(onFoot==1. && time>0.){
          c+=vec3(.42,.55,.6)*(1.-dry)*(splash(ripples[0])+splash(ripples[1]));
        }
      }else if(material>1.5){
        c=texture2D(atlas,vUV).rgb;
      }
      // Project the trail onto wet asphalt outside and dry floors indoors.
      if(waypoint.z>.5 && ((onFoot==1. && material>2.5 && material<3.5) ||
         (onFoot==2. && material<.5 && world.y<.04))){
          vec2 leg=waypoint.xy-walker.xy;
          float remaining=length(leg);
          vec2 along=leg/max(.001,remaining);
          vec2 delta=world.xz-walker.xy;
          float ahead=dot(delta,along);
          float across=dot(delta,vec2(-along.y,along.x));
          float tread=abs(fract((remaining-ahead)/.44)-.5);
          float marks=(1.-smoothstep(.09,.18,tread))*(1.-smoothstep(.042,.075,abs(across)));
          marks*=smoothstep(.19,.45,ahead)*(1.-smoothstep(2.3,3.9,ahead))*step(ahead,remaining);
          float aim=1.-smoothstep(.02,.048,abs(length(delta-leg)-.2));
          c+=vec3(1.,.69,.31)*(.87*marks+.73*aim);
      }
      if(material<.5 || (material>2.5 && material<3.5)){
        vec2 surfaceUV=vec2(world.x+world.z,world.y+world.z*.12);
        float fleck=noise(surfaceUV*.31);
        c*=1.+.14*fleck+.14*noise(surfaceUV*.034);
        if(setting.x>.5){
          c*=mix(vec3(.94,.91,.89),vec3(.59,.62,.71),night);
          if(setting.x>1.5){
            vec3 shaft=mix(vec3(1.,.71,.32),vec3(.29,.5,.79),night);
            c+=shaft*windowLight()*(.41+.16*amber)*(c+.22);
          }
        }else{
          vec2 cover=castShade();
          float shadow=cover.x;
          vec3 cool=mix(vec3(.59,.72,.84),vec3(.45,.53,.79),amber);
          if(material>2.5 && setting.y>.5){
            shadow=max(shadow,cover.y);
            c*=1.-.22*cover.y;
          }
          c*=mix(keyLight,mix(cool,vec3(.27,.41,.55),night*(1.-amber)),shadow);
          if(world.y<.1 && setting.y>.5){
            // Warm pooled light below the hanging strand and guest room windows.
            float cord=max(0.,1.-dot(world.xz*vec2(.25,.55),world.xz*vec2(.25,.55)));
            c+=night*vec3(.16,.11,.043)*cord;
          }
        }
        // Shade the strip of siding under the long eaves.
        if(material<.5){
          c*=.75+.25*smoothstep(0.,.45,world.y);
        }
        for (int i=0; i<4; i++){
          vec3 diff=world-lamps[i];
          float light=max(0.,1.-dot(diff,diff)*.10);
          c+=light*light*(.34+.85*night)*vec3(.48,.262,.079)*(c+.39);
        }
      }
      if(onFoot>.5 && material<3.5){
        vec3 lamp=vec3(walker.x,.86,walker.y)-world;
        c+=vec3(.51,.31,.12)*night*max(0.,1.-.13*dot(lamp,lamp))*(c+.34);
      }
      float fog=smoothstep(12.,49.,distanceZ-fogStart);
      if(setting.x<.5){
        // Cool mist stays low over the hills, behind the motel.
        float depth=max(-world.z,abs(world.x)*.77);
        float veil=smoothstep(8.,24.,depth)*(.57-.25*smoothstep(.8,7.,world.y));
        fog=max(fog,veil);
      }
      c=mix(c,haze,fog*.93);
      if(mirror<0.) c=mix(c,vec3(.24,.32,.33),.28)+wet*.075;
      gl_FragColor=vec4(c,alpha);
    }`;
  const skyVS = `
    attribute vec2 coord;
    varying vec2 screen;
    void main(){screen=coord;gl_Position=vec4(coord,0.,1.);}
  `;
  const skyFS = `
    ${precision}
    varying vec2 screen;
    uniform vec3 haze, forward, up, right;
    uniform vec2 lens, sun;
    uniform float night, amber, time;
    uniform sampler2D grain;
    void main(){
      vec3 d=normalize(forward+right*screen.x/lens.x+up*screen.y/lens.y);
      vec2 uv=vec2(d.x,abs(d.y));
      float height=mix(.31,.115,max(night,amber));
      // Keep both disks within the gap between the two walking controls.
      vec3 light=normalize(vec3(.044*sign(sun.x),height,-1.));
      vec3 arc=vec3(d.x,abs(d.y),d.z)-light;
      float r=length(arc*vec3(1.,1.16,1.));
      vec2 wind=vec2(time*.00056,0.);
      float clouds=texture2D(grain,uv*vec2(.06,.29)+wind).r;
      clouds+=.47*texture2D(grain,uv*vec2(.11,.7)+wind*1.72).r;
      vec3 zenith=mix(vec3(.15,.47,.62),vec3(.033,.085,.21),night);
      vec3 c=mix(haze,zenith,smoothstep(.01,.27-.1*max(night,amber),uv.y));
      float cirrus=smoothstep(.82,1.24,clouds)*smoothstep(.014,.08,uv.y);
      c+=vec3(.16,.11,.09)*(clouds-.59)*(1.-.72*night);
      c+=vec3(.15,.095,.067)*cirrus*(1.-night);
      vec2 star=uv*93.;
      float glint=texture2D(grain,(floor(star)+.5)/256.).r;
      c+=vec3(.85,.91,1.)*night*step(.964,glint)*(1.-smoothstep(.0,.24,length(fract(star)-.5)));
      c+=mix(vec3(1.,.59,.22),vec3(.37,.6,.87),night*(1.-amber))*(.48*exp(-8.*r)+.51*exp(-25.*r));
      float maria=smoothstep(.68,1.1,clouds)*night*(1.-amber);
      vec3 disc=vec3(1.,.976,.84)-maria*vec3(.12,.095,.025);
      c=mix(c,disc,1.-smoothstep(.028,.032,r));
      c*=1.-dot(screen,screen)*.075;
      gl_FragColor=vec4(c,1.);
    }`;
  const unit = v => {const l=Math.hypot(...v)||1;return v.map(x=>x/l);};
  const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  // The three fixed-heading lenses use the GPU's basis for world markers.
  function projection(eye,forward,up,f,aspect){
    return (x,y,z)=>{
      const dy=y-eye[1],dz=z-eye[2];
      const k=.5*f/(dy*forward[1]+dz*forward[2]);
      return [.5+k*(x-eye[0])/aspect,.5-k*(up[1]*dy+up[2]*dz)];
    };
  }
  // Keep the aerial lens steady so the hit targets never move under a thumb.
  function districtCamera(aspect) {
    // A steeper view on narrow phones spreads the streets vertically.
    // The signs and renderer both use this projection, including after rotation.
    const portrait=Math.min(1,Math.max(0,(1.16-aspect)/.64));
    const eye=[0,19+3*portrait,18-6*portrait],forward=unit([0,-eye[1],-eye[2]]);
    const right=[1,0,0],up=cross(right,forward),f=Math.min(2.72,(2.18+.29*portrait)*aspect);
    const project=projection(eye,forward,up,f,aspect);
    return {eye,forward,right,up,f,project};
  }
  function roomCamera(aspect,person,tilt=0,from=null,progress=1){
    const {x,z}=person;
    const eye=[Math.max(-1.85,Math.min(1.85,x*.78)),2.57,z+3.95];
    let aim=-1.63+tilt*.42;
    let f=Math.min(2.23,Math.max(1.12,1.98*aspect));
    if(from){
      // Follow the aisle in towards the selected bay.
      // The office has higher signs. In the other rooms keep both the
      // clerk and the low CLOSED / REPAIRS signs in frame.
      const office=person.room==='Motel office';
      const blend=(a,b)=>a+(b-a)*progress;
      eye[0]=blend(from.eye[0],(person.counter-1)*2.25);
      eye[1]=blend(from.eye[1],office?2.2:2.06);
      eye[2]=blend(from.eye[2],1.12);
      aim=blend(-5.3*from.forward[1]/from.forward[2],office?-1.02:-1.39);
      f=blend(from.f,Math.min(2,2.03*aspect));
    }
    const forward=unit([0,aim,-5.3]);
    const right=[1,0,0],up=cross(right,forward);
    const project=projection(eye,forward,up,f,aspect);
    function target(u,v){
      const offset=(1-2*v)/f;
      const ray=[(2*u-1)*aspect/f,forward[1]+up[1]*offset,forward[2]+up[2]*offset];
      const desk=(-1.1-eye[2])/ray[2];
      const across=eye[0]+desk*ray[0],height=eye[1]+desk*ray[1];
      if(height>.08&&height<2.6&&Math.abs(across)<3.38){
        return {station:Math.max(0,Math.min(2,Math.round(across/2.25)+1))};
      }
      if(ray[1]>=-.04||height>0)return null;
      const t=-eye[1]/ray[1];
      return {x:eye[0]+t*ray[0],z:eye[2]+t*ray[2]};
    }
    return {eye,forward,right,up,f,target,project};
  }
  // One per renderer, not per panel. A snapshot can remount the same room
  // while the lens moves. A new selection starts at the last displayed view.
  function counterLens(){
    let room,counter,start,from,current,settledAspect;
    return (aspect,p,time,freeze)=>{
      if(!p?.room||!Number.isInteger(p.counter)||p.counter<0||p.counter>2){
        // Restore the ordinary camera and its floor hit tests immediately.
        current=from=null;
        return null;
      }
      if(!current||room!==p.room||counter!==p.counter){
        from=current&&room===p.room?current:roomCamera(aspect,p);
        room=p.room;
        counter=p.counter;
        start=time;
        settledAspect=null;
      }
      if(settledAspect===aspect)return current;
      const t=freeze||settledAspect?1:Math.min(1,Math.max(0,(time-start)/.32));
      if(t===1)settledAspect=aspect;
      current=roomCamera(aspect,p,0,from,t*t*(3-2*t));
      return current;
    };
  }
  function trailCamera(aspect,person){
    if(person.room)return roomCamera(aspect,person);
    const {x,z}=person;
    // A higher angle near roofs keeps the paths along the back of both
    // wings readable. North always stays up on the stick and keyboard.
    const rise=Math.min(1,Math.max(0,(Math.abs(x)-2.7)*.95))*Math.min(1,Math.max(0,z+1.1),Math.max(0,3.6-z));
    const eye=[x,3.24+rise*2.3,z+3.94-rise*1.6];
    // Open up the skyline on wider phones and desktops. Keep the steeper
    // view along the wings, where looking over the roof matters more.
    const wide=Math.min(1,Math.max(0,(aspect-.55)/.9));
    const forward=unit([0,1.03+.53*wide*(1-rise)-eye[1],z-eye[2]-.46]);
    const right=[1,0,0],up=cross(right,forward);
    const f=Math.min(1.34+.39*wide+.15*rise,1.04+.55*aspect);
    // Inverse perspective for tapping the ground in a portrait or wide lens.
    function target(u,v){
      const offset=(1-2*v)/f;
      const ray=[(2*u-1)*aspect/f,forward[1]+up[1]*offset,forward[2]+up[2]*offset];
      const stop=window.VacancyMotelPaths.pick(eye,ray);
      if(stop)return stop;
      if(ray[1]>=-.04)return null;
      const t=-eye[1]/ray[1];
      return {x:x+t*ray[0],z:eye[2]+t*ray[2]};
    }
    return {eye,forward,right,up,f,target,project:projection(eye,forward,up,f,aspect)};
  }
  function camera(model,aspect,time,pan,tilt,entry,person){
    if(model.walk)return trailCamera(aspect,person);
    if(model.interior)return roomCamera(aspect,{x:pan*2.35,z:1.6},tilt);
    if(model.lens==='district')return districtCamera(aspect);
    const room=model.lens==='indoor';
    const orbit=(model.angle||0)+pan*(room?.39:.7)+Math.sin(time*.25)*.036+entry*.11;
    const radius=(room?8.6:12.25)+entry*(room?.83:1.75);
    const eye=[radius*Math.sin(orbit),(room?2.4:3.35)+tilt*(room?1.16:2.35)+entry*(room?.46:1.15),radius*Math.cos(orbit)];
    const aim=room?[pan*.76,1.9+tilt*.52,0]:
      [pan*1.3,2.22-Math.min(.44,Math.max(0,aspect-.92)*.68)+tilt*.6,-.25];
    const forward=unit(aim.map((component,i)=>component-eye[i]));
    const right=unit(cross(forward,[0,1,0])),up=cross(right,forward);
    const f=room?Math.max(1.4,Math.min(2.4,1.85*aspect)):Math.min(2.31,1.61*aspect);
    return {eye,forward,right,up,f};
  }

  function create(canvas) {
    const gl=canvas.getContext('webgl',{alpha:false,antialias:true,powerPreference:'low-power',preserveDrawingBuffer:false});
    if(!gl) return null;
    function program(vs,fs) {
      const p=gl.createProgram();
      for(const [type,source] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
        const s=gl.createShader(type);
        gl.shaderSource(s,source); gl.compileShader(s);
        if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
        gl.attachShader(p,s); gl.deleteShader(s);
      }
      gl.linkProgram(p);
      if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
      const u={};
      ['water','eye','right','up','forward','lens','time','mirror','night','amber','haze','atlas','grain','lamps[0]',
        'sun','keyLight','setting','shadows','ripples[0]','workLight',
        'fogStart','walker','walking','onFoot','waypoint','neighbor[0]','activity[0]','flight'].forEach(key=>u[key]=gl.getUniformLocation(p,key));
      gl.useProgram(p);
      gl.uniform1i(u.grain,1);
      gl.uniform1i(u.shadows,2);
      return {p,u};
    }
    const sky=program(skyVS,skyFS), scene=program(vertex,fragment);
    const vertices=gl.createBuffer(), quad=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,quad);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
    const coord=gl.getAttribLocation(sky.p,'coord');
    const attributes = ['position','normal','paint','uv','surface','moving'].map((name,i)=>({
      loc:gl.getAttribLocation(scene.p,name),size:[3,3,3,2,1,4][i],offset:[0,3,6,9,11,12][i]*4,
    }));
    // A small mipmapped, seeded noise texture keeps distant materials from sparkling.
    const grain=gl.createTexture(), atlas=gl.createTexture();
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D,grain);
    let seed=1942;
    const pixels=Uint8Array.from({length:256*256},()=>{seed=seed*16807%2147483647;return seed%256;});
    gl.texImage2D(gl.TEXTURE_2D,0,gl.LUMINANCE,256,256,0,gl.LUMINANCE,gl.UNSIGNED_BYTE,pixels);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D,atlas);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    const lighting=window.VacancyStreetLighting;
    const shadow=lighting.shadowMap(gl,program,vertex);
    const trail=new Float32Array(8);
    let model,rig;
    function load(snapshot) {
      trail.fill(0);
      model=window.VacancyStreetModels.build(snapshot);
      rig=lighting.rig(snapshot);
      gl.bindBuffer(gl.ARRAY_BUFFER,vertices);
      gl.bufferData(gl.ARRAY_BUFFER,model.mesh,gl.STATIC_DRAW);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,model.painting);
      gl.generateMipmap(gl.TEXTURE_2D);
      if(!rig.room)shadow?.project(vertices,0,model.ground,rig.sun);
      model.mesh=null;
      model.painting=null;
    }

    const focus=counterLens();
    function draw(time,pan,tilt,entry,person,crowd,flight,footfall,shot,tracking,freeze) {
      const aspect=canvas.width/canvas.height;
      const {night,amber,lights,ground,solids,total}=model;
      function pose(u){
        gl.uniform1f(u.time,time);
        if(model.walk){
          gl.uniform4f(u.walker,person.x,person.z,person.yaw,person.stride);
          gl.uniform1f(u.walking,person.pace);
        }else gl.uniform4f(u.walker,0,0,0,0);
        if(crowd){
          gl.uniform4fv(u['neighbor[0]'],crowd.poses);
          gl.uniform2fv(u['activity[0]'],crowd.motion);
          gl.uniform2fv(u.flight,flight);
        }
      }
      if(rig.motel && ground>model.actors){
        shadow?.project(vertices,model.actors,ground-model.actors,rig.sun,pose);
      }
      gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
      const counter=focus(aspect,model.walk?person:null,time,freeze);
      const view=tracking||counter||(shot?window.VacancyFieldWatch.camera(shot,aspect,time,pan,tilt)
        :camera(model,aspect,time,pan,tilt,entry,person));
      const {eye,forward,right,up,f}=view;
      function uniforms({p,u}) {
        gl.useProgram(p);
        gl.uniform2f(u.lens,f/aspect,f);
        gl.uniform3fv(u.forward,forward);gl.uniform3fv(u.right,right);gl.uniform3fv(u.up,up);
        gl.uniform1f(u.night,night);
        gl.uniform1f(u.amber,amber);gl.uniform3fv(u.haze,rig.haze);
        gl.uniform2fv(u.sun,rig.sun);
      }
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      uniforms(sky);
      gl.uniform1f(sky.u.time,time);
      gl.bindBuffer(gl.ARRAY_BUFFER,quad);
      gl.enableVertexAttribArray(coord);
      gl.vertexAttribPointer(coord,2,gl.FLOAT,false,0,0);
      gl.drawArrays(gl.TRIANGLES,0,3);
      gl.disableVertexAttribArray(coord);
      uniforms(scene);
      pose(scene.u);
      gl.uniform1f(scene.u.workLight,shot ? .21+.79*night*night : 0);
      gl.uniform3fv(scene.u.keyLight,rig.key);
      gl.uniform4f(scene.u.setting,rig.windows?2:rig.room?1:0,rig.motel?1:0,shadow?.texel||0,Math.sign(rig.sun[0]));
      gl.uniform1f(scene.u.onFoot,model.walk?(model.interior?2:1):0);
      if(model.walk){
        if(footfall&&!model.interior)lighting.footprint(trail,person,time);
        gl.uniform4fv(scene.u['ripples[0]'],trail);
        const next=person.route[0];
        gl.uniform3f(scene.u.waypoint,next?.x||0,next?.z||0,next?1:0);
      }
      gl.uniform3fv(scene.u.eye,eye);
      gl.uniform1f(scene.u.fogStart,model.lens==='district'?12:0);
      gl.uniform1f(scene.u.water,model.water);
      gl.uniform3fv(scene.u['lamps[0]'],lights);
      gl.bindBuffer(gl.ARRAY_BUFFER,vertices);
      for(const a of attributes) {
        gl.enableVertexAttribArray(a.loc);
        gl.vertexAttribPointer(a.loc,a.size,gl.FLOAT,false,64,a.offset);
      }
      gl.enable(gl.DEPTH_TEST);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.uniform1f(scene.u.mirror,-1);
      if(model.lens!=='indoor')gl.drawArrays(gl.TRIANGLES,0,ground);
      gl.uniform1f(scene.u.mirror,1);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
      gl.drawArrays(gl.TRIANGLES,ground,6);
      gl.disable(gl.BLEND);
      gl.drawArrays(gl.TRIANGLES,0,ground);
      gl.enable(gl.BLEND);
      gl.depthMask(false);
      gl.blendFunc(gl.SRC_ALPHA,gl.ONE);
      gl.drawArrays(gl.TRIANGLES,solids,total-solids);
      gl.depthMask(true);
      attributes.forEach(a=>gl.disableVertexAttribArray(a.loc));
      return view;
    }
    return {load,draw};
  }
  window.VacancyStreetRenderer={create,districtCamera,trailCamera,counterLens};
})();
