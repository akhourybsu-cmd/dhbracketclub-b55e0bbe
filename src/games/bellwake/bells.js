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

export function drawBellBearing(g, posts, s, view) {
  let nearest = null;
  let distance = Infinity;
  for (let i = 0; i < posts.length; i++) {
    if (s.postUsed[i] || s.tick < (posts[i].at - 5) * 60) continue;
    const d = (posts[i].x - s.p.x) ** 2 + (posts[i].y - s.p.y) ** 2;
    if (d < distance) {
      nearest = posts[i];
      distance = d;
    }
  }
  if (!nearest) return;
  const tx = nearest.x - view.x, ty = nearest.y - view.y;
  // Place the direction marker below the in-glass HUD, above captions, and inside the glass corners.
  const left = 9, right = view.w - 10, top = 24, bottom = view.h - 19;
  if (tx >= left && tx <= right && ty >= top && ty <= bottom) return;
  const ox = view.w / 2, oy = (top + bottom) / 2;
  const dx = tx - ox, dy = ty - oy;
  const scale = Math.min((right - ox) / Math.abs(dx || .01), (bottom - oy) / Math.abs(dy || .01));
  const x = Math.round(ox + dx * scale), y = Math.round(oy + dy * scale);
  block(g,x-5,y-6,11,13,INK);
  block(g,x-6,y-4,13,9,INK);
  block(g,x-4,y-5,9,1,GOLD);
  block(g,x-2,y-2,5,4,GOLD);
  block(g,x-1,y-3,3,1,LIGHT);
  block(g,x-3,y+2,7,1,LIGHT);
  block(g,x,y+3,1,1,GOLD);
  const step = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * Math.PI / 4;
  const ax = Math.round(Math.cos(step)), ay = Math.round(Math.sin(step));
  for (let i = 0; i < 3; i++) {
    const px = x + ax * (6+i), py = y + ay * (6+i);
    block(g, px, py, 1, 1, LIGHT);
    if (i < 2) {
      block(g, px-ay, py+ax, 1, 1, GOLD);
      block(g, px+ay, py-ax, 1, 1, GOLD);
    }
  }
}
