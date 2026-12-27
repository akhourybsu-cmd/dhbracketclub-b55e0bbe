import assert from 'node:assert/strict';
import test from 'node:test';
import {runInNewContext} from 'node:vm';
import {launch,read} from './vacancy-host.mjs';

const window={};
for(const file of ['journey-motion.js','motel-paths.js']){
  runInNewContext(read(file),{window});
}
const {create}=window.VacancyJourneyMotion;
const trip=(count,home=false)=>({
  missionId:'depot',site:'County depot',home,
  people:['crate','tool','lamp','cloth','pail'].slice(0,count).map((tool,i)=>({
    name:'Traveller '+i,coat:0xe8a030+i,keyNo:i+1,tool,
  })),
});
const near=(a,b,tolerance=.00001)=>assert.ok(Math.abs(a-b)<tolerance,a+' should be near '+b);
const member=(group,i)=>group.poses.slice(4*i,4*i+4);
const dot=(a,b)=>a.reduce((sum,component,i)=>sum+component*b[i],0);

test('the return shot can look beyond Route 54 with all five rigs inside the district budget',async t=>{
  const {window}=await launch(t);
  const paint=()=>{};
  window.HTMLCanvasElement.prototype.getContext=()=>({
    save:paint,restore:paint,translate:paint,scale:paint,fillRect:paint,strokeRect:paint,fillText:paint,
    createRadialGradient:()=>({addColorStop:paint}),
  });
  const grounds={
    lens:'district',place:'Motel grounds',occupied:true,restored:true,garden:2,
    van:true,filter:true,signStage:3,sky:'day',people:create(trip(5,true)).models,
  };
  for(const [convoy,cistern] of [[false,false],[true,false],[true,true]]){
    const {actors,total,mesh}=window.VacancyStreetModels.build({...grounds,convoy,cistern});
    assert.ok(mesh.every(Number.isFinite));
    assert.ok(total<60000);
    let ridge=false;
    for(let i=0;i<actors*16;i+=16)if(mesh[i+2]>16&&mesh[i+1]>4)ridge=true;
    assert.equal(ridge,convoy&&!cistern,'only the highway shot needs a southern horizon');
  }
});

test('water carriers turn at the diner, stop at the rain drum and never step onto the highway',()=>{
  for(const home of [false,true])for(let n=1;n<=5;n++){
    const group=create({...trip(n,home),missionId:'cistern'});
    let previous;
    for(let t=0;t<=100;t++){
      group.update('grounds',t/100);
      const lead=member(group,0);
      if(previous){
        const dx=lead[0]-previous[0],dz=lead[1]-previous[1],heading=(lead[2]+previous[2])/2;
        near(dx*Math.sin(heading)-dz*Math.cos(heading),Math.hypot(dx,dz));
      }
      if(t===0||t===100){
        const atPool=home?t===0:t===100;
        assert.equal(group.motion[0],0);
        assert.ok(atPool?lead[1]<4:lead[0]<-3);
      }
      for(let i=0;i<n;i++){
        const [x,z]=member(group,i);
        assert.ok(window.VacancyMotelPaths.valid({x,z}));
        assert.ok(x> -4.54&&z<8);
        assert.ok(Math.hypot(x+.41,z-2.72)>.45,'keep boots clear of the pail');
      }
      previous=lead;
    }
  }
});

test('journeys reuse the five walking rigs without changing the crew or recording a second trip',()=>{
  const original=trip(5,true);
  const before=structuredClone(original);
  const group=create(original);
  assert.equal(group.poses.length,20);
  assert.equal(group.motion.length,10);
  assert.deepEqual(structuredClone(group.models),original.people.map(({coat,tool})=>({coat,tool})));
  group.update('grounds',.79);
  const pose=group.poses.slice(),motion=group.motion.slice();
  assert.equal(motion[1],0,'the crate needs both hands');
  assert.ok(motion[3]>.94,'a free hand signals the office');
  group.update('road',.6);
  group.update('grounds',-.01);
  group.update('grounds',.79);
  assert.deepEqual(group.poses,pose);
  assert.deepEqual(group.motion,motion);
  assert.deepEqual(original,before);
});

test('one to five travellers stay clear of each other, the depot, pool and the parked van',()=>{
  for(const home of [true,false])for(let n=1;n<=5;n++){
    const group=create(trip(n,home));
    for(const stage of ['grounds','road']){
      const previous=[];
      for(let tick=0;tick<=80;tick++){
        group.update(stage,tick/80);
        for(let i=0;i<n;i++){
          const [x,z,heading,phase]=member(group,i);
          if(stage==='grounds'){
            assert.ok(Math.abs(x)<2 && z>=3.05 && z<9.5);
            // Past the pedestrian curb, the road continues into the next shot.
            if(z<=window.VacancyMotelPaths.layout.highway-.25)assert.ok(window.VacancyMotelPaths.valid({x,z}));
          }else{
            assert.ok(Math.abs(z)<=.49 && Math.abs(x)<6.5);
          }
          for(let j=0;j<i;j++){
            const [a,b]=member(group,j);
            assert.ok(Math.hypot(x-a,z-b)>.8);
          }
          if(tick>0){
            const [a,b,,last]=previous[i];
            const d=Math.hypot(x-a,z-b);
            near((x-a)*Math.sin(heading)-(z-b)*Math.cos(heading),d);
            near((phase-last+2*Math.PI)%(2*Math.PI),d*2*Math.PI/1.02);
          }
          previous[i]=member(group,i);
        }
      }
    }
  }
});

test('the two shots join on the same foot and only the motel end comes to rest',()=>{
  for(const home of [true,false]){
    const group=create(trip(5,home));
    group.update('grounds',home?1:0);
    assert.equal(group.motion[0],0);
    group.update('grounds',home?0:1);
    const crossing=group.poses.slice();
    group.update('road',home?1:0);
    for(let i=0;i<5;i++){
      near(member(group,i)[3],crossing[4*i+3]);
      assert.equal(group.motion[2*i],1);
    }
    const solo=create(trip(1,home));
    solo.update('road',0);
    near(solo.poses[0],home?5:-5);
    solo.update('road',1);
    near(solo.poses[0],home?-5:5);
  }
});

test('camera tracks the crew, cargo and faces within the HUD on phones and desktops',()=>{
  for(const home of [true,false])for(let n=1;n<=5;n++){
    for(const [stage,missionId] of [['grounds','depot'],['road','depot'],['grounds','cistern']]){
      const group=create({...trip(n,home),missionId});
      for(const aspect of [.38,.5,.77,1,1.65,2.4])for(let t=0;t<=12;t++){
        const {eye,forward,right,up,f}=group.camera(stage,t/12,aspect);
        near(dot(forward,right),0);
        near(dot(up,right),0);
        near(dot(forward,up),0);
        for(const vector of [forward,right,up])near(dot(vector,vector),1);
        group.update(stage,t/12);
        for(let i=0;i<n;i++){
          const [x,z]=member(group,i);
          for(const [y,r] of [[.065,.3],[.43,.42],[1.17,.15]]){
            for(const [a,b] of [[r,0],[-r,0],[0,r],[0,-r]]){
              const ray=[x+a-eye[0],y-eye[1],z+b-eye[2]];
              const depth=dot(ray,forward);
              const u=.5+dot(ray,right)*.5*f/depth/aspect;
              const v=.5-dot(ray,up)*.5*f/depth;
              assert.ok(depth>0 && u>.04 && u<.96 && v>.14 && v<.82);
            }
          }
        }
      }
    }
  }
});
