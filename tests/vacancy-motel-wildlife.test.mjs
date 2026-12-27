import test from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import { read } from './vacancy-host.mjs';

function courtyard() {
  const window = {};
  const paint = () => {};
  const ctx = {
    save:paint, restore:paint, translate:paint, scale:paint, fillRect:paint, strokeRect:paint, fillText:paint,
    createRadialGradient:() => ({addColorStop:paint}),
  };
  const document = {createElement:()=>({getContext:()=>ctx})};
  for (const file of ['motel-paths','motel-wildlife','walker-model','neighbors-model','district-models','street-buildings']) {
    runInNewContext(read(file+'.js'),{window,document});
  }
  return (sky, options={}) => {
    const {mesh, solids} = window.VacancyStreetModels.build({
      lens:'district', place:'Motel grounds', people:[], garden:2, sky, ...options,
    });
    const wildlife = [];
    for (let i=0; i<mesh.length; i+=16) {
      const joint = mesh[i+12];
      if (joint < 120) continue;
      assert.ok(mesh.subarray(i,i+16).every(Number.isFinite));
      const perch = Array.from(mesh.subarray(i+13,i+16), n=>Number(n.toFixed(4)));
      wildlife.push({joint, perch, x:mesh[i], y:mesh[i+1], z:mesh[i+2], r:Math.abs(mesh[i+3]), halo:i/16>=solids});
    }
    assert.ok(wildlife.length < 3000, 'budget includes all vertices and light spills');
    return wildlife;
  };
}

test('both crows perch on existing geometry in the overhead and on-foot views', () => {
  const render = courtyard();
  const day = render('day');
  assert.deepEqual(render('day',{walk:true,coat:0xb88840}),day);
  assert.ok(day.every(v=>!v.halo));
  assert.deepEqual(new Set(day.map(v=>v.perch.join())),new Set(['-0.04,0.485,1.67','-1.5,1.0285,1.72']));
  for (const perch of [-.04,-1.5]) {
    const crow = day.filter(v=>v.perch[0]===perch);
    assert.deepEqual(new Set(crow.map(v=>v.joint)),new Set([120,121,122,123]));
    assert.equal(Math.min(...crow.map(v=>v.y)),0, 'local feet rest on the coping or ladder');
    const wings = crow.filter(v=>v.joint===123);
    assert.ok(Math.max(...wings.map(v=>v.x))>.5 && Math.min(...wings.map(v=>v.x))<-.5);
  }
});

test('insects share one pivot per light and appear only at dusk and night on dry grounds', () => {
  const render = courtyard();
  const dawn = render('dawn');
  const night = render('night');
  assert.deepEqual(render('dusk'), [...dawn,...night]);
  assert.ok(night.length && night.every(v=>v.halo && v.joint===124));
  const lights = new Map();
  for (const v of night) {
    assert.deepEqual(v.perch,[v.x,v.y,v.z].map(n=>Number(n.toFixed(4))));
    const key = v.perch.join();
    if (!lights.has(key)) lights.set(key,new Set());
    lights.get(key).add(v.r);
  }
  assert.ok(lights.size >= 6);
  for (const radii of lights.values()) assert.equal(radii.size,2,'the core and the halo blink together');
  assert.deepEqual(render('dusk',{displaced:true}),[]);
  assert.deepEqual(render('dusk',{place:'Bellwether county'}),[]);
});

function flock() {
  const window = {};
  runInNewContext(read('motel-wildlife.js'),{window});
  return window.VacancyMotelWildlife.flight();
}

test('walking up to the pool startles the pair once, then both wait for a clear landing', () => {
  const {positions,update}=flock();
  const visitor={x:0,z:7.25};
  assert.equal(update(0,visitor),false);
  let time=0;
  const tick=()=>update(time+=.1,visitor);
  assert.equal(tick(),false);
  visitor.z=4;
  assert.equal(tick(),true);
  assert.ok(positions[0]>0 && positions[1]===0);
  visitor.z=2.55;
  let previous=Array.from(positions);
  for (let i=0;i<100;i++) {
    assert.equal(tick(),false);
    assert.ok(positions[0]>=positions[1]);
    positions.forEach((p,j)=>assert.ok(p>=previous[j] && p-previous[j]<.05));
    previous=Array.from(positions);
  }
  assert.deepEqual(Array.from(positions),[1,1]);
  visitor.z=4.55;
  for (let i=0;i<40;i++) assert.equal(tick(),false);
  assert.deepEqual(Array.from(positions),[1,1],'a step back does not immediately release the flock');
  visitor.z=6;
  for (let i=0;i<26;i++) assert.equal(tick(),false);
  assert.ok(positions[0]<1 && positions[1]===1);
  previous=Array.from(positions);
  for (let i=0;i<50;i++) {
    assert.equal(tick(),false);
    assert.ok(positions[0]<=positions[1]);
    positions.forEach((p,j)=>assert.ok(p<=previous[j] && previous[j]-p<.05));
    previous=Array.from(positions);
  }
  assert.deepEqual(Array.from(positions),[0,0]);
  visitor.x=-3.4;
  visitor.z=1.72;
  assert.equal(tick(),true,'approaching the ladder from the side startles them again');
});

test('the flock takes occasional quiet trips on its own without requiring the walker', () => {
  const {positions,update}=flock();
  let launches=0,landings=0;
  for (let frame=0;frame<800;frame++) {
    const wasDown=positions[0]===0,wasUp=positions[1]===1;
    assert.equal(update(frame/10,null),false);
    if (wasDown && positions[0]>0) launches++;
    if (!wasUp && positions[1]===1) landings++;
  }
  assert.ok(launches>=2 && launches<=3);
  assert.equal(launches,landings);
});

test('reduced motion, paused frames and clock resets cannot startle the birds', () => {
  const {positions,update}=flock();
  const visitor={x:0,z:3};
  for (const time of [0,0,-1,0]) assert.equal(update(time,visitor),false);
  assert.deepEqual(Array.from(positions),[0,0]);
  assert.equal(update(.1,visitor),true);
  const pose=Array.from(positions);
  for (const time of [.1,.1,.05,0]) assert.equal(update(time,visitor),false);
  assert.deepEqual(Array.from(positions),pose);
  assert.equal(update(86400,visitor),false);
  assert.ok(positions[0]<.12,'resuming a visit does not jump to the end of the flight');
  for (const time of [0,.1,20,100]) assert.equal(update(time,visitor,true),false);
  assert.deepEqual(Array.from(positions),[0,0]);
});
