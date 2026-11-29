import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  CHAIN_PARK_COURSES, getChainParkCourse, PARK_METERS_PER_UNIT, type ChainParkHole,
} from '@/lib/arcade/chainParkCourses';
import { isChainShot, simulateChainShot, surfaceAt } from '../../supabase/functions/_shared/arcade/chainRattle';
import proofBook from './fixtures/chainParkCourseProofs.json';

function play(hole: ChainParkHole, lie: ChainParkHole['tee'], raw: number[]) {
  if (!isChainShot(raw)) throw new Error('Invalid recorded shot');
  return simulateChainShot(hole, lie, raw, false, 'standard');
}

describe('published park courses', () => {
  it('offers distinct courses with a fixed playing order and three par classes', () => {
    expect(CHAIN_PARK_COURSES.map((course) => [course.id, course.name, course.holes.length])).toEqual([
      ['park-nine', 'Alderbrook Park', 9], ['ridge-eighteen', 'Kestrel Ridge', 18],
    ]);
    const allNames = CHAIN_PARK_COURSES.flatMap((course) => course.holes.map((hole) => hole.name));
    expect(new Set(allNames).size).toBe(27);
    for (const course of CHAIN_PARK_COURSES) {
      expect(getChainParkCourse(course.id)).toBe(course);
      expect(course.holes.map((hole) => hole.index)).toEqual(course.holes.map((_, index) => index));
      expect(new Set(course.holes.map((hole) => hole.par))).toEqual(new Set([3, 4, 5]));
      expect(new Set(course.holes.map((hole) => Math.sign(hole.basket.x - hole.tee.x))).size).toBe(2);
      expect(new Set(course.holes.map((hole) => Math.sign(hole.basket.y - hole.tee.y))).size).toBe(2);
      expect(course.holes.some((hole) => hole.height > hole.width)).toBe(true);
    }
  });
  for (const course of CHAIN_PARK_COURSES) {
    it(`${course.name} version ${course.version} matches the recorded geometry`, () => {
      expect(course.version).toBe(proofBook.versions[course.id]);
      const identity = course.holes.map((h) => [h.index, h.par, h.width, h.height, h.tee, h.basket, h.wind, h.obstacles, h.patches]);
      expect(createHash('sha256').update(JSON.stringify(identity)).digest('hex')).toBe(proofBook.geometry[course.id]);
      expect(proofBook[course.id]).toHaveLength(course.holes.length);
    });
    for (const hole of course.holes) {
      it(`${course.name} · ${hole.index + 1} ${hole.name} has a clean Standard route in ${hole.par} or fewer throws`, () => {
        expect(hole.flightModel).toBe('park-v2');
        const distance = Math.hypot(hole.tee.x - hole.basket.x, hole.tee.y - hole.basket.y);
        expect(distance * PARK_METERS_PER_UNIT).toBeGreaterThan(100);
        for (const spot of [hole.tee, hole.basket]) {
          expect(surfaceAt(hole, spot)).toBe('grass');
          for (const obstacle of hole.obstacles)
            expect(Math.hypot(spot.x - obstacle.x, spot.y - obstacle.y)).toBeGreaterThan(obstacle.radius + 12);
        }
        for (const patch of hole.patches) {
          expect(patch.points.length).toBeGreaterThanOrEqual(3);
          expect(patch.points.every(({ x, y }) => x >= 0 && x <= hole.width && y >= 0 && y <= hole.height)).toBe(true);
        }
        const route = proofBook[course.id][hole.index];
        expect(route.length).toBeGreaterThan(1);
        expect(route.length).toBeLessThanOrEqual(hole.par);
        let lie = hole.tee;
        for (const shot of route.slice(0, -1)) {
          const flight = play(hole, lie, shot);
          expect(['grass', 'hard', 'rough']).toContain(flight.outcome);
          expect(flight.events.every((event) => event.kind !== 'tree' && event.kind !== 'metal')).toBe(true);
          expect(Math.hypot(flight.landing.x - lie.x, flight.landing.y - lie.y)).toBeGreaterThan(15);
          lie = flight.landing;
        }
        const last = route[route.length - 1];
        expect(play(hole, lie, last)).toMatchObject({ outcome: 'basket', landing: hole.basket });
        // A real player should have a window around the published line, even on
        // the narrowest finish. Count neighboring degrees and power percentages.
        const [angle, power, bend] = last;
        let catches = 0;
        for (const da of [-1, 0, 1]) for (const dp of [-1, 0, 1])
          if (play(hole, lie, [(angle + da + 360) % 360, power + dp, bend]).outcome === 'basket') catches++;
        expect(catches).toBeGreaterThanOrEqual(3);
      });
    }
  }
  it('lets a player lay up, miss the carry, or skip off the bridge on Millrace', () => {
    const hole = getChainParkCourse('park-nine').holes[1];
    expect(play(hole, hole.tee, [339, 44, 1]).outcome).toBe('grass');
    expect(play(hole, hole.tee, [339, 91, 1]).outcome).toBe('water');
    expect(play(hole, hole.tee, [336, 97, -1]).events.some((event) => event.kind === 'skip')).toBe(true);
  });
  it('lets the bend decide between rock contact and the hard approach at Dry Stone Wall', () => {
    const hole = getChainParkCourse('park-nine').holes[2];
    expect(play(hole, hole.tee, [285, 80, 1]).outcome).toBe('metal');
    expect(play(hole, hole.tee, [285, 80, -1]).outcome).toBe('hard');
  });
});
