import { BellwakeEngine } from '../../../supabase/functions/_shared/arcade/bellwake/engine.js';
// Original low-resolution artwork. Effects never feed the simulation.
export function createBellwakeArt() {
  const E = BellwakeEngine,
    ink = '#132a30',
    deep = '#0a1b27',
    coast = '#315454',
    grass = '#45665d',
    pale = '#d9e7b5',
    brass = '#ecc16f',
    glow = '#a1f0db',
    danger = '#ef90a1';
  const map = document.createElement('canvas');
  map.width = E.W;
  map.height = E.H;
  const c = map.getContext('2d');
  c.imageSmoothingEnabled = false;
  const rect = (g, x, y, w, h, col) => {
    g.fillStyle = col;
    g.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
  };
  function line(g, x, y, xx, yy, col, w = 1) {
    g.strokeStyle = col;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(Math.round(x) + 0.5, Math.round(y) + 0.5);
    g.lineTo(Math.round(xx) + 0.5, Math.round(yy) + 0.5);
    g.stroke();
  }
  function noise(i) {
    let n = Math.imul(i ^ 78491, 2654435761) >>> 0;
    n = Math.imul(n ^ (n >>> 15), 2246822519) >>> 0;
    return n / 4294967296;
  }
  rect(c, 0, 0, E.W, E.H, '#294950');
  rect(c, 12, 12, E.W - 24, E.H - 24, grass);
  for (let i = 0; i < 8600; i++) {
    const x = 14 + noise(i * 3) * (E.W - 28),
      y = 14 + noise(i * 3 + 1) * (E.H - 28);
    rect(c, x, y, 1 + noise(i * 3 + 4) * 3, 1, noise(i * 3 + 2) > 0.5 ? '#4b6c60' : '#3f6059');
  }
  // Shallow floodwater is traversable. A dark masonry foundation identifies solid buildings.
  for (const [x, y, rx, ry] of [
    [341, 147, 24, 12],
    [422, 105, 29, 14],
    [467, 202, 33, 15],
    [185, 249, 33, 13],
    [596, 233, 43, 15],
    [668, 189, 42, 19],
    [364, 316, 32, 14],
    [105, 333, 26, 14],
  ]) {
    for (let j = -ry; j <= ry; j++) {
      const width = Math.round(rx * Math.sqrt(Math.max(0, 1 - (j / ry) ** 2)));
      const offset = Math.floor(noise(x + j) * 3);
      rect(c, x - width + offset, y + j, width * 2, 1, Math.abs(j) > ry - 3 ? '#577b70' : '#416976');
      if (width > 6 && j % 3 === 0)
        rect(c, x - width + 5 + noise(j + x) * width, y + j, 3 + noise(j + 991) * 6, 1, '#72978c');
    }
    for (let k = 0; k < 6; k++) {
      const xx = x - rx + noise(x + k * 17) * rx * 1.8,
        yy = y + ry - 1 + noise(y + k) * 3;
      line(c, xx, yy, xx - 1, yy - 5, '#4a655c');
      line(c, xx + 2, yy, xx + 4, yy - 4, '#819378');
    }
  }
  function street(a, b, d, e, w) {
    line(c, a, b, d, e, '#38564f', w + 5);
    line(c, a, b, d, e, '#65816d', w);
    line(c, a, b, d, e, '#6b8570', w - 5);
    const length = Math.hypot(d - a, e - b),
      vx = (d - a) / length,
      vy = (e - b) / length;
    for (let n = 4; n < length - 4; n += 6) {
      const k = noise(Math.round(a + n)) * 14 - 7,
        px = a + vx * n - vy * k,
        py = b + vy * n + vx * k;
      rect(c, px, py, 3 + noise(n) * 3, 1, '#81917b');
      if (n % 3 === 1) rect(c, px + 1, py + 1, 3, 1, '#596f62');
    }
  }
  street(150, 279, 384, 142, 27);
  street(384, 142, 622, 220, 27);
  street(622, 220, 500, 300, 25);
  street(500, 300, 296, 274, 25);
  street(296, 274, 150, 279, 25);
  street(384, 66, 384, 404, 23);
  street(375, 220, 739, 220, 25);
  street(62, 302, 402, 213, 23);
  for (const p of E.POSTS) {
    const [x, y, xx, yy] = p.lane;
    for (let k = 0; k <= 1; k += 0.047) {
      const px = x + (xx - x) * k,
        py = y + (yy - y) * k;
      rect(c, px, py, 2, 1, '#a49768');
    }
  }
  for (let i = 0; i < 105; i++) {
    const x = 22 + noise(i * 7 + 994) * (E.W - 44),
      y = 25 + noise(i * 7 + 997) * (E.H - 50);
    if (c.getImageData(x | 0, y | 0, 1, 1).data[0] > 91) continue;
    rect(c, x, y, 1, 2, '#809278');
    rect(c, x + 2, y - 1, 1, 3, '#3c5752');
  }
  for (const [x, y, w, h] of E.SOLIDS) {
    rect(c, x + 3, y + 5, w, h, '#354f4e');
    rect(c, x, y, w, h, ink);
    rect(c, x + 2, y + 4, w - 4, h - 6, '#889380');
    rect(c, x + 2, y + 2, w - 4, h - 15, '#425a5a');
    rect(c, x + 4, y + 3, w - 8, 2, '#8a9c83');
    for (let ty = y + 7; ty < y + h - 14; ty += 5) {
      line(c, x + 3, ty, x + w - 4, ty, '#354c50');
      for (let tx = x + 4 + (ty % 2) * 4; tx < x + w - 4; tx += 9) rect(c, tx, ty - 2, 1, 2, '#607776');
    }
    rect(c, x + 6, y + h - 10, 6, 6, '#344953');
    rect(c, x + 7, y + h - 9, 2, 3, '#d2aa69');
    rect(c, x + w - 14, y + h - 12, 7, 11, '#4d5d58');
    rect(c, x + w - 12, y + h - 11, 2, 3, brass);
  }
  // A broken chapel, tied ferry and the dye vats give each bell its own silhouette.
  for (let i = 0; i < 13; i++) rect(c, 334 - i * 0.55, 48 + i, 3 + i, 1, '#304751');
  rect(c, 332, 60, 12, 23, '#486061');
  rect(c, 331, 62, 14, 2, '#9b9c80');
  rect(c, 335, 66, 6, 8, ink);
  rect(c, 337, 67, 2, 5, '#c2b17f');
  rect(c, 333, 74, 11, 2, '#849487');
  rect(c, 337, 43, 1, 7, '#bca477');
  rect(c, 335, 45, 5, 1, '#bca477');
  for (let i = 0; i < 3; i++) {
    const xx = 354 + i * 7;
    rect(c, xx, 111 + (i % 2) * 4, 4, 4, '#62766a');
    rect(c, xx + 1, 110 + (i % 2) * 4, 2, 2, '#829584');
  }
  for (let n = 0; n < 9; n++) {
    rect(c, 641 + n * 5, 208, 4, 9, '#7b7762');
    rect(c, 641 + n * 5, 218, 3, 3, '#485b56');
  }
  for (let i = 0; i < 13; i++) {
    const w = 7 - Math.abs(6 - i);
    rect(c, 658 - w, 229 + i, w * 2 + 1, 1, '#304950');
    if (w > 2) rect(c, 660 - w, 229 + i, w * 2 - 3, 1, '#9e8f6c');
  }
  for (const [x, y] of [
    [126, 253],
    [137, 251],
    [120, 263],
  ]) {
    rect(c, x - 3, y - 3, 7, 6, '#3d5351');
    rect(c, x - 4, y - 2, 9, 4, '#869183');
    rect(c, x - 2, y - 2, 5, 3, '#79667b');
  }
  for (let i = 0; i < 165; i++) {
    const x = noise(i + 899) * E.W,
      y = (noise(i + 1241) > 0.5 ? 3 : E.H - 9) + noise(i + 334) * 5;
    rect(c, x, y, 2 + noise(i + 124) * 6, 1, '#4b7272');
  }
  for (let y = 19; y < E.H - 16; y += 19) {
    rect(c, 9, y, 5, 2, coast);
    rect(c, E.W - 14, y, 5, 2, coast);
  }
  const sprites = {
    keeper: ['...oo...', '..obbo..', '..oppo..', '...po...', '..oPPo..', '.oPppo..', '..PPPo..', '..o.oo..'],
    drifter: ['..ooo..', '.ovvvo.', '.ovpvo.', '..vvv..', '.ovvvo.', 'ov.v.vo'],
    skimmer: ['.....o.', '..ovvo.', 'ovvpvo.', '..ovoo.', '..o....'],
    bearer: ['..ooooo..', '.ovvvvvo.', 'ovvppvvvo', 'ovvvvvvvo', '.ovvvvvo.', '.oo...oo.'],
    choir: ['...o...', '.oovo..', '.ovvvo.', '.oppvo.', '..vvo..', '.ovvvo.', 'ovvvvvv'],
    moth: ['oo...oo', 'ovvovvo', '.ovpvo.', '..ovo..', '...o...'],
    elite: ['..o...o..', '.ovooovo.', 'ovvvbvvvo', 'ovvpppvvo', '.ovvvvvo.', 'ovvvbvvvo', 'oo.v.v.oo'],
    boss: [
      '...o.....o...',
      '..ovo...ovo..',
      '.ovvvooovvvo.',
      'ovvvbbbbbvvvo',
      'ovvvpppppvvvo',
      '.ovppopopvoo.',
      '..ovvvbvvvo..',
      '.ovvbbbbbvvo.',
      'ovvoovvvoovvo',
      'oo...o.o...oo',
    ],
  };
  function sprite(g, key, x, y, scale = 1, flash = false) {
    const pat = sprites[key],
      w = pat[0].length,
      l = pat.length;
    const special = key === 'boss' || key === 'elite';
    const colors = {
      o: ink,
      v: flash ? '#e8ebcf' : special ? '#ac7783' : key === 'bearer' ? '#87787c' : '#a59691',
      p: key === 'keeper' ? brass : danger,
      P: pale,
      b: key === 'keeper' ? '#c99555' : '#deb680',
    };
    for (let j = 0; j < l; j++)
      for (let i = 0; i < pat[j].length; i++) {
        const k = pat[j][i];
        if (k !== '.') rect(g, x + (i - w / 2) * scale, y + (j - l / 2) * scale, scale, scale, colors[k]);
      }
  }
  function post(g, p, used, armed) {
    const x = p.x,
      y = p.y,
      co = used ? '#62766a' : armed ? brass : '#a5a081';
    rect(g, x - 9, y + 1, 18, 5, '#485d53');
    rect(g, x - 7, y - 10, 2, 14, ink);
    rect(g, x + 4, y - 10, 2, 14, ink);
    rect(g, x - 8, y - 12, 15, 3, co);
    rect(g, x - 2, y - 9, 4, 5, co);
    rect(g, x - 3, y - 5, 6, 2, co);
    rect(g, x, y - 3, 1, 2, co);
  }
  function iconArrow(g, s) {
    const cam = E.camera(s, g.canvas.width, g.canvas.height);
    const targets = E.POSTS.filter((p, i) => !s.postUsed[i] && s.tick >= (p.at - 5) * E.HZ);
    targets.sort((a, b) => (a.x - s.p.x) ** 2 + (a.y - s.p.y) ** 2 - (b.x - s.p.x) ** 2 - (b.y - s.p.y) ** 2);
    const t = targets[0];
    if (!t) return;
    const dx = t.x - (cam.x + g.canvas.width / 2),
      dy = t.y - (cam.y + g.canvas.height / 2);
    if (Math.abs(dx) < g.canvas.width / 2 - 10 && Math.abs(dy) < g.canvas.height / 2 - 12) return;
    const f = Math.min(
      (g.canvas.width / 2 - 10) / Math.abs(dx || 0.01),
      (g.canvas.height / 2 - 11) / Math.abs(dy || 0.01),
    );
    const x = g.canvas.width / 2 + dx * f,
      y = g.canvas.height / 2 + dy * f,
      dir = Math.atan2(dy, dx);
    g.save();
    g.translate(Math.round(x), Math.round(y));
    g.rotate(dir);
    g.fillStyle = ink;
    g.fillRect(-7, -5, 12, 11);
    g.fillStyle = brass;
    g.beginPath();
    g.moveTo(4, 0);
    g.lineTo(-3, -4);
    g.lineTo(-3, 4);
    g.fill();
    g.restore();
  }
  function arena(g, s, reduced) {
    const cam = E.camera(s, g.canvas.width, g.canvas.height),
      cx = Math.floor(cam.x),
      cy = Math.floor(cam.y);
    g.imageSmoothingEnabled = false;
    g.drawImage(map, cx, cy, g.canvas.width, g.canvas.height, 0, 0, g.canvas.width, g.canvas.height);
    g.save();
    g.translate(-cx, -cy);
    for (let i = 0; i < E.POSTS.length; i++) {
      const p = E.POSTS[i],
        armed = !s.postUsed[i] && s.tick >= p.at * 60,
        warn = !s.postUsed[i] && s.tick >= (p.at - 5) * 60;
      post(g, p, s.postUsed[i], armed);
      if (warn) {
        g.strokeStyle = armed ? brass : '#d8c39a';
        g.setLineDash([3, 3]);
        g.strokeRect(p.x - 10, p.y - 8, 20, 16);
        g.setLineDash([]);
      }
    }
    for (const e of s.embers) {
      rect(g, e.x - e.r * 0.6, e.y - 2, e.r * 1.2, 4, '#ad7656');
      rect(g, e.x - 1, e.y - 2, 3, 2, brass);
    }
    for (const e of s.gems) {
      if (e.x < cx - 5 || e.x > cx + g.canvas.width + 5 || e.y < cy - 5 || e.y > cy + g.canvas.height + 5)
        continue;
      const z = e.n >= 6 ? 3 : 2;
      rect(g, e.x - 1, e.y - z, 2, z * 2 + 1, ink);
      rect(g, e.x - z, e.y - 1, z * 2 + 1, 2, ink);
      rect(g, e.x - 1, e.y - z + 1, 2, z * 2 - 1, glow);
      rect(g, e.x - z + 1, e.y, z * 2 - 1, 1, glow);
    }
    for (const r of s.relics) {
      rect(g, r.x - 5, r.y - 5, 10, 9, ink);
      rect(g, r.x - 4, r.y - 3, 8, 5, brass);
      rect(g, r.x - 1, r.y - 3, 2, 4, ink);
      rect(g, r.x - 2, r.y - 8, 4, 2, pale);
    }
    for (const a of s.foes) {
      if (a.phase === 'tell') {
        const boss = a.kind === 'boss',
          len = boss ? 145 : a.kind === 'choir' ? 112 : 34;
        g.setLineDash([3, 3]);
        for (const o of boss ? [-24, 0, 24] : [0]) {
          const x = a.x - a.ay * o,
            y = a.y + a.ax * o;
          line(g, x, y, x + a.ax * len, y + a.ay * len, '#ffd1bf');
        }
        g.setLineDash([]);
      }
      if (a.x < cx - 14 || a.x > cx + g.canvas.width + 14 || a.y < cy - 14 || a.y > cy + g.canvas.height + 14)
        continue;
      sprite(g, a.kind, a.x, a.y, a.kind === 'boss' ? 2 : 1, a.flash > s.tick);
      if (a.kind === 'boss' || a.kind === 'elite') {
        rect(g, a.x - 10, a.y - a.r - 5, 20, 2, ink);
        rect(g, a.x - 10, a.y - a.r - 5, (20 * a.hp) / a.max, 2, danger);
      }
    }
    for (const w of s.waves) {
      const d = Math.hypot(w.vx, w.vy) || 1;
      line(
        g,
        w.x - (w.vy * w.r) / d,
        w.y + (w.vx * w.r) / d,
        w.x + (w.vy * w.r) / d,
        w.y - (w.vx * w.r) / d,
        w.back ? pale : glow,
        2,
      );
    }
    for (const p of E.orbitPoints(s)) {
      rect(g, p.x - 2, p.y - 2, 5, 5, ink);
      rect(g, p.x - 1, p.y - 2, 3, 4, brass);
    }
    for (const f of s.fx) {
      if (f.kind === 'spark' || f.kind === 'fork' || f.kind === 'threat') {
        if (!reduced || f.end - s.tick > 4)
          line(g, f.x, f.y, f.x2, f.y2, f.kind === 'threat' ? danger : f.kind === 'fork' ? glow : brass);
      } else if (f.kind === 'bell') {
        const l = E.POSTS[f.x].lane;
        g.globalAlpha = 0.45;
        line(g, ...l, brass, reduced ? 3 : 6);
        g.globalAlpha = 1;
      } else if (!reduced) {
        g.strokeStyle = '#d4c89d';
        g.strokeRect(f.x - f.x2 / 2, f.y - f.x2 / 2, f.x2, f.x2);
      }
    }
    if (s.p.guard || s.p.inv > s.tick) {
      g.strokeStyle = s.p.guard ? glow : pale;
      g.strokeRect(Math.round(s.p.x) - 6, Math.round(s.p.y) - 7, 12, 13);
    }
    rect(g, s.p.x - 4, s.p.y + 4, 8, 2, '#354e4c');
    sprite(g, 'keeper', s.p.x, s.p.y);
    g.restore();
    iconArrow(g, s);
  }
  function cover(g) {
    const w = E.VW,
      h = E.VH;
    rect(g, 0, 0, w, h, deep);
    const bands = ['#1a323d', '#25424a', '#3c5d5c', '#607775'];
    bands.forEach((v, i) => rect(g, 0, 39 + i * 15, w, 18, v));
    for (let i = 0; i < 60; i++) {
      const x = noise(i + 44) * w,
        y = noise(i + 400) * 69;
      rect(g, x, y, 1, 1, '#afbf9d');
    }
    for (let y = -15; y < 16; y++)
      for (let x = -15; x < 16; x++) if (x * x + y * y < 210) rect(g, 226 + x, 44 + y, 1, 1, '#c5c79a');
    for (let i = 0; i < 38; i++) {
      const x = i * 9,
        wid = 6 + noise(i + 4) * 12,
        high = 5 + noise(i + 87) * 22;
      rect(g, x, 100 - high, wid, high, '#2b4247');
    }
    rect(g, 0, 99, w, 96, '#243c44');
    for (let i = 0; i < 190; i++) {
      const y = 100 + noise(i + 322) * 90,
        x = noise(i + 125) * w;
      rect(g, x, y, noise(i + 465) * 13 + 1, 1, x > 200 && x < 255 ? '#627a71' : '#354f53');
    }
    rect(g, 41, 79, 17, 41, ink);
    rect(g, 38, 79, 23, 4, '#899882');
    rect(g, 43, 57, 4, 23, ink);
    rect(g, 52, 57, 4, 23, ink);
    rect(g, 40, 55, 20, 3, ink);
    rect(g, 45, 51, 10, 5, ink);
    rect(g, 49, 44, 2, 8, brass);
    rect(g, 47, 62, 6, 8, brass);
    rect(g, 46, 68, 8, 2, brass);
    rect(g, 49, 71, 2, 3, brass);
    for (let i = 0; i < 10; i++) {
      rect(g, 10 + i * 14, 123 + i * 2, 14, 4, '#101f2a');
      if (i % 2 === 0) rect(g, 10 + i * 14, 120 + i * 2, 3, 16, ink);
    }
    sprite(g, 'keeper', 96, 122, 2);
  }
  return { arena, cover };
}
