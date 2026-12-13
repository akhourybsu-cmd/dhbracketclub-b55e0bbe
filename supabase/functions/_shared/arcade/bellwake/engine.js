import { flightAt, shardCost, tideAt } from './tides.js';

// Missing revision is the original watch. Fixed-step, input-driven, and independent of DOM and audio.
export const BellwakeEngine = (() => {
  'use strict';
  const HZ = 60,
    END = 600 * HZ,
    W = 768,
    H = 440,
    VW = 320,
    VH = 192,
    PORTRAIT_MAX_HEIGHT = 280;
  const BOOK = {
    wick: {
      name: 'Wicklight',
      kind: 'weapon',
      text: 'A spark seeks the nearest spirit.',
      pair: 'lens',
      evolution: 'Forklight',
      gain: 'A stronger spark; extra targets at ranks 3 and 4.',
    },
    chime: {
      name: 'Copper Chimes',
      kind: 'weapon',
      text: 'Copper weights orbit the keeper.',
      pair: 'cord',
      evolution: 'Grand Carillon',
      gain: 'Faster orbit and stronger hits; an extra chime at ranks 2 and 4.',
    },
    stitch: {
      name: 'Cinder Stitch',
      kind: 'weapon',
      text: 'Moving lays a line of hot embers.',
      pair: 'seal',
      evolution: 'Afterglow',
      gain: 'Longer embers, wider burns, and stronger heat.',
    },
    stone: {
      name: 'Sounding Stone',
      kind: 'weapon',
      text: 'A wave follows your last heading.',
      pair: 'core',
      evolution: 'Undertow Bell',
      gain: 'A wider, longer-reaching, stronger wave.',
    },
    lens: {
      name: 'Split Lens',
      kind: 'charm',
      text: "Extends Wicklight's reach.",
      gain: 'Wicklight reach +22% per rank.',
    },
    cord: {
      name: 'Long Cord',
      kind: 'charm',
      text: 'Widens areas of effect.',
      gain: 'Area radius +16% per rank.',
    },
    seal: {
      name: 'Tallow Seal',
      kind: 'charm',
      text: 'Leaves a longer ember trail.',
      gain: 'Ember lifetime +40% per rank.',
    },
    core: {
      name: 'Hollow Core',
      kind: 'charm',
      text: 'Shortens attack cooldowns.',
      gain: 'Attack cooldowns −10% per rank.',
    },
  };
  const UTILITY = {
    mend: ['Mend', 'Recover two hearts.'],
    halo: ['Glass Halo', 'Block the next hit.'],
    burst: ['Bell Burst', 'Push nearby spirits away.'],
    hush: ['Hush', 'Briefly still nearby spirits.'],
    sweep: ['Lantern Sweep', 'Double your bellglass pickup reach for twenty seconds.'],
  };
  const SOLIDS = [
    [322, 64, 34, 37],
    [218, 83, 49, 33],
    [505, 63, 64, 39],
    [598, 118, 40, 34],
    [79, 155, 46, 41],
    [263, 327, 69, 38],
    [511, 326, 57, 38],
    [655, 304, 32, 39],
  ];
  const POSTS = [
    { name: 'Ferry Steps', at: 120, x: 622, y: 220, lane: [375, 220, 737, 220] },
    { name: 'Dye Yard', at: 300, x: 150, y: 279, lane: [62, 302, 402, 213] },
    { name: 'Chapel Gate', at: 450, x: 384, y: 104, lane: [384, 58, 384, 404] },
  ];
  const ELITES = [150, 330, 465];
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(n, hi));
  const dist2 = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
  const unit = (x, y) => {
    const n = Math.hypot(x, y);
    return n ? { x: x / n, y: y / n } : { x: 0, y: 0 };
  };
  const rank = (s, key) => s.gear[key] || 0;
  function rand(s, stream) {
    let x = s.random[stream];
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    s.random[stream] = x >>> 0;
    return s.random[stream] / 4294967296;
  }
  function newRun(seed, revision = 1) {
    seed = seed >>> 0;
    const s = {
      seed,
      random: { spawn: (seed ^ 0xa891095d) >>> 0 || 1, draft: (seed ^ 0x74c21739) >>> 0 || 1 },
      tick: 0,
      mode: 'play',
      p: { x: 384, y: 142, hp: 6, max: 6, guard: 0, lureUntil: 0, inv: 0, dx: 1, dy: 0 },
      input: [0, 0],
      level: 1,
      xp: 0,
      needed: 8,
      pending: 0,
      gear: { wick: 1 },
      evolved: {},
      foes: [],
      gems: [],
      relics: [],
      embers: [],
      waves: [],
      timers: { wick: 12, stone: 24, stitch: 0, spawn: 55, formation: 90 * HZ },
      fx: [],
      sound: [],
      postUsed: [false, false, false],
      cards: [],
      choiceType: '',
      formations: 0,
      kills: 0,
      bossDead: false,
      nextId: 1,
      history: [],
      shieldCount: 0,
    };
    if (revision === 2) s.revision = 2;
    foe(s, 'drifter', 409, 144);
    foe(s, 'drifter', 441, 132);
    return s;
  }
  function camera(s, width = VW, height = VH) {
    return { x: clamp(s.p.x - width / 2, 0, W - width), y: clamp(s.p.y - height / 2, 0, H - height) };
  }
  function free(x, y, r = 4) {
    return (
      x >= 12 + r &&
      x <= W - 12 - r &&
      y >= 12 + r &&
      y <= H - 12 - r &&
      !SOLIDS.some(([a, b, w, h]) => x > a - r && x < a + w + r && y > b - r && y < b + h + r)
    );
  }
  function walk(a, dx, dy, r = 4) {
    if (free(a.x + dx, a.y, r)) a.x += dx;
    if (free(a.x, a.y + dy, r)) a.y += dy;
  }
  function packed(x, y) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return [0, 0];
    const length = Math.max(1, Math.hypot(x, y));
    return [Math.round((127 * x) / length), Math.round((127 * y) / length)];
  }
  function foe(s, kind, x, y) {
    const sec = s.tick / HZ,
      data = {
        drifter: [3 + Math.floor(sec / 105) + (sec > 395 ? 3 : 0), 14 + sec / 67, 4],
        skimmer: [4 + Math.floor(sec / 105), 23, 3],
        bearer: [12 + Math.floor(sec / 50), 12, 6],
        choir: [7 + Math.floor(sec / 110), 0, 5],
        moth: [3 + Math.floor(sec / 140), 25, 3],
        elite: [40 + Math.floor(sec / 5), 15, 8],
        boss: [465, 15, 11],
      }[kind];
    if (s.revision === 2) {
      if (kind === 'moth') data[0] = sec < 300 ? 2 : 4;
      if (kind === 'drifter') {
        data[0] = 3 + Math.floor(sec / 125);
        data[1] = 15 + sec / 59;
      }
      if (kind === 'bearer') data[0] = 10 + Math.floor(sec / 65);
    }
    const a = {
      id: s.nextId++,
      kind,
      x,
      y,
      hp: data[0],
      max: data[0],
      speed: data[1],
      r: data[2],
      stun: 0,
      burn: 0,
      orbit: 0,
      timer: s.tick + (kind === 'boss' ? 4 : kind === 'choir' ? 3 : 2) * HZ,
      phase: 'walk',
      ax: 0,
      ay: 0,
      flash: 0,
    };
    s.foes.push(a);
    return a;
  }
  function entry(s) {
    const c = camera(s, VW, PORTRAIT_MAX_HEIGHT);
    for (let i = 0; i < 24; i++) {
      const side = (rand(s, 'spawn') * 4) | 0,
        f = rand(s, 'spawn');
      const x = side === 0 ? c.x - 13 : side === 1 ? c.x + VW + 13 : c.x + f * VW;
      const y =
        side === 2 ? c.y - 13 : side === 3 ? c.y + PORTRAIT_MAX_HEIGHT + 13 : c.y + f * PORTRAIT_MAX_HEIGHT;
      if (free(x, y, 8) && (x - s.p.x) ** 2 + (y - s.p.y) ** 2 > 72 ** 2) return { x, y };
    }
    for (let y = 20; y < H; y += 20)
      for (let x = 20; x < W; x += 20) {
        if (
          free(x, y, 9) &&
          (x < c.x - 12 || x > c.x + VW + 12 || y < c.y - 12 || y > c.y + PORTRAIT_MAX_HEIGHT + 12)
        )
          return { x, y };
      }
  }
  function flood(s, sec) {
    const pairs = flightAt(s.tick);
    if (pairs && s.foes.length < 111) {
      const origin = entry(s);
      if (origin) {
        const cam = camera(s, VW, PORTRAIT_MAX_HEIGHT);
        const vertical = origin.x < cam.x || origin.x > cam.x + VW;
        const heading = unit(s.p.x - origin.x, s.p.y - origin.y);
        for (let i = 1; i <= pairs && s.foes.length < 111; i++) {
          for (const sign of [-1, 1]) {
            const offset = sign * (i * 12 + 4);
            const x = origin.x + (vertical ? 0 : offset);
            const y = origin.y + (vertical ? offset : 0);
            if (!free(x, y, 3) || s.foes.length >= 111) continue;
            const moth = foe(s, 'moth', x, y);
            moth.ax = heading.x;
            moth.ay = heading.y;
          }
        }
      }
    }
    if (s.tick < s.timers.spawn) return;
    const [, interval, budget] = tideAt(sec);
    s.timers.spawn = s.tick + interval;
    if (s.foes.length >= budget) return;
    const pos = entry(s);
    if (!pos) return;
    const roll = rand(s, 'spawn');
    const kind = sec >= 215 && roll < .04 && s.foes.filter(a => a.kind === 'choir').length < 4
      ? 'choir' : sec >= 112 && roll < .17 ? 'bearer' : sec >= 50 && roll < .36 ? 'skimmer' : 'drifter';
    foe(s, kind, pos.x, pos.y);
  }
  function schedule(s) {
    const t = s.tick,
      sec = t / HZ;
    for (const p of POSTS) if (t === (p.at - 5) * HZ || t === p.at * HZ) s.sound.push('notice');
    if (ELITES.includes(sec) || t === 510 * HZ) {
      const at = entry(s);
      if (at) foe(s, t === 510 * HZ ? 'boss' : 'elite', at.x, at.y);
      s.sound.push('notice');
    }
    if (s.revision === 2) return flood(s, sec);
    if (t >= s.timers.formation) {
      s.timers.formation += (sec > 360 ? 67 : 96) * HZ;
      const e = entry(s);
      if (e) {
        const u = unit(s.p.x - e.x, s.p.y - e.y);
        for (const n of [-3, -2, 1, 2, 3]) {
          const x = e.x - u.y * n * 12,
            y = e.y + u.x * n * 12,
            cam = camera(s, VW, PORTRAIT_MAX_HEIGHT);
          if (
            free(x, y, 4) &&
            (x < cam.x - 5 || x > cam.x + VW + 5 || y < cam.y - 5 || y > cam.y + PORTRAIT_MAX_HEIGHT + 5)
          ) {
            const m = foe(s, 'moth', x, y);
            m.ax = u.x;
            m.ay = u.y;
          }
        }
      }
    }
    if (t < s.timers.spawn) return;
    let interval =
      sec < 60 ? 55 : sec < 150 ? 41 : sec < 240 ? 40 : sec < 330 ? 32 : sec < 420 ? 30 : sec < 510 ? 19 : 33;
    if ((sec > 176 && sec < 192) || (sec > 354 && sec < 367)) interval *= 2;
    s.timers.spawn = t + interval;
    if (s.foes.length >= 115) return;
    const p = entry(s);
    if (!p) return;
    const roll = rand(s, 'spawn');
    const type =
      sec > 220 && roll < 0.07
        ? 'choir'
        : sec > 115 && roll < 0.23
          ? 'bearer'
          : sec > 52 && roll < 0.43
            ? 'skimmer'
            : 'drifter';
    foe(s, type, p.x, p.y);
  }
  function fx(s, kind, x, y, x2, y2, life = 12) {
    s.fx.push({ kind, x, y, x2, y2, end: s.tick + life });
  }
  function gem(s, x, y, n) {
    if (s.gems.length >= 100) {
      let best = s.gems[0],
        d = Infinity;
      for (const g of s.gems) {
        const v = (g.x - x) ** 2 + (g.y - y) ** 2;
        if (v < d) {
          d = v;
          best = g;
        }
      }
      best.n += n;
      return;
    }
    s.gems.push({ x, y, n, magnet: false, swept: false });
  }
  function harm(s, a, n) {
    if (a.hp <= 0) return;
    a.hp -= n;
    a.flash = s.tick + 5;
    if (a.hp > 0) return;
    s.kills++;
    const major = a.kind === 'elite' || a.kind === 'boss';
    // A flight is worth roughly one ordinary group, even in the closing rush.
    if (s.revision !== 2 || a.kind !== 'moth' || a.id % 3 === 0) {
      gem(s, a.x, a.y, major ? 9 : a.kind === 'bearer' || a.kind === 'choir' ? 2 : 1);
    }
    if (a.kind === 'elite') s.relics.push({ x: a.x, y: a.y });
    if (a.kind === 'boss') {
      s.bossDead = true;
      s.sound.push('boss');
    }
    fx(s, 'poof', a.x, a.y, major ? 12 : 4, 0, 14);
  }
  function hurt(s) {
    if (s.p.inv > s.tick || s.p.hp <= 0) return;
    if (s.p.guard) {
      s.p.guard = 0;
    } else s.p.hp--;
    s.p.inv = s.tick + 78;
    s.sound.push('hurt');
  }
  function lineDist(x, y, l) {
    const [a, b, c, d] = l,
      vx = c - a,
      vy = d - b;
    const f = clamp(((x - a) * vx + (y - b) * vy) / (vx * vx + vy * vy || 1), 0, 1);
    return Math.hypot(x - a - f * vx, y - b - f * vy);
  }
  function ring(s, i) {
    const p = POSTS[i];
    s.postUsed[i] = true;
    for (const a of s.foes)
      if (a.hp > 0 && lineDist(a.x, a.y, p.lane) < 24 + a.r) {
        const v = unit(a.x - s.p.x, a.y - s.p.y);
        walk(a, v.x * 12, v.y * 12, a.r);
        a.stun = Math.max(a.stun, s.tick + (a.kind === 'boss' ? 18 : 90));
      }
    for (const g of s.gems)
      if (lineDist(g.x, g.y, p.lane) < 24) {
        g.magnet = true;
        g.swept = true;
      }
    fx(s, 'bell', i, 0, 0, 0, 48);
    s.sound.push('bell');
  }
  function chase(a, p, speed) {
    const u = unit(p.x - a.x, p.y - a.y),
      beforeX = a.x,
      beforeY = a.y;
    walk(a, (u.x * speed) / HZ, (u.y * speed) / HZ, a.r);
    if (Math.abs(beforeX - a.x) + Math.abs(beforeY - a.y) < 0.055 && speed) {
      const sign = a.id % 2 ? 1 : -1;
      walk(a, (-u.y * sign * speed) / HZ, (u.x * sign * speed) / HZ, a.r);
    }
  }
  function enemies(s) {
    for (const a of s.foes) {
      if (a.hp <= 0 || a.stun > s.tick) continue;
      const d = dist2(a, s.p),
        t = s.tick;
      if (a.kind === 'moth') {
        if (a.phase === 'walk' && Math.hypot(a.ax, a.ay) > 0) {
          walk(a, (a.ax * 38) / HZ, (a.ay * 38) / HZ, a.r);
          if (t > a.timer + 100) a.phase = 'chase';
        } else chase(a, s.p, 24);
      } else if (a.kind === 'skimmer') {
        if (a.phase === 'walk' && t >= a.timer && d < 82 ** 2) {
          const u = unit(s.p.x - a.x, s.p.y - a.y);
          a.ax = u.x;
          a.ay = u.y;
          a.phase = 'tell';
          a.timer = t + 50;
        } else if (a.phase === 'tell' && t >= a.timer) {
          a.phase = 'dash';
          a.timer = t + 19;
        } else if (a.phase === 'dash' && t >= a.timer) {
          a.phase = 'walk';
          a.timer = t + 170;
        }
        if (a.phase === 'walk') chase(a, s.p, a.speed);
        else if (a.phase === 'dash') walk(a, a.ax * 1.58, a.ay * 1.58, a.r);
      } else if (a.kind === 'choir' || a.kind === 'boss') {
        const boss = a.kind === 'boss';
        if (a.phase === 'walk' && t >= a.timer && d < (boss ? 154 : 120) ** 2) {
          const u = unit(s.p.x - a.x, s.p.y - a.y);
          a.ax = u.x;
          a.ay = u.y;
          a.phase = 'tell';
          a.timer = t + (boss ? 78 : 65);
        } else if (a.phase === 'tell' && t >= a.timer) {
          const offsets = boss ? [-24, 0, 24] : [0],
            len = boss ? 145 : 112;
          for (const n of offsets) {
            const x = a.x - a.ay * n,
              y = a.y + a.ax * n,
              l = [x, y, x + a.ax * len, y + a.ay * len];
            if (lineDist(s.p.x, s.p.y, l) < (boss ? 5.8 : 5)) hurt(s);
            fx(s, 'threat', ...l, 15);
          }
          a.phase = 'walk';
          a.timer = t + (boss ? 174 : 240);
        }
        if (a.phase === 'walk' && (boss || d > 100 ** 2)) chase(a, s.p, boss ? a.speed : 16);
      } else chase(a, s.p, a.speed);
      if (dist2(a, s.p) < (a.r + 3.4) ** 2) hurt(s);
    }
  }
  function orbitPoints(s) {
    const r = rank(s, 'chime');
    if (!r) return [];
    const radius = (17 + r * 1.3) * (1 + 0.16 * rank(s, 'cord')),
      angle = s.tick * (0.036 + 0.004 * r);
    const n = r >= 4 ? 3 : r >= 2 ? 2 : 1,
      q = [];
    for (let i = 0; i < n; i++) {
      const a = angle + (i * Math.PI * 2) / n;
      q.push({ x: s.p.x + Math.cos(a) * radius, y: s.p.y + Math.sin(a) * radius });
    }
    if (s.evolved.chime)
      for (let i = 0; i < 3; i++) {
        const a = -angle + (i * Math.PI * 2) / 3;
        q.push({ x: s.p.x + Math.cos(a) * radius * 1.64, y: s.p.y + Math.sin(a) * radius * 1.64 });
      }
    return q;
  }
  function nearest(s, x, y, r, skip) {
    let best = null,
      d = r * r;
    for (const a of s.foes) {
      if (a.hp <= 0 || skip.includes(a.id)) continue;
      const dd = (a.x - x) ** 2 + (a.y - y) ** 2;
      if (dd < d) {
        best = a;
        d = dd;
      }
    }
    return best;
  }
  function weapons(s, moving) {
    const tide = s.revision === 2;
    const p = s.p,
      t = s.tick,
      cooldown = 1 - 0.1 * rank(s, 'core'),
      area = 1 + 0.16 * rank(s, 'cord');
    const wr = rank(s, 'wick');
    if (t >= s.timers.wick) {
      const hit = [],
        reach = tide ? 62 * (1 + .16 * rank(s, 'lens')) : 79 * (1 + .22 * rank(s, 'lens'));
      let fired = false;
      for (let k = 0; k < (wr >= 4 ? 3 : wr >= 3 ? 2 : 1); k++) {
        const a = nearest(s, p.x, p.y, reach, hit);
        if (!a) break;
        hit.push(a.id);
        fired = true;
        fx(s, 'spark', p.x, p.y, a.x, a.y);
        harm(s, a, 3 + wr);
        if (s.evolved.wick) {
          let from = a;
          for (let j = 0; j < (tide ? 2 : 3); j++) {
            const b = nearest(s, from.x, from.y, 57, hit);
            if (!b) break;
            hit.push(b.id);
            fx(s, 'fork', from.x, from.y, b.x, b.y);
            harm(s, b, tide ? 5 : 6);
            from = b;
          }
        }
      }
      s.timers.wick = t + (fired ? Math.round((tide ? 50 - wr : 52 - 3 * wr) * cooldown) : 5);
    }
    const cr = rank(s, 'chime');
    if (cr)
      for (const point of orbitPoints(s))
        for (const a of s.foes) {
          if (a.hp > 0 && a.orbit <= t && dist2(a, point) < (a.r + (tide ? 7 : 5) * area) ** 2) {
            harm(s, a, 2 + cr);
            a.orbit = t + Math.round(23 * cooldown);
          }
        }
    const sr = rank(s, 'stitch');
    if (sr && moving && t >= s.timers.stitch) {
      s.embers.push({
        x: p.x,
        y: p.y,
        r: (tide ? 11 + sr * 1.85 : 5 + sr) * area,
        ...(tide ? { flareAt: t + 36 } : {}),
        end: t + Math.round((68 + sr * 12) * (1 + 0.4 * rank(s, 'seal'))),
      });
      s.timers.stitch = t + Math.round((tide ? 12 : 15) * cooldown);
    }
    for (const e of s.embers) {
      if ((tide ? e.flareAt : e.end) === t && s.evolved.stitch) {
        const spread = e.r * (tide ? 1.6 : 2.2);
        fx(s, 'poof', e.x, e.y, spread, 0);
        for (const a of s.foes) if (dist2(a, e) < (a.r + spread) ** 2) harm(s, a, 8);
      } else
        for (const a of s.foes)
          if (a.hp > 0 && a.burn <= t && dist2(a, e) < (a.r + e.r) ** 2) {
            harm(s, a, (tide ? 2 : 1) + sr);
            a.burn = t + (tide ? 18 : 22);
          }
    }
    s.embers = s.embers.filter((e) => e.end > t);
    const st = rank(s, 'stone');
    if (st && t >= s.timers.stone) {
      s.waves.push({
        x: p.x,
        y: p.y,
        vx: p.dx * 1.9,
        vy: p.dy * 1.9,
        r: (tide ? 5 + 1.6 * st : 3 + st) * area,
        travel: 0,
        max: 84 + st * 13,
        back: false,
        hits: [],
      });
      s.timers.stone = t + Math.round(((tide ? 67 : 74) - 4 * st) * cooldown);
    }
    for (const w of s.waves) {
      w.x += w.vx;
      w.y += w.vy;
      w.travel += 1.9;
      for (const a of s.foes)
        if (a.hp > 0 && !w.hits.includes(a.id) && dist2(a, w) < (a.r + w.r) ** 2) {
          w.hits.push(a.id);
          harm(s, a, 3 + st * 2);
        }
      if (w.travel >= w.max && !w.back && s.evolved.stone) {
        w.vx *= -1;
        w.vy *= -1;
        w.travel = 0;
        w.back = true;
        w.hits = [];
      }
    }
    s.waves = s.waves.filter((w) => w.travel < w.max);
  }
  function draft(s, relic = false) {
    const ids = Object.keys(BOOK),
      weapons = ids.filter((k) => BOOK[k].kind === 'weapon' && rank(s, k)).length,
      charms = ids.filter((k) => BOOK[k].kind === 'charm' && rank(s, k)).length;
    const evolves = ids.filter(
      (k) => BOOK[k].kind === 'weapon' && rank(s, k) === 4 && rank(s, BOOK[k].pair) > 0 && !s.evolved[k],
    );
    s.choiceType = relic ? 'relic' : 'level';
    if (relic && evolves.length) s.cards = evolves.map((k) => 'evolve-' + k);
    else {
      const legal = ids.filter((k) => {
        const wep = BOOK[k].kind === 'weapon',
          r = rank(s, k);
        if (k === 'seal' && !rank(s, 'stitch')) return false;
        if (k === 'cord' && !['stitch', 'chime', 'stone'].some((id) => rank(s, id))) return false;
        return r > 0 ? r < (wep ? 4 : 2) : wep ? weapons < 3 : charms < 2;
      });
      const draw = (pool) => pool[Math.floor(rand(s, 'draft') * pool.length)];
      const chosen = [];
      function add(pool) {
        const available = pool.filter((k) => !chosen.includes(k));
        if (available.length) chosen.push(draw(available));
      }
      if (s.level === 2 && !relic) {
        add(['chime', 'stone', 'stitch'].filter((k) => legal.includes(k)));
        add(['wick'].filter((k) => legal.includes(k)));
      } else if (s.level % 2 === 0) add(legal.filter((k) => rank(s, k) > 0 && BOOK[k].kind === 'weapon'));
      if (s.level >= 4 && s.level % 3 === 1)
        add(legal.filter((k) => ids.some((w) => BOOK[w].pair === k && rank(s, w) >= 2)));
      while (chosen.length < Math.min(3, legal.length)) add(legal);
      const support = ['mend', 'halo', 'burst', 'hush', 'sweep'].filter(
        (k) => (k !== 'mend' || s.p.hp < s.p.max) && (k !== 'halo' || !s.p.guard),
      );
      while (chosen.length < 3) add(support);
      s.cards = chosen;
    }
    s.mode = 'choice';
    s.input = [0, 0];
    s.sound.push(relic ? 'relic' : 'level');
  }
  function select(s, k) {
    if (s.mode !== 'choice' || !s.cards.includes(k)) return false;
    if (k.startsWith('evolve-')) s.evolved[k.slice(7)] = true;
    else if (BOOK[k]) s.gear[k] = rank(s, k) + 1;
    else if (k === 'mend') s.p.hp = Math.min(s.p.max, s.p.hp + 2);
    else if (k === 'halo') s.p.guard = 1;
    else if (k === 'sweep') s.p.lureUntil = Math.max(s.tick, s.p.lureUntil) + 20 * HZ;
    else
      for (const a of s.foes)
        if (dist2(a, s.p) < 100 ** 2) {
          a.stun = Math.max(a.stun, s.tick + (k === 'hush' ? 160 : 50));
          if (k === 'burst') {
            const u = unit(a.x - s.p.x, a.y - s.p.y);
            walk(a, 16 * u.x, 16 * u.y, a.r);
          }
        }
    if (s.revision === 2 && s.choiceType === 'relic') s.p.hp = Math.min(s.p.hp + 1, s.p.max);
    s.history.push([s.tick, k]);
    s.cards = [];
    s.input = [0, 0];
    s.mode = 'play';
    if (s.pending > 0) {
      s.pending--;
      draft(s);
    }
    return true;
  }
  // Practice can supply a local pacing policy. Ranked replay never takes
  // this argument and never reads a policy from a checkpoint or command.
  function pickups(s, practice, moved) {
    const reach = s.revision === 2
      ? (s.tick - (s.lastPickup ?? 0) > 7 * HZ ? 33 : 19)
      : (practice?.movingReach ?? 19);
    const radius = s.tick < s.p.lureUntil ? 38 : moved ? reach : 19;
    for (const g of s.gems) {
      const d = Math.hypot(s.p.x - g.x, s.p.y - g.y);
      if (d < radius) g.magnet = true;
      if (!g.magnet) continue;
      const step = g.swept ? 3.8 : 1.9;
      if (d <= step + 4) {
        if (s.revision === 2) s.lastPickup = s.tick;
        s.xp += g.n;
        g.n = 0;
        s.sound.push('gem');
      } else {
        g.x += ((s.p.x - g.x) * step) / d;
        g.y += ((s.p.y - g.y) * step) / d;
      }
    }
    s.gems = s.gems.filter((g) => g.n > 0);
    while (s.xp >= s.needed) {
      s.xp -= s.needed;
      s.level++;
      const cost = 6 + 2 * (s.level - 1) + Math.floor((s.level - 1) ** 1.45);
      s.needed = s.revision === 2 ? shardCost(s.level, cost) : practice ? practice.cost(s.level, cost) : cost;
      s.pending++;
    }
    if (s.pending) {
      s.pending--;
      draft(s);
      return;
    }
    const i = s.relics.findIndex((r) => dist2(r, s.p) < 14 ** 2);
    if (i >= 0) {
      s.relics.splice(i, 1);
      draft(s, true);
    }
  }
  function step(s, input, practice) {
    if (s.mode !== 'play') return;
    if (s.tick % 2 === 0) s.input = input ? input.slice() : [0, 0];
    s.tick++;
    const ax = clamp(s.input[0], -127, 127) / 127,
      ay = clamp(s.input[1], -127, 127) / 127;
    const den = Math.max(1, Math.hypot(ax, ay)),
      dx = ax / den,
      dy = ay / den;
    const moving = Math.hypot(dx, dy) > 0.001,
      beforeX = s.p.x,
      beforeY = s.p.y;
    walk(s.p, (dx * 46) / HZ, (dy * 46) / HZ, 4);
    if (moving) {
      const dir = unit(dx, dy);
      s.p.dx = dir.x;
      s.p.dy = dir.y;
    }
    schedule(s);
    for (let i = 0; i < POSTS.length; i++)
      if (!s.postUsed[i] && s.tick >= POSTS[i].at * HZ && dist2(s.p, POSTS[i]) < 15 ** 2) ring(s, i);
    const moved = Math.hypot(s.p.x - beforeX, s.p.y - beforeY) > 0.05;
    weapons(s, moved);
    enemies(s);
    s.foes = s.foes.filter((a) => a.hp > 0);
    s.fx = s.fx.filter((f) => f.end > s.tick);
    if (s.p.hp <= 0) {
      s.mode = 'lost';
      s.input = [0, 0];
      s.sound.push('end');
      return;
    }
    if (s.tick >= END) {
      s.mode = 'won';
      s.input = [0, 0];
      s.sound.push('dawn');
      return;
    }
    pickups(s, practice, moved);
  }
  function choice(s, k) {
    if (k.startsWith('evolve-')) {
      const id = k.slice(7);
      const desc = {
        wick: 'Sparks leap through nearby spirits.',
        chime: 'A second ring sweeps in reverse.',
        stitch: s.revision === 2 ? 'Fresh embers burst after 0.6s.' : 'Each fading ember flares again.',
        stone: 'Each wave returns along its path.',
      };
      return { tag: 'EVOLUTION', name: BOOK[id].evolution, text: desc[id] };
    }
    if (UTILITY[k]) return { tag: 'SUPPORT', name: UTILITY[k][0], text: UTILITY[k][1] };
    const e = BOOK[k],
      n = rank(s, k);
    const gain = s.revision === 2 && k === 'lens' ? 'Wicklight reach +16% per rank.' : e.gain;
    const partner = e.pair
      ? BOOK[e.pair].name
      : Object.keys(BOOK)
          .filter((id) => BOOK[id].pair === k)
          .map((id) => BOOK[id].name)
          .join('');
    return {
      tag: e.kind.toUpperCase() + ' · ' + (n ? n + ' → ' + (n + 1) : 'NEW'),
      name: e.name,
      text: (n ? gain : e.text) + ' Pairs with ' + partner + '.',
    };
  }
  function result(s) {
    return { clear: s.mode === 'won', ticks: s.tick, boss: s.bossDead, kills: s.kills, level: s.level };
  }
  function better(a, b) {
    if (!b) return true;
    for (const k of ['clear', 'ticks', 'boss', 'kills']) if (a[k] !== b[k]) return Number(a[k]) > Number(b[k]);
    return false;
  }
  return {
    HZ,
    END,
    W,
    H,
    VW,
    VH,
    PORTRAIT_MAX_HEIGHT,
    BOOK,
    SOLIDS,
    POSTS,
    ELITES,
    newRun,
    camera,
    packed,
    step,
    select,
    choice,
    orbitPoints,
    result,
    better,
    free,
  };
})();
