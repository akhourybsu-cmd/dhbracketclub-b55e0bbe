import assert from 'node:assert/strict';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { read } from './vacancy-host.mjs';

const scope={window:{}};
runInNewContext(read('street-renderer.js'),scope);
const {trailCamera,counterLens}=scope.window.VacancyStreetRenderer;

test('all fifteen closeups center their real counter and keep the signs in frame',()=>{
  const focus=counterLens();
  for(const room of ['Motel office','Diner','Garage','Clinic','Courtyard']){
    for(const counter of [0,1,2]){
      const x=(counter-1)*2.25;
      const p=Object.freeze({x:-x,z:2.5,room,counter});
      for(const aspect of [.62,1,1.78,2.7]){
        const view=focus(aspect,p,0,true);
        const [u,v]=view.project(x,1.3,-2.2);
        assert.ok(Math.abs(u-.5)<1e-6&&Math.abs(v-.5)<.09);
        assert.equal(view.target(u,v).station,counter);
        // The office has a raised key rack. The depot and the clinic
        // have signs on the counter front below the worktop.
        const office=room==='Motel office';
        assert.ok(view.project(x,office?3.17:2.56,office?-3.16:-1.92)[1]>.03);
        assert.ok(view.project(x,office?.7:.22,-1.1)[1]<.98);
        assert.ok(view.project(x-1.05,.9,-1.1)[0]>.03);
        assert.ok(view.project(x+1.05,.9,-1.1)[0]<.97);
      }
    }
  }
});

test('glides begin at the walker, survive a refresh and can retarget mid-move',()=>{
  const focus=counterLens();
  const p={x:1.3,z:.2,room:'Clinic',counter:0};
  const normal=trailCamera(1.42,p);
  const start=focus(1.42,p,1);
  assert.deepEqual(start.eye,normal.eye);
  const middle=focus(1.42,p,1.16);
  assert.ok(middle.eye[0]<start.eye[0]&&middle.eye[0]>-2.25);
  assert.ok(middle.eye[2]<start.eye[2]);
  assert.deepEqual(focus(1.42,{...p},1.16).eye,middle.eye);
  const other={...p,counter:2};
  assert.deepEqual(focus(1.42,other,1.16).eye,middle.eye);
  const end=focus(1.42,other,1.5);
  assert.equal(end.eye[0],2.25);
  assert.equal(focus(1.42,other,8),end);
  assert.equal(focus(1.42,{...p,counter:null},8.1),null);
  assert.deepEqual(focus(1.42,p,8.2).eye,normal.eye);
});

test('reduced motion or power saving settles in one draw and never freezes a later walk',()=>{
  const focus=counterLens();
  const p={x:.2,z:-.4,room:'Diner',counter:1};
  const still=focus(.7,p,0,true);
  assert.equal(still.eye[0],0);
  assert.equal(focus(.7,p,0,false),still);
  assert.equal(focus(1.6,p,.05).eye[0],0);
  for(const counter of [undefined,-1,3,1.25,'1'])assert.equal(focus(1,{...p,counter},1),null);
  assert.equal(focus(1,{...p,room:''},1),null);
  assert.equal(focus(1,null,1),null);
  assert.deepEqual(focus(1,p,1).eye,trailCamera(1,p).eye);
});
