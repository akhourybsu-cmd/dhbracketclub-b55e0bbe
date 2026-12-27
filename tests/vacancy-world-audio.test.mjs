import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { JSDOM } from 'jsdom';

const code = readFileSync(new URL('../public/vacancy/audio.js', import.meta.url), 'utf8');
const globalKey = 'dh-club-sound-settings-v1';

function fixture(t) {
  const { window } = new JSDOM('', {
    url: 'https://club.example/vacancy/', pretendToBeVisual: true, runScripts: 'outside-only',
  });
  t.after(() => window.close());
  const contexts = [], nodes = [];
  const param = () => ({ value: 1, setTargetAtTime(value) { this.value = value; } });
  window.AudioContext = class {
    state = 'running';
    currentTime = 0;
    constructor() { contexts.push(this); }
    async suspend() { this.state = 'suspended'; }
    async resume() { this.state = 'running'; }
    createBuffer(channels, frames, sampleRate) {
      const data = Array.from({ length: channels }, () => new Float32Array(frames));
      return { getChannelData: i => data[i], duration: frames / sampleRate };
    }
    createGain() { return { gain: param(), connect() {}, disconnect() {} }; }
    createBufferSource() {
      return {
        playbackRate: param(),
        connect(bus) { this.bus = bus; },
        start() { nodes.push(this); },
        stop(when = 0) { this.until = when; },
        disconnect() { this.disconnected = true; },
      };
    }
  };
  window.eval(code);
  const settings = categories => {
    window.localStorage.setItem(globalKey, JSON.stringify({ categories }));
    window.dispatchEvent(new window.StorageEvent('storage', { key: globalKey }));
  };
  const connected = () => nodes.filter(n => !n.disconnected);
  return { window, sound: window.VacancyAudio, contexts, nodes, settings, connected };
}

test('revisiting places reuses textures, dampens rain indoors and bounds rapid camera changes', t => {
  const { sound, contexts, connected, nodes } = fixture(t);
  sound.scene('day');
  sound.location('Motel grounds');
  sound.step('gravel');
  assert.equal(contexts.length, 0);
  sound.unlock();
  assert.equal(nodes.length, 2);
  const [rain, pines] = nodes;
  const outside = rain.bus.gain.value;
  for (let i = 0; i < 50; i++) sound.location('Motel grounds');
  sound.location('Motel walk');
  sound.location('Bellwether county');
  assert.equal(nodes.length, 2);
  assert.equal(rain.bus.gain.value, outside);
  const buffers = new Set([pines.buffer]);
  for (const site of ['Dispatch room', 'Front desk', 'Garage', 'Diner', 'Bunkhouse', 'Records room',
    'Clinic', 'Ferry landing', 'Pumping station', 'County depot', 'Cistern', 'Motel office', 'Courtyard']) {
    sound.location(site);
    assert.ok(connected().length <= 3);
    if (site === 'Front desk') assert.ok(rain.bus.gain.value < outside);
    const room = nodes.at(-1);
    assert.ok(room.loop);
    assert.ok(room.bus.gain.value > 0 && room.bus.gain.value <= .05);
    assert.ok(room.buffer.duration >= 7);
    buffers.add(room.buffer);
  }
  assert.equal(buffers.size, 5);
  assert.equal(nodes.at(-1).buffer, pines.buffer);
  for (const buffer of buffers) {
    const samples = buffer.getChannelData(0);
    assert.ok(samples.every(v => Number.isFinite(v) && Math.abs(v) < 1));
    assert.ok(samples.some(v => Math.abs(v) > .03));
  }
  sound.location('');
  const fading = nodes.at(-1);
  assert.ok(fading.until > contexts[0].currentTime);
  assert.equal(fading.bus.gain.value, 0);
  fading.onended();
  assert.deepEqual(connected(), [rain]);
  sound.scene('quiet');
  sound.location('Garage');
  assert.equal(rain.bus.gain.value, 0);
  assert.deepEqual(connected(), [rain]);
});

test('the dispatch receiver and the radio button never share a buffer', t => {
  const { sound, nodes } = fixture(t);
  sound.scene('town');
  sound.unlock();
  sound.play('radio');
  const cue = nodes.at(-1);
  sound.location('Dispatch room');
  const room = nodes.at(-1);
  assert.ok(cue.buffer.duration < 1 && room.buffer.duration >= 7);
  assert.notEqual(cue.buffer, room.buffer);
});

test('footsteps alternate, distinguish surfaces and respect effects limits and club switches', t => {
  const { sound, contexts, nodes, settings, connected } = fixture(t);
  sound.setMode('effects');
  sound.scene('night');
  sound.location('Motel walk');
  sound.unlock();
  const [ctx] = contexts;
  sound.step('unknown');
  sound.step('gravel');
  sound.step('puddle');
  assert.equal(nodes.length, 1);
  ctx.currentTime = .3;
  sound.step('gravel');
  assert.equal(nodes[1].buffer, nodes[0].buffer);
  assert.notEqual(nodes[1].playbackRate.value, nodes[0].playbackRate.value);
  ctx.currentTime = .6;
  sound.step('puddle');
  assert.notEqual(nodes[2].buffer, nodes[0].buffer);
  for (const n of nodes) {
    assert.ok(!n.loop && n.buffer.duration < .3);
    const samples = n.buffer.getChannelData(0);
    assert.equal(samples[0], 0);
    assert.ok(Math.abs(samples.at(-1)) < .001);
    assert.ok(samples.every(v => Number.isFinite(v) && Math.abs(v) < .3));
  }
  for (let i = 0; i < 20; i++) {
    ctx.currentTime += .25;
    sound.step('gravel');
  }
  assert.equal(connected().length, 6);
  settings({ ui: false, ambient: false });
  sound.setMode('full');
  sound.step('gravel');
  assert.equal(connected().length, 0);
  settings({ ui: true, ambient: false });
  sound.step('puddle');
  assert.equal(connected().length, 1);
  sound.setMode('off');
  sound.location('Cistern');
  sound.step('gravel');
  assert.equal(connected().length, 0);
});

test('hiding Vacancy stops the weather, fading room, current room and any step immediately', async t => {
  const { window, sound, connected, contexts } = fixture(t);
  sound.scene('day');
  sound.unlock();
  sound.location('Motel walk');
  sound.step('puddle');
  sound.location('Records room');
  assert.equal(connected().length, 4);
  Object.defineProperty(window.document, 'hidden', { configurable: true, value: true });
  window.document.dispatchEvent(new window.Event('visibilitychange'));
  sound.location('Front desk');
  sound.step('gravel');
  assert.equal(contexts[0].state, 'suspended');
  assert.equal(connected().length, 0);
  Object.defineProperty(window.document, 'hidden', { value: false });
  window.document.dispatchEvent(new window.Event('visibilitychange'));
  await Promise.resolve();
  assert.equal(connected().length, 2);
  assert.ok(connected().every(node => node.loop));
  window.dispatchEvent(new window.Event('pagehide'));
  assert.equal(connected().length, 0);
});
