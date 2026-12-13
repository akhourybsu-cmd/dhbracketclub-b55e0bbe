import { BellwakeEngine as E } from '../../../supabase/functions/_shared/arcade/bellwake/engine.js';
import { fronts } from '../../../supabase/functions/_shared/arcade/bellwake/tides.js';
import { createBellwakeArt } from './art.js';
import { createJournal } from './journal.js';
import { ledgerIcon } from './menuIcons.js';
import { advanceWatch, earnedSparks, lightFor, lights, startPractice, takeUpgrade } from './keeper.js';
import { clock, loadout, nextGoal, pickupSeconds, readyToEvolve, upgradeDetail, watchObjective } from './ledger.js';
import { chartPanel, el, gearStrip, loadoutPanel, rankPips, upgradeReceipt } from './instruments.js';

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
  const hearts = el('span', 'bw-hearts');
  hearts.setAttribute('aria-hidden', 'true');
  health.group.setAttribute('role', 'img');
  health.group.prepend(hearts);
  const target = el('div', 'bw-target');
  const targetBar = el('i');
  target.append(el('b', '', 'Bell Eater'), targetBar);
  target.setAttribute('role', 'meter');
  target.setAttribute('aria-label', 'Bell Eater health');
  target.hidden = true;
  const xp = el('small', 'bw-glass-count');
  experience.group.append(xp);
  elapsed.group.append(el('small', 'bw-limit', '/ ' + clock(E.END)));
  const instruments = el('div', 'bw-tools'),
    inspect = el('button', 'bw-inspect'),
    boost = el('span', 'bw-boost'),
    objective = el('span', 'bw-objective');
  inspect.type = 'button';
  inspect.setAttribute('aria-label', 'View loadout');
  inspect.addEventListener('click', openLoadout);
  boost.hidden = true;
  instruments.append(inspect, boost, objective, target);
  hud.append(health.group, elapsed.group, experience.group, instruments, track);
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
    menuBeforeGuide = 'title',
    menuBeforeLights = 'title',
    lastGem = -1,
    callout = '',
    calloutEnd = 0,
    saveFailed = false;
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
  function enableAudio() {
    if (muted || audio?.state === 'running') return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      audio ??= new AC();
      void audio.resume().catch(() => {});
    } catch { /* Unsupported audio must never interrupt play. */ }
  }
  function sound(note) {
    if (muted || !audio || audio.state !== 'running') return;
    // A bell can draw in dozens of shards. Play one rising figure instead of a wall of sound.
    if (note === 'gem') {
      if (audio.currentTime - lastGem < .075) return;
      lastGem = audio.currentTime;
    }
    const tones = {
      gem: [523, 659, 784, 880][(run?.state.xp || 0) % 4],
      claim: 392,
      evolve: 784,
      level: 480,
      relic: 570,
      bell: 185,
      notice: 270,
      surge: 196,
      hurt: 130,
      boss: 200,
      end: 110,
      dawn: 680,
    };
    const o = audio.createOscillator(),
      g = audio.createGain();
    o.type = note === 'hurt' || note === 'surge' ? 'triangle' : 'sine';
    o.frequency.value = tones[note] || 330;
    const now = audio.currentTime,
      duration = note === 'gem' ? 0.05 : note === 'surge' ? 0.46 : 0.16;
    o.frequency.exponentialRampToValueAtTime(
      o.frequency.value * (note === 'hurt' ? 0.62 : note === 'surge' ? 0.5 : 1.35),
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
      enableAudio();
      void audio?.resume().then(() => sound('bell')).catch(() => {});
    } else void audio?.suspend().catch(() => {});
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
  function sceneTo(next, selected = 0) {
    if (next === 'playing') {
      enableAudio();
      hudState.second = -1;
      const gear = gearStrip(run.state);
      inspect.replaceChildren(gear, el('span', 'bw-peek', '›'));
      inspect.setAttribute('aria-description', gear.title);
      viewportDirty = true;
      paintedTick = -1;
    }
    scene = next;
    index = selected;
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
  let inspectFrom, inspectIndex, compact, showBoosts;
  function compactKit() {
    return world.clientHeight < 300 || (world.clientHeight < 563 && world.clientWidth < 530);
  }
  function openLoadout() {
    if (!run || !['playing', 'choice', 'pause'].includes(scene)) return;
    showBoosts = false;
    inspectFrom = scene;
    inspectIndex = index;
    if (scene === 'playing') save();
    sceneTo('loadout');
  }
  function closeLoadout() {
    sceneTo(inspectFrom, inspectIndex);
  }
  function loadoutButton() {
    const row = button('Loadout', openLoadout, { icon: 'book', variant: 'inspect-row' });
    const gear = gearStrip(run.state);
    row.append(gear, el('span', 'bw-peek', '›'));
    row.setAttribute('aria-description', gear.title);
  }
  function kit(state) {
    const tools = el('ul', 'bw-kit');
    tools.setAttribute('aria-label', 'Keeper loadout');
    for (const [key, rank] of Object.entries(state.gear)) {
      const tool = el('li');
      const gear = E.BOOK[key];
      const name = state.evolved[key] ? gear.evolution : gear.name;
      const ready = gear.kind === 'weapon' && readyToEvolve(state, key);
      tool.title = name + ' · rank ' + rank;
      if (ready) tool.className = 'bw-ready';
      tool.append(ledgerIcon(key), el('span', '', name), el('b', '', state.evolved[key] ? '✦' : ready ? 'Ready' : String(rank)));
      tools.append(tool);
    }
    menu.append(tools);
  }
  function lampMeter(from) {
    const log = journal.keeper();
    const next = lights.find(l => l.at > log.sparks);
    const reached = lights.filter(l => l.at <= log.sparks).at(-1);
    const newlyLit = from === 'result' && reached.at > (run.startSparks ?? log.sparks);
    const name = newlyLit ? reached.name + ' unlocked' : 'Lanterns';
    const n = button(name, () => {
      menuBeforeLights = from;
      sceneTo('lights');
    }, { icon: 'lantern', variant: 'lamp-meter' });
    const amount = next ? log.sparks + ' / ' + next.at : log.sparks;
    n.append(el('span', 'bw-sparks', amount + ' sparks'));
    if (next) {
      const progress = el('i');
      progress.style.width = (100 * (log.sparks - reached.at) / (next.at - reached.at)) + '%';
      n.append(progress);
    }
    n.setAttribute('aria-description', amount + ' sparks' + (next ? ' · Next ' + next.name : ' · All unlocked'));
  }

  function lampRoom() {
    const log = journal.keeper();
    title('Lanterns', log.sparks + ' sparks · On this device', 'Practice only. Daily uses the Keeper’s light.');
    const rack = actions('bw-rack');
    for (const light of lights) {
      const equipped = lightFor(log).id === light.id;
      const unlocked = light.at <= log.sparks;
      if (!unlocked) {
        const locked = el('div', 'bw-locked');
        const copy = el('div');
        copy.append(el('strong', '', light.name), el('div', '', light.effect));
        locked.append(ledgerIcon(light.icon), copy, el('b', '', light.at + ' ✦'));
        rack.append(locked);
        continue;
      }
      const pick = button(light.name, () => {
        notice = journal.equip(light.id) ? '' : 'Could not save the lantern. Check device storage.';
        drawMenu();
      }, { icon: light.icon, detail: light.effect, group: rack });
      pick.setAttribute('aria-pressed', String(equipped));
      if (equipped) pick.append(el('b', 'bw-equipped', '✓'));
    }
    menu.append(el('p', 'bw-spark-guide', 'Sparks · Level +1 · Bell or evolution +2 · Boss +3 · Dawn +4'));
    button('Back', () => { notice = ''; sceneTo(menuBeforeLights); }, { icon: 'back', variant: 'minor' });
  }

  function fresh(seed, ticket) {
    const state = E.newRun(seed, ticket ? ticket.revision ?? 1 : 2);
    const log = journal.keeper();
    return {
      v: 1,
      ticket,
      state,
      watchId: ticket?.runId || crypto.randomUUID?.() || seed + '-' + Date.now(),
      startSparks: log.sparks,
      practice: ticket ? null : startPractice(state, log),
      seed,
      queue: [],
      open: [],
      openTicks: 0,
      sequence: 0,
      rankStatus: ticket ? 'In progress' : 'Practice',
    };
  }
  let pendingWatch, resetFrom;
  function askReset(watch) {
    pendingWatch = watch;
    resetFrom = scene;
    notice = '';
    sceneTo('reset');
  }
  function keepWatch() {
    notice = '';
    sceneTo(resetFrom);
  }
  function discard() {
    if (!journal.reset(pendingWatch)) {
      notice = 'Couldn’t reset this watch. Check the save and try again.';
      drawMenu();
      return;
    }
    // No later eject, power-off or pagehide should resave the discarded watch.
    run = null;
    pendingWatch = null;
    notice = '';
    saveFailed = false;
    sceneTo('title');
  }
  function beginNew(rank = false) {
    const existing = journal.read();
    if (existing && ['play', 'choice'].includes(existing.state?.mode)) {
      pendingMode = rank;
      pendingWatch = existing;
      sceneTo('replace');
      return;
    }
    start(rank);
  }
  let pendingMode = false;
  async function start(rank, previous = null) {
    if (busy) return;
    enableAudio();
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
      const next = fresh(seed, ticket);
      if (previous && !journal.reset(previous, next)) {
        throw Error('Couldn’t replace the saved watch. Check the save and try again.');
      }
      run = next;
      pendingWatch = null;
      calloutEnd = hitEnd = 0;
      saveFailed = !previous && !journal.persist(run);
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
      saveFailed = !journal.checkpoint(run);
      if (run.ticket) void journal.flush(run, force);
    }
  }
  function finished() {
    const r = E.result(run.state);
    const b = journal.best(run);
    if (E.better(r, b)) journal.bestSave(run, r);
    save();
    sceneTo('result');
  }
  function choose(k) {
    if (!run || !run.state.cards.includes(k)) return;
    journal.pick(run, k);
    const s = run.state;
    const card = upgradeDetail(s, k);
    const evolved = k.startsWith('evolve-');
    const healthBefore = s.p.hp;
    takeUpgrade(run, k);
    sound(evolved ? 'evolve' : 'claim');
    callout = upgradeReceipt(s, k, card, healthBefore);
    calloutEnd = s.tick + E.HZ * 2;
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
      if (['play', 'choice'].includes(saved?.state?.mode)) {
        const row = el('div', 'bw-saved');
        primary.append(row);
        button('Continue watch', resume, { group: row, icon: 'play',
          tag: (saved.ticket ? 'Daily' : 'Practice') + ' · ' + clock(saved.state.tick) + ' · Lv ' + saved.state.level });
        button('Reset run', () => askReset(saved), { group: row, icon: 'retry', variant: 'minor' });
      }
      if (api) button('Daily watch', () => beginNew(true), { group: primary, icon: 'bell', tag: 'Club challenge' });
      const equipped = lightFor(journal.keeper());
      button('Practice', () => beginNew(false), { group: primary, icon: 'compass',
        tag: equipped.at ? equipped.name : '' });
      lampMeter('title');
      const links = actions('bw-links');
      if (api) button('Club board', showBoard, { group: links, icon: 'board', variant: 'minor' });
      button('Field notes', () => { menuBeforeGuide = 'title'; sceneTo('guide'); },
        { group: links, icon: 'book', variant: 'minor' });
      button('Eject cartridge', exit, { group: links, icon: 'eject', variant: 'minor' });
    } else if (scene === 'lights') {
      lampRoom();
    } else if (scene === 'reset') {
      const daily = !!pendingWatch.ticket;
      const restart = resetFrom === 'pause' && !daily;
      const { tick, level } = pendingWatch.state;
      title(restart ? 'Restart Practice?' : daily ? 'Abandon Daily?' : 'Reset saved run?',
        (daily ? 'Daily' : 'Practice') + ' · ' + clock(tick) + ' · Level ' + level,
        (daily ? 'This run won’t post a score.' : 'You’ll lose this run.') + ' Sparks, lanterns and records stay.');
      button('Keep run', keepWatch, { icon: 'back' });
      button(restart ? 'Start fresh' : 'Discard run', restart ? () => start(false, pendingWatch) : discard,
        { icon: 'retry', variant: 'discard' });
    } else if (scene === 'replace') {
      title('Start a new watch?', 'Keeper’s log', pendingWatch.ticket
        ? 'This Daily run will end without a score. You keep your sparks.'
        : 'Your saved watch will be replaced. You keep your sparks.');
      button('Continue this watch', resume, { icon: 'lantern' });
      button('Start new watch', () => start(pendingMode, pendingWatch), { icon: 'bell' });
      button('Back', () => sceneTo('title'), { icon: 'back', variant: 'minor' });
    } else if (scene === 'choice') {
      const state = run.state;
      const chest = state.choiceType === 'relic';
      const recovering = chest && (state.revision === 2 || run.practice) && state.p.hp < state.p.max;
      const level = state.level - state.pending;
      const evolution = state.cards[0].startsWith('evolve-');
      const source = chest ? 'Elite chest' + (recovering ? ' · +1 heart' : '') : 'Level ' + level;
      title(evolution ? 'Evolve a weapon' : 'Choose an upgrade',
        source + ' · ' + state.p.hp + '/' + state.p.max + ' hearts', loadout(state));
      const cards = actions('bw-upgrades');
      for (const key of state.cards) {
        const card = upgradeDetail(state, key);
        const n = button(card.name, () => choose(key), {
          detail: card.text, tag: card.tag, icon: key, group: cards, variant: 'upgrade',
        });
        const stamp = n.querySelector('.bw-stamp');
        stamp.dataset.kind = key.startsWith('evolve-') ? 'evolution' : E.BOOK[key]?.kind || 'support';
        if (card.max) stamp.append(rankPips(card.rank, card.max, true));
        if (card.link) {
          const link = el('small', 'bw-match', (card.paired ? '◆ ' : '') + card.link);
          n.querySelector('.bw-detail').append(link);
        }
      }
      loadoutButton();
    } else if (scene === 'loadout') {
      title('Loadout', 'Level ' + run.state.level + ' · ' + run.state.p.hp + '/' + run.state.p.max + ' hearts');
      compact = compactKit();
      const panel = loadoutPanel(run);
      menu.append(panel);
      const group = actions('bw-links');
      if (compact) {
        panel.dataset.page = showBoosts ? 'boosts' : 'weapons';
        button(showBoosts ? 'Weapons' : 'Charms & boosts', () => {
          showBoosts = !showBoosts;
          drawMenu();
        }, { icon: showBoosts ? 'wick' : 'lens', group, variant: 'minor' });
      }
      button(inspectFrom === 'playing' ? 'Resume' : inspectFrom === 'choice' ? 'Back to upgrades' : 'Back', closeLoadout, {
        icon: inspectFrom === 'playing' ? 'play' : 'back', group,
      });
    } else if (scene === 'pause') {
      const s = run.state;
      title('Watch paused', (run.ticket ? 'Daily' : 'Practice') + ' · Survive until ' + clock(E.END), nextGoal(s));
      statLine([['Elapsed', clock(s.tick)], ['Banished', s.kills], ['Level', s.level]]);
      menu.append(chartPanel(s));
      const report = el('div', 'bw-report');
      report.append(...menu.children);
      menu.append(report);
      button('Resume', () => sceneTo('playing'), { icon: 'play' });
      loadoutButton();
      const links = actions('bw-links bw-pairs');
      button('Field notes', () => { menuBeforeGuide = 'pause'; sceneTo('guide'); },
        { group: links, icon: 'book', variant: 'minor' });
      settings(links);
      button('Save & eject', exit, { group: links, icon: 'eject', variant: 'minor' });
      button(run.ticket ? 'Abandon Daily' : 'Restart Practice', () => askReset(run),
        { group: links, icon: 'retry', variant: 'minor' });
    } else if (scene === 'guide') {
      title('Field notes', 'Survive until dawn · 10:00');
      const notes = el('dl', 'bw-notes');
      for (const [symbol, label, description] of [
        ['compass', 'Steer to dodge', 'Stick, arrows or WASD. Auto-fire is on. Dodge red lanes.'],
        ['glass', 'Level up', 'Green glass earns upgrades. Carry 3 weapons and 2 charms.'],
        ['bell', 'Optional bells', 'Cross a lit bell to stun its lane and draw in glass.'],
        ['chest', 'Elite chests', 'Walk over a fallen elite’s chest for an upgrade.'],
        ['chime', 'Evolve', 'Rank 4 + paired charm. When ↑ appears, find a chest.'],
        ['book', 'Check your kit', 'Tap gear for effects. Bars show rank. Pause for the map.'],
      ]) {
        const entry = el('div');
        const term = el('dt', '', label);
        term.prepend(ledgerIcon(symbol));
        entry.append(term, el('dd', '', description));
        notes.append(entry);
      }
      menu.append(notes);
      if (menuBeforeGuide === 'title' || run?.practice || run?.state.revision === 2) {
        menu.append(el('p', 'bw-receipt', 'Miss glass for 7s? Move to pull from farther away. Chests heal 1 heart.'));
      }
      const links = actions('bw-links bw-pairs');
      settings(links);
      button('Back', () => sceneTo(menuBeforeGuide), { group: links, icon: 'back', variant: 'minor' });
    } else if (scene === 'result') {
      const r = E.result(run.state);
      title(r.clear ? 'Dawn breaks' : 'The last bell', run.ticket ? 'Daily watch · Watch report' : 'Practice · Watch report');
      statLine([['Survived', clock(r.ticks)], ['Banished', r.kills], ['Level', r.level]]);
      if (r.boss) menu.append(el('p', 'bw-distinction', 'Bellbreaker'));
      kit(run.state);
      menu.append(el('p', 'bw-earnings', '+' + earnedSparks(run.state) + ' sparks · ' + run.state.postUsed.filter(Boolean).length + '/3 bells'));
      const report = el('div', 'bw-report');
      report.append(...menu.children);
      menu.append(report);
      lampMeter('result');
      if (run.ticket) {
        const sync = el('p', 'bw-receipt', run.rankStatus);
        sync.setAttribute('role', 'status');
        menu.append(sync);
      } else {
        const best = journal.best(run);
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
    if (notice || saveFailed) {
      const msg = el('p', 'bw-notice', notice || 'Could not save on this device. Check storage before leaving.');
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
    else if (scene === 'loadout') closeLoadout();
    else if (scene === 'reset') keepWatch();
    else if (scene === 'title') exit();
    else if (scene === 'guide') sceneTo(menuBeforeGuide);
    else if (scene === 'lights') { notice = ''; sceneTo(menuBeforeLights); }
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
  let insets;
  function resizeView() {
    if (scene === 'loadout' && compact !== compactKit()) drawMenu();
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
  let hitMessage = '', hitEnd = 0;
  function updateHud(s) {
    const previousHealth = hudState.hp;
    if (hudState.hp !== s.p.hp || hudState.max !== s.p.max || hudState.guard !== s.p.guard) {
      if (hudState.second >= 0 && (s.p.hp < hudState.hp || s.p.guard < hudState.guard)) {
        const shielded = s.p.guard < hudState.guard;
        hitMessage = shielded ? 'Shield blocked a hit' : '−1 heart · ' + s.p.hp + ' left';
        hitEnd = s.tick + E.HZ;
        health.group.dataset.hit = shielded ? 'shield' : 'hurt';
      }
      hearts.replaceChildren();
      for (let i = 0; i < s.p.max; i++) {
        const heart = ledgerIcon('heart');
        if (i >= s.p.hp) heart.classList.add('bw-empty-heart');
        hearts.append(heart);
      }
      if (s.p.guard) {
        const shield = ledgerIcon('halo');
        shield.classList.add('bw-guard');
        hearts.append(shield);
      }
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
      xp.textContent = s.xp + '/' + s.needed;
      fill.style.transform = 'scaleX(' + Math.min(1, s.xp / s.needed) + ')';
      track.setAttribute('aria-valuenow', String(s.xp));
      track.setAttribute('aria-valuemax', String(s.needed));
      hudState.xp = s.xp;
      hudState.needed = s.needed;
    }
    const second = Math.floor(s.tick / E.HZ);
    const boss = second >= 510 && !s.bossDead && s.foes.find(f => f.kind === 'boss');
    if (hudState.boss !== boss?.hp) {
      target.hidden = !boss;
      if (boss) {
        target.setAttribute('aria-valuemax', String(boss.max));
        target.setAttribute('aria-valuenow', String(boss.hp));
        targetBar.style.setProperty('--health', String(boss.hp / boss.max));
      }
      hudState.boss = boss?.hp;
    }
    const seconds = pickupSeconds(s);
    if (hudState.boost !== seconds) {
      boost.hidden = !seconds;
      if (seconds) {
        boost.replaceChildren('Pull ×2', el('b', '', seconds + 's'));
        boost.setAttribute('aria-label', 'Double glass reach for ' + seconds + ' seconds');
      }
      hudState.boost = seconds;
    }
    const hit = s.tick < hitEnd;
    const receipt = s.tick < calloutEnd;
    const postMask = Number(s.postUsed[0]) | (Number(s.postUsed[1]) << 1) | (Number(s.postUsed[2]) << 2);
    // The nearest live bell can change between clock ticks as the keeper moves.
    if (hudState.second === second && hudState.postMask === postMask && hudState.hit === hit &&
        hudState.receipt === receipt && hudState.objectiveTick === Math.floor(s.tick / 12) &&
        hudState.relics === s.relics.length && hudState.bossDead === s.bossDead) return;
    if (!hit && hudState.hit) delete health.group.dataset.hit;
    if (hudState.second !== second) elapsed.value.textContent = clock(s.tick);
    const goal = watchObjective(s);
    if (objective.hidden !== !!boss) objective.hidden = !!boss;
    if (goal.label !== hudState.goal) {
      objective.dataset.icon = goal.icon;
      objective.replaceChildren(ledgerIcon(goal.icon), goal.label);
      hudState.goal = goal.label;
    }
    if (hudState.second >= 0) {
      const rung = E.POSTS.find((_, i) => s.postUsed[i] && !(hudState.postMask & (1 << i)));
      const drop = s.relics.length > hudState.relics;
      if ((s.bossDead && !hudState.bossDead) || rung || drop) {
        callout = s.bossDead && !hudState.bossDead ? 'Bell Eater banished'
          : rung ? 'Bell rung · Lane stunned' + (s.p.hp > previousHealth ? ' · +1 heart' : '') : 'Elite down · Chest dropped';
        calloutEnd = s.tick + E.HZ * 3;
      }
    }
    const post = E.POSTS.find((p, i) => !s.postUsed[i] && second >= p.at - 5 && second < p.at + 6);
    // Flights start outside the LCD. Warn once before the leading edge arrives.
    const front = s.revision === 2 && fronts.find(([at]) => second >= at && second < at + 3);
    if (front && second === front[0] && hudState.second >= 0 && hudState.second < second) sound('surge');
    const message = second >= 594 ? 'Dawn in ' + (600 - second) + 's'
      : front ? (front === fronts.at(-1) ? 'Last swarm' : front[1] >= 4 ? 'Moth swarm · Find a gap' : 'Moths incoming')
      : second >= 510 && second < 514 && boss ? 'Dodge the red lanes'
      : hit ? hitMessage
      : s.tick < calloutEnd ? callout
      : post ? (second < post.at ? post.name + ' lights soon' : post.name + ' · Bell lit')
      : E.ELITES.some(at => second >= at && second < at + 3) && s.foes.some(f => f.kind === 'elite') ? 'Elite · Defeat it for a chest'
      : second < 4 ? 'Steer · Wicklight fires for you'
      : second < 9 && s.level === 1 ? 'Collect green glass to level up'
      : second < 14 && s.level === 1 ? 'Survive until 10:00'
      : second >= 15 && second < 19 ? 'Tap gear to see your loadout' : '';
    hint.classList.toggle('bw-surge', !!front || (message === hitMessage && hit) || (!!boss && second < 514));
    if (hint.textContent !== message) hint.textContent = message;
    Object.assign(hudState, { second, hit, receipt: s.tick < calloutEnd, objectiveTick: Math.floor(s.tick / 12), postMask, relics: s.relics.length, bossDead: s.bossDead });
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
        advanceWatch(run, v);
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
        } else if (s.tick % 360 === 0) saveFailed = !journal.checkpoint(run);
      }
    }
    if (run && (scene === 'playing' || scene === 'pause' || scene === 'loadout' || scene === 'choice' || scene === 'result' || (scene === 'guide' && menuBeforeGuide === 'pause') ||
      (scene === 'lights' && menuBeforeLights === 'result') || (scene === 'reset' && resetFrom === 'pause'))) {
      let redraw = painted !== 'arena';
      if (viewportDirty || redraw) {
        const view = fitBellwakeCamera(world.clientWidth, world.clientHeight);
        viewWidth = view.width;
        viewHeight = view.height;
        if (!hud.hidden && world.clientHeight) {
          const scale = viewHeight / world.clientHeight;
          insets = { top: hud.offsetHeight * scale, bottom: 34 * scale };
        }
        redraw = true;
        viewportDirty = false;
      }
      if (canvas.width !== viewWidth || canvas.height !== viewHeight) {
        canvas.width = viewWidth;
        canvas.height = viewHeight;
        redraw = true;
      }
      const state = run.state;
      if (redraw || paintedState !== state || paintedTick !== state.tick) {
        art.arena(ctx, state, reduced, run.lastGlassTick, insets);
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
