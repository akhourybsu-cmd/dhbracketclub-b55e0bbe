import { DeepClaimAtlas } from './authoredAtlas';
import { SHIFT_ART } from './shiftArt';
import metadata from './generated/atlas-v3.json';

let sheet: DeepClaimAtlas | undefined;
const url = '/deep-claim/atlas-v3.png';

/** Lazy reuse of the existing atlas loader. A missing image never blocks paint or input. */
export async function preloadNightAtlas() {
  if (typeof window === 'undefined' || !window.CanvasRenderingContext2D) return;
  sheet ??= new DeepClaimAtlas(undefined, 10_000, { metadata, url });
  await sheet.preload();
}

export function nightSprite(c: CanvasRenderingContext2D, key: string, x: number, y: number) {
  const left = Math.round(x), top = Math.round(y);
  if (sheet?.draw(c, key, left, top)) return;
  for (const [color, dx, dy, w, h] of SHIFT_ART[key].blocks) {
    c.fillStyle = color;
    c.fillRect(left + dx, top + dy, w, h);
  }
}
