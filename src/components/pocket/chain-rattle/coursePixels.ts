import {
  FIELD_HEIGHT,
  FIELD_WIDTH,
  surfaceAt,
  type ChainHole,
  type ChainObstacle,
  type ChainPoint,
} from '../../../../supabase/functions/_shared/arcade/chainCourse';

import type { ChainDisc } from '@/lib/arcade/chainDiscs';
import {
  chainFadeStrength,
  type ChainFlightProfile,
} from '../../../../supabase/functions/_shared/arcade/chainRattle';

type Brush = CanvasRenderingContext2D;
type XY = [number, number];
const ink = '#233b32';
const cream = '#fff1bc';

function dot(g: Brush, color: string, x: number, y: number, w = 1, h = 1) {
  g.fillStyle = color;
  g.fillRect(Math.round(x), Math.round(y), w, h);
}
// Integer raster strokes keep even the single-pixel chains sharp at handheld resolution.
function line(g: Brush, color: string, from: XY, to: XY) {
  const steps = Math.ceil(Math.max(Math.abs(to[0] - from[0]), Math.abs(to[1] - from[1])));
  for (let i = 0; i <= steps; i++) {
    const t = steps ? i / steps : 0;
    dot(g, color, from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t);
  }
}
function block(g: Brush, color: string, x: number, y: number, rows: number[]) {
  rows.forEach((width, row) => dot(g, color, x - Math.floor(width / 2), y + row, width));
}

const greens = {
  orchard: ['#788e53', '#808f55', '#849858', '#9ea666'],
  'mill-pond': ['#6f8e59', '#74915b', '#799662', '#95a66b'],
  'granite-bend': ['#85915b', '#8a955f', '#919a62', '#a6ae78'],
  'lantern-pines': ['#638253', '#698759', '#728d5a', '#90a16a'],
  'water-tower': ['#829462', '#899964', '#909c69', '#a5b179'],
  switchback: ['#7a9152', '#809756', '#879c5b', '#a1b16a'],
  'old-quarry': ['#908b58', '#969161', '#9c9766', '#b0a571'],
  'keepers-green': ['#648d5e', '#6e9662', '#769c67', '#94af76'],
} as const;

const surfaceCodes = { grass: 0, rough: 1, hard: 2, water: 3, bounds: 4 } as const;
const rough = ['#526d44', '#567248', '#5e7749', '#73874e'];
const hard = ['#919287', '#9b9d90', '#aaa896', '#b9b6a0'];
const water = ['#346e74', '#39777a', '#448583', '#6da29a'];
const rgb = (hex: string) => Number.parseInt(hex.slice(1), 16);

export interface GroundWindow extends ChainPoint {
  width: number;
  height: number;
}
export function paintGround(
  g: Brush,
  hole: ChainHole,
  region: GroundWindow = { x: 0, y: 0, width: FIELD_WIDTH, height: FIELD_HEIGHT },
) {
  const w = region.width,
    h = region.height;
  const worldWidth = hole.width ?? FIELD_WIDTH,
    worldHeight = hole.height ?? FIELD_HEIGHT;
  const pixels = g.createImageData(w, h);
  const cells = new Uint8Array(w * h);
  const colors = [
    greens[hole.family],
    rough,
    hard,
    water,
    ['#4c6145', '#546848', '#56694b', '#68774f'],
  ].map((row) => row.map(rgb));
  const from = hole.tee,
    to = hole.basket;
  const vx = to.x - from.x,
    vy = to.y - from.y,
    length = Math.hypot(vx, vy) || 1;
  for (let row = 0; row < h; row++)
    for (let column = 0; column < w; column++) {
      const i = row * w + column;
      const x = region.x + column,
        y = region.y + row;
      const s = surfaceCodes[surfaceAt(hole, { x, y })];
      cells[i] = s;
      const stripe = Math.floor((x + y * 0.6) / 11) % 2;
      const n = Math.imul((x + 53) ^ Math.imul(y + 83, 0x2d76a9), 0x45d9f3b) >>> 0;
      const distance = Math.abs((x - from.x) * vy - (y - from.y) * vx) / length;
      let shade = 0;
      if (s === 0) {
        shade = distance < 22 + 4 * Math.sin(x / 19) ? 1 + stripe : stripe;
        // A clipped, mown apron frames the pole. It only paints playable grass,
        // including on island greens; it never paints over the actual shoreline.
        const dx = x - to.x,
          dy = y - to.y;
        if (dx * dx + 1.7 * dy * dy < 175) shade = 2 + Number((x + y) % 8 < 2);
        if (n % 147 === 0) shade = 3;
      } else if (s === 3) {
        shade = 1 + Number((y * 5 + Math.floor(x / 11)) % 13 < 2);
        const above = row > 0 ? cells[i - w] : surfaceCodes[surfaceAt(hole, { x, y: y - 1 })];
        if (above !== s) shade = 3;
      } else if (s === 2) {
        shade = 1 + Number((x + 2 * y + Math.floor(y / 9) * 7) % 23 < 2);
        if (n % 23 < 3) shade = 3;
      } else {
        shade = (n >>> 9) % 5 < 2 ? 1 : 0;
        if ((x + Math.floor(y / 5) * 3) % 7 === 0 && y % 5 < 3) shade = 3;
      }
      const col = colors[s][shade];
      const offset = i * 4;
      pixels.data[offset] = col >>> 16;
      pixels.data[offset + 1] = (col >>> 8) & 255;
      pixels.data[offset + 2] = col & 255;
      pixels.data[offset + 3] = 255;
    }
  g.putImageData(pixels, 0, 0);
  g.save();
  g.translate(-region.x, -region.y);
  // Stakes live outside the playable two-pixel inset. White and black ties
  // distinguish an OB edge from the blue ripples at an otherwise legal water carry.
  for (
    let x = Math.max(4, 4 + Math.floor((region.x - 4) / 8) * 8);
    x < Math.min(worldWidth - 2, region.x + w);
    x += 8
  ) {
    for (const y of [0, worldHeight - 2]) {
      dot(g, '#425b43', x, y, 4, 2);
      dot(g, '#d6d4a5', x, y, 2);
    }
  }
  for (
    let y = Math.max(6, 6 + Math.floor((region.y - 6) / 8) * 8);
    y < Math.min(worldHeight - 2, region.y + h);
    y += 8
  ) {
    for (const x of [0, worldWidth - 2]) {
      dot(g, '#425b43', x, y, 2, 4);
      dot(g, '#d6d4a5', x, y, 1, 2);
    }
  }
  // Tee mat is oriented down the first line, with separate striped start posts.
  const theta = Math.atan2(vy, vx);
  g.save();
  g.translate(from.x, from.y);
  g.rotate(theta);
  dot(g, '#4c6448', -9, -4, 12, 9);
  dot(g, '#a4a580', -9, -4, 11, 8);
  dot(g, '#bab994', -8, -3, 9, 6);
  dot(g, cream, 0, -3, 1, 6);
  for (const y of [-5, 4]) {
    dot(g, ink, 0, y, 2, 2);
    dot(g, '#f7b766', 0, y, 2, 1);
  }
  g.restore();
  // Static shadows stay on the ground even when a canopy fades for a passing disc.
  for (const o of hole.obstacles) {
    const sw = Math.max(4, Math.round(o.radius * 2.5));
    block(g, '#536b48', o.x + 3, o.y, [sw, sw + 3, sw + 2, sw - 1]);
  }
  block(g, '#506746', to.x + 3, to.y, [3, 5, 8, 5]);
  g.restore();
}

export function paintObstacle(g: Brush, o: ChainObstacle, disc?: ChainPoint) {
  const { x, y, radius, kind } = o;
  const r = Math.round(radius);
  const crownTop = kind === 'tower' ? 26 : kind === 'pine' ? 22 : 17;
  const fade =
    !!disc && Math.abs(disc.x - x) <= r + 6 && disc.y >= y - crownTop - 4 && disc.y <= y + 2;
  if (kind === 'boulder') {
    block(g, '#515b55', x, y - r, [4, 7, 9, 10, 10, 9, 7]);
    block(g, '#a3a596', x - 1, y - r, [3, 6, 7, 6]);
    dot(g, '#d2cdb3', x - 2, y - r, 3);
    line(g, '#747c70', [x - 1, y - 1], [x + 2, y + 2]);
    return;
  }
  if (kind === 'tower') {
    dot(g, '#586356', x - r, y - 16, 2, 16);
    dot(g, '#3e5049', x + r - 2, y - 16, 2, 16);
    line(g, '#657063', [x - r + 1, y - 14], [x + r - 1, y - 1]);
    line(g, '#657063', [x + r - 1, y - 14], [x - r + 1, y - 1]);
    dot(g, '#ae9c78', x - r - 1, y - 1, 4, 2);
    dot(g, '#a79d83', x + r - 3, y - 1, 4, 2);
    g.save();
    if (fade) g.globalAlpha = 0.34;
    block(g, '#3f5450', x, y - 25, [5, 11, 15, 17, 19, 19, 19, 19, 19, 19, 17, 13]);
    block(g, '#c68c56', x - 1, y - 25, [3, 9, 13, 15, 16, 16]);
    dot(g, '#d3c5a1', x - 7, y - 20, 14, 3);
    dot(g, '#8d9d92', x - 7, y - 17, 14, 2);
    dot(g, '#f1d8ac', x - 5, y - 19, 1, 3);
    g.restore();
    return;
  }
  // Roots and trunk base are centered exactly on the engine's collision disk.
  block(g, '#654f36', x, y - 8, [3, 3, 4, 4, 4, 5, r * 2 - 1, r * 2, r * 2 - 1]);
  dot(g, '#b18c56', x - 1, y - 7, 1, 6);
  g.save();
  if (fade) g.globalAlpha = 0.28;
  if (kind === 'pine') {
    block(g, '#305643', x, y - 22, [1, 3, 3, 5, 5, 7, 5, 7, 9, 9, 11, 7, 9, 11, 13, 15, 13]);
    block(g, '#4a7351', x - 1, y - 21, [1, 2, 3, 3, 5, 3, 4, 6, 6, 8]);
    block(g, '#557b50', x - 3, y - 12, [2, 3, 4, 6, 6]);
    dot(g, '#94a465', x - 2, y - 18, 2);
  } else {
    block(g, '#34553e', x, y - 18, [7, 11, 15, 17, 17, 19, 19, 19, 17, 17, 15, 9]);
    block(g, '#55794b', x - 1, y - 18, [5, 10, 13, 14, 15, 16, 14, 12, 8]);
    block(g, '#708b52', x - 3, y - 17, [4, 7, 9, 8, 6]);
    for (const [dx, dy] of [
      [-5, -13],
      [3, -15],
      [5, -10],
      [-2, -9],
    ]) {
      dot(g, '#934b3b', x + dx, y + dy, 2, 2);
      dot(g, '#ef9f65', x + dx, y + dy, 1);
    }
  }
  g.restore();
}

export function paintBasket(g: Brush, p: ChainPoint, shake = 0) {
  const x = Math.round(p.x),
    y = Math.round(p.y);
  dot(g, '#45624a', x - 2, y, 5, 2);
  dot(g, '#38493d', x - 1, y - 12, 3, 13);
  dot(g, '#e9dfb2', x, y - 10, 1, 10);
  const top = y - 15,
    ring = y - 6;
  dot(g, ink, x - 6, top - 1, 13, 4);
  dot(g, '#e1813b', x - 5, top, 11, 2);
  dot(g, '#ffe0a0', x - 4, top, 6);
  for (const d of [-4, -2, 0, 2, 4]) {
    const mid = x + Math.round(d * 0.7) + shake;
    line(g, '#435448', [x + d, top + 3], [mid, ring - 1]);
    line(g, '#f6e9c0', [x + d, top + 3], [mid, ring - 2]);
    dot(g, '#87978a', mid, ring - 1);
  }
  line(g, ink, [x - 5, ring], [x - 3, ring + 3]);
  line(g, ink, [x + 5, ring], [x + 3, ring + 3]);
  dot(g, ink, x - 6, ring, 13, 2);
  dot(g, '#e6d1a1', x - 5, ring, 11);
  dot(g, ink, x - 3, ring + 3, 7);
  dot(g, '#c9ba98', x - 2, ring + 2, 5);
}

/** The guide is a symbol for the throw controls, rather than a flight simulation.
 * Angles increase clockwise on this field, so positive fade turns along (-sin, cos).
 * Return the geometry in ground coordinates; the disc's rising screen projection
 * must never rotate the aiming guide or reverse what "left" means. */
export function aimGuide(
  lie: ChainPoint,
  degrees: number,
  bend: -1 | 1,
  profile: ChainFlightProfile = 'standard',
  power: number | null = null,
) {
  const radians = (degrees * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  const point = (forward: number, right = 0): XY => [
    lie.x + forward * cos - right * sin,
    lie.y + forward * sin + right * cos,
  ];
  const guidePower = power == null ? 88 : Math.max(0, Math.min(100, power));
  // Even at tap-in power the tip names the selected side. The extra curl
  // grows with release strength, as it does in the physical fade term.
  const curl = bend * (2.75 + 8 * chainFadeStrength(guidePower, profile));
  const arc: XY[] = [];
  for (let sample = 0; sample <= 8; sample++) {
    const t = sample / 8;
    arc.push(point(15 + 13 * t - 3 * t * t, curl * t * t));
  }
  const tip = arc[arc.length - 1];
  const previous = arc[arc.length - 2];
  const dx = tip[0] - previous[0],
    dy = tip[1] - previous[1];
  const length = Math.hypot(dx, dy);
  const ux = dx / length,
    uy = dy / length;
  const wings: XY[] = [-1, 1].map((side) => [
    tip[0] - 4.6 * ux - side * 2.8 * uy,
    tip[1] - 4.6 * uy + side * 2.8 * ux,
  ]);
  return {
    dashes: [
      [point(6), point(8)],
      [point(10), point(12)],
    ] as [XY, XY][],
    arc,
    tip,
    wings,
  };
}

export function paintAim(
  g: Brush,
  p: ChainPoint,
  degrees: number,
  bend: -1 | 1,
  profile: ChainFlightProfile = 'standard',
  power: number | null = null,
) {
  const { dashes, arc, tip, wings } = aimGuide(p, degrees, bend, profile, power);
  const segments = [...dashes];
  for (let i = 1; i < arc.length; i++) segments.push([arc[i - 1], arc[i]]);
  for (const wing of wings) segments.push([wing, tip]);
  // A one-pixel dark keyline keeps the arrowhead visible over turf, water
  // and pale stone. Keep daylight between the first heading and the fade.
  for (const [from, to] of segments) {
    for (const [ox, oy] of [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ]) {
      line(g, ink, [from[0] + ox, from[1] + oy], [to[0] + ox, to[1] + oy]);
    }
  }
  for (const [from, to] of dashes) line(g, cream, from, to);
  for (let i = 1; i < arc.length; i++) line(g, '#ffcd79', arc[i - 1], arc[i]);
  for (const wing of wings) line(g, '#fff0c5', wing, tip);
}

export function paintPlayer(g: Brush, lie: ChainPoint, angle: number) {
  const rad = (angle * Math.PI) / 180,
    x = Math.round(lie.x - 5 * Math.cos(rad)),
    y = Math.round(lie.y - 5 * Math.sin(rad));
  // Standing behind the disc. Raised throwing hand points along the aim.
  block(g, '#53694a', x + 1, y, [4, 7, 5]);
  dot(g, ink, x - 2, y - 3, 2, 4);
  dot(g, ink, x + 1, y - 3, 2, 4);
  dot(g, '#dab271', x + 1, y, 2);
  block(g, '#234d47', x, y - 7, [3, 5, 6, 6, 5]);
  dot(g, '#63a087', x - 2, y - 6, 2, 3);
  block(g, '#794e36', x, y - 11, [3, 4, 4, 3]);
  dot(g, '#e8b57b', x, y - 9, 2, 2);
  dot(g, '#dd864c', x - 2, y - 11, 4, 2);
  dot(g, '#f2b16b', x, y - 10, 4);
  const tx = Math.round(x + Math.cos(rad) * 3),
    ty = Math.round(y - 5 + Math.sin(rad) * 3);
  line(g, '#e6b785', [x + 1, y - 5], [tx, ty]);
}

// Perspective lifts low approaches into the illustrated net. At catch height the
// disc crosses its chains; above the window it clears the orange band. Ground
// rolls still have no elevation. Physics and its world-space z remain untouched.
export function displayAltitude(z: number) {
  return z + 10 * (1 - Math.exp(-z / 3));
}

// At handheld scale each stamp occupies just five by three pixels. Their
// silhouettes, light crown and colored rim remain readable at every zoom.
const stamps: Record<ChainDisc['stamp'], readonly [string, string, string]> = {
  chains: ['11 11', '1 1 1', '11 11'],
  apple: ['  1 1', ' 111 ', ' 11  '],
  swift: ['1   1', ' 1 1 ', '  1  '],
  lantern: [' 111 ', ' 1 1 ', ' 111 '],
  peak: ['  1  ', ' 1 1 ', '11 11'],
  sunrise: ['1 1 1', '  1  ', '11111'],
};

export function paintDiscPlate(g: Brush, x: number, y: number, disc: ChainDisc) {
  block(g, '#263e36', x, y - 3, [5, 9, 11, 11, 9, 5]);
  block(g, disc.rim, x, y - 2, [7, 9, 9, 7]);
  block(g, disc.face, x, y - 2, [5, 7, 7]);
  dot(g, '#fff1cb', x - 3, y - 2, 2);
  for (const [row, pixels] of stamps[disc.stamp].entries()) {
    for (let col = 0; col < pixels.length; col++) {
      if (pixels[col] === '1') dot(g, disc.ink, x - 2 + col, y - 2 + row);
    }
  }
  dot(g, disc.rim, x - 2, y + 2, 5);
}

export function paintDisc(
  g: Brush,
  ground: ChainPoint,
  z: number,
  marker: boolean,
  disc: ChainDisc,
) {
  const x = Math.round(ground.x),
    y = Math.round(ground.y);
  block(g, '#495f46', x + 1, y, [3, 6, 4]);
  if (marker) {
    for (const side of [-1, 1]) {
      dot(g, cream, x + side * 7, y, 1, 2);
      dot(g, cream, x + side * 6, y - 2);
    }
  }
  paintDiscPlate(g, x, Math.round(y - z), disc);
}

export function paintImpact(
  g: Brush,
  point: ChainPoint,
  age: number,
  kind: string,
  still: boolean,
) {
  if (age < 0 || age > 17) return;
  const radius = still ? 4 : 2 + Math.floor(age / 3);
  const x = Math.round(point.x),
    y = Math.round(point.y);
  if (kind === 'flyover') {
    const tip = y - 18;
    line(g, cream, [x - 3, tip + 2], [x, tip - 1]);
    line(g, cream, [x, tip - 1], [x + 3, tip + 2]);
    return;
  }
  const caught = kind === 'basket';
  const color = kind === 'water' ? '#c6efe0' : caught || kind === 'metal' ? '#ffe5a2' : '#d6ca9b';
  for (const side of [-1, 1]) {
    dot(g, color, x + side * radius, y - 2, 2);
    dot(g, color, x + side * (radius - 1), y - 4, 1, 2);
  }
  if (caught) {
    dot(g, cream, x, y - 17, 1, 3);
    dot(g, cream, x - 1, y - 16, 3);
  }
}
