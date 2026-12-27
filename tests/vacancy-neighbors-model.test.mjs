import test from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { read } from './vacancy-host.mjs';

// Use the real street geometry kit on an otherwise empty district. Count
// vertices after mesh packing so caps and lamp halos are in the budget too.
function mesh(people) {
  const window = {
    VacancyDistrictModels: { build() {} },
    VacancyMotelWildlife: { build() {} },
  };
  const document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) };
  for (const file of ['neighbors-model.js','street-buildings.js']) {
    runInNewContext(read(file), { window, document });
  }
  const {mesh} = window.VacancyStreetModels.build({lens:'district',place:'Motel grounds',sky:'night',people});
  assert.ok(mesh.every(Number.isFinite));
  const actors = [];
  for (let i = 0; i < mesh.length; i += 16) {
    const id = mesh[i+12];
    if (!id) continue;
    const index = Math.floor((id-20)/20);
    const actor = actors[index] ??= [];
    const bone = id-index*20;
    assert.ok(bone >= 21 && bone <= 39 && Number.isInteger(bone));
    const color = [6,7,8].reduce((c,offset) => c*256+Math.round(mesh[i+offset]*255),0);
    actor.push({bone, color, x:mesh[i], y:mesh[i+1], z:mesh[i+2], side:Math.sign(mesh[i+13]), surface:mesh[i+11]});
  }
  return actors;
}

test('courtyard crew use five independent local rigs with grounded shoes and matching raincoats', () => {
  assert.deepEqual(mesh([]),[]);
  const people = [0xe8a039,0x479b95,0xd96341,0x6e95ae,0x96a554,0xdbc495].map(coat=>({coat,tool:'pail'}));
  const actors = mesh(people);
  assert.equal(actors.length,5);
  for (const [i,actor] of actors.entries()) {
    assert.ok(actor.length <= 2300);
    assert.ok(actor.every(p=>Math.abs(p.x)<.4 && Math.abs(p.z)<.42));
    const at = bone => actor.filter(p=>p.bone===bone);
    for (const bone of [22,23,24]) assert.deepEqual(new Set(at(bone).map(p=>p.side)),new Set([-1,1]));
    const shadow = Math.min(...at(21).map(p=>p.y));
    const sole = Math.min(...at(24).map(p=>p.y));
    assert.ok(shadow>.068 && shadow<sole && sole-shadow<.01);
    const crown = Math.max(...at(26).map(p=>p.y));
    assert.ok(crown>1.1 && crown<1.2);
    for (const bone of [25,26,27,28,29]) assert.ok(at(bone).some(p=>p.color===people[i].coat));
  }
  assert.deepEqual(mesh([people[3]])[0],actors[3], 'same outfit when the roster order changes');
});

test('handheld equipment follows its grip, leaving a free arm except when both hands carry a load', () => {
  const silhouettes = new Set();
  for (const tool of ['lamp','pail','crate','notes','tool','cloth','bag']) {
    const [actor] = mesh([{coat:0x479b95,tool}]);
    const both = tool==='crate' || tool==='cloth';
    const hanging = ['lamp','pail','bag'].includes(tool);
    assert.equal(actor.some(p=>p.bone===28), !both);
    assert.equal(actor.some(p=>p.bone===30), both);
    assert.equal(actor.some(p=>p.bone===31), hanging);
    assert.equal(actor.some(p=>p.surface===4),tool==='lamp');
    assert.ok(actor.length <= 2300);
    const load = actor.filter(p=>p.bone===(both?30:hanging?31:29));
    const extent = ['x','y','z'].flatMap(axis=>{
      const values = load.map(p=>p[axis]);
      return [Math.min(...values),Math.max(...values)];
    });
    assert.ok(extent.every(Number.isFinite));
    silhouettes.add(extent.join(','));
  }
  assert.equal(silhouettes.size,7);
});
