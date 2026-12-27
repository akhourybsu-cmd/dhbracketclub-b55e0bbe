import test from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {read} from './vacancy-host.mjs';

const noop=()=>{};
const window={};
const scope={window,document:{createElement:()=>{
  const labels=[];
  const ctx={
    save:noop,restore:noop,translate:noop,scale:noop,fillRect:noop,strokeRect:noop,
    fillText:text=>labels.push(text),createRadialGradient:()=>({addColorStop:noop})
  };
  return {getContext:()=>ctx,labels};
}}};
for(const file of ['county.js','journey-road.js','neighbors-model.js','street-buildings.js']){
  runInNewContext(read(file),scope);
}

function draw(missionId,site,home=false,people=[]){
  return window.VacancyStreetModels.build({
    place:'Bellwether county',sky:'dusk',lens:'district',staff:[],people,
    journey:Object.freeze({site,missionId,home})
  });
}

test('the guidepost always points home to the left and to the work site on the right',()=>{
  const destinations=[
    ['depot','County depot','DEPOT'],['pump','Pumping station','PUMPS'],
    ['lead-regime-1','County grain exchange','GRAIN'],['ferry','Ferry landing','FERRY'],
    ['line-unknown-2','An unfamiliar signal','NIGHT LINE'],['county','An unfamiliar trail','COUNTY']
  ];
  for(const [id,site,label] of destinations){
    const out=draw(id,site);
    const back=draw(id,site,true);
    assert.deepEqual(out.painting.labels.slice(-2),['MOTEL',label]);
    // The last two textured quads are the guidepost faces, in atlas order.
    const signCenters=[];
    for(let i=0;i<out.actors*16;i+=96){
      if(out.mesh[i+11]===2)signCenters.push((out.mesh[i]+out.mesh[i+16])/2);
    }
    assert.ok(signCenters.at(-2)<0&&signCenters.at(-1)>0);
    assert.deepEqual(back.painting.labels,out.painting.labels);
    assert.ok(Buffer.from(out.mesh.buffer).equals(Buffer.from(back.mesh.buffer)),site+' changed on the return leg');
    assert.equal(out.water,0);
    assert.equal(out.angle,0);
  }
});

test('county and Night Line routes share landmarks and leave both walking lanes open with a full crew',()=>{
  const people=Array.from({length:5},()=>({coat:0xe8a039,tool:'pail'}));
  const sites=['Ferry landing','Pumping station','County depot',...scope.VacancyCounty.map(f=>f.place)];
  for(const site of sites){
    const scene=draw('line-visit-1',site,false,people);
    assert.ok(!['NIGHT LINE','COUNTY'].includes(scene.painting.labels.at(-1)),site+' missing its sign');
    assert.ok(scene.total<50000,site+' exceeded the scene budget');
    assert.ok(scene.actors<scene.ground,site+' missing its walkers');
    assert.ok(scene.mesh.every(Number.isFinite),site+' has invalid geometry');
    for(let i=0;i<scene.actors*16;i+=16){
      const x=scene.mesh[i],y=scene.mesh[i+1],z=scene.mesh[i+2];
      if(Math.abs(x)<6.9&&Math.abs(z)<1.1&&y>.05&&y<2.1){
        assert.fail(site+' has a roadside obstacle at '+[x,y,z].join(', '));
      }
    }
  }
});
