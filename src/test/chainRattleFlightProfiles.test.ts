import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  aimAtBasket, authoredChainHole, chainFadeStrength, CHAIN_FAMILIES, getChainHole,
  initialChainRun, isChainShot, ORCHARD_SEED, playChainShot, replayChainShots, simulateChainShot,
  type ChainFlightProfile, type ChainHole, type ChainShot,
} from '../../supabase/functions/_shared/arcade/chainRattle';

const profiles: ChainFlightProfile[] = ['touch', 'standard', 'hook'];
const range: ChainHole = {
  ...getChainHole(ORCHARD_SEED, 0),
  tee: { x: 13, y: 64 },
  basket: { x: 151, y: 3 },
  obstacles: [],
  patches: [],
};

describe('Chain Rattle Practice discs', () => {
  it('preserves the released ranked flight, down to every sample and contact event', () => {
    // Captured at 423a1b2d: 48 published layout/wind combinations × five powers × two bends.
    const digest = createHash('sha256');
    for (const family of CHAIN_FAMILIES) for (const variant of [0, 1] as const) for (const wind of [0, 1, 2]) {
      const hole = authoredChainHole(family, variant, wind);
      const aim = aimAtBasket(hole.tee, hole.basket);
      for (const power of [1, 23, 53, 79, 100]) for (const bend of [-1, 1] as const) {
        const command: ChainShot = [aim, power, bend];
        const implicit = simulateChainShot(hole, hole.tee, command);
        expect(simulateChainShot(hole, hole.tee, command, true, 'standard')).toEqual(implicit);
        digest.update(JSON.stringify(implicit));
      }
    }
    expect(digest.digest('hex')).toBe('89ff878d6f56a0691708d685c2a455afe2bfab1bab2498d92fbd744b72411a4e');
    expect(isChainShot([325, 79, 1, 'hook'])).toBe(false);
  });

  it('starts every disc on the same line and differentiates the late finish of a drive', () => {
    const throws = profiles.map(profile => simulateChainShot(range, range.tee, [0, 75, 1], true, profile));
    for (const shot of throws) {
      expect(shot.frames.slice(0, 22)).toEqual(throws[1].frames.slice(0, 22));
      expect(shot.frames.slice(0, 22).every(frame => frame.y === range.tee.y)).toBe(true);
      expect(shot.ticks).toBe(65);
    }
    expect(throws.map(shot => shot.landing.y - range.tee.y)).toEqual([2.06640625, 4.6669921875, 9.7685546875]);
    for (const profile of profiles) {
      const putt = simulateChainShot(range, range.tee, [0, 8, 1], true, profile);
      expect(putt.landing).toEqual({ x: 22.2421875, y: 64 });
      expect(chainFadeStrength(20, profile)).toBeCloseTo(chainFadeStrength(100, profile) * 0.04);
    }
    expect(profiles.map(profile => chainFadeStrength(100, profile))).toEqual([0.45, 1, 2.1]);
  });

  it('bends clockwise or counterclockwise relative to every heading, including the zero-degree seam', () => {
    for (let aim = 0; aim < 360; aim++) {
      const radians = aim * Math.PI / 180;
      const dx = Math.cos(radians), dy = Math.sin(radians);
      const tee = { x: 80 - dx * 55, y: 64 - dy * 55 };
      let previousBend = 0;
      for (const profile of profiles) {
        const sides = ([-1, 1] as const).map(bend => {
          const shot = simulateChainShot(range, tee, [aim, 70, bend], false, profile);
          expect(shot.outcome).toBe('grass');
          return (shot.landing.x - tee.x) * -dy + (shot.landing.y - tee.y) * dx;
        });
        expect(sides[1]).toBeGreaterThan(previousBend + 1);
        expect(Math.abs(sides[0] + sides[1])).toBeLessThan(0.1);
        previousBend = sides[1];
      }
    }
  });

  it('keeps the same wind influence for all three discs', () => {
    const wind = { x: 0.07, y: -0.12 };
    const drift = profiles.map(profile => {
      const calm = simulateChainShot(range, range.tee, [0, 65, -1], true, profile);
      const breezy = simulateChainShot({ ...range, wind }, range.tee, [0, 65, -1], true, profile);
      const firstLanding = calm.events.find(event => event.kind === 'land')!.tick;
      const initial = calm.frames[firstLanding], shifted = breezy.frames[firstLanding];
      return { x: shifted.x - initial.x, y: shifted.y - initial.y };
    });
    for (const delta of drift) {
      expect(delta.x).toBeGreaterThan(1);
      expect(delta.y).toBeLessThan(-2);
      expect(Math.abs(delta.x - drift[1].x)).toBeLessThan(0.01);
      expect(Math.abs(delta.y - drift[1].y)).toBeLessThan(0.01);
    }
  });

  it('replays the chosen Practice disc and keeps a legacy save and leader replay on Standard', () => {
    const shot: ChainShot = [325, 79, 1];
    const start = initialChainRun(ORCHARD_SEED);
    const orchard = getChainHole(start.seed, start.holeIndex);
    const standard = playChainShot(start, shot);
    expect(standard.state).toMatchObject({ aces: 1, baskets: 1, throwsLeft: 6 });
    expect(replayChainShots(start.seed, [shot])).toEqual(standard.state);
    expect(simulateChainShot(orchard, orchard.tee, shot)).toEqual(standard.flight);
    for (const profile of profiles) {
      const result = playChainShot(start, shot, true, profile);
      expect(replayChainShots(start.seed, [shot], 0, profile)).toEqual(result.state);
      expect(playChainShot(start, shot, false, profile).state).toEqual(result.state);
    }
    expect(replayChainShots(start.seed, [shot], 0, 'hook')).not.toEqual(standard.state);
  });
});
