import test from 'node:test';
import assert from 'node:assert/strict';
import { launch } from './vacancy-host.mjs';

test('only walking adds the district-scale rig in the survivor’s coat', async t => {
  const { window } = await launch(t);
  const paint = () => {};
  window.HTMLCanvasElement.prototype.getContext = () => ({
    save:paint, restore:paint, translate:paint, scale:paint, fillRect:paint, strokeRect:paint, fillText:paint,
    createRadialGradient:() => ({addColorStop:paint}),
  });
  const coat = window.VacancyShiftWatch.colourFor({keyNo:3});
  const district = {lens:'district', place:'Motel grounds', sky:'night', garden:2, van:true};
  const {build} = window.VacancyStreetModels;
  const plain = build(district).mesh;
  for (let i = 12; i < plain.length; i += 16) assert.ok(plain[i] < 12);
  const rig = build({...district, walk:true, coat}).mesh;
  assert.ok(rig.every(Number.isFinite));
  const joints = new Set(), sides = new Set(), painted = new Set();
  let sole = Infinity, shadow = Infinity, top = 0, vertices = 0;
  for (let i = 0; i < rig.length; i += 16) {
    const y = rig[i+1], joint = rig[i+12];
    if (joint < 12) continue;
    vertices++;
    joints.add(joint);
    if (joint >= 13 && joint <= 17) sides.add(joint * Math.sign(rig[i+13]));
    if (joint === 12) shadow = Math.min(shadow, y);
    if (joint === 15) sole = Math.min(sole, y);
    top = Math.max(top, y);
    const colour = [6, 7, 8].reduce((n, k) => n * 256 + Math.round(255 * rig[i+k]), 0);
    if (colour === coat) painted.add(joint);
  }
  assert.ok(vertices < 6000);
  assert.deepEqual(joints, new Set([12,13,14,15,16,17,18,19,20]));
  assert.equal(sides.size, 10, 'both legs, boots and arms articulate independently');
  assert.deepEqual(painted, new Set([16,17,18,20]), 'sleeves, jacket and hat match the crew roster');
  assert.ok(shadow > .068 && shadow < sole && sole - shadow < .01);
  assert.ok(top - sole > 1 && top - sole < 1.2, 'fits beneath the motel doors');
});
