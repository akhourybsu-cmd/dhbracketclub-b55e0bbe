import { describe, expect, it } from 'vitest';
import { bellBearings, drawBellBearing } from '@/games/bellwake/bells.js';
import { BellwakeEngine as E } from '../../supabase/functions/_shared/arcade/bellwake/engine.js';

const view = { x: 296, y: 22, w: 176, h: 240 };
const watch = () => ({ ...E.newRun(17), tick: 180 * E.HZ });
const gem = (x: number, n = 1) => ({ x, y: 142, n, magnet: false, swept: false });

describe('Bellwake edge guidance', () => {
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
