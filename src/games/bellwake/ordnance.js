import { BellwakeEngine as E } from '../../../supabase/functions/_shared/arcade/bellwake/engine.js';

const INK = '#182938',
  COPPER = '#c87a4c',
  GOLD = '#f4bd74',
  LIGHT = '#fff2bd';
const TIDE = '#4c9895',
  MINT = '#abf3d9',
  FOAM = '#e3ffec',
  EMBER = '#ee8557';
const CORAL = '#ff997f',
  HAZE = 'rgba(104,37,60,.28)';
const TURN = 2 * Math.PI;
const visible = (v, x, y, r) => x + r >= v.x && x - r <= v.x + v.w && y + r >= v.y && y - r <= v.y + v.h;
const segmentVisible = (v, x, y, ex, ey, r) =>
  Math.max(x, ex) + r >= v.x &&
  Math.min(x, ex) - r <= v.x + v.w &&
  Math.max(y, ey) + r >= v.y &&
  Math.min(y, ey) - r <= v.y + v.h;

function pixel(g, x, y, w, h, color) {
  g.fillStyle = color;
  g.fillRect(Math.round(x), Math.round(y), w, h);
}
function path(g, points, color, width = 1) {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.beginPath();
  for (let i = 0; i < points.length; i += 2) {
    const x = Math.round(points[i]) + 0.5,
      y = Math.round(points[i + 1]) + 0.5;
    if (!i) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  g.stroke();
}
function arc(g, x, y, radius, start, end, color, width = 1) {
  g.beginPath();
  g.lineWidth = width;
  g.strokeStyle = color;
  g.arc(Math.round(x) + 0.5, Math.round(y) + 0.5, radius, start, end);
  g.stroke();
}

// Each pickup or weight uses one atlas blit. The paired chimes have different
// silhouettes even on a monochrome display.
const glyphs = {
  shard: ['...k..', '..kms.', '.kfmt.', '.kmtk.', '..tkk.', '..kk..'],
  crystal: ['...kk...', '..kmfk..', '.kstfmk.', '.kmfmkk.', '..tmmtk.', '..ktkk..', '...kk...'],
  cluster: [
    '...kk.....',
    '..kmfk.kk.',
    '..ksmkkmsk',
    'kkmfmkfmkk',
    'kmmskmmtk.',
    '.ktmtmtkk.',
    '..kttkkk..',
    '...kkk....',
  ],
  relic: [
    '....kkk....',
    '...kglbk...',
    '....kbk....',
    '..kkkgkkk..',
    '.kgblglbbk.',
    '.kgbbfbbbk.',
    '.kabbgbbak.',
    '.kabkgkbak.',
    '.kbbkgkbbk.',
    '..kgggggk..',
    '...kkkkk...',
  ],
  copper: ['...kk...', '..kgbk..', '..kgbk..', '.kgllbk.', '.kgbbak.', 'kggbbbak', 'kkkkkkkk', '...bg...'],
  grand: [
    '....kk....',
    '...kmsk...',
    '...kglk...',
    '..kgllbk..',
    '..kglbbk..',
    '.kgmsmgbk.',
    'kggglggbbk',
    'kbbgggbbak',
    '.kkkkkkkk.',
    '....kg....',
  ],
};
const colors = {
  k: INK,
  m: MINT,
  f: FOAM,
  t: '#347d79',
  s: TIDE,
  g: GOLD,
  l: LIGHT,
  b: COPPER,
  a: '#714a42',
};
let atlas;
function stamp(g, key, x, y) {
  if (!atlas) {
    const sheet = g.canvas.ownerDocument.createElement('canvas');
    sheet.width = Object.keys(glyphs).length * 12;
    sheet.height = 12;
    const pen = sheet.getContext('2d');
    const frames = {};
    for (const [index, [name, rows]] of Object.entries(glyphs).entries()) {
      const sx = index * 12;
      frames[name] = [sx, rows[0].length, rows.length];
      rows.forEach((row, j) => {
        for (let i = 0; i < row.length; i++) {
          if (row[i] !== '.') pixel(pen, sx + i, j, 1, 1, colors[row[i]]);
        }
      });
    }
    atlas = { sheet, frames };
  }
  const [sx, w, h] = atlas.frames[key];
  g.drawImage(atlas.sheet, sx, 0, w, h, Math.round(x) - (w >> 1), Math.round(y) - (h >> 1), w, h);
}

export function drawBellGround(g, s, view, reduced) {
  g.save();
  for (const e of s.embers) {
    if (!visible(view, e.x, e.y, e.r + 2)) continue;
    const phase = reduced ? 0 : Math.floor((s.tick + e.end) / 7) % 3;
    const hot = s.evolved.stitch,
      low = e.end - s.tick < 18;
    g.fillStyle = hot ? 'rgba(203,107,72,.23)' : 'rgba(129,67,54,.26)';
    g.beginPath();
    g.arc(e.x, e.y, e.r, 0, TURN);
    g.fill();
    arc(g, e.x, e.y, e.r - 1, 0.22, 1.55, hot ? GOLD : COPPER);
    arc(g, e.x, e.y, e.r - 1, 3.35, 4.5, hot ? GOLD : COPPER);
    const w = Math.round(e.r * 0.54);
    path(g, [e.x - w, e.y + 1, e.x - 2, e.y + 2, e.x + 1, e.y - 1, e.x + w, e.y], '#763e37', 3);
    path(
      g,
      [e.x - w, e.y, e.x - 2, e.y + 1, e.x + 1, e.y - 2, e.x + w, e.y - 1],
      low && !hot ? COPPER : EMBER,
    );
    pixel(g, e.x, e.y - 2 - phase, 2, 2 + phase, hot ? LIGHT : GOLD);
    if (hot) pixel(g, e.x + w - 1, e.y - 4 + phase, 1, 2, GOLD);
  }
  for (const gem of s.gems) {
    if (!visible(view, gem.x, gem.y, 6)) continue;
    const size = gem.n >= 6 ? 'cluster' : gem.n >= 2 ? 'crystal' : 'shard';
    const bob = reduced || gem.magnet ? 0 : Math.floor((s.tick + gem.x) / 22) % 2;
    pixel(g, gem.x - 2, gem.y + 2, size === 'cluster' ? 7 : 4, 1, '#30494d');
    if (gem.swept && !reduced) {
      const a = Math.atan2(gem.y - s.p.y, gem.x - s.p.x);
      path(g, [gem.x, gem.y, gem.x + 6 * Math.cos(a), gem.y + 6 * Math.sin(a)], TIDE);
    }
    stamp(g, size, gem.x, gem.y - 1 - bob);
  }
  for (const relic of s.relics) {
    if (!visible(view, relic.x, relic.y, 10)) continue;
    const bob = reduced ? 0 : Math.floor((s.tick + relic.x) / 16) % 2;
    pixel(g, relic.x - 4, relic.y + 2, 8, 2, '#3e4b47');
    stamp(g, 'relic', relic.x, relic.y - 3 - bob);
    if (!reduced && Math.floor(s.tick / 8) % 8 < 2) {
      pixel(g, relic.x + 7, relic.y - 9, 1, 3, LIGHT);
      pixel(g, relic.x + 6, relic.y - 8, 3, 1, GOLD);
    }
  }
  g.restore();
}

function strike(g, f, reduced) {
  const dx = f.x2 - f.x,
    dy = f.y2 - f.y,
    distance = Math.hypot(dx, dy) || 1;
  const fork = f.kind === 'fork';
  const kink = reduced ? 1 : Math.min(distance / 8, fork ? 5 : 3);
  const nx = (-dy / distance) * kink,
    ny = (dx / distance) * kink;
  const points = [
    f.x,
    f.y,
    f.x + dx * 0.37 + nx,
    f.y + dy * 0.37 + ny,
    f.x + dx * 0.6 - nx,
    f.y + dy * 0.6 - ny,
    f.x2,
    f.y2,
  ];
  path(g, points, fork ? '#375d65' : '#745143', 3);
  path(g, points, fork ? MINT : GOLD);
  if (!reduced) {
    path(g, points.slice(-4), fork ? FOAM : LIGHT);
    pixel(g, f.x2 - 2, f.y2, 5, 1, fork ? FOAM : LIGHT);
    pixel(g, f.x2, f.y2 - 2, 1, 5, fork ? MINT : GOLD);
  }
}

function weights(g, s, view, reduced) {
  const points = E.orbitPoints(s);
  const area = 1 + 0.16 * (s.gear.cord || 0);
  const inner = points.length - (s.evolved.chime ? 3 : 0);
  points.forEach((p, i) => {
    if (!visible(view, p.x, p.y, 12)) return;
    const outer = i >= inner;
    const dx = p.x - s.p.x,
      dy = p.y - s.p.y;
    const angle = Math.atan2(dy, dx),
      radius = Math.hypot(dx, dy);
    // The interrupted trail shows handedness without painting the whole orbit
    // as hazardous. Only the moving weights themselves deal contact damage.
    if (!reduced) {
      const from = outer ? angle : angle - 0.48,
        to = outer ? angle + 0.48 : angle;
      arc(g, s.p.x, s.p.y, radius, from, to, outer ? TIDE : '#986845');
    }
    const reach = (s.revision === 2 ? 7 : 5) * area;
    arc(g, p.x, p.y, reach, angle - 0.72, angle + 0.72, outer ? MINT : GOLD);
    stamp(g, outer ? 'grand' : 'copper', p.x, p.y);
  });
}

function soundingWave(g, wave, evolved, reduced) {
  const speed = Math.hypot(wave.vx, wave.vy) || 1;
  const dx = wave.vx / speed,
    dy = wave.vy / speed,
    r = wave.r;
  // Local positive X is travel direction, including on the returning leg.
  g.save();
  g.translate(Math.round(wave.x), Math.round(wave.y));
  g.rotate(Math.atan2(dy, dx));
  const crest = [-r * 0.42, -r, r * 0.5, -r * 0.58, r, 0, r * 0.5, r * 0.58, -r * 0.42, r];
  path(g, crest, INK, 3);
  path(g, crest, wave.back ? LIGHT : MINT);
  pixel(g, -2, -2, 4, 4, INK);
  pixel(g, -1, -1, 2, 2, evolved ? GOLD : FOAM);
  if (evolved) {
    path(g, [-r * 0.7, -r * 0.72, -r * 0.25, 0, -r * 0.7, r * 0.72], wave.back ? GOLD : TIDE);
    if (wave.back) pixel(g, 0, 0, 2, 1, LIGHT);
  }
  if (!reduced) path(g, [-r - 3, -1, -r * 0.8, -1, -r * 0.65, 0], TIDE);
  g.restore();
}

function bellSweep(g, f, tick, reduced, view) {
  const post = E.POSTS[f.x];
  if (!post) return;
  const [x, y, ex, ey] = post.lane;
  if (!segmentVisible(view, x, y, ex, ey, 25)) return;
  const age = 1 - (f.end - tick) / 48;
  const angle = Math.atan2(ey - y, ex - x);
  g.save();
  g.lineCap = 'round';
  g.globalAlpha = 0.85 - age * 0.55;
  path(g, post.lane, 'rgba(237,189,103,.17)', 48);
  const nx = -Math.sin(angle) * 24,
    ny = Math.cos(angle) * 24;
  path(g, [x + nx, y + ny, ex + nx, ey + ny], GOLD);
  path(g, [x - nx, y - ny, ex - nx, ey - ny], GOLD);
  if (!reduced) {
    const center = (post.x - x) * Math.cos(angle) + (post.y - y) * Math.sin(angle);
    const length = Math.hypot(ex - x, ey - y);
    for (const sign of [-1, 1]) {
      const travel = center + sign * age * length;
      if (travel < 0 || travel > length) continue;
      const px = x + Math.cos(angle) * travel,
        py = y + Math.sin(angle) * travel;
      path(g, [px - nx * 0.8, py - ny * 0.8, px + nx * 0.8, py + ny * 0.8], LIGHT, 2);
    }
  }
  arc(g, post.x, post.y, reduced ? 14 : 8 + age * 19, 0, TURN, GOLD);
  g.restore();
}

export function drawBellAttacks(g, s, view, reduced) {
  g.save();
  g.lineJoin = 'round';
  for (const w of s.waves) if (visible(view, w.x, w.y, w.r + 4)) soundingWave(g, w, s.evolved.stone, reduced);
  weights(g, s, view, reduced);
  for (const f of s.fx) {
    if (f.kind === 'spark' || f.kind === 'fork') {
      if (segmentVisible(view, f.x, f.y, f.x2, f.y2, 7)) strike(g, f, reduced);
    } else if (f.kind === 'bell') {
      bellSweep(g, f, s.tick, reduced, view);
    } else if (f.kind === 'poof' && visible(view, f.x, f.y, f.x2 + 1)) {
      // Banishments carry fixed sizes 4 and 12. The larger Afterglow pulse
      // carries its real blast radius and has a different silhouette and hue.
      const flare = f.x2 > 12,
        life = flare ? 12 : 14;
      const elapsed = 1 - (f.end - s.tick) / life;
      const radius = Math.max(2, f.x2 * (reduced ? 0.93 : 0.45 + 0.55 * elapsed));
      if (flare) arc(g, f.x, f.y, radius, 0, TURN, EMBER);
      for (let j = 0; j < 4; j++) {
        const a = (j * Math.PI) / 2 + (flare ? 0.35 : 0.7);
        const x = f.x + Math.cos(a) * radius,
          y = f.y + Math.sin(a) * radius;
        pixel(g, x, y, flare ? 3 : 2, 1, flare ? GOLD : '#c3d1ba');
      }
    }
  }
  g.restore();
}

function skimmerRoute(a) {
  const points = [a.x, a.y];
  let x = a.x,
    y = a.y;
  // A dash gets nineteen movement frames, using the same separate-axis
  // collision as ordinary walking. The guide bends or stops against masonry.
  for (let i = 1; i <= 19; i++) {
    const tx = x + a.ax * 1.58,
      ty = y + a.ay * 1.58;
    if (E.free(tx, y, a.r)) x = tx;
    if (E.free(x, ty, a.r)) y = ty;
    if (i % 3 === 0 || i === 19) points.push(x, y);
  }
  return points;
}

function dangerLane(g, x, y, dx, dy, length, radius, tick, reduced, charged) {
  const ex = x + dx * length,
    ey = y + dy * length;
  const nx = -dy * radius,
    ny = dx * radius;
  path(g, [x, y, ex, ey], HAZE, radius * 2);
  path(g, [x + nx, y + ny, ex + nx, ey + ny], CORAL);
  path(g, [x - nx, y - ny, ex - nx, ey - ny], CORAL);
  g.setLineDash([2, 6]);
  g.lineDashOffset = reduced ? 0 : -Math.floor(tick / 6) % 8;
  path(g, [x, y, ex, ey], charged ? '#ffe1c2' : '#e19388');
  g.setLineDash([]);
  g.lineDashOffset = 0;
  // Terminal brackets make lanes distinct from friendly lightning or loot.
  path(g, [ex + nx, ey + ny, ex + 2 * dx, ey + 2 * dy, ex - nx, ey - ny], CORAL);
}

export function drawBellWarnings(g, s, view, reduced) {
  g.save();
  g.lineJoin = 'round';
  g.lineCap = 'round';
  for (const a of s.foes) {
    if (a.phase !== 'tell' || a.stun > s.tick) continue;
    if (a.kind === 'skimmer') {
      if (!visible(view, a.x, a.y, 39)) continue;
      const route = skimmerRoute(a);
      path(g, route, HAZE, 2 * (a.r + 3.4));
      g.setLineDash([2, 3]);
      path(g, route, CORAL, 2);
      g.setLineDash([]);
      const ex = route.at(-2),
        ey = route.at(-1);
      path(
        g,
        [
          ex - a.ax * 4 - a.ay * 3,
          ey - a.ay * 4 + a.ax * 3,
          ex,
          ey,
          ex - a.ax * 4 + a.ay * 3,
          ey - a.ay * 4 - a.ax * 3,
        ],
        CORAL,
      );
    } else if (a.kind === 'choir' || a.kind === 'boss') {
      const boss = a.kind === 'boss',
        length = boss ? 145 : 112,
        radius = boss ? 5.8 : 5;
      for (const offset of boss ? [-24, 0, 24] : [0]) {
        const x = a.x - a.ay * offset,
          y = a.y + a.ax * offset;
        if (segmentVisible(view, x, y, x + a.ax * length, y + a.ay * length, radius + 1))
          dangerLane(g, x, y, a.ax, a.ay, length, radius, s.tick, reduced, a.timer - s.tick < 18);
      }
    }
  }
  for (const f of s.fx) {
    if (f.kind !== 'threat' || !segmentVisible(view, f.x, f.y, f.x2, f.y2, 7)) continue;
    const points = [f.x, f.y, f.x2, f.y2];
    path(g, points, 'rgba(148,62,83,.40)', 6);
    path(g, points, reduced ? CORAL : '#ffe2bb', 2);
  }
  g.restore();
}
