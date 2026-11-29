import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  aimAtBasket, authoredChainHole, CHAIN_FAMILIES, chainMoldNumbers, chainMoldProfile,
  getChainHole, initialChainRun, isChainFlightProfile, isChainMoldProfile, isChainShot,
  playChainShot, replayChainShots, simulateChainShot,
  type ChainHole, type ChainMoldId, type ChainPoint,
} from '../../supabase/functions/_shared/arcade/chainRattle';
import { CHAIN_PARK_COURSES } from '@/lib/arcade/chainParkCourses';

const ids: readonly ChainMoldId[] = ['park-issue', 'windfall', 'tree-swallow', 'lamplighter', 'quarry-line', 'daybreak'];
const field: ChainHole = {
  ...getChainHole('orchard-practice', 0),
  width: 1024, height: 1024, tee: { x: 512, y: 512 }, basket: { x: 900, y: 900 },
  wind: { x: 0, y: 0 }, obstacles: [], patches: [],
};

function recordedDigest(holes: readonly ChainHole[]) {
  const hash = createHash('sha256');
  for (const hole of holes) {
    const aim = aimAtBasket(hole.tee, hole.basket);
    for (const profile of ['standard', 'touch', 'hook'] as const) {
      for (const power of [8, 42, 73, 96]) for (const bend of [-1, 1] as const) {
        hash.update(JSON.stringify(simulateChainShot(hole, hole.tee, [aim, power, bend], true, profile)));
      }
    }
  }
  return hash.digest('hex');
}

describe('six mold-v1 discs', () => {
  it('recognizes only published mold names and keeps ranked commands limited to aim, power and bend', () => {
    for (const id of ids) {
      const profile = chainMoldProfile(id);
      expect(isChainFlightProfile(profile)).toBe(true);
      expect(isChainMoldProfile(profile)).toBe(true);
      expect(isChainShot([325, 79, 1, profile])).toBe(false);
    }
    expect(isChainMoldProfile('standard')).toBe(false);
    expect(isChainFlightProfile('hook')).toBe(true);
    for (const invalid of ['mold-v1:constructor', 'mold-v1:__proto__', 'mold-v2:daybreak', 'park-issue', null]) {
      expect(isChainFlightProfile(invalid)).toBe(false);
    }
    expect(chainMoldNumbers(chainMoldProfile('daybreak'))).toEqual({ speed: 11, glide: 5, turn: -2, fade: 2 });
  });

  it('reproduces 1,800 historical complete flights sampled from the released engine at a77fc0df', () => {
    const arcadeHoles = CHAIN_FAMILIES.flatMap(family => ([0, 1] as const).flatMap(variant =>
      [0, 1, 2].map(wind => authoredChainHole(family, variant, wind)),
    ));
    expect(recordedDigest(arcadeHoles)).toBe('440b8db14f190e4505000f62d6ec07968f16335b9a1d769030c0ebff6b51860d');
    expect(recordedDigest(CHAIN_PARK_COURSES.flatMap(course => course.holes))).toBe('7e391e5ee9b851db23c2bc81833f184cca9136bbbf14be94c5dd4e2596fe0aa9');
  });

  it('gives every mold a mirrored ground trace in all 360 aim directions', () => {
    for (const id of ids) {
      const profile = chainMoldProfile(id);
      let largestMirrorError = 0;
      let largestRotationError = 0;
      const east = simulateChainShot(field, field.tee, [0, 85, 1], true, profile);
      for (let aim = 0; aim < 360; aim++) {
        const heading = aim * Math.PI / 180, dx = Math.cos(heading), dy = Math.sin(heading);
        const lateral = (pt: ChainPoint) => (pt.y - field.tee.y) * dx - (pt.x - field.tee.x) * dy;
        const forward = (pt: ChainPoint) => (pt.x - field.tee.x) * dx + (pt.y - field.tee.y) * dy;
        const left = simulateChainShot(field, field.tee, [aim, 85, -1], true, profile);
        const right = simulateChainShot(field, field.tee, [aim, 85, 1], true, profile);
        // At rest, velocity quantization may add one extra final ground-roll frame.
        for (let i = 0; i < Math.min(left.frames.length, right.frames.length); i++) {
          largestMirrorError = Math.max(largestMirrorError,
            Math.abs(lateral(left.frames[i]) + lateral(right.frames[i])),
            Math.abs(forward(left.frames[i]) - forward(right.frames[i])),
          );
        }
        largestRotationError = Math.max(largestRotationError, Math.abs(lateral(right.landing) - (east.landing.y - field.tee.y)));
      }
      expect(largestMirrorError, id).toBeLessThan(0.1);
      expect(largestRotationError, id).toBeLessThan(0.1);
    }
  });

  it('exposes different fairway choices at the same power, including genuine S-shaped drives', () => {
    const curves = ids.map(id => {
      const flight = simulateChainShot(field, field.tee, [0, 85, 1], true, chainMoldProfile(id));
      const cross = flight.frames.map(frame => frame.y - field.tee.y);
      return { deepestTurn: Math.min(...cross), finish: flight.landing.y - field.tee.y, forward: flight.landing.x - field.tee.x };
    });
    const [midrange, putter, understable, fairway, overstable, distance] = curves;
    expect(midrange.deepestTurn).toBeLessThan(-5);
    expect(midrange.finish).toBeGreaterThan(9);
    expect(understable.deepestTurn).toBeLessThan(-28);
    expect(understable.finish).toBeGreaterThan(understable.deepestTurn + 1);
    expect(understable.finish).toBeLessThan(0);
    expect(fairway.deepestTurn).toBe(0);
    expect(fairway.finish).toBeGreaterThan(24);
    expect(overstable.finish).toBeGreaterThan(fairway.finish + 10);
    expect(putter.forward).toBeLessThan(midrange.forward - 12);
    expect(distance.deepestTurn).toBeLessThan(-10);
    expect(distance.finish).toBeGreaterThan(0);
    expect(distance.forward).toBeGreaterThan(midrange.forward + 9);
  });

  it('holds a straight soft putt and unlocks high-speed turn only when the throw is strong enough', () => {
    const target = { ...field, basket: { x: 528, y: 512 } };
    for (const id of ids) {
      const profile = chainMoldProfile(id);
      for (const bend of [-1, 1] as const) {
        const soft = simulateChainShot(field, field.tee, [0, 20, bend], true, profile);
        expect(soft.frames.every(frame => frame.y === field.tee.y)).toBe(true);
        expect(soft.landing.x - field.tee.x).toBeGreaterThan(15);
        expect(soft.landing.x - field.tee.x).toBeLessThan(18);
        expect(simulateChainShot(target, target.tee, [0, 21, bend], false, profile).outcome).toBe('basket');
      }
    }
    const profile = chainMoldProfile('daybreak');
    const relativeTurn = (power: number) => Math.min(...simulateChainShot(field, field.tee, [0, power, 1], true, profile)
      .frames.map(frame => frame.y - field.tee.y));
    expect(relativeTurn(65)).toBeGreaterThan(-1);
    expect(relativeTurn(100)).toBeLessThan(-24);
  });

  it('plays the same selected mold in Casual and Park, including muted/headless replays and wind', () => {
    const seed = 'orchard-practice';
    for (const id of ids) {
      const profile = chainMoldProfile(id);
      const shot = [312, 76, 1] as const;
      const breezy = { ...field, wind: { x: 0.12, y: -0.09 } };
      const sampled = simulateChainShot(breezy, field.tee, shot, true, profile);
      expect(simulateChainShot({ ...breezy, flightModel: 'park-v2' }, field.tee, shot, true, profile)).toEqual(sampled);
      expect(simulateChainShot(breezy, field.tee, shot, false, profile)).toEqual({ ...sampled, frames: [] });
      expect(sampled.landing).not.toEqual(simulateChainShot(field, field.tee, shot, false, profile).landing);
      const start = initialChainRun(seed);
      expect(replayChainShots(seed, [shot], 0, profile)).toEqual(playChainShot(start, shot, false, profile).state);
    }
  });
});
