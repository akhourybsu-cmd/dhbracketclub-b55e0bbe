import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  CHAIN_PARK_COURSES, getChainParkCourse, PARK_METERS_PER_UNIT, type ChainParkHole,
} from '@/lib/arcade/chainParkCourses';
import {
  authoredChainHole, CHAIN_FAMILIES, chainMoldProfile, getChainHole, isChainShot, ORCHARD_SEED,
  simulateChainShot, surfaceAt, type ChainHole, type ChainPoint,
} from '../../supabase/functions/_shared/arcade/chainRattle';
import proofBook from './fixtures/chainParkCourseProofs.json';
import retunedBook from './fixtures/chainParkRetunedProofs.json';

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

describe('Park Issue physical-disc course proofs', () => {
  // The original book exercises legacy "standard" rounds above. This book was
  // recorded against the actual Park Issue mold used when a player starts today.
  const starter = chainMoldProfile('park-issue');
  function replay(hole: ChainHole, commands: readonly number[][]) {
    let lie = hole.tee;
    let lastLie = lie;
    for (const [index, command] of commands.entries()) {
      if (!isChainShot(command)) throw new Error('Invalid Park Issue proof command');
      const flight = simulateChainShot(hole, lie, command, false, starter);
      if (index === commands.length - 1) {
        expect(flight.outcome).toBe('basket');
        expect(flight.landing).toEqual(hole.basket);
        expect(flight.events.filter((event) => event.kind === 'basket')).toHaveLength(1);
      } else {
        expect(['grass', 'hard', 'rough']).toContain(flight.outcome);
        expect(flight.events.some((event) => event.kind === 'tree' || event.kind === 'metal')).toBe(false);
        expect(flight.landing).not.toEqual(lie);
      }
      lastLie = lie;
      lie = flight.landing;
    }
    return lastLie;
  }

  function catchWindow(hole: ChainHole, lie: ChainPoint, center: readonly number[]) {
    let catches = 0;
    for (const angleDelta of [-1, 0, 1]) {
      for (const powerDelta of [-1, 0, 1]) {
        const neighbor = [(center[0] + angleDelta + 360) % 360, center[1] + powerDelta, center[2]];
        if (isChainShot(neighbor) && simulateChainShot(hole, lie, neighbor, false, starter).outcome === 'basket') {
          catches++;
        }
      }
    }
    return catches;
  }

  it('records the actual starter mold and both catalog revisions', () => {
    expect(retunedBook.profile).toBe(starter);
    for (const course of CHAIN_PARK_COURSES) {
      expect(retunedBook.versions[course.id]).toBe(course.version);
      expect(retunedBook[course.id]).toHaveLength(course.holes.length);
    }
  });

  for (const course of CHAIN_PARK_COURSES) {
    for (const hole of course.holes) {
      it(`${course.name} · ${hole.index + 1} ${hole.name} clears at par or better with the starter mold`, () => {
        const commands = retunedBook[course.id][hole.index];
        expect(commands.length).toBeGreaterThan(1);
        expect(commands.length).toBeLessThanOrEqual(hole.par);
        const approach = replay(hole, commands);
        expect(catchWindow(hole, approach, commands[commands.length - 1])).toBeGreaterThanOrEqual(3);
      });
    }
  }

  for (const family of CHAIN_FAMILIES) {
    it(`clears both ${family} Practice layouts in every authored wind with a fresh reserve`, () => {
      for (const variant of [0, 1] as const) {
        const winds = retunedBook.practice[family][variant];
        expect(winds).toHaveLength(3);
        for (const [index, commands] of winds.entries()) {
          expect(commands.length).toBeGreaterThan(0);
          expect(commands.length).toBeLessThanOrEqual(5);
          replay(authoredChainHole(family, variant, index), commands);
        }
      }
    });
  }

  it('gives the opening Orchard gap a repeatable Park Issue ace', () => {
    const opening = getChainHole(ORCHARD_SEED, 0);
    const route = retunedBook.practice.orchard[0][0];
    expect(route).toHaveLength(1);
    replay(opening, route);
    expect(catchWindow(opening, opening.tee, route[0])).toBeGreaterThanOrEqual(3);
  });
  it('offers a forgiving wide route and a playable recovery from a real Orchard tree hit', () => {
    const hole = getChainHole(ORCHARD_SEED, 0);
    const wide = retunedBook.orchardLines.wide;
    const approach = replay(hole, wide);
    expect(approach.y).toBeLessThan(50);
    const [hit, recovery] = retunedBook.orchardLines.treeRecovery;
    if (!isChainShot(hit) || !isChainShot(recovery)) throw new Error('Invalid Orchard recovery');
    const flight = simulateChainShot(hole, hole.tee, hit, true, starter);
    expect(flight.outcome).toBe('tree');
    expect(flight.events.some((event) => event.kind === 'tree')).toBe(true);
    expect(flight.landing).not.toEqual(hole.tee);
    expect(simulateChainShot(hole, flight.landing, recovery, false, starter).outcome).toBe('basket');
    expect(catchWindow(hole, flight.landing, recovery)).toBeGreaterThanOrEqual(5);
  });
});
