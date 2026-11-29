import { describe, expect, it } from 'vitest';
import {
  getChainHole, simulateChainShot, surfaceAt,
  type ChainHole, type ChainPatch, type ChainShot, type ChainSurface,
} from '../../supabase/functions/_shared/arcade/chainRattle';

const fairway: ChainHole = {
  ...getChainHole('orchard-practice', 0),
  flightModel: 'park-v2',
  width: 480,
  height: 300,
  tee: { x: 32, y: 150 },
  basket: { x: 374, y: 150 },
  wind: { x: 0, y: 0 },
  obstacles: [],
  patches: [],
};
function strip(surface: ChainSurface, from: number, to: number): ChainPatch {
  return { surface, points: [{ x: from, y: 3 }, { x: to, y: 3 }, { x: to, y: 297 }, { x: from, y: 297 }] };
}

describe('Park v2 long-course flight', () => {
  it('uses field bounds independently on each axis and preserves the legacy default', () => {
    const legacy = getChainHole('12345', 0);
    expect(surfaceAt(legacy, { x: 160, y: 64 })).toBe('bounds');
    expect(surfaceAt(fairway, { x: 478, y: 298 })).toBe('grass');
    expect(surfaceAt(fairway, { x: 479, y: 40 })).toBe('bounds');
    expect(surfaceAt(fairway, { x: 100, y: 299 })).toBe('bounds');
    expect(surfaceAt({ ...fairway, height: undefined }, { x: 200, y: 127 })).toBe('bounds');
    expect(surfaceAt({ ...fairway, width: undefined }, { x: 159, y: 190 })).toBe('bounds');
  });

  it('plays a 342-unit green in three throws from successive world-space lies', () => {
    const drive = simulateChainShot(fairway, fairway.tee, [0, 90, 1]);
    expect(drive.outcome).toBe('grass');
    expect(drive.landing.x).toBeGreaterThan(160);
    expect(drive.landing.y).toBeGreaterThan(fairway.tee.y + 10);
    const approach = simulateChainShot(fairway, drive.landing, [0, 90, -1]);
    expect(approach.landing.x).toBeGreaterThan(330);
    expect(approach.landing.y).toBeCloseTo(fairway.basket.y, 1);
    expect(approach.outcome).toBe('grass');
    for (const power of [42, 43, 44]) {
      const putt = simulateChainShot(fairway, approach.landing, [0, power, 1]);
      expect(putt.outcome).toBe('basket');
      expect(putt.landing).toEqual(fairway.basket);
      expect(putt.events.filter(event => event.kind === 'basket')).toHaveLength(1);
    }
  });

  it('keeps a soft release low and straight and turns a drive late, in either direction', () => {
    const soft = simulateChainShot(fairway, fairway.tee, [0, 20, 1]);
    expect(soft.landing.x - fairway.tee.x).toBeCloseTo(16.9, 1);
    expect(Math.max(...soft.frames.map(frame => frame.z))).toBeLessThan(4);
    expect(soft.landing.y).toBe(fairway.tee.y);
    const distances = (['touch', 'standard', 'hook'] as const).map(profile => {
      const mirrored = ([-1, 1] as const).map(bend => {
        const drive = simulateChainShot(fairway, fairway.tee, [0, 90, bend], true, profile);
        expect(drive.frames.slice(0, 21).every(frame => frame.y === fairway.tee.y)).toBe(true);
        const delta = drive.landing.y - fairway.tee.y;
        expect(Math.sign(delta)).toBe(bend);
        return Math.abs(delta);
      });
      expect(mirrored[0]).toBeCloseTo(mirrored[1], 1);
      return mirrored[1];
    });
    expect(distances[1]).toBeCloseTo(10.89, 1);
    expect(distances[0]).toBeLessThan(6);
    expect(distances[2]).toBeGreaterThan(19);
  });

  it('resolves the first trunk along the segment in either authoring order and can carry a low rock', () => {
    const first = { kind: 'pine' as const, x: 41, y: 150, radius: 1, height: 30 };
    const behind = { ...first, kind: 'boulder' as const, x: 42 };
    const shot: ChainShot = [0, 90, 1];
    const fire = (obstacles: ChainHole['obstacles']) =>
      simulateChainShot({ ...fairway, obstacles }, fairway.tee, shot);
    const hit = fire([first, behind]);
    expect(hit).toEqual(fire([behind, first]));
    expect(hit.events[0]).toMatchObject({ kind: 'tree', tick: 3 });
    expect(hit.landing.x).toBeLessThan(first.x - first.radius);
    expect(fire([{ ...behind, height: 2 }]).outcome).toBe('grass');
    const screenedBasket = {
      ...fairway, tee: { x: 80, y: 60 }, basket: { x: 86, y: 60 },
      obstacles: [{ ...first, x: 85, y: 60 }],
    };
    const screened = simulateChainShot(screenedBasket, screenedBasket.tee, [0, 45, 1]);
    expect(screened.outcome).toBe('tree');
    expect(screened.events.some(event => event.kind === 'basket')).toBe(false);
  });

  it('accounts for actual ground contact, even past the first handheld screen', () => {
    const ground = (surface: ChainSurface) => simulateChainShot(
      { ...fairway, patches: [strip(surface, 45, 470)] }, fairway.tee, [0, 70, 1],
    );
    const grass = ground('grass'), rough = ground('rough'), hard = ground('hard');
    expect(hard.events.filter(event => event.kind === 'skip')).toHaveLength(1);
    expect(hard.landing.x - grass.landing.x).toBeGreaterThan(15);
    expect(rough.landing.x).toBeLessThan(grass.landing.x - 3);
    const water = ground('water');
    expect(water.outcome).toBe('water');
    expect(water.frames.at(-1)?.z).toBe(0);
    const carry = simulateChainShot({ ...fairway, patches: [strip('water', 160, 170)] }, fairway.tee, [0, 90, 1]);
    expect(carry.outcome).toBe('grass');
    expect(carry.frames.some(frame => frame.x > 160 && frame.x < 170 && frame.z > 0)).toBe(true);
    const edge = simulateChainShot(fairway, { x: 410, y: 175 }, [0, 90, 1]);
    expect(edge.outcome).toBe('bounds');
    expect(edge.frames.at(-1)?.z).toBe(0);
  });

  it('requires a deliberate approach beside the pole and preserves identical observational replays', () => {
    const near = { ...fairway, tee: { x: 300, y: 100 }, basket: { x: 298, y: 100 } };
    expect(simulateChainShot(near, near.tee, [0, 12, 1]).outcome).toBe('grass');
    expect(simulateChainShot(near, near.tee, [180, 12, 1]).outcome).toBe('basket');
    for (const shot of [[0, 12, 1], [1, 52, -1], [5, 100, 1]] as const) {
      const animated = simulateChainShot(fairway, fairway.tee, shot);
      expect(simulateChainShot(fairway, fairway.tee, shot, false)).toEqual({ ...animated, frames: [] });
    }
  });
});
