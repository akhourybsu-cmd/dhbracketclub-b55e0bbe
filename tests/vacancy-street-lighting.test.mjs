import assert from 'node:assert/strict';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { launch, read } from './vacancy-host.mjs';

const scope = {window:{}};
runInNewContext(read('street-lighting.js'),scope);
const {rig, footprint, shadowMap} = scope.window.VacancyStreetLighting;

test('the motel clock moves shadows across the lot and only modeled interiors have side glazing', () => {
  const lot = {place:'Motel grounds',lens:'district'};
  const [dawn,day,dusk,night] = ['dawn','day','dusk','night'].map(sky => rig({...lot,sky}));
  assert.equal(new Set([dawn,day,dusk,night].map(x => x.haze.join(','))).size,4);
  assert.ok(dawn.sun[0]<day.sun[0] && day.sun[0]<0 && dusk.sun[0]>0);
  assert.ok(night.key[2]>night.key[0] && night.key[0]<day.key[0]);
  assert.ok(day.motel && !day.room);
  assert.ok(!rig({place:'Records room',lens:'indoor'}).windows);
  assert.ok(rig({place:'Motel office',lens:'indoor',interior:true}).windows);
  assert.deepEqual(rig({...lot,sky:'unknown'}),day);
});

test('the whole moon, guest sign and both boots fit the opening shot across portrait, tablet and wide lenses', () => {
  runInNewContext(read('motel-paths.js'),scope);
  runInNewContext(read('street-renderer.js'),scope);
  const {trailCamera}=scope.window.VacancyStreetRenderer;
  for(const aspect of [.43,.55,.72,.9,1,1.15,1.33,1.65,2.4]){
    const {eye,project,target}=trailCamera(aspect,scope.window.VacancyMotelPaths.start);
    assert.equal(target(.5,.395)?.place,'Courtyard');
    const top=project(.044,eye[1]+.143,eye[2]-1)[1];
    const sign=project(0,2,-4)[1];
    const boots=project(0,0,7.25)[1];
    assert.ok(top>0 && top<sign && sign<boots && boots<.81,'framing at aspect '+aspect);
  }
});

test('a boot ripple stays where the foot landed, switches feet and expires from a two-step buffer', () => {
  const trail = new Float32Array(8);
  const player = {x:1,z:2,yaw:0,stride:0};
  footprint(trail,player,1);
  const first = trail.slice(0,4);
  assert.ok(first[0]>1 && first[1]<2 && first[2]===1);
  player.z-=.66;
  player.stride=Math.PI;
  footprint(trail,player,1.2);
  assert.deepEqual(trail.slice(4),first);
  assert.ok(trail[0]<1 && trail[1]<player.z);
  player.yaw=Math.PI/2;
  footprint(trail,player,1.4);
  assert.ok(trail[0]>1 && trail[1]<player.z && trail[6]>1);
});

test('shadow drawing respects device limits and never overwrites the static height during a moving pass', () => {
  const calls=[];
  const gl = new Proxy({
    FRAMEBUFFER_COMPLETE:1, TEXTURE0:0, getParameter:()=>512, checkFramebufferStatus:()=>1,
    getAttribLocation:(_,attr)=>attr==='position'?0:1,
  }, {get:(obj,key)=>obj[key]??((...args)=>calls.push([key,...args]))});
  const program = () => ({p:1,u:{}});
  const pass = shadowMap(gl,program,'');
  assert.equal(pass.texel,1/512);
  pass.project(1,0,750,[1,1]);
  pass.project(1,600,150,[1,1],()=>calls.push(['pose']));
  assert.deepEqual(calls.filter(c=>c[0]==='drawArrays').map(c=>c.slice(2)),[[0,750],[600,150]]);
  assert.deepEqual(calls.filter(c=>['colorMask','pose'].includes(c[0])),[
    ['colorMask',false,false,true,false],['pose'],['colorMask',true,true,true,true],
  ]);
  assert.equal(calls.at(-1)[0],'bindFramebuffer');
  assert.equal(calls.at(-1)[2],null);
  gl.checkFramebufferStatus=()=>0;
  assert.equal(shadowMap(gl,program,''),null);
  assert.deepEqual(calls.at(-1),['activeTexture',0]);
});

test('every light cycle fits five neighbors, wildlife, a full garden and the walker in the district budget', async t=>{
  const {window} = await launch(t);
  const paint=()=>{};
  window.HTMLCanvasElement.prototype.getContext=()=>({
    save:paint,restore:paint,translate:paint,scale:paint,fillRect:paint,strokeRect:paint,fillText:paint,
    createRadialGradient:()=>({addColorStop:paint}),
  });
  const people=['bag','notes','cloth','crate','lantern'].map(tool=>({tool}));
  for(const sky of ['dawn','day','dusk','night']){
    const {actors,ground,total,mesh}=window.VacancyStreetModels.build({
      lens:'district',place:'Motel grounds',walk:true,occupied:true,restored:true,
      garden:2,van:true,filter:true,level:3,signStage:3,sky,people,
    });
    assert.ok(mesh.every(Number.isFinite));
    assert.ok(total<60000,sky+' uses '+total+' vertices');
    assert.ok(actors>0 && actors<ground);
    for(let i=actors*16+12;i<ground*16;i+=16)assert.ok(mesh[i]>=12,'moving pass must exclude buildings');
  }
});
