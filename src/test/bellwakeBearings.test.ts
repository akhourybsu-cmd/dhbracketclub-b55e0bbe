import { describe, expect, it } from 'vitest';
import { bellwakeView } from '@/games/bellwake/art.js';
import { bellBearings, drawBellBearing, nearestBell } from '@/games/bellwake/bells.js';
import { BellwakeEngine as E } from '../../supabase/functions/_shared/arcade/bellwake/engine.js';

const view = { x: 296, y: 22, w: 176, h: 240 };
const watch = () => ({ ...E.newRun(17), tick: 180 * E.HZ });
const gem = (x: number, n = 1) => ({ x, y: 142, n, magnet: false, swept: false });

describe('Bellwake edge guidance', () => {
  it('uses the same nearest eligible bell for the compass and the field directions', () => {
    const s = watch();
    s.p.x = E.POSTS[2].x;
    s.p.y = E.POSTS[2].y + 8;
    s.tick = (E.POSTS[2].at - 5) * E.HZ;
    expect(nearestBell(E.POSTS, s)).toBe(E.POSTS[2]);
    expect(nearestBell(E.POSTS, s, 0)).toBe(E.POSTS[0]);
    s.postUsed[2] = true;
    expect(nearestBell(E.POSTS, s)).toBe(E.POSTS[0]);
    s.postUsed[0] = true;
    expect(nearestBell(E.POSTS, s)).toBe(E.POSTS[1]);
    s.postUsed[1] = true;
    expect(nearestBell(E.POSTS, s)).toBeNull();
  });

  it('keeps the keeper inside the playable aperture even against the seawalls', () => {
    for (const y of [16, E.H / 2, E.H - 16]) {
      const keeper = { x: E.W / 2, y };
      for (const [w, h] of [[128, 280], [320, 112]]) {
        const camera = bellwakeView(keeper, w, h, { top: 33.3, bottom: 17.6 });
        expect(camera.top).toBe(34);
        expect(camera.bottom).toBe(18);
        expect(y - camera.y - 14).toBeGreaterThanOrEqual(camera.top);
        expect(y - camera.y + 6).toBeLessThan(h - camera.bottom);
        if (y === E.H / 2) expect(y - camera.y).toBe((camera.top + h - camera.bottom) / 2);
      }
    }
  });

  it('intersects diagonal rays with the inset frame and keeps the entire arrow visible', () => {
    const s = watch();
    const camera = bellwakeView(s.p, 320, 112, { top: 31, bottom: 17 });
    const pixels: number[][] = [];
    const pen = { fillStyle: '', fillRect: (...args: number[]) => pixels.push(args) };
    for (const ax of [-1, 0, 1]) for (const ay of [-1, 0, 1]) {
      if (!ax && !ay) continue;
      s.relics = [{ x: s.p.x + ax * 180, y: s.p.y + ay * 180 }];
      const [marker] = bellBearings([], s, camera);
      expect(marker).toMatchObject({ ax, ay, kind: 'relic' });
      if (ax && ay) expect(Math.abs(marker.x - 160)).toBe(Math.abs(marker.y - 63));
      pixels.length = 0;
      drawBellBearing(pen, [], s, camera);
      const radius = ax && ay ? 7 : 8;
      expect(pixels).toContainEqual([marker.x + ax * radius, marker.y + ay * radius, 1, 1]);
      for (const [x, y, w, h] of pixels) {
        expect(x >= 0 && x + w <= camera.w && y >= camera.top && y + h <= camera.h - camera.bottom).toBe(true);
      }
    }
    s.relics = [];
    s.gems = [{ ...gem(s.p.x, 4), y: camera.y + camera.top - 1 }];
    expect(bellBearings([], s, camera)).toMatchObject([{ kind: 'glass', ax: 0, ay: -1 }]);
  });

  it('shows one missed cluster after six quiet seconds and stops on pickup or visible glass', () => {
    const s = watch();
    s.gems = [gem(282), gem(506, 6)];
    const last = s.tick - 6 * E.HZ;
    const markers = () => bellBearings([], s, view, last);
    expect(bellBearings([], s, view, last + 1)).toEqual([]);
    expect(markers()).toMatchObject([{ kind: 'glass', ax: 1, ay: 0 }]);
    s.gems.push(gem(420));
    expect(markers()).toEqual([]);
    s.gems = [{ ...gem(510), magnet: true }, gem(282)];
    expect(markers()).toEqual([]);
    s.gems = [gem(310), gem(320), gem(330), gem(506, 6)];
    expect(markers()).toEqual([]);
  });

  it('keeps the bell warning window and gives an overlapping reliquary priority', () => {
    const s = watch();
    s.tick = (E.POSTS[0].at - 5) * E.HZ - 1;
    const markers = () => bellBearings(E.POSTS, s, view);
    expect(markers()).toEqual([]);
    s.tick++;
    expect(markers()).toMatchObject([{ kind: 'bell' }]);
    s.gems = [gem(265, 6)];
    expect(markers()).toMatchObject([{ kind: 'bell' }, { kind: 'glass' }]);
    s.relics = [{ x: E.POSTS[0].x, y: E.POSTS[0].y }];
    expect(markers()).toMatchObject([{ kind: 'relic' }]);
    s.relics = [{ x: 258, y: 142 }];
    expect(markers()).toMatchObject([{ kind: 'relic' }, { kind: 'bell' }]);
    s.postUsed[0] = true;
    s.relics[0].x = 320;
    expect(markers()).toEqual([]);
  });

  it('points from the keeper at a clamped map edge and paints only whole, in-bounds pixels', () => {
    const s = watch();
    s.p.x = 25;
    const camera = { x: 0, y: 0, w: 320, h: 112 };
    s.p.y = 16;
    s.relics = [{ x: 421, y: 16 }];
    expect(bellBearings([], s, camera)).toMatchObject([{ x: 309, y: 25, ax: 1, ay: 0 }]);
    s.p.y = 55;
    s.relics = [{ x: 25, y: 142 }];
    expect(bellBearings([], s, camera)).toMatchObject([{ x: 25, ax: 0, ay: 1 }]);
    const pixels: number[][] = [];
    const pen = { fillStyle: '', fillRect: (...args: number[]) => pixels.push(args) };
    const before = JSON.stringify(s);
    drawBellBearing(pen, E.POSTS, s, camera);
    const first = pixels.slice();
    expect(first.length).toBeGreaterThan(0);
    for (const [x, y, w, h] of first) {
      expect([x, y, w, h].every(Number.isInteger)).toBe(true);
      expect(x >= 0 && y >= 16 && x + w <= camera.w && y + h <= camera.h - 14).toBe(true);
    }
    pixels.length = 0;
    drawBellBearing(pen, E.POSTS, s, camera);
    expect(pixels).toEqual(first);
    expect(JSON.stringify(s)).toBe(before);
  });
});
