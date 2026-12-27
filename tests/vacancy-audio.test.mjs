import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { JSDOM } from 'jsdom';

const audio = readFileSync(new URL('../public/vacancy/audio.js', import.meta.url), 'utf8');

function setup(t, { supported = true, running = true, settings = {}, fault = false } = {}) {
  const { window } = new JSDOM('', {
    url: 'https://club.example/vacancy/index.html',
    runScripts: 'outside-only',
    pretendToBeVisual: true,
  });
  t.after(() => window.close());
  const contexts = [], nodes = [];
  const param = () => ({ value: 1, setTargetAtTime(value) { this.value = value; } });
  class AudioContext {
    state = running ? 'running' : 'suspended';
    currentTime = 0;
    constructor() {
      if (fault) throw Error('Device unavailable');
      contexts.push(this);
    }
    async suspend() { this.state = 'suspended'; }
    async resume() { await Promise.resolve(); this.state = 'running'; }
    createBuffer(channels, frames) {
      const output = Array.from({ length: channels }, () => new Float32Array(frames));
      return { getChannelData: i => output[i], output };
    }
    createGain() { return { gain: param(), connect() {}, disconnect() {} }; }
    createBufferSource() {
      return {
        playbackRate: param(),
        connect(node) { this.sink = node; },
        start() { nodes.push(this); },
        disconnect() { this.disconnected = true; },
        stop() { this.stopped = true; },
      };
    }
  }
  for (const [key, value] of Object.entries(settings)) window.localStorage.setItem(key, value);
  if (supported) window.AudioContext = AudioContext;
  window.eval(audio);
  const active = () => nodes.filter(node => !node.stopped);
  return { window, contexts, nodes, active, sound: window.VacancyAudio };
}

test('Vacancy starts only on unlock, reuses the weather bed and never loops its opening theme', t => {
  const { sound, nodes, contexts } = setup(t);
  sound.play('tap');
  sound.scene('arrival');
  assert.equal(contexts.length, 0);
  sound.unlock();
  sound.unlock();
  sound.scene('arrival');
  assert.equal(contexts.length, 1);
  assert.equal(nodes.length, 2);
  const [bed, theme] = nodes;
  assert.equal(bed.loop, true);
  assert.equal(bed.buffer.output.length, 2);
  assert.ok(!theme.loop);
  const speed = bed.playbackRate.value;
  sound.scene('night');
  assert.ok(bed.playbackRate.value < speed);
  sound.scene('quiet');
  assert.equal(bed.sink.gain.value, 0);
  sound.scene('arrival');
  assert.equal(nodes.length, 2);
  assert.ok(bed.sink.gain.value > 0);
});

test('all interaction samples have finite, tapered waveforms and overlapping voices stay bounded', t => {
  const { sound, active, nodes } = setup(t);
  sound.setMode('effects');
  sound.unlock();
  const cues = 'tap open close page map select checkin join leave depart tick reward level trouble water trade repair radio knock gate rescue tumble relay crate coin horn spoon error'.split(' ');
  for (const cue of cues) {
    sound.play(cue);
    sound.play(cue);
    const [data] = nodes.at(-1).buffer.output;
    assert.equal(data[0], 0, cue);
    assert.ok(Math.abs(data.at(-1)) < .0001, cue);
    assert.ok(data.some(value => Math.abs(value) > .025), cue);
    assert.ok(data.every(value => Number.isFinite(value) && Math.abs(value) < .5), cue);
    assert.ok(active().length <= 6);
  }
  assert.equal(nodes.length, cues.length);
  sound.play('unknown');
  sound.play('tap');
  assert.equal(nodes.length, cues.length + 1);
  assert.equal(nodes.at(-1).buffer, nodes[0].buffer);
  sound.setMode('off');
  assert.equal(active().length, 0);
  assert.ok(nodes.every(node => node.disconnected));
});

test('the two knocks have an audible gap and story cues obey mute and background controls', t => {
  const { sound, window, nodes, active } = setup(t);
  const play = () => ['knock','gate','rescue'].forEach(name=>sound.play(name));
  play();
  assert.equal(nodes.length,0);
  sound.setMode('effects');
  sound.unlock();
  play();
  assert.equal(active().length,3);
  const taps = nodes[0].buffer.output[0];
  assert.ok(taps.slice(0,2000).some(v=>Math.abs(v)>.025));
  assert.ok(taps.slice(4000,5400).every(v=>!v));
  assert.ok(taps.slice(5600).some(v=>Math.abs(v)>.025));
  window.dispatchEvent(new window.Event('pagehide'));
  play();
  assert.equal(active().length,0);
  sound.setMode('off');
  window.dispatchEvent(new window.Event('pageshow'));
  play();
  assert.equal(nodes.length,3);
});

test('DH preferences override the device mix, including live updates, without changing game data', async t => {
  const key = 'dh-club-sound-settings-v1';
  const { sound, window, contexts, active } = setup(t, { settings: { 'dh-club-sound-enabled': 'false' } });
  sound.unlock();
  assert.equal(sound.blocked(), true);
  assert.equal(contexts.length, 0);
  const update = settings => {
    window.localStorage.setItem(key, JSON.stringify(settings));
    window.dispatchEvent(new window.StorageEvent('storage', { key }));
  };
  update({ master: true, categories: { ambient: false, ui: false } });
  sound.unlock();
  sound.play('open');
  assert.equal(active().length, 0);
  sound.play('reward');
  assert.equal(active().length, 1);
  update({ categories: { rewards: false, ambient: false } });
  sound.play('reward');
  assert.equal(active().length, 0);
  sound.play('tap');
  assert.equal(active().length, 1);
  update({ master: false });
  await setImmediate();
  assert.equal(active().length, 0);
  assert.equal(contexts[0].state, 'suspended');
  sound.setMode('off');
  const reopened = setup(t, { settings: { ...window.localStorage } });
  assert.equal(reopened.sound.mode(), 'off');
  assert.deepEqual(Object.keys(window.localStorage).sort(), ['dh-club-sound-enabled', key, 'dh.vacancy.audio.v1']);
});

test('hidden pages and mute cancel sound even during a delayed context unlock', async t => {
  const { sound, window, active, nodes } = setup(t, { running: false });
  sound.unlock();
  sound.play('level');
  sound.setMode('off');
  await setImmediate();
  assert.equal(nodes.length, 0);
  sound.setMode('full');
  sound.unlock();
  await setImmediate();
  assert.equal(active().length, 2);
  window.dispatchEvent(new window.Event('pagehide'));
  sound.unlock();
  sound.play('join');
  assert.equal(active().length, 0);
  window.dispatchEvent(new window.Event('pageshow'));
  await setImmediate();
  assert.equal(active().length, 1);
  assert.ok(active()[0].loop);
  Object.defineProperty(window.document, 'hidden', { value: true });
  window.document.dispatchEvent(new window.Event('visibilitychange'));
  assert.ok(nodes.every(n => n.stopped));
});

test('missing or blocked Web Audio never prevents gameplay', t => {
  for (const options of [{ supported: false }, { fault: true }]) {
    const { sound, nodes } = setup(t, options);
    sound.unlock();
    sound.scene('town');
    sound.play('join');
    assert.equal(sound.supported(), false);
    assert.equal(nodes.length, 0);
  }
});

test('startled birds respect the ambient setting, mobile mute and the hidden tab',t=>{
  const {sound,contexts,nodes,window}=setup(t);
  sound.unlock();
  sound.scene('day');
  const count=nodes.length;
  sound.play('wings');
  assert.equal(nodes.length,count+1);
  assert.ok(nodes.at(-1).buffer.output[0].some(n=>Math.abs(n)>.001));
  contexts[0].currentTime=1;
  window.dispatchEvent(new window.Event('pagehide'));
  sound.play('wings');
  assert.equal(nodes.length,count+1);
  window.dispatchEvent(new window.Event('pageshow'));
  for(const mode of ['effects','off']){
    sound.setMode(mode);
    const at=nodes.length;
    sound.play('wings');
    assert.equal(nodes.length,at);
  }
});
