import type { DeepClaimBuildingId, DeepClaimTile } from '@/lib/deepClaim/types';
import { BUILDING_ART, RESOURCE_ART } from './artManifest';
import { cosmeticGrain, paintFog } from './pixelArt';
import type { BuildingActivity } from './productionVisuals';

type Canvas = CanvasRenderingContext2D;
const pixel = (c: Canvas, color: string, x: number, y: number, w: number, h: number) => {
  c.fillStyle = color; c.fillRect(Math.round(x), Math.round(y), w, h);
};

/** Stepped pools of light. Color is the player's six-digit assay lamp finish. */
export function paintLamp(c: Canvas, x: number, y: number, color: string, radius: number) {
  const half = Math.floor(radius / 2);
  pixel(c, color + '12', x - radius, y - half, radius * 2, half * 2);
  pixel(c, color + '12', x - half, y - radius, half * 2, radius * 2);
  pixel(c, color + '35', x - half, y - half, half * 2, half * 2);
  pixel(c, color, x - 2, y - 3, 4, 6);
  pixel(c, '#fffde4', x - 1, y - 2, 1, 3);
}

/** A surface cutaway only where the disclosed first cell connects to the shaft. */
export function paintEntrance(c: Canvas, lamp: string) {
  const x = 48 * 16;
  pixel(c, '#14191a', x, 0, 16, 16);
  pixel(c, '#8a673e', x, 0, 2, 16);
  pixel(c, '#8a673e', x + 14, 0, 2, 16);
  for (let y = 1; y < 16; y += 5) pixel(c, '#57462f', x + 2, y, 12, 1);
  paintLamp(c, x - 3, 6, lamp, 11);
}

/** No ore, structures or tunnels are inferred from a hidden neighbor. */
export function paintKnownDetails(c: Canvas, tile: DeepClaimTile, lamp: string, time: number, animated: boolean) {
  const x = tile.x * 16, y = tile.y * 16;
  if (tile.terrain === 'excavated') {
    if (tile.x === 48 && tile.y % 5 === 1) {
      pixel(c, '#40352c', x, y, 6, 9);
      paintLamp(c, x + 3, y + 5, lamp, 10);
    }
    if (animated && tile.formation === 'wet_cavern' && (tile.x + tile.y) % 3 === 0) {
      const drip = (time / 110 + tile.x * 7 + tile.y) % 23;
      if (drip < 12) pixel(c, '#9ac8c1', x + 6, y + drip, 1, 2);
      else if (drip < 15) pixel(c, '#74a8a3', x + 5 - (drip - 12), y + 12, 3 + Math.floor(drip - 12) * 2, 1);
    }
  } else if (tile.material && tile.remaining > 0 && animated) {
    const art = RESOURCE_ART[tile.material];
    if (!art || art.shape !== 'crystal' && tile.material !== 'gold_ore') return;
    const phase = (time / 125 + tile.x * 11 + tile.y * 7) % 40;
    if (phase >= 4) return;
    const size = phase < 1 || phase >= 3 ? 1 : 2;
    pixel(c, art.light, x + 10 - size, y + 5, size * 2 + 1, 1);
    pixel(c, art.light, x + 10, y + 5 - size, 1, size * 2 + 1);
  }
}

/** The pennant grows with the office. The hoist only turns during a confirmed operation. */
export function paintCampDetails(c: Canvas, id: DeepClaimBuildingId, level: number, lamp: string, activity: BuildingActivity, time: number, animate: boolean) {
  if (level < 1) return;
  const art = BUILDING_ART[id], x = art.x * 16, y = art.y * 16, w = art.width * 16;
  const beat = animate ? Math.floor(time / 250) : 0;
  if (id === 'mine_office') {
    pixel(c, '#443329', x + 13, y - 22, 3, 36);
    pixel(c, '#ffe09b', x + 13, y - 23, 3, 3);
    for (let i = 0; i < 4; i++) {
      const wave = [0, -1, 0, 1][(beat + i) % 4];
      pixel(c, '#8b3d28', x + 16 + i * 6, y - 18 + wave, 6, 12 - i);
      pixel(c, '#de7842', x + 16 + i * 6, y - 18 + wave, 6, 9 - i);
      if (i < level) pixel(c, '#ffe4a0', x + 18 + i * 6, y - 16 + wave, 3, 4);
    }
  } else if (id === 'mine_shaft') {
    // Replace the two-frame crossbar with a cable drum and rotating brass spokes.
    pixel(c, '#33332e', x + 34, y + 17, 42, 23);
    pixel(c, '#615237', x + 38, y + 19, 34, 19);
    for (let i = 0; i < 8; i++) {
      const turn = i * Math.PI / 4 + (activity.working ? beat * Math.PI / 16 : 0);
      for (let r = 4; r <= 9; r += 2) pixel(c, r === 8 ? '#f4c475' : '#cda064', x + 54 + Math.cos(turn) * r * 1.6, y + 27 + Math.sin(turn) * r, 3, 3);
    }
    pixel(c, '#f9dfa3', x + 52, y + 26, 6, 5);
    for (let i = 0; i < 6; i++) pixel(c, '#bba277', x + 54, y + 43 + i * 10 + (activity.working ? beat % 5 * 2 : 0), 2, 6);
    paintLamp(c, x + 56, -24, lamp, 16);
  }
  paintLamp(c, x + w - 10, -19, lamp, animate && beat % 3 === 1 ? 13 : 12);
  if (activity.ready || activity.working) {
    const mx = x + w - 15, my = y + 2 - (animate && activity.ready && beat % 4 === 1 ? 3 : 0);
    const bright = activity.ready ? '#c3f19b' : '#ffc675';
    pixel(c, '#18241f', mx - 10, my - 9, 20, 18);
    pixel(c, '#18241f', mx - 8, my - 11, 16, 22);
    if (activity.ready) {
      for (let i = 0; i < 6; i++) pixel(c, bright, mx - 7 + i * 2, my + 2 - Math.abs(i - 2) * 2, 4, 4);
    } else {
      for (let i = 0; i < 3; i++) pixel(c, bright, mx - 6 + 5 * i, my + 1 - 3 * ((beat + i) % 3), 3, 5 + 3 * ((beat + i) % 3));
    }
  }
}

/** Empty utility trolley. Only shuttle it when a crew is actually on duty. */
export function paintTrolley(c: Canvas, lamp: string, time: number, moving: boolean) {
  const phase = moving ? (time / 18000) % 1 : 0;
  const x = Math.round((52 + 8 * (1 - Math.cos(phase * 2 * Math.PI)) / 2) * 16);
  pixel(c, '#312f2b', x - 13, -18, 26, 12);
  pixel(c, '#7b4c35', x - 11, -16, 22, 9);
  pixel(c, '#cb8e56', x - 14, -19, 28, 3);
  for (const offset of [-9, 0, 9]) pixel(c, '#a26e48', x + offset - 1, -15, 2, 7);
  for (const offset of [-8, 8]) {
    pixel(c, '#171a1a', x + offset - 3, -9, 6, 6);
    pixel(c, '#919886', x + offset - 1, -7, 2, 2);
  }
  pixel(c, lamp, x + 10, -14, 3, 4);
}

/** One depth-neutral rock backdrop. No tile receives location, seed or resource data. */
export class RockCurtain {
  private image: HTMLCanvasElement | null = null;
  clear() { this.image = null; }

  draw(c: Canvas, bounds: { minX: number; maxX: number; minY: number; maxY: number }) {
    if (bounds.maxY < bounds.minY || bounds.maxX < bounds.minX) return;
    const span = 16;
    if (!this.image) {
      const image = document.createElement('canvas');
      image.width = image.height = span * 16;
      const layer = image.getContext('2d');
      if (!layer) return;
      for (let y = 0; y < span; y++) for (let x = 0; x < span; x++) paintFog(layer, x * 16, y * 16);
      // Broken horizontal bands give the dark field a readable grain at camp zoom.
      for (let row = 0; row < span; row++) {
        for (let col = 0; col < span; col++) {
          const d = cosmeticGrain(col + row, row * 7);
          const offset = Math.round(5 * Math.sin(col * Math.PI / 8 + row));
          pixel(layer, d > 8 ? '#24232775' : '#0b101350', col * 16, row * 16 + 6 + offset, 16, 2 + d % 3);
        }
      }
      this.image = image;
    }
    // Crop the first and last texture to the viewport and the disclosed map bounds.
    for (let y = bounds.minY; y <= bounds.maxY; y += span - y % span) {
      const h = Math.min(span - y % span, bounds.maxY + 1 - y) * 16;
      for (let x = bounds.minX; x <= bounds.maxX; x += span - x % span) {
        const w = Math.min(span - x % span, bounds.maxX + 1 - x) * 16;
        c.drawImage(this.image, x % span * 16, y % span * 16, w, h, x * 16, y * 16, w, h);
      }
    }
  }
}
