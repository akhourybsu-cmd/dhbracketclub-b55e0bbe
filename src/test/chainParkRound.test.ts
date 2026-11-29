import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  chainMoldProfile,
  isChainShot,
  simulateChainShot,
  type ChainOutcome,
  type ChainShot,
} from '../../supabase/functions/_shared/arcade/chainRattle';
import * as courses from '@/lib/arcade/chainParkCourses';
import recordedCourses from './fixtures/chainParkCourseProofs.json';
import currentCourses from './fixtures/chainParkRetunedProofs.json';
import { getChainDisc, STARTER_DISC } from '@/lib/arcade/chainDiscs';
import {
  discardParkRound,
  lastParkShot,
  pickUpParkHole,
  readParkBest,
  readParkLast,
  readParkRound,
  startParkRound,
  throwParkShot,
  type ParkRound,
} from '@/lib/arcade/chainParkRound';
import type { ChainOwner } from '@/lib/arcade/chainRattleClient';

const owner: ChainOwner = { clubId: 'park-club', userId: 'member' };
const drive: ChainShot = [338, 73, 1];
const keyForCard = () =>
  Object.keys(localStorage).find((key) => key.includes(':park-v2-stroke-1:'))!;
function readFromDisk() {
  // Alter representation only, forcing the next read to decode and replay its stored commands.
  const key = keyForCard();
  localStorage.setItem(key, JSON.stringify(JSON.parse(localStorage.getItem(key)!), null, 1));
}
function finish(round: ParkRound) {
  while (!round.terminal) round = pickUpParkHole(owner, round);
  return round;
}

function shortGreen() {
  const base = courses.getChainParkCourse('park-nine');
  const ridge = courses.getChainParkCourse('ridge-eighteen');
  const holes = base.holes.map((h, i) => ({
    ...h,
    index: i,
    tee: { x: 24, y: 64 },
    basket: { x: 45, y: 64 },
    width: 160,
    height: 128,
    par: 3,
    obstacles: [],
    wind: { x: 0, y: 0 },
    patches: [
      {
        surface: 'water' as const,
        points: [
          { x: 2, y: 82 },
          { x: 158, y: 82 },
          { x: 158, y: 125 },
          { x: 2, y: 125 },
        ],
      },
    ],
  }));
  const course = { ...base, version: 7, holes };
  vi.spyOn(courses, 'getChainParkCourse').mockImplementation((id) =>
    id === 'park-nine' ? course : ridge,
  );
  return holes[0];
}
function commandFor(
  hole: courses.ChainParkHole,
  outcome: ChainOutcome,
  headings: number[],
): ChainShot {
  for (const angle of headings) {
    for (let power = 1; power <= 100; power++) {
      const shot: ChainShot = [angle, power, 1];
      if (
        simulateChainShot(hole, hole.tee, shot, false, chainMoldProfile('park-issue')).outcome ===
        outcome
      )
        return shot;
    }
  }
  throw new Error('No recorded flight with outcome ' + outcome);
}

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe('Chain Rattle local stroke rounds', () => {
  it('commits a real throw before its visual flight, reloads the same lie and keeps the original disc', () => {
    const initial = startParkRound(owner, 'park-nine', getChainDisc('tree-swallow'));
    const { round, playback } = throwParkShot(owner, initial, drive);
    const expected = simulateChainShot(
      playback.hole,
      initial.lie,
      drive,
      true,
      chainMoldProfile('tree-swallow'),
    );
    expect(playback.flight).toEqual(expected);
    expect(playback.flight.frames.length).toBeGreaterThan(1);
    expect(initial.revision).toBe(0);
    readFromDisk();
    const restored = startParkRound(owner, 'park-nine', STARTER_DISC);
    expect(restored).toEqual(round);
    expect(restored).toMatchObject({
      id: initial.id,
      revision: 1,
      disc: { id: 'tree-swallow', profile: 'mold-v1:tree-swallow' },
    });
    expect(lastParkShot(restored)).toMatchObject({ shot: drive, flight: expected });
    expect(readParkBest(owner, 'park-nine')).toBeNull();
    expect(readParkLast(owner, 'park-nine')).toBeNull();
    expect(localStorage.length).toBe(1);
  });

  it('charges water and boundary once each plus the release and keeps the previous playable lie', () => {
    const hole = shortGreen();
    const water = commandFor(hole, 'water', [90, 85, 95]);
    const bounds = commandFor(hole, 'bounds', [180, 185, 175]);
    let round = startParkRound(owner, 'park-nine', STARTER_DISC);
    for (const shot of [water, bounds]) {
      const prior = round;
      const played = throwParkShot(owner, prior, shot);
      round = played.round;
      expect(round.lie).toEqual(prior.lie);
      expect(round.holeStrokes - prior.holeStrokes).toBe(2);
      expect(round.holeThrows - prior.holeThrows).toBe(1);
      expect(round.holePenalties - prior.holePenalties).toBe(1);
      expect(played.playback.flight.landing).not.toEqual(prior.lie);
    }
    const caught = throwParkShot(owner, round, commandFor(hole, 'basket', [0, 1, 359, 2, 358]));
    expect(caught.round.scores[0]).toMatchObject({
      strokes: 5,
      throws: 3,
      penalties: 2,
      finish: 'basket',
    });
    expect(caught.round).toMatchObject({
      baskets: 1,
      aces: 0,
      holeIndex: 1,
      totalStrokes: 5,
      toPar: 2,
      holeStrokes: 0,
    });
  });

  it('caps an unsuccessful hole at par plus four and allows a basket on the cap to count', () => {
    const hole = shortGreen();
    const hazard = commandFor(hole, 'water', [90]);
    const hoop = commandFor(hole, 'basket', [0, 1, 359, 2, 358]);
    let round = startParkRound(owner, 'park-nine', STARTER_DISC);
    for (let i = 0; i < 3; i++) round = throwParkShot(owner, round, hazard).round;
    expect(round.holeStrokes).toBe(6);
    round = throwParkShot(owner, round, hazard).round;
    expect(round.scores[0]).toMatchObject({ strokes: 7, penalties: 3, throws: 4, finish: 'cap' });
    expect(round).toMatchObject({ holeIndex: 1, baskets: 0, aces: 0, toPar: 4 });
    for (let i = 0; i < 3; i++) round = throwParkShot(owner, round, hazard).round;
    round = throwParkShot(owner, round, hoop).round;
    expect(round.scores[1]).toMatchObject({
      strokes: 7,
      penalties: 3,
      throws: 4,
      finish: 'basket',
    });
    expect(round).toMatchObject({ holeIndex: 2, baskets: 1, aces: 0 });
    round = throwParkShot(owner, round, hoop).round;
    expect(round).toMatchObject({ holeIndex: 3, baskets: 2, aces: 1 });
    expect(round.scores[2]).toMatchObject({ strokes: 1, finish: 'basket' });
  });

  it.each(['park-nine', 'ridge-eighteen'] as const)(
    'finishes the full %s, scores pickups, and keeps the previous card when a new one starts',
    (courseId) => {
      const course = courses.getChainParkCourse(courseId);
      let round = startParkRound(owner, courseId, STARTER_DISC);
      for (const hole of course.holes) {
        round = pickUpParkHole(owner, round);
        expect(round.scores[hole.index]).toEqual({
          holeIndex: hole.index,
          par: hole.par,
          strokes: hole.par + 4,
          throws: 0,
          penalties: 0,
          finish: 'pickup',
        });
        expect(round.terminal).toBe(hole.index === course.holes.length - 1);
      }
      expect(round.scores).toHaveLength(courseId === 'park-nine' ? 9 : 18);
      expect(round.toPar).toBe(4 * course.holes.length);
      expect(round.totalStrokes).toBe(course.holes.reduce((n, h) => n + h.par + 4, 0));
      expect(round).toMatchObject({ holeIndex: course.holes.length - 1, baskets: 0, aces: 0 });
      expect(() => pickUpParkHole(owner, round)).toThrow();
      expect(() => throwParkShot(owner, round, drive)).toThrow();
      readFromDisk();
      expect(readParkRound(owner, courseId)).toEqual(round);
      expect(readParkBest(owner, courseId)).toMatchObject({
        totalStrokes: round.totalStrokes,
        toPar: round.toPar,
        roundId: round.id,
      });
      const next = startParkRound(owner, courseId, STARTER_DISC);
      expect(next.id).not.toBe(round.id);
      expect(readParkLast(owner, courseId)).toEqual(round);
      expect(readParkRound(owner, courseId)).toEqual(next);
      discardParkRound(owner, next);
      expect(readParkRound(owner, courseId)).toEqual(round);
    },
  );

  it.each(['park-nine', 'ridge-eighteen'] as const)(
    'replays every released %s journal in place and preserves personal best when starting a new mold',
    (courseId) => {
      const course = courses.getChainParkCourse(courseId);
      const key = [
        'dh',
        'chain-rattle',
        'park-v2-stroke-1',
        owner.clubId,
        owner.userId,
        courseId,
        course.version,
      ].join(':');
      const active = {
        id: '00000000-0000-4000-8000-000000000001',
        disc: { id: 'tree-swallow', profile: 'hook' },
        actions: [drive],
      };
      const last = {
        id: '00000000-0000-4000-8000-000000000002',
        disc: { id: 'windfall', profile: 'touch' },
        actions: [drive, ...course.holes.map(() => 'pickup')],
      };
      const best = {
        id: '00000000-0000-4000-8000-000000000003',
        disc: { id: 'park-issue', profile: 'standard' },
        actions: recordedCourses[courseId].flat(),
      };
      const original = JSON.stringify({
        version: 1,
        ...owner,
        courseId,
        courseVersion: course.version,
        active,
        last,
        best,
      });
      localStorage.setItem(key, original);
      const resumed = startParkRound(owner, courseId, STARTER_DISC);
      expect(resumed).toMatchObject({ id: active.id, revision: 1, disc: active.disc });
      const tee = course.holes[0];
      expect(lastParkShot(resumed)?.flight).toEqual(
        simulateChainShot(tee, tee.tee, drive, true, 'hook'),
      );
      if (courseId === 'park-nine')
        expect(resumed.lie).toEqual({ x: 122.9921875, y: 96.0576171875 });
      const previous = readParkLast(owner, courseId)!;
      expect(previous).toMatchObject({
        id: last.id,
        terminal: true,
        disc: last.disc,
        toPar: course.holes.length * 4,
      });
      expect(lastParkShot(previous)?.flight).toEqual(
        simulateChainShot(tee, tee.tee, drive, true, 'touch'),
      );
      expect(readParkBest(owner, courseId)).toMatchObject({
        roundId: best.id,
        totalStrokes: best.actions.length,
      });
      expect(localStorage.getItem(key)).toBe(original);
      const continued = throwParkShot(owner, resumed, [10, 18, 1]);
      expect(continued.playback.flight).toEqual(
        simulateChainShot(tee, resumed.lie, [10, 18, 1], true, 'hook'),
      );
      discardParkRound(owner, continued.round);
      const next = startParkRound(owner, courseId, getChainDisc('tree-swallow'));
      expect(next.disc.profile).toBe('mold-v1:tree-swallow');
      readFromDisk();
      expect(readParkLast(owner, courseId)?.id).toBe(last.id);
      expect(readParkBest(owner, courseId)?.roundId).toBe(best.id);
    },
  );

  it.each(['park-nine', 'ridge-eighteen'] as const)(
    'records every real basket on %s and reconstructs its signed final card from storage',
    (courseId) => {
      const course = courses.getChainParkCourse(courseId);
      let round = startParkRound(owner, courseId, STARTER_DISC);
      let score = 0;
      for (const hole of course.holes) {
        const commands = currentCourses[courseId][hole.index];
        for (const command of commands) {
          if (!isChainShot(command)) throw new Error('Invalid authored course recording');
          round = throwParkShot(owner, round, command).round;
        }
        score += commands.length;
        expect(round.scores[hole.index]).toMatchObject({
          finish: 'basket',
          strokes: commands.length,
          penalties: 0,
        });
      }
      const par = course.holes.reduce((total, hole) => total + hole.par, 0);
      expect(round).toMatchObject({
        terminal: true,
        baskets: course.holes.length,
        totalStrokes: score,
        toPar: score - par,
      });
      readFromDisk();
      expect(readParkLast(owner, courseId)).toEqual(round);
      expect(readParkBest(owner, courseId)?.totalStrokes).toBe(score);
    },
  );

  it('retains the lowest verified-by-replay local total and preserves the previous best on ties', () => {
    const hole = shortGreen();
    const a = finish(startParkRound(owner, 'park-nine', STARTER_DISC));
    const firstTee = startParkRound(owner, 'park-nine', STARTER_DISC);
    const b = finish(throwParkShot(owner, firstTee, commandFor(hole, 'basket', [0, 1, 359])).round);
    expect(b.totalStrokes).toBeLessThan(a.totalStrokes);
    const next = startParkRound(owner, 'park-nine', STARTER_DISC);
    const c = finish(throwParkShot(owner, next, commandFor(hole, 'basket', [0, 1, 359])).round);
    expect(readParkBest(owner, 'park-nine')?.roundId).toBe(b.id);
    expect(readParkLast(owner, 'park-nine')?.id).toBe(c.id);
    const d = finish(startParkRound(owner, 'park-nine', STARTER_DISC));
    expect(readParkBest(owner, 'park-nine')?.roundId).toBe(b.id);
    expect(readParkLast(owner, 'park-nine')?.id).toBe(d.id);
  });

  it('isolates courses, versions, clubs and members, and rejects stale tabs or an invalid command', () => {
    const round = startParkRound(owner, 'park-nine', STARTER_DISC);
    expect(readParkRound({ ...owner, userId: 'other' }, 'park-nine')).toBeNull();
    expect(readParkRound({ ...owner, clubId: 'other' }, 'park-nine')).toBeNull();
    expect(readParkRound(owner, 'ridge-eighteen')).toBeNull();
    expect(() => throwParkShot(owner, round, [360, 101, 1])).toThrow(/invalid/i);
    const next = throwParkShot(owner, round, drive).round;
    expect(() => throwParkShot(owner, round, drive)).toThrow(/another window/);
    expect(() => discardParkRound(owner, round)).toThrow(/another window/);
    const course = courses.getChainParkCourse('park-nine');
    vi.spyOn(courses, 'getChainParkCourse').mockReturnValue({
      ...course,
      version: course.version + 1,
    });
    expect(readParkRound(owner, 'park-nine')).toBeNull();
    expect(() => pickUpParkHole(owner, next)).toThrow(/another window/);
  });

  it('preserves the last completed result if an active journal is corrupted or oversized', () => {
    const complete = finish(startParkRound(owner, 'park-nine', STARTER_DISC));
    const active = startParkRound(owner, 'park-nine', STARTER_DISC);
    const key = keyForCard(),
      payload = JSON.parse(localStorage.getItem(key)!);
    for (const actions of [[[0, 999, -1]], Array(240).fill([0, 1, 1])]) {
      localStorage.setItem(
        key,
        JSON.stringify({ ...payload, active: { ...payload.active, actions } }),
      );
      expect(readParkLast(owner, 'park-nine')?.id).toBe(complete.id);
      expect(readParkRound(owner, 'park-nine')?.id).toBe(complete.id);
      expect(readParkBest(owner, 'park-nine')?.roundId).toBe(complete.id);
    }
    expect(startParkRound(owner, 'park-nine', STARTER_DISC).id).not.toBe(active.id);
  });

  it('keeps the confirmed lie and revision when saving fails or another tab is writing', () => {
    const round = startParkRound(owner, 'park-nine', STARTER_DISC);
    const key = keyForCard(),
      claim = key + ':writing:competing-tab';
    localStorage.setItem(claim, String(Date.now() + 10000));
    expect(() => throwParkShot(owner, round, drive)).toThrow(/another window/);
    expect(readParkRound(owner, 'park-nine')?.revision).toBe(0);
    localStorage.setItem(claim, '1');
    const original = Storage.prototype.setItem;
    const failing = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (k, v) {
      if (k === key) throw Error('storage quota');
      original.call(this, k, v);
    });
    expect(() => throwParkShot(owner, round, drive)).toThrow(/storage/);
    expect(readParkRound(owner, 'park-nine')).toEqual(round);
    failing.mockRestore();
    expect(throwParkShot(owner, round, drive).round.revision).toBe(1);
    expect(localStorage.length).toBe(1);
  });
});
