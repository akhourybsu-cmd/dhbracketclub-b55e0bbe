// One logical pixel in the atlas is one parish pixel. (0, 0) is the contact
// point used by the rules; heads and taller equipment rise above the footprint.
const INK = '#10212c';
const COLORS = {
  k: INK, n: '#302c40', d: '#3d505b', e: '#63778b', c: '#8caeb4',
  s: '#b0c9bb', w: '#e1e5ca', t: '#28575a', j: '#47867e',
  a: '#88563f', b: '#c38d54', g: '#f0c87c', f: '#fff1b5',
  v: '#70566e', m: '#a77e89', h: '#dfb9a8', o: '#a05165', r: '#f48f82',
  l: '#c58165', z: '#9a5b48',
};
const CELL = 44;
const ORIGIN_X = 22;
const ORIGIN_Y = 31;
const STRIDE = [0, 1, 0, -1];

function pixels(g, x, y, rows) {
  for (let row = 0; row < rows.length; row++) {
    const line = rows[row];
    let start = 0;
    while (start < line.length) {
      const key = line[start];
      let end = start + 1;
      while (line[end] === key) end++;
      if (key !== '.') {
        g.fillStyle = COLORS[key];
        g.fillRect(x + start, y + row, end - start, 1);
      }
      start = end;
    }
  }
}

function box(g, x, y, w, h, key) {
  g.fillStyle = COLORS[key];
  g.fillRect(x, y, w, h);
}

const hat = [
  '....kkk...',
  '...ksjjk..',
  '..ksjttk..',
  '.kjjtttdk.',
  'kssjjtjjkk',
  '.kkttddk..',
];
const lantern = ['.kk.', 'k..k', 'kgbk', 'kfgk', 'kgak', '.kk.'];
const keeperFront = [
  '..kkkkk..',
  '..kbdgkk.',
  '..kdakk..',
  '...khk...',
  '..klzzkk.',
  '.ksjzlzkk',
  'kjjtzzttk',
  'kjjtjatjk',
  '.kstbttkk',
  '.kjjtttk.',
  '.ktjjdtk.',
  'kkjtdjkk.',
];
const keeperSide = [
  '..kkkkk..',
  '..kbkbwk.',
  '..kaabkk.',
  '...khk...',
  '..klzzzk.',
  '.kjjzzak.',
  '.kjszjtkk',
  'kjjttjttk',
  'kjjtbttkk',
  'ksjtdjdk.',
  'kjtdjtkk.',
  'kkttdkk..',
];
const keeperBack = [
  '..kkkkk..',
  '..kdddk..',
  '..knndk..',
  '...kkk...',
  '..kzlzzk.',
  '.kjzztjk.',
  'kjztttjkk',
  'ksjtbtttk',
  'kjjbatttk',
  'kjbattdkk',
  'kbjttdjkk',
  'kkjtdjkk.',
];
function keeper(g, frame, view) {
  const step = STRIDE[frame];
  const bob = frame === 2 ? -1 : 0;
  const lampY = -2 + (step < 0 ? -1 : 0);
  g.fillStyle = '#f2cd7921';
  g.fillRect(3, lampY + 1, 8, 4);
  g.fillRect(5, lampY, 4, 6);
  pixels(g, -4 + step, 2, ['kdkk', 'kakk', 'kkk.']);
  pixels(g, 1 - step, 2, ['kddk', 'kbbk', '.kkk']);
  pixels(g, -5, -9 + bob, view === 'back' ? keeperBack : view === 'front' ? keeperFront : keeperSide);
  // The nosed sou'wester and low swinging hurricane lamp read separately at 1×.
  pixels(g, -5, -13 + bob, hat);
  pixels(g, 3, -4 + bob, ['kkk.', 'kbhk', '.kkk']);
  pixels(g, 5, lampY, lantern);
}

const drifterHood = [
  '...kkk..',
  '..kcsdk.',
  '.kcsedk.',
  'kcedkkdk',
  'ksdkwhkk',
  '.kdkknk.',
  '..kvmk..',
];
function drifter(g, frame) {
  const sway = STRIDE[frame], bob = frame === 2 ? -1 : 0;
  pixels(g, -4, -3 + bob, ['..kkvvk.', '.kceevek', 'kcevevdk', 'kvedvend', '.kdevek.', '..kdenk.']);
  pixels(g, -3 + sway, 2 + bob, ['kd.edk', '.k.dk.', '...k..']);
  pixels(g, -3, -9 + bob, drifterHood);
}

function skimmer(g, frame, calling) {
  const bend = STRIDE[frame];
  pixels(g, -6, -2 + bend, ['kk...', '.kck.', '..kdk', '...kk']);
  if (!calling) pixels(g, -3, -6 + (frame === 2 ? 1 : 0), ['.kk.', '.kck', 'kcek', 'kddk']);
  pixels(g, -4, -3, [
    '....kkkk....',
    '..kkecskk...',
    '.kecshecdkk.',
    'kddvonrkkcsk',
    '.kkdomkkkk..',
    '...kdk......',
  ]);
  pixels(g, 0, 1, ['kek', 'dk.', 'k..']);
}

const bearingHelm = [
  '...kkkkkk..',
  '..kbghmabk.',
  '.kbbboovabk',
  'kbavkkknavk',
  'kgvkhswnvvk',
  'kbvkhvvnnvk',
  '.knvnnnavk.',
  '.kbbababkk.',
];
function bearer(g, frame) {
  const step = STRIDE[frame], bob = frame === 2 ? -1 : 0;
  pixels(g, -6 + step, 3, ['kddkk', 'kmmvk', 'kkknk']);
  pixels(g, 1 - step, 3, ['knndk', 'kmmmk', '.kkkk']);
  pixels(g, -7, -4 + bob, [
    '...kkkkkkkkk...',
    '.kkbbbaaaabbkk.',
    'kmdkbkgvkkvvmvk',
    'kvdkoovvavkvnvk',
    'kddkdvvbavkdvvk',
    '.kvkbbaavvkkvk.',
    '.kkkdnddvvk.kk.',
    '...kkkkkkkk....',
  ]);
  pixels(g, -5, -11 + bob, bearingHelm);
}

function choir(g, frame, calling) {
  const bob = frame === 2 ? -1 : 0;
  pixels(g, -6, -4 + bob, [
    '....kkkkk....',
    '...kmhvmvk...',
    '..kvmssmvdk..',
    '..kmevdvvdk..',
    '.knvvevvddvk.',
    'knvvdvddndvvk',
    '.kvk.kdk.knk.',
  ]);
  // Three joined hoods: bone masks form a chord above the robe.
  pixels(g, -6, -9 + bob, ['.kkk.....kkk.', 'kcvvk...kmvvk', 'kwwdk...kwhvk', '.knk.....knk.']);
  pixels(g, -3, -12 + bob, ['..kkk..', '.kmhmk.', 'khmmvvk', 'kmkwkmk', '.khsvk.', '..k' + (calling ? 'rk' : 'nk') + '..', '...k...']);
  if (calling) {
    pixels(g, -8, -7, ['kk.', 'krk', '.kv', '..k']);
    pixels(g, 5, -7, ['.kk', 'krk', 'vk.', 'k..']);
  }
}

function moth(g, frame) {
  const open = frame === 0 || frame === 2;
  const lift = frame === 3 ? 1 : 0;
  const wing = open
    ? ['kk...', 'ksekk', 'kcvcv', '.kvhe', '..kvm', '.kvk.', '.kk..']
    : ['..kk.', '..ksk', '..kck', '.kmhv', '.kvmv', '..kdk', '...k.'];
  pixels(g, -5, -5 + lift, wing);
  g.save();
  g.scale(-1, 1);
  pixels(g, -5, -5 + lift, wing);
  g.restore();
  pixels(g, -1, -4, ['k.k', '.k.', 'kvk', 'krk', 'kdk', '.k.']);
}

const wardenHelm = [
  '..kk...kk...',
  '..kgk..kbk..',
  'k.kbbkkbbk.k',
  'kbkgbbbaakvk',
  '.kbmnnnvvbk.',
  '..kvrhrrvk..',
  '..kmdndvvk..',
  '...kbbbvk...',
];
function elite(g, frame) {
  const step = STRIDE[frame], bob = frame === 2 ? -1 : 0;
  pixels(g, -6 + step, 3, ['kdvkk', 'kavkk', 'kkkk.']);
  pixels(g, 1 - step, 3, ['kndvk', 'kbbvk', '.kkkk']);
  pixels(g, -10, -7 + bob, [
    '.....kkkkkkkkkkk...',
    '...kkhmmbbaavvmvkk.',
    '..kmhsmmavvvvmddvvk',
    '.kmvvndbbavvddnnvvk',
    'kmvnkdvvgbswkkdnkvk',
    'kdnkdvvbbabvk.kvkk.',
    '.kk.kdvabbdvk..kk..',
    '...kdvvbamvvk......',
    '..kndvvbovdvk......',
    '..kdvvbvvvdvvk.....',
    '.knddvvdvnvdvk.....',
    '.kkdkkdvkdkkvk.....',
    '...k..kk.k..k......',
  ]);
  pixels(g, -6, -14 + bob, wardenHelm);
  // Salt-corroded shepherd's crook, forked and visibly taller than the crown.
  pixels(g, 7, -17 + bob, ['.kkk', 'kgbk', 'kb.k', 'kb..', 'kb..']);
  box(g, 7, -12 + bob, 2, 17, 'k');
  box(g, 8, -12 + bob, 1, 15, 'a');
  box(g, 7, -5 + bob, 3, 2, 'b');
}

// An upturned ship's bell. Its shoulder chains hang outside the actual contact
// disc; the clapper and broken lower lip separate when it winds up a strike.
const bellEater = [
  '.......kkkkkk.......',
  '......kbgabbak......',
  '......kbk..kvk......',
  '.....kkbakabbkk.....',
  '....kggggbbbaavk....',
  '...kgbbbbaavmvvvk...',
  '...kbbsbbavvmvnvk...',
  '..kbgsjbabvmmnvvvk..',
  '..kbsjtbavmvnnvvvk..',
  '..kbjtjjbvvnndnvvk..',
  '.kbbsjbbavmnvvdvvvk.',
  '.kbbvkkkavvkkknnvvk.',
  '.kbvkhrhkvkrrrknvvk.',
  '.kbvvkkvavvvknnnvvk.',
  'kbbsjbbabaavmvvvvmvk',
  'kbbgggghbbbbbbbaavvk',
  'kbbbaabavvvvvmvvvnvk',
  '.kkknkkkkvkkkvkkkkk.',
];
function boss(g, frame, calling) {
  const swing = STRIDE[frame], bob = frame === 2 ? -1 : 0;
  // A ragged mantle under the rim, with loose weighted chains for feet.
  pixels(g, -9, -4, [
    '.kkkkkkkkkkkkkkkk..',
    'kvvvnkvknnnknvvmvk.',
    '.kmvkkvkvnvkvmvvk..',
    '..kmk.kvkvvkkvvvk..',
    '...kk..kkvk..kmvk..',
    '........kk....kvk..',
  ]);
  pixels(g, -3 + swing, calling ? -1 : -4, ['.kvk.', '.kvk.', '.krk.', 'krrmk', 'khrvk', '.kkk.']);
  for (const side of [-1, 1]) {
    g.save();
    g.scale(side, 1);
    pixels(g, 8, -12 + bob, ['kkk..', 'kabk.', '.kkvk', '..kmk', '...kk']);
    pixels(g, 11, -8 + bob - (calling ? 3 : 0), ['.kkk.', 'kvmbk', 'kvdvk', '.kmk.', '.kvk.', '..kk.']);
    pixels(g, 11 + (swing > 0 ? 1 : 0), -4 + bob - (calling ? 5 : 0),
      ['..kk..', '.kmvk.', 'kmhmvk', 'kvmvvk', 'knvkvk', '.kk.k.']);
    g.restore();
  }
  pixels(g, -10, -21 + bob - (calling ? 1 : 0), bellEater);
  pixels(g, -8, -4 + bob + (calling ? 2 : 0), ['kkk.k.k....k.k.kk', 'kmbkkakkkkkbkkmvk', '.kbmhbbbaavvbbvk.', '..kkkkkkkkkkkkk..']);
  if (calling) {
    pixels(g, -7, -8 + bob, ['.rrk...krr.', 'khrk...krhk']);
    box(g, -3, -3, 5, 1, 'r');
  }
}

const bodies = { front: keeper, side: keeper, back: keeper, drifter, skimmer, bearer, choir, moth, elite, boss };
const kindIndex = new Map(Object.keys(bodies).map((kind, index) => [kind, index]));
// Normal, held attack and hit frames occupy separate rows. Two facings and
// four poses per body are rasterized once rather than rebuilt for a crowd.
let atlas;
function getAtlas() {
  if (atlas) return atlas;
  const sheet = document.createElement('canvas');
  sheet.width = 8 * CELL;
  sheet.height = kindIndex.size * 3 * CELL;
  const g = sheet.getContext('2d');
  for (const [kind, index] of kindIndex) {
    const baseY = index * 3 * CELL;
    const hasTell = kind === 'skimmer' || kind === 'choir' || kind === 'boss';
    for (let treatment = 0; treatment <= Number(hasTell); treatment++) {
      for (let column = 0; column < 8; column++) {
        const x = column * CELL;
        const y = baseY + treatment * CELL;
        g.save();
        g.translate(x + ORIGIN_X, y + ORIGIN_Y);
        if (column >= 4) g.scale(-1, 1);
        if (bodies[kind] === keeper) keeper(g, column % 4, kind);
        else bodies[kind](g, column % 4, treatment === 1);
        g.restore();
      }
    }
    if (bodies[kind] !== keeper) {
      // The hit pose shares the normal silhouettes. Tint a copy of the
      // complete row instead of painting all eight bodies again.
      const hitY = baseY + 2 * CELL;
      g.drawImage(sheet, 0, baseY, sheet.width, CELL, 0, hitY, sheet.width, CELL);
      g.save();
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = 'rgba(255,223,185,.68)';
      g.fillRect(0, hitY, sheet.width, CELL);
      g.restore();
    }
  }
  atlas = sheet;
  return sheet;
}

export function createBellwakeActors() {
  const sheet = getAtlas();
  function blit(g, kind, x, y, phase, flip = false, treatment = 0) {
    const row = 3 * kindIndex.get(kind) + treatment;
    g.drawImage(sheet, (phase + (flip ? 4 : 0)) * CELL, row * CELL, CELL, CELL,
      x - ORIGIN_X, y - ORIGIN_Y, CELL, CELL);
  }
  function shadow(g, x, y, r) {
    g.fillStyle = '#162c32a8';
    g.fillRect(x - r, y + 2, r * 2, 2);
    g.fillRect(x - r + 2, y + 4, Math.max(2, r * 2 - 4), 1);
  }
  function drawKeeper(g, p, tick, reduced = false, moving = false) {
    const x = Math.round(p.x), y = Math.round(p.y);
    const view = Math.abs(p.dy) > .68 ? (p.dy < 0 ? 'back' : 'front') : 'side';
    const phase = reduced ? 0 : moving ? (Math.floor(tick / 9) % 4) : 0;
    shadow(g, x, y, 5);
    if (p.guard || p.inv > tick) {
      const color = p.guard ? '#a2dfca' : '#eccb9b';
      // Glass facets stay clear of the face and the lamp even on contact.
      g.fillStyle = color;
      g.fillRect(x - 9, y - 5, 1, 6);
      g.fillRect(x + 10, y - 5, 1, 6);
      g.fillRect(x - 7, y - 9, 2, 1);
      g.fillRect(x + 7, y - 9, 2, 1);
      g.fillRect(x - 6, y + 5, 3, 1);
      g.fillRect(x + 4, y + 5, 3, 1);
    }
    blit(g, view, x, y, phase, p.dx < -.2);
  }
  function drawFoe(g, foe, tick, reduced = false, player) {
    const x = Math.round(foe.x), y = Math.round(foe.y);
    const { kind } = foe;
    const calling = foe.phase === 'tell';
    const stunned = foe.stun > tick;
    const interval = kind === 'moth' ? 7 : kind === 'bearer' || kind === 'boss' ? 15 : 10;
    const phase = reduced || stunned ? 0 : Math.floor((tick + foe.id * 11) / interval) % 4;
    const facingX = calling || foe.phase === 'dash' ? foe.ax : (player ? player.x - foe.x : foe.ax);
    const treatment = calling ? 1 : foe.flash > tick && !reduced ? 2 : 0;
    shadow(g, x, y, foe.r);
    blit(g, kind, x, y, phase, facingX < 0, treatment);
    if (kind === 'elite' || kind === 'boss') {
      const width = kind === 'boss' ? 26 : 18;
      const top = y - (kind === 'boss' ? 27 : 22);
      g.fillStyle = INK;
      g.fillRect(x - width / 2 - 1, top, width + 2, 3);
      g.fillStyle = '#c17879';
      g.fillRect(x - width / 2, top + 1, Math.max(0, Math.ceil(width * foe.hp / foe.max)), 1);
    }
  }
  return { drawKeeper, drawFoe };
}
