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
    uniform float walking;
    uniform vec4 neighbor[5];
    uniform vec2 activity[5];
    uniform vec2 flight;
    varying vec3 vColor, world;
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
          float swing=joint>9.5 ? .19+.47*sin(time*3.7+pivot.x) : .095*sin(time*1.93+pivot.x*2.);
          mat2 effort=rotate(swing);
          p.yz=pivot.yz+effort*(p.yz-pivot.yz);
          n.yz=effort*n.yz;
          p.y+=.024*sin(time*2.);
        }
      }
      if(surface>5.5) {
        p.xy+=normal.xy; // lighting on a fixed pane of glass
      } else if(surface>3.5) {
        // Light spill and vapor are camera-facing, depth-tested quads.
        p+=right*normal.x+up*normal.y;
      }
      world=p;
      p.y=water+(p.y-water)*mirror;
      if(water>0.&&mirror<0.){
        p.x+=.052*sin(7.*p.y+time*2.+p.z)*sin(p.y*5.7+p.x*.77);
      }
      vec3 d=p-eye;
      float z=dot(forward,d);
      gl_Position=vec4(dot(right,d)*lens.x,dot(up,d)*lens.y,z*1.002-.20,z);
      vColor=paint;
      if(surface<.5) {
        float direct=max(0., dot(n,normalize(vec3(-.66,.85,.45))));
        vColor*=.71+n.y*.16+direct*vec3(.48,.38,.24);
      }
      vUV=uv;
      distanceZ=z;
      material=surface;
    }`;
  const fragment = `
    precision highp float;
    varying vec3 vColor, world;
    varying vec2 vUV;
    varying float material, distanceZ, cutaway;
    uniform float mirror, time, night, amber, water, fogStart;
    uniform vec4 walker;
    uniform float onFoot;
    uniform vec3 waypoint;
    uniform sampler2D atlas, grain;
    uniform vec3 haze;
    uniform vec3 lamps[4];
    float noise(vec2 p){ return texture2D(grain, p).r-.5; }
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
        vec3 tint=mix(vec3(1.,1.,1.),vec3(.35,.49,.68),night);
        c*=tint+amber*vec3(.12,.012,-.12);
        // Shade the strip of siding under the long eaves.
        if(material<.5){
          c*=.65+.35*smoothstep(0.,.48,world.y);
          c*=1.-.37*smoothstep(1.1,2.92,world.y)*(1.-smoothstep(2.95,3.42,world.y))*
            (1.-smoothstep(.2,1.45,abs(world.z)));
        }
        for (int i=0; i<4; i++){
          vec3 diff=world-lamps[i];
          float light=max(0.,1.-dot(diff,diff)*.10);
          c+=light*light*(.36+.75*night)*vec3(.42,.23,.06)*(c+.38);
        }
      }
      if(onFoot>.5 && material<3.5){
        vec3 lamp=vec3(walker.x,.86,walker.y)-world;
        c+=vec3(.51,.31,.12)*night*max(0.,1.-.13*dot(lamp,lamp))*(c+.34);
      }
      float fog=smoothstep(12.,49.,distanceZ-fogStart);
      c=mix(c,haze,fog*.96);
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
    uniform vec2 lens;
    uniform float night, amber, time;
    uniform sampler2D grain;
    void main(){
      vec3 d=normalize(forward+right*screen.x/lens.x+up*screen.y/lens.y);
      vec2 uv=vec2(d.x,abs(d.y));
      vec3 light=normalize(vec3(-.39,.36,-1.));
      float sun=clamp(dot(vec3(d.x,abs(d.y),d.z),light),0.,1.);
      float clouds=texture2D(grain,uv*vec2(.11,.29)+vec2(time*.0005,0.)).r;
      vec3 c=mix(haze,mix(vec3(.135,.34,.41),vec3(.022,.066,.15),night),smoothstep(.0,.54,uv.y));
      c+=vec3(.09,.085,.067)*(clouds-.45)*(1.-.67*night);
      c+=mix(vec3(1.,.64,.28),vec3(.39,.65,.88),night)*(.61*pow(sun,19.)+.33*pow(sun,195.)+.78*smoothstep(.9989,.9999,sun));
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
    const eye=[0,19,18],forward=unit([0,-19,-18]);
    const right=[1,0,0],up=cross(right,forward),f=Math.min(2.64,2.03*aspect);
    const project=projection(eye,forward,up,f,aspect);
    return {eye,forward,right,up,f,project};
  }
  function roomCamera(aspect,person,tilt=0){
    const {x,z}=person;
    const eye=[Math.max(-1.85,Math.min(1.85,x*.78)),2.57,z+3.95];
    const forward=unit([0,-1.63+tilt*.42,-5.3]);
    const right=[1,0,0],up=cross(right,forward);
    const f=Math.min(2.23,Math.max(1.12,1.98*aspect));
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
  function trailCamera(aspect,person){
    if(person.room)return roomCamera(aspect,person);
    const {x,z}=person;
    // A higher angle near roofs keeps the paths along the back of both
    // wings readable. North always stays up on the stick and keyboard.
    const rise=Math.min(1,Math.max(0,(Math.abs(x)-2.7)*.95))*Math.min(1,Math.max(0,z+1.1),Math.max(0,3.6-z));
    const eye=[x,3.24+rise*2.3,z+3.94-rise*1.6];
    const forward=unit([0,1.03-eye[1],z-eye[2]-.46]);
    const right=[1,0,0],up=cross(right,forward);
    const f=Math.min(1.88,1.04+.55*aspect);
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
        'fogStart','walker','walking','onFoot','waypoint','neighbor[0]','activity[0]','flight'].forEach(key=>u[key]=gl.getUniformLocation(p,key));
      gl.useProgram(p);
      gl.uniform1i(u.grain,1);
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
    let model;
    function load(snapshot) {
      model=window.VacancyStreetModels.build(snapshot);
      gl.bindBuffer(gl.ARRAY_BUFFER,vertices);
      gl.bufferData(gl.ARRAY_BUFFER,model.mesh,gl.STATIC_DRAW);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,model.painting);
      gl.generateMipmap(gl.TEXTURE_2D);
      model.mesh=null;
      model.painting=null;
    }

    function draw(time,pan,tilt,entry,person,crowd,flight) {
      gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
      const aspect=canvas.width/canvas.height;
      const {night,amber,lights,haze,ground,solids,total}=model;
      const view=camera(model,aspect,time,pan,tilt,entry,person);
      const {eye,forward,right,up,f}=view;
      function uniforms({p,u}) {
        gl.useProgram(p);
        gl.uniform2f(u.lens,f/aspect,f);
        gl.uniform3fv(u.forward,forward);gl.uniform3fv(u.right,right);gl.uniform3fv(u.up,up);
        gl.uniform1f(u.time,time);gl.uniform1f(u.night,night);
        gl.uniform1f(u.amber,amber);gl.uniform3fv(u.haze,haze);
      }
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      uniforms(sky);
      gl.bindBuffer(gl.ARRAY_BUFFER,quad);
      gl.enableVertexAttribArray(coord);
      gl.vertexAttribPointer(coord,2,gl.FLOAT,false,0,0);
      gl.drawArrays(gl.TRIANGLES,0,3);
      gl.disableVertexAttribArray(coord);
      uniforms(scene);
      gl.uniform1f(scene.u.onFoot,model.walk?(model.interior?2:1):0);
      if(model.walk){
        gl.uniform4f(scene.u.walker,person.x,person.z,person.yaw,person.stride);
        gl.uniform1f(scene.u.walking,person.pace);
        const next=person.route[0];
        gl.uniform3f(scene.u.waypoint,next?.x||0,next?.z||0,next?1:0);
      }else gl.uniform4f(scene.u.walker,0,0,0,0);
      if(crowd){
        gl.uniform4fv(scene.u['neighbor[0]'],crowd.poses);
        gl.uniform2fv(scene.u['activity[0]'],crowd.motion);
        gl.uniform2fv(scene.u.flight,flight);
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
  window.VacancyStreetRenderer={create,districtCamera,trailCamera};
})();
