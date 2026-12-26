/* Vacancy's score is made from short, original percussion and plucked tones.
   No samples to fetch, application timers, or simulation RNG. */
(() => {
  'use strict';

  const Context = window.AudioContext || window.webkitAudioContext;
  const key = 'dh.vacancy.audio.v1';
  const globalKey = 'dh-club-sound-settings-v1', legacyKey = 'dh-club-sound-enabled';
  const modes = ['off', 'effects', 'full'];
  const rate = 24000;
  const voices = new Set();
  const samples = new Map();
  let ctx, requested = 'full', global = {}, place = 'arrival';
  let away = false, failed = false, themePlayed = false;
  let bed, pending, resuming = false;
  let last = '', lastAt = 0;

  // Same-origin iframe. Follow the DH sound switches without writing to them.
  function readSettings() {
    try {
      const saved = localStorage.getItem(key);
      requested = modes.includes(saved) ? saved : 'full';
      const raw = localStorage.getItem(globalKey);
      const legacy = localStorage.getItem(legacyKey);
      global = raw ? JSON.parse(raw) || {} : { master: legacy == null || legacy === 'true' };
    } catch { /* Private browsing can still use this session's mix. */ }
  }
  readSettings();
  const supported = () => Boolean(Context) && !failed;
  const blocked = () => global.master === false;
  const enabled = () => supported() && !away && !document.hidden && !blocked() && requested !== 'off';
  const allowed = group => enabled() && global.categories?.[group] !== false &&
    (group !== 'ambient' || requested === 'full');
  const notify = () => window.dispatchEvent(new Event('vacancy-sound'));

  // Seconds from impact, fundamental Hz, seconds to ring out, peak, end Hz.
  // A negative Hz value is a filtered noise stroke (paper, gravel, radio).
  const sounds = {
    tap:     [[0, 480, .055, .079, 215], [0, -1400, .032, .082]],
    open:    [[0, -640, .12, .19], [.018, 196, .13, .09], [.053, 392, .17, .052]],
    close:   [[0, -920, .09, .13], [.009, 195, .09, .083, 118]],
    page:    [[0, -1700, .12, .13], [.061, -710, .17, .17], [.13, 180, .065, .061]],
    map:     [[0, 300, .1, .091, 136], [.007, -960, .08, .086], [.05, 586, .21, .047]],
    select:  [[0, 585, .11, .102], [0, 1136, .06, .031], [.016, 880, .115, .03]],
    checkin: [[0, -450, .13, .25], [.037, 659, .68, .092], [.04, 1322, .37, .042], [.045, 1770, .19, .023]],
    join:    [[0, -950, .11, .218], [0, 277, .17, .148, 84], [.076, 392, .18, .066], [.116, 588, .22, .065]],
    leave:   [[0, 392, .16, .072], [.069, -960, .13, .136], [.075, 261, .18, .065]],
    depart:  [[0, -520, .17, .23], [.073, 196, .36, .105], [.194, 294, .45, .09], [.21, 589, .23, .03]],
    tick:    [[0, 820, .056, .065], [0, -2130, .042, .071], [.077, 558, .069, .075], [.08, -1280, .05, .076]],
    reward:  [[0, 392, .38, .099], [.062, 494, .37, .078], [.129, 587, .44, .078], [.143, 1176, .25, .027]],
    level:   [[0, 196, .88, .103], [.03, 392, .63, .09], [.13, 494, .59, .079], [.23, 587, .56, .074],
              [.36, 784, .85, .075], [.364, 1570, .26, .027], [.42, 988, .68, .042]],
    trouble: [[0, -380, .48, .156], [0, 220, .53, .101, 196], [.15, 146.83, .65, .104]],
    water:   [[0, -1320, .14, .119], [.023, 435, .105, .12, 830], [.105, 602, .113, .095, 990], [.21, 784, .13, .05, 1175]],
    trade:   [[0, 690, .175, .077], [.003, 1459, .128, .027], [.075, 932, .26, .076], [.078, 1880, .22, .025]],
    repair:  [[0, 258, .12, .101, 146], [0, -860, .1, .19], [.104, -2110, .08, .14], [.107, 731, .294, .082]],
    radio:   [[0, -2300, .146, .135], [.039, 614, .12, .067], [.129, 800, .142, .049], [.211, -1580, .13, .124]],
    // Otis's two wooden knocks, the desk bell answered from outside, the gate latch.
    knock:   [[0,-1700,.048,.16],[.003,347,.15,.143,277],[.01,722,.089,.053],
              [.23,-1550,.044,.14],[.233,335,.151,.13,269],[.24,714,.085,.047]],
    rescue:  [[0,440,.37,.102],[.014,878,.22,.038],[.127,659,.52,.091],[.141,1322,.25,.029],
              [.314,880,.55,.072],[.315,443,.41,.048]],
    gate:    [[0,-540,.23,.24],[.018,212,.32,.11,84],[.127,-1350,.072,.138],[.13,635,.14,.056,355],[.14,117,.24,.093]],
    // Rattle on the counter, a relay snapping home, and a coin settling on edge.
    tumble:  [[0,-1200,.048,.12],[.018,316,.055,.081,205],[.09,-1910,.042,.129],[.1,397,.06,.074,240],
              [.17,-1470,.05,.121],[.22,330,.055,.079,247],[.265,-1300,.044,.11],[.31,261,.085,.082]],
    relay:   [[0,-2110,.033,.114],[.014,230,.071,.07,98],[.058,-1350,.036,.082]],
    crate:   [[0,-480,.085,.17],[0,182,.139,.107,95],[.039,313,.105,.043,214]],
    coin:    [[0,987,.32,.081],[.02,1480,.25,.045],[.195,-1460,.05,.093],[.202,1318,.226,.078],[.299,1975,.24,.046]],
    // A passing car gives two short taps. A spoon answers on a soup pot.
    horn:    [[0,-1400,.064,.065],[.06,395,.175,.085,376],[.061,495,.17,.064,470],
              [.29,385,.184,.075,357],[.291,482,.18,.052,448]],
    spoon:   [[0,-2600,.043,.14],[0,687,.18,.065],[0,1590,.32,.044],
              [.2,-2500,.039,.15],[.2,688,.17,.072],[.2,1587,.29,.045]],
    error:   [[0, 247, .133, .069], [.092, 196, .162, .084]],
    // The two notes from the front desk bell return at the end of the opening phrase.
    arrival: [[0, 146.83, 2.2, .054], [.08, 220, 1.7, .038], [.18, 440, 1.2, .046], [.55, 392, 1.15, .043],
              [.81, 329.63, 1.15, .044], [1.33, 98, 2.3, .058], [1.39, 294, 1.58, .045], [1.75, 494, 1.2, .038],
              [2.22, 392, 1.36, .033], [2.52, 196, 2.35, .05], [2.61, 659, 1.6, .029], [2.64, 330, 1.7, .032]],
  };

  const spareCues=window.VacancySpareData?.sound.cues;
  for(const [key,cue] of Object.entries(spareCues||{}))sounds[key]=cue.notes;

  // Render once per sound and reuse the mono buffer. A whole chord takes one
  // voice, so stopping a sound also cancels every future note in it.
  function render(name) {
    if (samples.has(name)) return samples.get(name);
    const notes = sounds[name];
    const length = Math.ceil(Math.max(...notes.map(([start,,duration]) => start + duration)) * rate);
    const buffer = ctx.createBuffer(1, length, rate);
    const data = buffer.getChannelData(0);
    let seed = 10221;
    for (const [start, hz, duration, peak, end = hz] of notes) {
      const offset = Math.floor(start * rate), frames = Math.floor(duration * rate);
      const attack = Math.min(frames / 5, rate * (name === 'arrival' ? .024 : .003));
      const cutoff = 1 - Math.exp(-2 * Math.PI * Math.abs(hz) / rate);
      const decay = Math.exp(-6 / frames);
      let phase = 0, level = peak, noise = 0;
      for (let i = 0; i < frames; i++) {
        let sample;
        if (hz < 0) {
          seed = Math.imul(seed, 16807) + 1 | 0;
          noise += (seed / 2147483648 - noise) * cutoff;
          sample = noise;
        } else {
          phase += (hz + (end - hz) * i / frames) * 2 * Math.PI / rate;
          sample = Math.sin(phase) + .19 * Math.sin(2.003 * phase);
        }
        data[offset + i] += sample * level * Math.min(1, i / attack, (frames - i) / 48);
        level *= decay;
      }
    }
    samples.set(name, buffer);
    return buffer;
  }

  // Soft stereo rain under a tin awning. Each ear has independent gusts.
  // The last samples crossfade into the start to avoid a click at the seam.
  function rain() {
    if (samples.has('rain')) return samples.get('rain');
    const frames = rate * 7, overlap = 1200;
    const buffer = ctx.createBuffer(2, frames, rate);
    let seed = 5381;
    for (let channel = 0; channel < 2; channel++) {
      const data = buffer.getChannelData(channel);
      let fine = 0, wind = 0;
      for (let i = 0; i < frames + overlap; i++) {
        seed = Math.imul(seed, 1664525) + 1013904223 | 0;
        fine += (seed / 2147483648 - fine) * .52;
        wind += (fine - wind) * .035;
        const wet = (.32 * fine + 1.5 * wind) * (.88 + .12 * Math.sin(channel + i * .000123));
        if (i < frames) data[i] = wet;
        else data[i - frames] += (wet - data[i - frames]) * (1 - (i - frames) / overlap);
      }
    }
    samples.set('rain', buffer);
    return buffer;
  }

  function stop(source) {
    voices.delete(source);
    source.onended = null;
    source.disconnect();
    source.stop();
  }
  function silence() {
    pending = null;
    for (const source of voices) stop(source);
    if (bed) {
      bed.source.disconnect();
      bed.source.stop();
      bed.gain.disconnect();
      bed = null;
    }
  }
  function unavailable() {
    failed = true;
    try { silence(); } catch { /* An interrupted device can invalidate its nodes. */ }
    ctx?.close?.().catch(() => {});
    ctx = null;
    notify();
  }
  function playSample(name) {
    if (voices.size >= 6) stop(voices.values().next().value);
    const source = ctx.createBufferSource();
    source.buffer = render(name);
    source.connect(ctx.destination);
    source.onended = () => { voices.delete(source); source.disconnect(); };
    voices.add(source);
    source.start();
  }

  // Playback rate darkens the weather outdoors at night and behind the counter.
  const weather = { arrival:[.045, .9], day:[.023, .83], night:[.026, .56], town:[.018, .43], away:[.03, .69] };
  function mix() {
    if (!ctx || ctx.state !== 'running' || !enabled()) return;
    try {
      if (pending) {
        const { name, time } = pending;
        pending = null;
        if (performance.now() - time < 240) play(name);
      }
      if (!allowed('ambient')) return;
      const [volume, speed] = weather[place] || [0, .6];
      if (!bed && volume) {
        const source = ctx.createBufferSource(), gain = ctx.createGain();
        source.buffer = rain();
        source.loop = true;
        gain.gain.value = 0;
        source.playbackRate.value = speed;
        source.connect(gain);
        gain.connect(ctx.destination);
        bed = { source, gain };
        source.start();
      }
      if (bed) {
        bed.gain.gain.setTargetAtTime(volume, ctx.currentTime, .16);
        bed.source.playbackRate.setTargetAtTime(speed, ctx.currentTime, .4);
      }
      if (place === 'arrival' && !themePlayed) {
        themePlayed = true;
        playSample('arrival');
      }
    } catch { unavailable(); }
  }
  function unlock() {
    if (!enabled()) return;
    try {
      if (!ctx) {
        ctx = new Context();
        ctx.onstatechange = mix;
        if (ctx.state === 'running') mix();
      }
      if (ctx.state !== 'running' && !resuming) {
        resuming = true;
        ctx.resume().then(mix, () => { pending = null; }).finally(() => { resuming = false; });
      }
    } catch { unavailable(); }
  }
  function play(name) {
    if (!ctx || !Object.hasOwn(sounds, name) || name === 'arrival') return;
    const group = spareCues?.[name]?.group ?? (['reward','level','trouble','water','trade','repair','tumble','coin','rescue','gate'].includes(name) ? 'rewards' : 'ui');
    if (!allowed(group)) return;
    if (ctx.state !== 'running') {
      if (resuming) pending = { name, time: performance.now() };
      return;
    }
    const at = ctx.currentTime;
    if (name === last && at - lastAt < .065) return;
    last = name;
    lastAt = at;
    try { playSample(name); } catch { unavailable(); }
  }
  function scene(next) {
    if (next === place || !(next === 'quiet' || Object.hasOwn(weather, next))) return;
    place = next;
    mix();
  }
  function refresh() {
    if (!ctx) return;
    silence();
    if (!enabled()) ctx.suspend().catch(() => {});
    else if (ctx.state !== 'running') unlock();
    else mix();
  }
  function setMode(value) {
    if (!modes.includes(value) || value === requested) return;
    requested = value;
    try { localStorage.setItem(key, value); } catch { /* Keep the session preference. */ }
    refresh();
    notify();
  }

  window.addEventListener('storage', event => {
    if (![key, globalKey, legacyKey, null].includes(event.key)) return;
    readSettings();
    refresh();
    notify();
  });
  document.addEventListener('visibilitychange', refresh);
  window.addEventListener('pagehide', () => { away = true; refresh(); });
  window.addEventListener('pageshow', () => { away = false; refresh(); });
  window.VacancyAudio = Object.freeze({ unlock, mode: () => requested, supported, blocked, setMode, scene, play });
})();
