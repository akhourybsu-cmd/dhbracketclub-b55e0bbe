import assert from 'node:assert/strict';
import test from 'node:test';
import { launch, now } from './vacancy-host.mjs';

test('field landmarks follow the recovered battery and filter without changing the colony', async t => {
  const {window} = await launch(t);
  const state = window.ColonyEngine.create({now, seed:16});
  const signs = [];
  const noop = () => {};
  window.HTMLCanvasElement.prototype.getContext = () => ({
    save:noop, restore:noop, translate:noop, scale:noop, fillRect:noop, strokeRect:noop,
    fillText:label=>signs.push(label), createRadialGradient:()=>({addColorStop:noop}),
  });
  const scene = place => {
    signs.length=0;
    const before=JSON.stringify(state);
    const snapshot=window.VacancyStreet.snapshot(state,place,'dusk');
    const model=window.VacancyStreetModels.build(snapshot);
    assert.equal(JSON.stringify(state),before);
    assert.ok(model.mesh.every(Number.isFinite));
    return model;
  };

  scene('County depot');
  assert.ok(signs.includes('12 V'));
  for(const installed of [false,true]){
    Object.assign(state.colony,{battery:!installed,van:installed});
    scene('County depot');
    assert.ok(signs.includes('DEPOT')&&!signs.includes('12 V'));
  }
  const tank=scene('Cistern'),gate=scene('Pumping station');
  state.colony.filter=true;
  assert.ok(scene('Cistern').total>tank.total,'the filter appears on the tank');
  assert.notEqual(scene('Pumping station').total,gate.total,'the spillway opens');

  // Joint 3 swings, material 4 emits a halo. Ignore the fixed yard lamps.
  function workLight(mesh){
    for(let i=0;i<mesh.length;i+=16)if(mesh[i+12]===3 && mesh[i+11]===4)return true;
    return false;
  }
  for(const place of window.VacancyFieldModels.sites){
    const m=window.ColonyEngine.MISSIONS.find(job=>window.VacancyStreet.siteFor(job)===place);
    const staff=m.roles.map(({id},i)=>({playerId:'p'+i,id:'p'+i,keyNo:i+1,condition:'Ready',role:id}));
    state.survivors=staff;
    state.runs={[m.id]:{missionId:m.id,phase:'active',crew:staff,assistants:[]}};
    const {mesh,total}=scene(place);
    assert.ok(total<60000,place+' uses '+total+' vertices with a full crew');
    assert.ok(workLight(mesh),place+' hangs a work light during a shift');
    state.runs={};
    assert.ok(!workLight(scene(place).mesh),place+' takes its work light down');
  }
});
