import {
  FIELD_HEIGHT,
  FIELD_WIDTH,
  surfaceAt,
  type ChainHole,
  type ChainPoint,
} from '../../../../supabase/functions/_shared/arcade/chainRattle';
import { print } from '@/lib/riftwatch/pixels';
import { clamp, fieldSize, pinReading, type GroundCache } from './courseCamera';

const W = FIELD_WIDTH,
  H = FIELD_HEIGHT;
const pine = '#243d34',
  cream = '#f7eac0',
  orange = '#ffae59',
  aqua = '#b4f0d6';
type Pen = CanvasRenderingContext2D;

export function mapProjection(hole: ChainHole) {
  const { width, height } = fieldSize(hole);
  const scale = Math.min((W - 10) / width, (H - 22) / height);
  const w = Math.max(1, Math.round(width * scale)),
    h = Math.max(1, Math.round(height * scale));
  const left = Math.floor((W - w) / 2),
    top = 3 + Math.floor((H - 22 - h) / 2);
  const project = (p: ChainPoint) => ({
    x: Math.round(left + p.x * scale),
    y: Math.round(top + p.y * scale),
  });
  return { scale, w, h, left, top, project };
}

function marker(g: Pen, x: number, y: number, kind: 'tee' | 'lie' | 'pin') {
  if (kind === 'pin') {
    g.fillStyle = pine;
    g.fillRect(x - 1, y - 7, 3, 8);
    g.fillRect(x, y - 7, 7, 5);
    g.fillStyle = orange;
    g.fillRect(x, y - 7, 6, 2);
    g.fillRect(x, y - 5, 4, 1);
    g.fillStyle = cream;
    g.fillRect(x, y - 4, 1, 5);
  } else if (kind === 'tee') {
    g.fillStyle = pine;
    g.fillRect(x - 3, y - 3, 7, 6);
    g.fillStyle = cream;
    g.fillRect(x - 2, y - 2, 5, 2);
    g.fillRect(x, y, 1, 2);
  } else {
    g.fillStyle = pine;
    g.fillRect(x - 4, y - 1, 9, 3);
    g.fillRect(x - 2, y - 3, 5, 7);
    g.fillStyle = aqua;
    g.fillRect(x - 3, y, 7, 1);
    g.fillRect(x, y - 2, 1, 5);
    g.fillStyle = cream;
    g.fillRect(x - 1, y - 1, 3, 3);
  }
}

function mapBase(hole: ChainHole) {
  const { left, top, w, h, scale, project } = mapProjection(hole);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d', { alpha: false });
  if (!g) return null;
  g.fillStyle = '#293e35';
  g.fillRect(0, 0, W, H);
  // Subdued survey grid sits outside the land boundary. The map samples the
  // same polygon order as contact physics, including thin routes through water.
  g.fillStyle = '#425749';
  for (let y = 6; y < H - 10; y += 8) for (let x = 5; x < W - 3; x += 8) g.fillRect(x, y, 1, 1);
  g.fillStyle = '#b9af85';
  g.fillRect(left - 1, top - 1, w + 2, h + 2);
  const img = g.createImageData(w, h);
  for (let my = 0; my < h; my++)
    for (let mx = 0; mx < w; mx++) {
      const wx = (mx + 0.5) / scale,
        wy = (my + 0.5) / scale;
      const s = surfaceAt(hole, { x: wx, y: wy });
      const pattern = (mx + 2 * my) % 9;
      let color: number;
      if (s === 'water') color = my % 5 === 0 && mx % 9 < 4 ? 0x84b8b3 : 0x4b8289;
      else if (s === 'hard') color = pattern < 2 ? 0xdbccb0 : 0xa39c88;
      else if (s === 'rough') color = (mx + my) % 6 < 2 && my % 5 < 3 ? 0x7a8956 : 0x607649;
      else if (s === 'bounds') color = 0x465f46;
      else color = Math.floor((wx + wy * 0.6) / 16) % 2 ? 0x93a16a : 0x98a86e;
      const offset = 4 * (my * w + mx);
      img.data[offset] = color >>> 16;
      img.data[offset + 1] = (color >>> 8) & 255;
      img.data[offset + 2] = color & 255;
      img.data[offset + 3] = 255;
    }
  g.putImageData(img, left, top);
  for (const o of hole.obstacles) {
    const p = project(o);
    if (o.kind === 'apple' || o.kind === 'pine') {
      g.fillStyle = pine;
      g.fillRect(p.x, p.y - 3, 1, 4);
      g.fillRect(p.x - 1, p.y - 2, 3, 2);
      if (o.kind === 'apple') {
        g.fillStyle = '#dc9e67';
        g.fillRect(p.x - 1, p.y - 2, 1, 1);
      }
    } else {
      g.fillStyle = pine;
      g.fillRect(p.x - 1, p.y - 2, 3, 3);
      g.fillStyle = o.kind === 'tower' ? '#e2ab73' : '#c8c1ac';
      g.fillRect(p.x - 1, p.y - 2, 2, 2);
    }
  }
  const tee = project(hole.tee),
    pin = project(hole.basket);
  marker(g, tee.x, tee.y, 'tee');
  marker(g, pin.x, pin.y, 'pin');
  g.fillStyle = '#20382f';
  g.fillRect(0, H - 12, W, 12);
  const legend = [
    [10, 'tee', 'TEE'],
    [58, 'lie', 'LIE'],
    [111, 'pin', 'PIN'],
  ] as const;
  for (const [x, kind, label] of legend) {
    marker(g, x, H - 5, kind);
    print(g, label, x + 9, H - 8, cream);
  }
  return canvas;
}

export function paintOverview(g: Pen, hole: ChainHole, lie: ChainPoint, cache: GroundCache) {
  cache.overview ??= mapBase(hole);
  if (cache.overview) g.drawImage(cache.overview, 0, 0);
  const { project } = mapProjection(hole);
  const p = project(lie);
  // Keep the exact location when the two markers coincide. An open crosshair
  // surrounds the tee (or the pin) without moving or covering either landmark.
  const crowded = [hole.tee, hole.basket].some((landmark) => {
    const at = project(landmark);
    return Math.hypot(p.x - at.x, p.y - at.y) < 5;
  });
  if (crowded) {
    for (const sign of [-1, 1]) {
      g.fillStyle = pine;
      g.fillRect(p.x + sign * 5 - 1, p.y - 1, 3, 3);
      g.fillRect(p.x - 1, p.y + sign * 4 - 1, 3, 3);
      g.fillStyle = aqua;
      g.fillRect(p.x + sign * 5 - 1, p.y, 3, 1);
      g.fillRect(p.x, p.y + sign * 4 - 1, 1, 3);
    }
  } else marker(g, p.x, p.y, 'lie');
}

export function paintPinPointer(g: Pen, hole: ChainHole, from: ChainPoint, origin: ChainPoint) {
  const targetX = hole.basket.x - origin.x,
    targetY = hole.basket.y - origin.y;
  const x0 = clamp(from.x - origin.x, 20, W - 20),
    y0 = clamp(from.y - origin.y, 12, H - 12);
  const dx = targetX - x0,
    dy = targetY - y0;
  const label = pinReading(from, hole.basket).meters + 'M';
  const width = 14 + label.length * 4,
    half = width / 2 + 2;
  const reach = Math.max(
    0,
    Math.min(
      1,
      dx > 0 ? (W - half - x0) / dx : dx < 0 ? (half - x0) / dx : Infinity,
      dy > 0 ? (H - 7 - y0) / dy : dy < 0 ? (7 - y0) / dy : Infinity,
    ),
  );
  const x = Math.round(clamp(x0 + dx * reach - half + 2, 2, W - width - 2)),
    y = Math.round(clamp(y0 + dy * reach - 5, 2, H - 12));
  g.fillStyle = '#213a32';
  g.fillRect(x, y, width, 10);
  g.fillStyle = '#dfb478';
  g.fillRect(x, y, 2, 10);
  const angle = Math.atan2(hole.basket.y - from.y, hole.basket.x - from.x);
  const ux = Math.cos(angle),
    uy = Math.sin(angle),
    cx = x + 8,
    cy = y + 5;
  const tipX = cx + ux * 3,
    tipY = cy + uy * 3;
  g.fillStyle = orange;
  for (let i = -3; i <= 3; i++) g.fillRect(Math.round(cx + i * ux), Math.round(cy + i * uy), 1, 1);
  for (const side of [-1, 1])
    for (let i = 0; i < 4; i++)
      g.fillRect(
        Math.round(tipX - i * ux - i * 0.7 * uy * side),
        Math.round(tipY - i * uy + i * 0.7 * ux * side),
        1,
        1,
      );
  print(g, label, x + 13, y + 3, cream);
}
