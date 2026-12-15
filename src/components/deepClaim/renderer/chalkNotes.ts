import type { DeepClaimPoint, DeepClaimTile } from '@/lib/deepClaim/types';
import { mineToScreen, screenToMine, type DeepClaimCamera, type ViewportSize } from './camera';
import type { CrewMarkerReservedRect as Rect } from './crewTracking';
import type { NightLandmarks } from './nightScene';

export interface ChalkLabel extends Rect {
  note: DeepClaimPoint & { name: string };
  x: number;
  y: number;
  branch: boolean;
}

function obscuresGround(box: Rect, camera: DeepClaimCamera, size: ViewportSize, visible: ReadonlyMap<number, DeepClaimTile>) {
  const start = screenToMine({ x: box.left, y: box.top }, camera, size);
  const end = screenToMine({ x: box.right, y: box.bottom }, camera, size);
  // Keep chalk on the rock around the passage. A note must never mask a worksite.
  if (start.y < 1) return true;
  for (let y = Math.floor(start.y); y <= end.y; y++) {
    for (let x = Math.max(0, Math.floor(start.x)); x <= Math.min(95, end.x); x++) {
      if (visible.has(y * 96 + x)) return true;
    }
  }
  return false;
}

const overlaps = (a: Rect, b: Rect) => a.left <= b.right && a.right >= b.left && a.top <= b.bottom && a.bottom >= b.top;

/** At most nine anchors. Busy scenes fall back to chalk corners and the list.
 * The whole 44px tap box sits over fog, away from crew, controls and other labels. */
export function chalkLayout(notes: NightLandmarks, camera: DeepClaimCamera, size: ViewportSize,
  visible: ReadonlyMap<number, DeepClaimTile>, reserved: readonly Rect[]) {
  const labels: ChalkLabel[] = [];
  if (camera.scale < 12) return labels;
  const candidates = [...(notes.prospectPins ?? []).slice(0, 8), notes.namedBranch];
  for (const note of candidates) {
    if (!note || !note.name || note.y < 1 || note.x < 0 || note.x >= 96 || !visible.has(note.y * 96 + note.x)) continue;
    const anchor = mineToScreen({ x: note.x + .15, y: note.y + .15 }, camera, size);
    const x = Math.round(anchor.x), y = Math.round(anchor.y);
    if (x < 0 || y < 0 || x > size.width || y > size.height) continue;
    const w = Math.min(136, Math.max(64, 16 + note.name.length * 7));
    const gap = Math.ceil(camera.scale);
    const sides = x < size.width / 2 ? [1, -1] : [-1, 1];
    const options = [0, 1, -1].flatMap(row => sides.map(side => ({
      left: side > 0 ? x + gap + 9 : x - gap - 9 - w,
      top: y - 22 + row * (gap + 26),
    })));
    for (const { left, top } of options) {
      const box = { left, top, right: left + w, bottom: top + 44 };
      if (left < 40 || top < 38 || box.right > size.width - 6 || box.bottom > size.height - 4) continue;
      if (reserved.some(rect => overlaps(box, rect)) || labels.some(rect => overlaps(box, rect))) continue;
      if (obscuresGround(box, camera, size, visible)) continue;
      labels.push({ ...box, note, x, y, branch: note === notes.namedBranch });
      break;
    }
  }
  return labels;
}

export function paintChalk(c: CanvasRenderingContext2D, labels: readonly ChalkLabel[]) {
  if (!labels.length) return;
  c.save();
  c.setLineDash?.([3, 4]);
  c.font = 'bold 11px monospace'; c.textBaseline = 'middle'; c.textAlign = 'center';
  for (const { left, top, right, x, y, branch, note } of labels) {
    const width = right - left, cy = top + 22;
    c.strokeStyle = branch ? '#e6b775' : '#e7e6c4'; c.lineWidth = 1.5;
    c.beginPath(); c.moveTo(x, y); c.lineTo(x > right ? right : left, cy); c.stroke();
    c.fillStyle = '#171e1f'; c.fillRect(left, cy - 12, width, 24);
    c.fillStyle = branch ? '#e6b775' : '#b7c9b2'; c.fillRect(left + 2, cy + 9, width - 4, 1);
    c.fillStyle = '#fff2d5'; c.fillText(note.name, left + width / 2, cy, width - 10);
  }
  c.restore();
}
