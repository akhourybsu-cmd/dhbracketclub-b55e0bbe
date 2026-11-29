import { BellwakeEngine as E } from '../../../supabase/functions/_shared/arcade/bellwake/engine.js';
import { createBellwakeArt } from './art.js';
import { createJournal } from './journal.js';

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
  const hud = el('div', 'bw-hud'),
    hp = el('span'),
    timer = el('b'),
    level = el('span'),
    track = el('div', 'bw-track'),
    fill = el('i');
  track.append(fill);
  hud.append(hp, timer, level, track);
  const hint = el('div', 'bw-hint'),
    menu = el('div', 'bw-menu'),
    world = el('div', 'bw-world');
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
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false;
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
  function sceneTo(next) {
    scene = next;
    index = 0;
    neutral();
    onContext(next + '-' + ++serial);
    drawMenu();
  }
  function button(title, act, detail, tag) {
    const n = el('button', 'bw-option');
    n.type = 'button';
    if (tag) n.append(el('small', 'bw-tag', tag));
    n.append(el('strong', '', title));
    if (detail) n.append(el('span', '', detail));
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
    menu.append(n);
  }
  function hilite(scroll = true) {
    items.forEach(({ n }, i) => (n.dataset.active = String(i === index)));
    if (scroll && items[index]) {
      const n = items[index].n;
      if (n.offsetTop < menu.scrollTop) menu.scrollTop = n.offsetTop;
      else if (n.offsetTop + n.offsetHeight > menu.scrollTop + menu.clientHeight)
        menu.scrollTop = n.offsetTop + n.offsetHeight - menu.clientHeight;
    }
  }
  function title(text, sub) {
    menu.append(el('h2', '', text));
    if (sub) menu.append(el('p', 'bw-sub', sub));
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
  function settings() {
    button('Sound ' + (muted ? 'off' : 'on'), toggleAudio);
  }
  function drawMenu() {
    items = [];
    menu.replaceChildren();
    menu.scrollTop = 0;
    root.dataset.scene = scene;
    menu.hidden = scene === 'playing';
    hud.hidden = !['playing', 'choice', 'pause', 'result'].includes(scene);
    hint.hidden = scene !== 'playing';
    if (scene === 'playing') return;
    if (scene === 'title') {
      title('Bellwake', 'The Drowned Parish');
      if (journal.read()?.state && ['play', 'choice'].includes(journal.read().state.mode))
        button('Continue watch', resume);
      if (api) button('Daily watch', () => beginNew(true), 'Same parish and seed for the whole club.');
      button('Practice', () => beginNew(false), 'Survive ten minutes until dawn.');
      if (api) button('Club board', showBoard);
      button('Field notes', () => {
        menuBeforeGuide = 'title';
        sceneTo('guide');
      });
      button('Eject cartridge', exit);
    } else if (scene === 'replace') {
      title('Start a new watch?', 'Your current watch will be replaced.');
      button('Continue this watch', resume);
      button('Start new watch', () => start(pendingMode));
      button('Back', () => sceneTo('title'));
    } else if (scene === 'choice') {
      const s = run.state;
      title(
        s.choiceType === 'relic' ? 'Open the reliquary' : 'Level ' + s.level,
        'Choose your upgrade. The parish is paused.',
      );
      for (const k of s.cards) {
        const c = E.choice(s, k);
        button(c.name, () => choose(k), c.text, c.tag);
      }
    } else if (scene === 'pause') {
      title('Watch paused', clock(run.state.tick) + ' elapsed · ' + run.state.kills + ' banished');
      button('Resume', () => sceneTo('playing'));
      button('Loadout & field notes', () => {
        menuBeforeGuide = 'pause';
        sceneTo('guide');
      });
      settings();
      button('Save & eject', exit);
    } else if (scene === 'guide') {
      title('Field notes', 'Steer with the stick or WASD. Your weapons fire automatically.');
      const body = el('div', 'bw-notes');
      body.append(
        el('p', '', 'Collect the pale diamonds to level up. Uncollected bellglass stays where spirits fall.'),
        el(
          'p',
          '',
          'Cross an armed brass bellpost to stun its lane and pull the glass home. Watch for the ferry, dye yard, then chapel.',
        ),
        el(
          'p',
          '',
          'Open an elite’s reliquary with a rank-four weapon and its matching charm to evolve it. Survive until 10:00 to clear the watch.',
        ),
      );
      if (run && menuBeforeGuide === 'pause')
        body.append(
          el(
            'p',
            '',
            Object.keys(run.state.gear)
              .map(
                (k) => (run.state.evolved[k] ? E.BOOK[k].evolution : E.BOOK[k].name) + ' ' + run.state.gear[k],
              )
              .join(' · '),
          ),
        );
      menu.append(body);
      settings();
      button('Back', () => sceneTo(menuBeforeGuide));
    } else if (scene === 'result') {
      const r = E.result(run.state);
      title(
        r.clear ? 'Dawn breaks' : 'The last bell',
        clock(r.ticks) + ' survived · ' + r.kills + ' banished · Level ' + r.level,
      );
      const build = Object.keys(run.state.gear)
        .filter((k) => E.BOOK[k].kind === 'weapon')
        .map((k) => (run.state.evolved[k] ? E.BOOK[k].evolution : E.BOOK[k].name) + ' ' + run.state.gear[k]);
      menu.append(el('p', 'bw-sub', (r.boss ? 'Bellbreaker · ' : '') + build.join(' · ')));
      if (run.ticket) {
        menu.append(el('p', 'bw-sub', run.rankStatus));
        if (run.queue.length) button('Retry sync', () => journal.flush(run, true));
        button('Club board', showBoard);
      } else if (journal.best())
        menu.append(
          el(
            'p',
            'bw-sub',
            'Personal best · ' + clock(journal.best().ticks) + ' · ' + journal.best().kills + ' banished',
          ),
        );
      button('Play again', () => beginNew(Boolean(run.ticket)));
      button('Title', () => sceneTo('title'));
    } else if (scene === 'board') {
      title('Daily club board', board?.day ? board.day + ' · Eastern time' : 'Today’s watch');
      if (!board && !notice) menu.append(el('p', 'bw-sub', 'Loading standings…'));
      if (board) {
        if (!board.entries.length) menu.append(el('p', 'bw-sub', 'The first score is still open.'));
        for (const e of board.entries)
          menu.append(
            el(
              'p',
              'bw-stand',
              e.rank +
                '. ' +
                e.displayName +
                (e.isMe ? ' (you)' : '') +
                ' · ' +
                clock(e.ticks) +
                ' · ' +
                e.kills +
                ' banished' +
                (e.clear ? ' · Dawn' : '') +
                (e.boss ? ' · Bellbreaker' : ''),
            ),
          );
      }
      button('Refresh', showBoard);
      button('Back', () => {
        notice = '';
        sceneTo('title');
      });
    }
    if (notice) {
      const msg = el('p', 'bw-notice', notice);
      msg.setAttribute('role', 'status');
      menu.append(msg);
    }
    index = Math.min(index, Math.max(0, items.length - 1));
    hilite(false);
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
  function hide() {
    if (document.hidden) pause();
  }
  function watch(t) {
    if (dead) return;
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
    if (run && ['playing', 'pause', 'choice', 'result'].includes(scene)) {
      const s = run.state;
      const portrait = world.clientHeight > world.clientWidth;
      const viewWidth = portrait ? 176 : E.VW;
      const viewHeight = portrait
        ? Math.max(
            E.VH,
            Math.min(
              E.PORTRAIT_MAX_HEIGHT,
              Math.round((viewWidth * world.clientHeight) / Math.max(1, world.clientWidth)),
            ),
          )
        : E.VH;
      if (canvas.width !== viewWidth || canvas.height !== viewHeight) {
        canvas.width = viewWidth;
        canvas.height = viewHeight;
      }
      const frame = [scene, s.tick, viewWidth, viewHeight].join(':');
      if (painted !== frame) {
        art.arena(ctx, s, reduced);
        painted = frame;
      }
      hp.textContent = '♥ ' + s.p.hp + '/' + s.p.max + (s.p.guard ? ' ◇' : '');
      timer.textContent = clock(s.tick);
      level.textContent = 'Lv ' + s.level;
      fill.style.width = Math.min(100, (100 * s.xp) / s.needed) + '%';
      const active = E.POSTS.find(
        (p, i) => !s.postUsed[i] && s.tick >= (p.at - 5) * 60 && s.tick < (p.at + 7) * 60,
      );
      hint.textContent = active
        ? (s.tick < active.at * 60 ? 'Bell stirring · ' : 'Bell armed · ') + active.name
        : s.tick >= 510 * 60 && s.tick < 518 * 60
          ? 'The Bell Eater is here'
          : s.tick < 300
            ? 'Move to collect bellglass'
            : '';
    } else if (ctx && painted !== 'cover') {
      canvas.width = E.VW;
      canvas.height = E.VH;
      art.cover(ctx);
      painted = 'cover';
    }
    raf = requestAnimationFrame(watch);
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
  sceneTo('title');
  const saved = journal.read();
  void journal.retryOthers(['play', 'choice'].includes(saved?.state?.mode) ? saved?.ticket?.runId : null);
  raf = requestAnimationFrame(watch);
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
      save();
      cancelAnimationFrame(raf);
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
