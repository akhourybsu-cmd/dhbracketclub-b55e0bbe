import type { Cue, Game, GameEvent } from './types';

// The entire sound set is synthesized in the browser. A single reusable friction
// texture feeds short filtered impulses and rolling rumble. All rates below are Hz.
const limit = (value: number) => Math.max(0, Math.min(1, value));
type Rolling = {
  surface: AudioBufferSourceNode;
  weight: GainNode;
  filter: BiquadFilterNode;
  pan?: StereoPannerNode;
};
type Sound = Cue | 'wire';
const cooldown: Partial<Record<Sound, number>> = {
  flip: .012, release: .012, spinner: .047, wire: .05, hit: .035, pop: .03, sling: .035, gate: .05,
};
const vibrations: Partial<Record<Cue, number>> = {
  pop: 8, sling: 6, plunge: 11, switch: 9, multiball: 24, jackpot: 20, super: 38, tilt: 28, drain: 17,
};
export function createAudio() {
  let ctx: AudioContext | undefined;
  let output: GainNode;
  let friction: AudioBuffer;
  let roll: Rolling | undefined;
  const voices = new Set<AudioScheduledSourceNode>();
  const last = new Map<Sound, number>();
  let muted = false;
  let haptics = false;
  let volume = .7;
  let disposed = false;
  let game: Game | undefined;
  let cursor = 0;
  let wireAt = 0;
  let vibrated = false;

  function buzz(ms: number) {
    if (!haptics || typeof navigator === 'undefined' || !navigator.vibrate) return;
    try { vibrated = navigator.vibrate(ms) && ms > 0; } catch { /* unsupported */ }
  }
  function stopRolling() {
    if (roll) {
      roll.surface.stop();
      roll.surface.disconnect();
      roll = undefined;
    }
    wireAt = 0;
  }
  function silence() {
    stopRolling();
    for (const voice of voices) {
      voice.stop();
      voice.disconnect();
    }
    voices.clear();
    last.clear();
  }
  function stop() {
    if (game) cursor = game.seq;
    silence();
    if (vibrated) buzz(0);
  }
  function configure(level: number, quiet: boolean, vibrate: boolean) {
    if (!vibrate && vibrated) buzz(0);
    haptics = vibrate;
    volume = Number.isFinite(level) ? limit(level) : .7;
    muted = quiet;
    if (ctx) {
      if (muted || !volume) silence();
      output.gain.setTargetAtTime(muted ? 0 : volume, ctx.currentTime, .012);
    }
  }
  function unlock() {
    if (disposed || muted || !volume || typeof window === 'undefined') return;
    try {
      if (!ctx) {
        const Audio = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Audio) return;
        ctx = new Audio({ latencyHint: 'interactive' });
        output = ctx.createGain();
        output.gain.value = volume;
        output.connect(ctx.destination);
        friction = ctx.createBuffer(1, 24000, 24000);
        const data = friction.getChannelData(0);
        let seed = 19913;
        for (let i = 0; i < data.length; i++) {
          seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
          data[i] = seed / 2147483648 - 1;
        }
      }
      if (ctx.state !== 'running') void ctx.resume().catch(() => {});
    } catch {
      void ctx?.close().catch(() => {});
      ctx = undefined;
    }
  }
  function pan(gain: GainNode, position: number) {
    if (ctx?.createStereoPanner) {
      const panner = ctx.createStereoPanner();
      panner.pan.value = position;
      gain.connect(panner).connect(output);
      return panner;
    }
    gain.connect(output);
  }
  function cue(type: Sound, x: number, strength: number, variation: number) {
    if (!ctx) return;
    const clock = ctx;
    const now = clock.currentTime;
    if (now - (last.get(type) ?? -1) < (cooldown[type] ?? .018)) return;
    last.set(type, now);
    // Reserve the last voices for significant returns and awards.
    if (voices.size > 16 && cooldown[type]) return;
    const pitch = 1 + .018 * ((variation % 5) - 2);
    const at = ((x / 540) - .5) * .85;
    const impact = .36 + limit(strength) * .64;
    const strike = (hz: number, duration: number, gain: number, delay = 0,
      end = hz, noise = false, rise = .002) => {
      if (voices.size >= 24) return;
      const t = now + delay;
      const envelope = clock.createGain();
      envelope.gain.setValueAtTime(.0001, t);
      envelope.gain.linearRampToValueAtTime(gain * impact, t + rise);
      envelope.gain.exponentialRampToValueAtTime(.0001, t + duration);
      pan(envelope, at);
      let source: AudioScheduledSourceNode;
      if (noise) {
        const tap = clock.createBufferSource();
        tap.buffer = friction;
        const filter = clock.createBiquadFilter();
        filter.type = 'bandpass';
        filter.Q.value = 1.2;
        filter.frequency.setValueAtTime(hz * pitch, t);
        filter.frequency.exponentialRampToValueAtTime(end, t + duration);
        tap.connect(filter).connect(envelope);
        source = tap;
      } else {
        const tone = clock.createOscillator();
        tone.frequency.setValueAtTime(hz * pitch, t);
        tone.frequency.exponentialRampToValueAtTime(end, t + duration);
        tone.connect(envelope);
        source = tone;
      }
      voices.add(source);
      source.onended = () => { source.disconnect(); voices.delete(source); };
      source.start(t);
      source.stop(t + duration + .005);
    };
    const bell = (fundamental: number, length: number, delay = 0) => {
      strike(fundamental, length, .09, delay);
      strike(fundamental * 2.74, length * .66, .043, delay);
      strike(fundamental * 3.98, length * .32, .028, delay);
      strike(4200, .04, .12, delay, 3400, true);
    };
    switch (type) {
      case 'flip':
        strike(163, .094, .23, 0, 73);
        strike(2800, .07, .36, 0, 1800, true);
        strike(880, .06, .11, .032, 740, true);
        break;
      case 'release':
        strike(820, .096, .28, .025, 570, true);
        strike(157, .079, .11, .025, 115);
        break;
      case 'hit':
        strike(1950, .042, .23, 0, 970, true);
        strike(468, .058, .105, 0, 210);
        break;
      case 'gate':
      case 'return':
        strike(2470, .061, .2, 0, 1730, true);
        strike(1040, .095, .056);
        break;
      case 'plunge':
        strike(147, .18, .18, 0, 52);
        strike(3800, .19, .28, 0, 540, true);
        strike(430, .33, .069, .01, 128);
        strike(653, .28, .04, .014, 199);
        break;
      case 'sling':
        strike(301, .14, .18, 0, 95);
        strike(2017, .086, .29, 0, 616, true);
        break;
      case 'pop':
        strike(114, .22, .23, 0, 53);
        strike(1470, .074, .33, 0, 860, true);
        strike(380, .14, .08, 0, 92);
        break;
      case 'kick':
      case 'search':
        strike(480, .13, .46, 0, 190, true);
        strike(129, .109, .18, .02, 99);
        break;
      case 'switch':
      case 'fork':
        strike(1430, .064, .39, 0, 1190, true);
        strike(348, .066, .1, .002, 234);
        strike(2730, .09, .33, .042, 1670, true);
        break;
      case 'spinner':
        strike(3020, .06, .14, 0, 1860, true);
        strike(1100, .048, .031);
        break;
      case 'wire':
        strike(1300, .062, .126, 0, 740, true);
        strike(546, .083, .026, .012, 421);
        break;
      case 'ramp':
      case 'orbit':
      case 'target':
        bell(type === 'ramp' ? 686 : type === 'orbit' ? 786 : 936, .42);
        break;
      case 'lit':
      case 'station':
      case 'save':
      case 'bonus':
        bell(516, .86);
        break;
      case 'combo':
      case 'skill':
        bell(1011, .56);
        break;
      case 'multiball':
        // Three pipes of a steam whistle, swelling as the valve opens.
        strike(1680, .97, .12, 0, 580, true, .11);
        for (const hz of [285, 382, 473]) strike(hz, 1.25, .088, 0, hz * .91, false, .14);
        break;
      case 'jackpot':
      case 'super':
      case 'results':
        bell(775, .65);
        bell(type === 'super' ? 575 : 775, .87, .17);
        if (type === 'super') bell(1150, 1.28, .34);
        break;
      case 'nudge':
        strike(189, .15, .39, 0, 55, true);
        break;
      case 'drain':
        strike(92, .37, .19, 0, 47);
        strike(907, .169, .33, .04, 490, true);
        strike(1340, .127, .24, .135, 380, true);
        break;
      case 'tilt':
        strike(174, .56, .09, 0, 86);
        strike(141, .56, .1, 0, 79);
        break;
    }
  }
  function rolling(speed: number, x: number, wire: boolean) {
    if (!ctx) return;
    if (!roll) {
      if (speed < 66) return;
      const surface = ctx.createBufferSource();
      surface.buffer = friction;
      surface.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      const weight = ctx.createGain();
      weight.gain.value = 0;
      surface.connect(filter).connect(weight);
      roll = { surface, filter, weight, pan: pan(weight, 0) };
      surface.start();
    }
    const s = limit(speed / 1780);
    const t = ctx.currentTime;
    roll.weight.gain.setTargetAtTime(s * .1, t, .04);
    roll.filter.frequency.setTargetAtTime((wire ? 410 : 140) + 460 * s, t, .054);
    roll.surface.playbackRate.setTargetAtTime(.37 + s, t, .033);
    roll.pan?.pan.setTargetAtTime((x / 540 - .5) * .85, t, .027);
    if (wire && speed > 60 && t > wireAt) {
      cue('wire', x, s * .8, Math.floor(t * 10));
      wireAt = t + .13 - s * .074;
    }
  }
  function update(next: Game) {
    if (disposed || next.phase === 'attract') return;
    if (game !== next || cursor > next.seq) {
      silence();
      cursor = 0;
      game = next;
    }
    const active = !!ctx && ctx.state === 'running' && !muted && volume > 0;
    if (active || haptics) {
      // Events stay in the simulation for a second for effects and debugging.
      // Consume each once, even if several ticks happen between paints.
      for (const e of next.events) {
        if (e.seq <= cursor || (e.type==='bonus' && e.value===0)) continue;
        const ms = vibrations[e.type];
        if (ms) buzz(ms);
        if (active) {
          const x = e.type==='flip' || e.type==='release' ? next.bats[e.id==='right' ? 1 : 0].x
            : e.type==='spinner' ? next.table.tracks.orbit.points[3].x
            : e.type==='lit' || e.type==='multiball' ? next.table.station.x : e.x;
          cue(e.type, x, intensity(e), e.seq);
        }
      }
    }
    cursor = next.seq;
    if (!active) return;
    if (next.phase === 'results') return stopRolling();
    let speed = 0, x = 270, wire = false;
    for (const b of next.balls) {
      const rail = b.where === 'ramp' || b.where === 'orbit' || b.where === 'left' || b.where === 'right';
      const v = rail ? Math.abs(b.speed) : b.where === 'field' ? Math.hypot(b.vx, b.vy) : 0;
      if (v > speed) { speed = v; x = b.x; wire = rail; }
    }
    rolling(speed, x, wire);
  }
  return {
    configure, unlock, update, stop,
    dispose() {
      disposed = true;
      stop();
      void ctx?.close().catch(() => {});
      ctx = undefined;
      game = undefined;
    },
  };
}
function intensity(e: GameEvent) {
  if (e.type === 'hit') return limit(e.value / 1300);
  if (e.type === 'plunge') return e.value;
  return 1;
}
