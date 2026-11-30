import { BellwakeEngine as E } from '../../../supabase/functions/_shared/arcade/bellwake/engine.js';
import { createBellwakeArt } from './art.js';
import { createJournal } from './journal.js';
import { ledgerIcon } from './menuIcons.js';

// Fit the LCD's aperture, which has a different aspect ratio from the device.
// Stay within the largest view the simulation uses when placing offscreen foes.
export function fitBellwakeCamera(lcdWidth, lcdHeight) {
  if (lcdWidth <= 0 || lcdHeight <= 0) return { width: E.VW, height: E.VH };
  const aspect = lcdWidth / lcdHeight;
  const preferredWidth = aspect < 1 ? 176 : E.VW;
  const width = Math.max(128, Math.min(preferredWidth, Math.round(E.PORTRAIT_MAX_HEIGHT * aspect)));
  const height = Math.max(112, Math.min(E.PORTRAIT_MAX_HEIGHT, Math.round(width / aspect)));
  return { width, height };
}

const clock = (ticks) => {
  const s = Math.floor(ticks / 60);
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
};
const directions = {
  ArrowUp: [0, -1],
  KeyW: [0, -1],
  ArrowDown: [0, 1],
  KeyS: [0, 1],
  ArrowLeft: [-1, 0],
  KeyA: [-1, 0],
  ArrowRight: [1, 0],
  KeyD: [1, 0],
};
const el = (tag, cl, txt) => {
  const n = document.createElement(tag);
  if (cl) n.className = cl;
  if (txt !== undefined) n.textContent = txt;
  return n;
};

export function mountBellwake(root, { prefix, api, onContext, onExit }) {
  const canvas = el('canvas', 'bw-canvas');
  canvas.width = E.VW;
  canvas.height = E.VH;
  canvas.setAttribute('aria-label', 'The Drowned Parish');
  function indicator(symbol, label, modifier) {
    const group = el('div', 'bw-gauge ' + modifier);
    group.append(ledgerIcon(symbol), el('span', 'bw-sr', label + ' '));
    const value = el('b');
    group.append(value);
    return { group, value };
  }
  const health = indicator('heart', 'Health', 'bw-health'),
    elapsed = indicator('watch', 'Elapsed', 'bw-time'),
    experience = indicator('glass', 'Keeper level', 'bw-level'),
    hud = el('div', 'bw-hud'),
    track = el('div', 'bw-track'),
    fill = el('i');
  hud.setAttribute('role', 'group');
  hud.setAttribute('aria-label', 'Keeper status');
  track.setAttribute('role', 'progressbar');
  track.setAttribute('aria-label', 'Bellglass toward next level');
  track.setAttribute('aria-valuemin', '0');
  track.append(fill);
  hud.append(health.group, elapsed.group, experience.group, track);
  const hint = el('div', 'bw-hint'),
    menu = el('div', 'bw-menu'),
    world = el('div', 'bw-world');
  menu.setAttribute('aria-label', 'Watch ledger');
  hint.setAttribute('role', 'status');
  world.append(canvas, hud, hint);
  root.append(world, menu);
  const ctx = canvas.getContext('2d'),
    art = createBellwakeArt(),
    held = new Set(),
    blocked = new Set();
  let painted = '',
    scene = 'title',
    run = null,
    last = 0,
    carry = 0,
    raf = 0,
    dead = false,
    index = 0,
    items = [],
    stick = [0, 0],
    latched = false,
    serial = 0,
    busy = false;
  let board = null,
    notice = '',
    audio = null,
    muted = true,
    menuBeforeGuide = 'title';
  const motionPreference = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  let reduced = motionPreference?.matches ?? false;
  function motionChanged(event) {
    reduced = event.matches;
    painted = '';
    requestPaint();
  }
  const journal = createJournal(prefix, api, () => {
    if (!dead && scene === 'result') drawMenu();
  });
  try {
    muted = localStorage.getItem(prefix + ':sound') !== 'on';
  } catch {
    /* Sound stays off. */
  }
  function sound(note) {
    if (muted || !audio || audio.state !== 'running') return;
    const tones = {
      gem: 620,
      level: 480,
      relic: 570,
      bell: 185,
      notice: 270,
      hurt: 130,
      boss: 200,
      end: 110,
      dawn: 680,
    };
    const o = audio.createOscillator(),
      g = audio.createGain();
    o.type = note === 'hurt' ? 'triangle' : 'sine';
    o.frequency.value = tones[note] || 330;
    const now = audio.currentTime,
      duration = note === 'gem' ? 0.05 : 0.16;
    o.frequency.exponentialRampToValueAtTime(
      o.frequency.value * (note === 'hurt' ? 0.62 : 1.35),
      now + duration,
    );
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.055, now + 0.009);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    o.connect(g).connect(audio.destination);
    o.start(now);
    o.stop(now + duration + 0.01);
  }
  function toggleAudio() {
    muted = !muted;
    try {
      localStorage.setItem(prefix + ':sound', muted ? 'off' : 'on');
    } catch {}
    if (!muted) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        audio ??= new AC();
        void audio
          .resume()
          .then(() => sound('bell'))
          .catch(() => {});
      } catch {}
    }
    drawMenu();
  }
  function neutral() {
    for (const k of held) blocked.add(k);
    held.clear();
    stick = [0, 0];
    latched = false;
    carry = 0;
    last = 0;
  }
  function requestPaint() {
    if (!dead && !document.hidden && !raf) raf = requestAnimationFrame(watch);
  }
  function sceneTo(next) {
    scene = next;
    index = 0;
    neutral();
    onContext(next + '-' + ++serial);
    drawMenu();
    requestPaint();
  }
  function button(title, act, { detail, tag, icon = 'glass', group = menu, variant = '' } = {}) {
    const n = el('button', 'bw-option' + (variant ? ' bw-' + variant : ''));
    n.type = 'button';
    n.setAttribute('aria-label', title);
    const copy = el('span', 'bw-option-copy');
    if (tag) copy.append(el('small', 'bw-tag', tag));
    copy.append(el('strong', '', title));
    if (detail || tag) {
      const description = el('span', detail ? 'bw-detail' : 'bw-sr', detail || tag);
      description.id = 'bw-description-' + serial + '-' + items.length;
      copy.append(description);
      n.setAttribute('aria-describedby', description.id);
    }
    const mark = el('span', 'bw-stamp');
    mark.append(ledgerIcon(icon));
    n.append(mark, copy);
    const ix = items.length;
    items.push({ n, act });
    n.addEventListener('focus', () => {
      index = ix;
      hilite(false);
    });
    n.addEventListener('click', () => {
      if (!busy) {
        index = ix;
        act();
      }
    });
    group.append(n);
    return n;
  }
  function hilite(scroll = true) {
    items.forEach(({ n }, i) => (n.dataset.active = String(i === index)));
    if (scroll && items[index]) {
      const n = items[index].n;
      const row = n.getBoundingClientRect();
      const panel = menu.getBoundingClientRect();
      if (row.top < panel.top) menu.scrollTop -= panel.top - row.top;
      else if (row.bottom > panel.bottom) menu.scrollTop += row.bottom - panel.bottom;
    }
  }
  function title(text, kicker, detail) {
    const head = el('header', 'bw-heading');
    if (kicker) head.append(el('p', 'bw-kicker', kicker));
    head.append(el('h2', '', text));
    if (detail) head.append(el('p', 'bw-sub', detail));
    menu.append(head);
  }
  function actions(style = '') {
    const group = el('div', 'bw-actions ' + style);
    menu.append(group);
    return group;
  }
  function statLine(entries) {
    const list = el('dl', 'bw-stats');
    for (const [label, value] of entries) {
      const pair = el('div');
      pair.append(el('dt', '', label), el('dd', '', String(value)));
      list.append(pair);
    }
    menu.append(list);
  }
  function kit(state) {
    const tools = el('ul', 'bw-kit');
    tools.setAttribute('aria-label', 'Keeper loadout');
    for (const [key, rank] of Object.entries(state.gear)) {
      const tool = el('li');
      const gear = E.BOOK[key];
      const name = state.evolved[key] ? gear.evolution : gear.name;
      tool.title = name + ' · rank ' + rank;
      tool.append(ledgerIcon(key), el('span', '', name), el('b', '', String(rank)));
      tools.append(tool);
    }
    menu.append(tools);
  }
  function fresh(seed, ticket) {
    return {
      v: 1,
      ticket,
      state: E.newRun(seed),
      seed,
      queue: [],
      open: [],
      openTicks: 0,
      sequence: 0,
      rankStatus: ticket ? 'In progress' : 'Practice',
    };
  }
  function beginNew(rank = false) {
    const existing = journal.read();
    if (existing && ['play', 'choice'].includes(existing.state?.mode)) {
      pendingMode = rank;
      sceneTo('replace');
      return;
    }
    start(rank);
  }
  let pendingMode = false;
  async function start(rank) {
    if (busy) return;
    busy = true;
    notice = '';
    if (rank) {
      notice = 'Contacting the club…';
      drawMenu();
    }
    try {
      let ticket = null,
        seed;
      if (rank) {
        const id = journal.pendingStart() || crypto.randomUUID();
        journal.saveStart(id);
        ticket = await api.start(id);
        if (dead) return;
        if (ticket.status !== 'started') {
          journal.clearStart();
          throw Error('This ticket is closed. Start another watch.');
        }
        seed = Number(ticket.seed) >>> 0;
      } else {
        const a = new Uint32Array(1);
        crypto.getRandomValues(a);
        seed = a[0];
      }
      if (dead) return;
      run = fresh(seed, ticket);
      journal.persist(run);
      journal.clearStart();
      notice = '';
      sceneTo('playing');
    } catch (e) {
      if (!dead) {
        notice = e.message || 'The club is unavailable. Practice is ready.';
        sceneTo('title');
      }
    } finally {
      busy = false;
    }
  }
  function resume() {
    const saved = journal.read();
    if (!saved?.state || !['play', 'choice'].includes(saved.state.mode)) {
      notice = 'This watch has ended.';
      sceneTo('title');
      return;
    }
    if (!run || run.seed !== saved.seed || run.ticket?.runId !== saved.ticket?.runId) run = saved;
    sceneTo(run.state.mode === 'choice' ? 'choice' : 'playing');
    void journal.flush(run);
  }
  function save(force = true) {
    if (run) {
      journal.persist(run);
      if (run.ticket) void journal.flush(run, force);
    }
  }
  function finished() {
    const r = E.result(run.state);
    const b = journal.best();
    if (E.better(r, b)) journal.bestSave(r);
    save();
    sceneTo('result');
  }
  function choose(k) {
    if (!run || !run.state.cards.includes(k)) return;
    journal.pick(run, k);
    E.select(run.state, k);
    save();
    sceneTo(run.state.mode === 'choice' ? 'choice' : 'playing');
  }
  function settings(group) {
    const soundButton = button('Sound ' + (muted ? 'off' : 'on'), toggleAudio, {
      icon: muted ? 'muted' : 'sound', variant: 'minor', group,
    });
    soundButton.setAttribute('aria-pressed', String(!muted));
  }
  function drawMenu() {
    const oldFocus = items.findIndex(item => item.n === document.activeElement);
    const oldTop = root.dataset.scene === scene ? menu.scrollTop : 0;
    items = [];
    menu.replaceChildren();
    menu.scrollTop = 0;
    root.dataset.scene = scene;
    menu.hidden = scene === 'playing';
    hud.hidden = scene !== 'playing';
    hint.hidden = scene !== 'playing';
    if (scene === 'playing') return;
    if (scene === 'title') {
      title('Bellwake', 'The Drowned Parish');
      const saved = journal.read();
      const primary = actions('bw-primary');
      if (['play', 'choice'].includes(saved?.state?.mode))
        button('Continue watch', resume, { group: primary, icon: 'play' });
      if (api) button('Daily watch', () => beginNew(true), { group: primary, icon: 'bell', tag: 'Club challenge' });
      button('Practice', () => beginNew(false), { group: primary, icon: 'compass' });
      const links = actions('bw-links');
      if (api) button('Club board', showBoard, { group: links, icon: 'board', variant: 'minor' });
      button('Field notes', () => { menuBeforeGuide = 'title'; sceneTo('guide'); },
        { group: links, icon: 'book', variant: 'minor' });
      button('Eject cartridge', exit, { group: links, icon: 'eject', variant: 'minor' });
    } else if (scene === 'replace') {
      title('Start a new watch?', 'Keeper’s log', 'Your saved watch will be replaced.');
      button('Continue this watch', resume, { icon: 'lantern' });
      button('Start new watch', () => start(pendingMode), { icon: 'bell' });
      button('Back', () => sceneTo('title'), { icon: 'back', variant: 'minor' });
    } else if (scene === 'choice') {
      const state = run.state;
      title(state.choiceType === 'relic' ? 'Open the reliquary' : 'Choose an upgrade',
        state.choiceType === 'relic' ? 'Elite reliquary' : 'Keeper · Level ' + state.level);
      const cards = actions('bw-upgrades');
      for (const key of state.cards) {
        const card = E.choice(state, key);
        button(card.name, () => choose(key), {
          detail: card.text, tag: card.tag, icon: key, group: cards, variant: 'upgrade',
        });
      }
    } else if (scene === 'pause') {
      title('Watch paused', run.ticket ? 'Daily watch' : 'Practice watch');
      statLine([['Elapsed', clock(run.state.tick)], ['Banished', run.state.kills], ['Level', run.state.level]]);
      button('Resume', () => sceneTo('playing'), { icon: 'play' });
      const links = actions('bw-links bw-pairs');
      button('Loadout & field notes', () => { menuBeforeGuide = 'pause'; sceneTo('guide'); },
        { group: links, icon: 'book', variant: 'minor' });
      settings(links);
      button('Save & eject', exit, { icon: 'eject', variant: 'minor' });
    } else if (scene === 'guide') {
      title('Field notes', 'Keeper’s handbook');
      if (run && menuBeforeGuide === 'pause') kit(run.state);
      const notes = el('dl', 'bw-notes');
      for (const [symbol, label, description] of [
        ['compass', 'Keep moving', 'Steer with the stick, arrow keys or WASD. Your weapons fire on their own. Hold out until 10:00.'],
        ['glass', 'Gather bellglass', 'Pick up the glass spirits leave behind to gain levels and choose upgrades.'],
        ['bell', 'Ring the posts', 'Cross a lit bellpost to stun spirits in its lane and draw in loose glass.'],
        ['chime', 'Evolve a weapon', 'Carry its matching charm and reach weapon rank 4. Then open an elite’s reliquary.'],
      ]) {
        const entry = el('div');
        const term = el('dt', '', label);
        term.prepend(ledgerIcon(symbol));
        entry.append(term, el('dd', '', description));
        notes.append(entry);
      }
      menu.append(notes);
      const links = actions('bw-links bw-pairs');
      settings(links);
      button('Back', () => sceneTo(menuBeforeGuide), { group: links, icon: 'back', variant: 'minor' });
    } else if (scene === 'result') {
      const r = E.result(run.state);
      title(r.clear ? 'Dawn breaks' : 'The last bell', run.ticket ? 'Daily watch · Watch report' : 'Practice · Watch report');
      statLine([['Survived', clock(r.ticks)], ['Banished', r.kills], ['Level', r.level]]);
      if (r.boss) menu.append(el('p', 'bw-distinction', 'Bellbreaker'));
      kit(run.state);
      if (run.ticket) {
        const sync = el('p', 'bw-receipt', run.rankStatus);
        sync.setAttribute('role', 'status');
        menu.append(sync);
      } else {
        const best = journal.best();
        if (best) menu.append(el('p', 'bw-receipt', 'Personal best · ' + clock(best.ticks) + ' · ' + best.kills + ' banished'));
      }
      button('Play again', () => beginNew(Boolean(run.ticket)), { icon: 'play' });
      const links = actions('bw-links');
      if (run.ticket && run.queue.length) button('Retry sync', () => journal.flush(run, true),
        { group: links, icon: 'retry', variant: 'minor' });
      if (run.ticket) button('Club board', showBoard, { group: links, icon: 'board', variant: 'minor' });
      button('Title', () => sceneTo('title'), { group: links, icon: 'back', variant: 'minor' });
    } else if (scene === 'board') {
      title('Daily club board', 'Watch register', board?.day ? board.day + ' · Eastern time' : 'Today’s watch');
      if (!board && !notice) menu.append(el('p', 'bw-receipt', 'Loading standings…'));
      if (board) {
        if (!board.entries.length) menu.append(el('p', 'bw-empty', 'No watches recorded today.'));
        const standings = el('ol', 'bw-standings');
        for (const entry of board.entries) {
          const standing = el('li', 'bw-stand');
          standing.append(el('b', 'bw-place', String(entry.rank)), el('strong', '', entry.displayName + (entry.isMe ? ' (you)' : '')),
            el('span', 'bw-score', clock(entry.ticks) + ' · ' + entry.kills + ' banished'));
          if (entry.clear || entry.boss) standing.append(el('small', 'bw-awards', [entry.clear && 'Dawn', entry.boss && 'Bellbreaker'].filter(Boolean).join(' · ')));
          standings.append(standing);
        }
        menu.append(standings);
      }
      const links = actions('bw-links bw-pairs');
      button('Refresh', showBoard, { group: links, icon: 'retry', variant: 'minor' });
      button('Back', () => { notice = ''; sceneTo('title'); }, { group: links, icon: 'back', variant: 'minor' });
    }
    if (notice) {
      const msg = el('p', 'bw-notice', notice);
      msg.setAttribute('role', 'status');
      menu.append(msg);
    }
    index = Math.min(index, Math.max(0, items.length - 1));
    hilite(false);
    if (oldFocus >= 0 && items[index]) {
      items[index].n.focus({ preventScroll: true });
      menu.scrollTop = oldTop;
    }
  }
  let boardRequest = 0;
  async function showBoard() {
    if (!api) return;
    const id = ++boardRequest;
    board = null;
    notice = '';
    sceneTo('board');
    try {
      const data = await api.board();
      if (!dead && scene === 'board' && id === boardRequest) board = data;
    } catch (e) {
      if (!dead && scene === 'board' && id === boardRequest) notice = e.message || 'Standings unavailable.';
    }
    if (!dead && scene === 'board' && id === boardRequest) drawMenu();
  }
  function exit() {
    save();
    onExit();
  }
  function pause() {
    if (scene === 'playing') {
      save();
      sceneTo('pause');
    } else neutral();
  }
  function confirm() {
    if (busy) return;
    if (scene === 'playing') pause();
    else items[index]?.act();
  }
  function back() {
    if (busy) return;
    if (scene === 'playing') pause();
    else if (scene === 'pause') sceneTo('playing');
    else if (scene === 'title') exit();
    else if (scene === 'guide') sceneTo(menuBeforeGuide);
    else if (scene === 'choice') {
      /* An upgrade must be chosen before play resumes. */
    } else {
      notice = '';
      sceneTo('title');
    }
  }
  function nav(n) {
    if (!items.length || busy) return;
    index = (index + n + items.length) % items.length;
    items[index].n.focus({ preventScroll: true });
    hilite();
  }
  function movement(v) {
    if (scene === 'playing') {
      stick = [v.x, v.y];
      return;
    }
    const mag = Math.hypot(v.x, v.y);
    if (mag < 0.3) latched = false;
    if (!latched && mag > 0.62) {
      latched = true;
      nav(Math.abs(v.y) >= Math.abs(v.x) ? Math.sign(v.y) : Math.sign(v.x));
    }
  }
  function keydown(e) {
    if (e.metaKey || e.ctrlKey || e.altKey || dead) return;
    if (directions[e.code]) {
      e.preventDefault();
      if (blocked.has(e.code)) return;
      if (scene === 'playing') {
        held.add(e.code);
      } else if (!e.repeat) {
        const d = directions[e.code];
        nav(d[1] || d[0]);
      }
      return;
    }
    if (
      e.code === 'Escape' ||
      e.code === 'KeyX' ||
      e.code === 'KeyZ' ||
      e.code === 'Enter' ||
      e.code === 'Space'
    ) {
      if ((e.code === 'Enter' || e.code === 'Space') && e.target?.closest?.('button')) return;
      e.preventDefault();
      if (e.repeat) return;
      if (e.code === 'Escape' || e.code === 'KeyX') back();
      else confirm();
    }
  }
  function keyup(e) {
    held.delete(e.code);
    blocked.delete(e.code);
  }
  let viewportDirty = true;
  let viewWidth = E.VW, viewHeight = E.VH;
  let paintedState = null, paintedTick = -1;
  const hudState = {};
  function resizeView() {
    viewportDirty = true;
    requestPaint();
  }
  function hide() {
    if (document.hidden) {
      cancelAnimationFrame(raf);
      raf = 0;
      pause();
    } else requestPaint();
  }
  function updateHud(s) {
    if (hudState.hp !== s.p.hp || hudState.max !== s.p.max || hudState.guard !== s.p.guard) {
      health.value.textContent = s.p.hp + '/' + s.p.max + (s.p.guard ? ' ◆' : '');
      health.group.setAttribute('aria-label', 'Health ' + s.p.hp + ' of ' + s.p.max + (s.p.guard ? ', shielded' : ''));
      health.group.dataset.critical = String(s.p.hp <= 2);
      Object.assign(hudState, { hp: s.p.hp, max: s.p.max, guard: s.p.guard });
    }
    if (hudState.level !== s.level) {
      experience.value.textContent = 'Lv ' + s.level;
      hudState.level = s.level;
    }
    if (hudState.xp !== s.xp || hudState.needed !== s.needed) {
      fill.style.transform = 'scaleX(' + Math.min(1, s.xp / s.needed) + ')';
      track.setAttribute('aria-valuenow', String(s.xp));
      track.setAttribute('aria-valuemax', String(s.needed));
      hudState.xp = s.xp;
      hudState.needed = s.needed;
    }
    const second = Math.floor(s.tick / 60);
    const postMask = Number(s.postUsed[0]) | (Number(s.postUsed[1]) << 1) | (Number(s.postUsed[2]) << 2);
    if (hudState.second !== second || hudState.postMask !== postMask) {
      elapsed.value.textContent = clock(s.tick);
      const active = E.POSTS.find((post, i) => !s.postUsed[i] && second >= post.at - 5 && second < post.at + 7);
      const message = active ? (second < active.at ? 'Bell stirring · ' : 'Bell armed · ') + active.name
        : second >= 510 && second < 518 ? 'The Bell Eater is here'
        : second < 5 ? 'Move to collect bellglass' : '';
      if (hint.textContent !== message) hint.textContent = message;
      hudState.second = second;
      hudState.postMask = postMask;
    }
  }
  function watch(t) {
    raf = 0;
    if (dead || document.hidden) return;
    if (scene === 'playing' && run) {
      if (last) carry += Math.min(120, Math.max(0, t - last));
      last = t;
      while (carry >= 1000 / 60 && scene === 'playing') {
        carry -= 1000 / 60;
        const s = run.state;
        let x = 0,
          y = 0;
        for (const key of held) {
          x += directions[key][0];
          y += directions[key][1];
        }
        const v = s.tick % 2 === 0 ? E.packed(x || y ? x : stick[0], x || y ? y : stick[1]) : s.input;
        journal.move(run, v[0], v[1]);
        E.step(s, v);
        if (s.sound.length) {
          for (const n of new Set(s.sound)) sound(n);
          s.sound = [];
        }
        if (run.openTicks >= 360) void journal.flush(run, true);
        if (s.mode === 'choice') {
          save();
          sceneTo('choice');
        } else if (s.mode !== 'play') {
          finished();
        } else if (s.tick % 360 === 0) journal.persist(run);
      }
    }
    if (run && (scene === 'playing' || scene === 'pause' || scene === 'choice' || scene === 'result' || (scene === 'guide' && menuBeforeGuide === 'pause'))) {
      let redraw = painted !== 'arena';
      if (viewportDirty || redraw) {
        const view = fitBellwakeCamera(world.clientWidth, world.clientHeight);
        viewWidth = view.width;
        viewHeight = view.height;
        viewportDirty = false;
      }
      if (canvas.width !== viewWidth || canvas.height !== viewHeight) {
        canvas.width = viewWidth;
        canvas.height = viewHeight;
        redraw = true;
      }
      const state = run.state;
      if (redraw || paintedState !== state || paintedTick !== state.tick) {
        art.arena(ctx, state, reduced);
        painted = 'arena';
        paintedState = state;
        paintedTick = state.tick;
      }
      if (scene === 'playing') updateHud(state);
    } else if (ctx && painted !== 'cover') {
      canvas.width = E.VW;
      canvas.height = E.VH;
      art.cover(ctx);
      painted = 'cover';
    }
    if (scene === 'playing') requestPaint();
  }
  const online = () => {
    if (run) void journal.flush(run, true);
    void journal.retryOthers(run?.ticket?.runId);
  };
  const unload = () => {
    save();
    pause();
  };
  window.addEventListener('keydown', keydown);
  window.addEventListener('keyup', keyup);
  window.addEventListener('blur', pause);
  window.addEventListener('online', online);
  window.addEventListener('pagehide', unload);
  document.addEventListener('visibilitychange', hide);
  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(resizeView) : null;
  observer?.observe(world);
  if (!observer) window.addEventListener('resize', resizeView);
  if (motionPreference?.addEventListener) motionPreference.addEventListener('change', motionChanged);
  else motionPreference?.addListener?.(motionChanged);
  sceneTo('title');
  const saved = journal.read();
  void journal.retryOthers(['play', 'choice'].includes(saved?.state?.mode) ? saved?.ticket?.runId : null);
  return {
    movement,
    confirm,
    back,
    pause,
    power() {
      if (scene === 'playing') {
        pause();
        return false;
      }
      save();
      return true;
    },
    dispose() {
      dead = true;
      art.dispose();
      save();
      cancelAnimationFrame(raf);
      observer?.disconnect();
      if (!observer) window.removeEventListener('resize', resizeView);
      if (motionPreference?.removeEventListener) motionPreference.removeEventListener('change', motionChanged);
      else motionPreference?.removeListener?.(motionChanged);
      neutral();
      window.removeEventListener('keydown', keydown);
      window.removeEventListener('keyup', keyup);
      window.removeEventListener('blur', pause);
      window.removeEventListener('online', online);
      window.removeEventListener('pagehide', unload);
      document.removeEventListener('visibilitychange', hide);
      void audio?.close().catch(() => {});
      root.replaceChildren();
    },
  };
}
