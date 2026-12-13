// Each tower has a different roofline. Its bell hangs over the exact center of the trigger.
const INK = '#172c36';
const WOOD = '#765847';
const STONE = '#81958c';
const GOLD = '#e7b95f';
const LIGHT = '#fff0af';
const PATINA = '#73a89a';

function block(g, x, y, w, h, color) {
  g.fillStyle = color;
  g.fillRect(x, y, w, h);
}

function tower(g, index) {
  if (index === 2) {
    // Chapel Gate: dressed stone, a pointed arch and a brass finial.
    for (let side = -1; side <= 1; side += 2) {
      const x = side < 0 ? -9 : 6;
      block(g, x, -14, 4, 17, INK);
      block(g, x + 1, -12, 2, 14, STONE);
      block(g, x, -9, 4, 1, '#516963');
      block(g, x, -3, 4, 1, '#516963');
      block(g, x - 1, 1, 6, 3, INK);
      block(g, x, 1, 4, 1, '#acb39c');
    }
    for (let i = 0; i < 9; i++) {
      block(g, -9 + i, -14 - i, 2, 4, INK);
      block(g, 8 - i, -14 - i, 2, 4, INK);
      block(g, -9 + i, -14 - i, 2, 1, PATINA);
    }
    block(g, 0, -24, 1, 4, GOLD);
  } else {
    // A timber ferry gantry and an iron dyer's gantry share a working crossbeam.
    const dye = index === 1;
    for (const x of [-9, 6]) {
      block(g, x, -15, 4, 19, INK);
      block(g, x + 1, -14, 2, 16, dye ? '#647684' : WOOD);
      block(g, x + 1, -13, 1, 13, dye ? '#9b9f9d' : '#b09468');
      block(g, x - 1, 1, 6, 2, INK);
      block(g, x, -3, 4, 2, '#526969');
    }
    block(g, -11, -17, 23, 4, INK);
    block(g, -10, -16, 20, 2, dye ? '#8d7890' : '#b18e64');
    for (let i = 0; i < 4; i++) {
      block(g, -7 + i, -11 - i, 2, 2, WOOD);
      block(g, 6 - i, -11 - i, 2, 2, INK);
    }
    if (dye) {
      block(g, -7, -20, 15, 3, INK);
      block(g, -6, -20, 13, 1, '#b39c9b');
      block(g, -4, -21, 9, 1, '#7b7889');
    } else {
      block(g, -10, -19, 2, 2, INK);
      block(g, 8, -19, 2, 2, INK);
      block(g, -9, -18, 18, 1, '#918367');
    }
  }
  block(g, -6, -15, 13, 2, INK);
  block(g, 0, -14, 1, 4, '#a99571');
}

function castBell(g, state) {
  const shell = state === 2 ? '#486160' : state === 1 ? GOLD : '#af9270';
  const lip = state === 2 ? '#849582' : state === 1 ? LIGHT : '#d3bf90';
  block(g, -2, -12, 5, 2, INK);
  block(g, -4, -10, 9, 6, INK);
  block(g, -5, -6, 11, 2, INK);
  block(g, -6, -4, 13, 3, INK);
  block(g, -2, -11, 5, 1, shell);
  block(g, -3, -10, 7, 6, shell);
  block(g, -4, -6, 9, 2, shell);
  block(g, -5, -4, 11, 1, lip);
  block(g, -2, -9, 1, 3, lip);
  block(g, 2, -8, 2, 3, state === 1 ? '#a16a41' : '#645c4d');
  block(g, 0, -2, 2, 2, state === 2 ? INK : lip);
}

let frames;
function bellFrames() {
  if (frames) return frames;
  const sheet = document.createElement('canvas');
  sheet.width = 32 * 3;
  sheet.height = 32 * 3;
  const g = sheet.getContext('2d');
  for (let i = 0; i < 3; i++) {
    for (let state = 0; state < 3; state++) {
      g.save();
      g.translate(i * 32 + 15, state * 32 + 25);
      tower(g, i);
      castBell(g, state);
      g.restore();
    }
  }
  frames = sheet;
  return sheet;
}

export function drawBellposts(g, posts, s, view, reduced) {
  const atlas = bellFrames();
  posts.forEach((post, i) => {
    const {x, y} = post;
    if (x + 18 < view.x || x - 18 > view.x + view.w || y + 16 < view.y || y - 26 > view.y + view.h) return;
    const until = post.at * 60 - s.tick;
    const state = s.postUsed[i] ? 2 : until <= 0 ? 1 : 0;
    if (state === 1 || (state === 0 && until <= 300)) {
      // Notches sit on the same fifteen-pixel reach used by the keeper.
      const accent = state === 1 ? GOLD : '#a3c7b4';
      for (const [dx,dy] of [[-15,0],[15,0],[0,-15],[0,15]]) {
        block(g,x+dx-1,y+dy-1,3,3,INK);
        block(g,x+dx,y+dy,1,1,accent);
      }
      if (state === 1 && !reduced) {
        const lift = Math.floor(s.tick / 14) % 4;
        block(g, x - 12, y - 11 - lift, 1, 2, GOLD);
        block(g, x + 13, y - 8 - lift, 1, 2, GOLD);
      }
    }
    g.drawImage(atlas, i * 32, state * 32, 32, 32, x - 15, y - 25, 32, 32);
  });
}

// Project from the keeper, not the center of a camera stopped at a map boundary.
// The HUD and the caption leave a smaller usable rectangle than the canvas.
function project(kind, point, keeper, view) {
  // Nine pixels around each center include the arrow's dark outline.
  const left = 10, right = view.w - 11, top = (view.top ?? 16) + 9, bottom = view.h - (view.bottom ?? 14) - 10;
  const tx = point.x - view.x, ty = point.y - view.y;
  if (tx >= left && tx <= right && ty >= top && ty <= bottom) return null;
  const ox = keeper.x - view.x, oy = keeper.y - view.y;
  const dx = tx - ox, dy = ty - oy;
  // Intersect the bearing with the usable edge instead of projecting onto
  // the full LCD and sliding back along it, which skews diagonal cues.
  const scale = Math.min(
    1,
    dx === 0 ? Infinity : ((dx > 0 ? right : left) - ox) / dx,
    dy === 0 ? Infinity : ((dy > 0 ? bottom : top) - oy) / dy,
  );
  const step = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * Math.PI / 4;
  return {
    kind,
    x: Math.max(left, Math.min(right, Math.round(ox + dx * scale))),
    y: Math.max(top, Math.min(bottom, Math.round(oy + dy * scale))),
    ax: Math.round(Math.cos(step)), ay: Math.round(Math.sin(step)),
  };
}

function distance2(p, item) {
  return (item.x - p.x) ** 2 + (item.y - p.y) ** 2;
}

export function nearestBell(posts, s, leadSeconds = 5) {
  let post = null;
  for (let i = 0; i < posts.length; i++) {
    if (s.postUsed[i] || s.tick < (posts[i].at - leadSeconds) * 60) continue;
    if (!post || distance2(s.p, posts[i]) < distance2(s.p, post)) post = posts[i];
  }
  return post;
}

function glassTarget(s, view) {
  let best = null, cost = Infinity, visible = 0;
  const top = (view.top ?? 16) + 4, bottom = view.h - (view.bottom ?? 14) - 4;
  for (const gem of s.gems) {
    // A magnetized shard is already on its way. Don't send the keeper elsewhere.
    if (gem.magnet) return null;
    const d = distance2(s.p, gem);
    const x = gem.x - view.x, y = gem.y - view.y;
    if (x >= 4 && x < view.w - 4 && y >= top && y < bottom) {
      visible += gem.n;
      if (d < 48 ** 2 || visible >= 3) return null;
      continue;
    }
    // A cluster just beyond the edge is a better detour than one isolated shard.
    const score = d / Math.min(6, gem.n);
    if (score < cost) {
      best = gem;
      cost = score;
    }
  }
  return best && best.n > visible ? best : null;
}

export function bellBearings(posts, s, view, lastGlassTick = 0) {
  const markers = [];
  function add(kind, target) {
    if (!target) return;
    const marker = project(kind, target, s.p, view);
    if (!marker || markers.some(m => Math.abs(m.x - marker.x) < 19 && Math.abs(m.y - marker.y) < 19)) return;
    markers.push(marker);
  }
  // One pickup goal and one bell at most. If bearings coincide, show the rarer reward.
  let relic = null;
  for (const item of s.relics) {
    if (!relic || distance2(s.p, item) < distance2(s.p, relic)) relic = item;
  }
  add('relic', relic);
  add('bell', nearestBell(posts, s));
  if (!relic && s.tick - lastGlassTick >= 6 * 60) add('glass', glassTarget(s, view));
  return markers;
}

// A broad, outlined chevron stays distinct from the gold bell and sea glass.
// Diagonal tips have horizontal and vertical arms to avoid fuzzy rotations.
function chevron(g, x, y, ax, ay, accent) {
  const diagonal = ax !== 0 && ay !== 0;
  const radius = diagonal ? 7 : 8;
  const tx = x + radius * ax, ty = y + radius * ay;
  for (const outline of [true, false]) {
    const pad = outline ? 1 : 0;
    for (let i = -3; i <= 3; i++) {
      const inward = Math.abs(i);
      const dx = diagonal ? ax * Math.max(i, 0) : ax * inward + ay * i;
      const dy = diagonal ? ay * Math.max(-i, 0) : ay * inward - ax * i;
      block(g, tx - dx - pad, ty - dy - pad, 1 + 2 * pad, 1 + 2 * pad, outline ? INK : inward < 2 ? LIGHT : accent);
    }
  }
}

// Static, whole-pixel silhouettes keep direction legible even with motion reduced.
export function drawBellBearing(g, posts, s, view, lastGlassTick = 0) {
  for (const { kind, x, y, ax, ay } of bellBearings(posts, s, view, lastGlassTick)) {
    const accent = kind === 'glass' ? '#abf3d9' : kind === 'relic' ? '#f4bd74' : GOLD;
    block(g, x-5, y-6, 11, 13, INK);
    block(g, x-6, y-4, 13, 9, INK);
    if (kind === 'glass') {
      block(g, x-1, y-4, 3, 9, '#4c9895');
      block(g, x-2, y-2, 5, 5, accent);
      block(g, x, y-3, 2, 2, accent);
      block(g, x-1, y-1, 2, 2, '#e3ffec');
      block(g, x+1, y+1, 2, 2, '#4c9895');
    } else if (kind === 'relic') {
      block(g, x-1, y-5, 3, 2, LIGHT);
      block(g, x, y-3, 1, 2, accent);
      block(g, x-3, y-2, 7, 7, '#c87a4c');
      block(g, x-3, y-2, 7, 1, LIGHT);
      block(g, x-3, y+1, 7, 1, INK);
      block(g, x-1, y, 3, 3, accent);
      block(g, x, y+1, 1, 1, LIGHT);
    } else {
      block(g, x-2, y-2, 5, 4, GOLD);
      block(g, x-1, y-3, 3, 1, LIGHT);
      block(g, x-3, y+2, 7, 1, LIGHT);
      block(g, x, y+3, 1, 1, GOLD);
    }
    chevron(g, x, y, ax, ay, accent);
  }
}
