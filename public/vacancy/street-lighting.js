// The clock and all electrical service come from the club snapshot. The
// lighting rig uses local world metres, shared across the map and walk.
(() => {
  'use strict';

  // Horizon, slope towards the light in X/Z per metre of height, and
  // light colour on horizontal surfaces. The evening sun crosses the lot.
  const hours={
    dawn: {horizon:0xffb886,sun:[-1.52,-.47],key:[1.12,.89,.81]},
    day:  {horizon:0xf8deac,sun:[-.79,-.63],key:[1.03,1,.97]},
    dusk: {horizon:0xf88b69,sun:[1.67,-.55],key:[1.11,.78,.68]},
    night:{horizon:0x4c708a,sun:[-.67,-.49],key:[.38,.55,.73]},
  };
  function rig(snapshot){
    const room=snapshot.lens==='indoor';
    const {horizon,sun,key}=hours[snapshot.sky]||hours.day;
    return {sun,key,room,windows:!!snapshot.interior,
      haze:[16,8,0].map(shift=>((horizon>>shift)&255)/255),
      motel:snapshot.place==='Motel grounds'||!!snapshot.journey};
  }

  // Cache the highest occluder along each sun ray. A sheared orthographic
  // view keeps the depth comparison in ordinary world units. This pass only
  // runs when the set is rebuilt. Reserve B for the moving silhouettes.
  const vs=`
    attribute vec3 position;
    attribute vec4 moving;
    uniform vec2 sun;
    varying mediump float height;
    void main(){
      height=position.y;
      vec2 ground=position.xz-height*sun;
      gl_Position=vec4(ground/16.,1.-height*.125,1.);
      if(moving.x>11.5)gl_Position=vec4(2.,2.,2.,1.);
    }`;
  const fs=`
    precision mediump float;
    varying mediump float height;
    void main(){
      float h=clamp(height*16.,0.,255.);
      gl_FragColor=vec4(floor(h)/255.,fract(h),0.,1.);
    }`;

  function shadowMap(gl,program,vertex){
    const size=Math.min(768,gl.getParameter(gl.MAX_RENDERBUFFER_SIZE),gl.getParameter(gl.MAX_TEXTURE_SIZE));
    const texture=gl.createTexture(),frame=gl.createFramebuffer(),depth=gl.createRenderbuffer();
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,size,size,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
    gl.bindFramebuffer(gl.FRAMEBUFFER,frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0);
    gl.bindRenderbuffer(gl.RENDERBUFFER,depth);
    gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,size,size);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth);
    const ready=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;
    gl.bindRenderbuffer(gl.RENDERBUFFER,null);
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    if(!ready){
      gl.deleteFramebuffer(frame);
      gl.deleteRenderbuffer(depth);
      // Leave a complete, transparent binding for the scene sampler.
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
      gl.activeTexture(gl.TEXTURE0);
      return null;
    }
    gl.activeTexture(gl.TEXTURE0);
    const buildings=program(vs,fs);
    const travellers=program('#define SILHOUETTE\n'+vertex,
      'precision mediump float; void main(){gl_FragColor=vec4(0.,0.,1.,1.);}');
    for(const pass of [buildings,travellers]){
      pass.position=gl.getAttribLocation(pass.p,'position');
      pass.moving=gl.getAttribLocation(pass.p,'moving');
    }
    function project(buffer,first,count,sun,pose){
      const {p,u,position,moving}=pose?travellers:buildings;
      gl.bindFramebuffer(gl.FRAMEBUFFER,frame);
      gl.viewport(0,0,size,size);
      gl.disable(gl.BLEND);
      gl.disable(gl.DITHER);
      if(pose){
        gl.colorMask(false,false,true,false);
        gl.disable(gl.DEPTH_TEST);
        gl.clear(gl.COLOR_BUFFER_BIT);
      }else{
        gl.enable(gl.DEPTH_TEST);
        gl.clear(gl.DEPTH_BUFFER_BIT|gl.COLOR_BUFFER_BIT);
      }
      gl.useProgram(p);
      gl.uniform2fv(u.sun,sun);
      if(pose)pose(u);
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      gl.enableVertexAttribArray(position);
      gl.enableVertexAttribArray(moving);
      gl.vertexAttribPointer(position,3,gl.FLOAT,false,64,0);
      gl.vertexAttribPointer(moving,4,gl.FLOAT,false,64,48);
      gl.drawArrays(gl.TRIANGLES,first,count);
      if(pose)gl.colorMask(true,true,true,true);
      gl.disableVertexAttribArray(moving);
      gl.disableVertexAttribArray(position);
      gl.enable(gl.DITHER);
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    }
    return {texel:1/size,project};
  }
  // Two recent boot contacts, in the same metres and seconds as the rig.
  // They stay fixed in the puddle as the camera follows the traveller.
  function footprint(trail,person,time){
    const side=person.stride<Math.PI?.09:-.09;
    const c=Math.cos(person.yaw),s=Math.sin(person.yaw);
    trail.copyWithin(4,0,4);
    trail[0]=person.x+side*c+.18*s;
    trail[1]=person.z+side*s-.18*c;
    trail[2]=time;
    trail[3]=1;
  }
  window.VacancyStreetLighting={rig,shadowMap,footprint};
})();
