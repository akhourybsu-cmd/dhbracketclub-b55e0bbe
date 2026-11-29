import { describe, expect, it } from 'vitest';
import {
  aimAtBasket,
  authoredChainHole,
  CHAIN_FAMILIES,
  CHAIN_TUNING,
  getChainHole,
  initialChainRun,
  isChainLayoutPublished,
  isChainShot,
  ORCHARD_SEED,
  playChainShot,
  replayChainShots,
  simulateChainShot,
  surfaceAt,
  type ChainHole,
  type ChainPatch,
  type ChainShot,
} from '../../supabase/functions/_shared/arcade/chainRattle';
import courseProofs from './fixtures/chainRattleCourseProofs.json';

const orchard = getChainHole(ORCHARD_SEED, 0);
const ace: ChainShot = [325, 79, 1];
const wide: ChainShot = [306, 68, -1];
const putt: ChainShot = [22, 41, 1];
const trunk: ChainShot = [319, 77, 1];
const recovery: ChainShot = [321, 53, 1];
const patch = (surface: ChainPatch['surface'], x0: number, x1: number): ChainPatch => ({
  surface,
  points: [
    { x: x0, y: 2 },
    { x: x1, y: 2 },
    { x: x1, y: 126 },
    { x: x0, y: 126 },
  ],
});
const range: ChainHole = {
  ...orchard,
  tee: { x: 20, y: 64 },
  basket: { x: 36, y: 64 },
  obstacles: [],
  patches: [],
};

function proofFor(hole: ChainHole): ChainShot[] {
  const wind = [0, 1, 2].find((i) => {
    const other = authoredChainHole(hole.family, hole.variant, i).wind;
    return other.x === hole.wind.x && other.y === hole.wind.y;
  });
  if (wind === undefined) throw new Error('Unpublished wind profile');
  return courseProofs[hole.family][hole.variant][wind].map((command) => {
    if (!isChainShot(command)) throw new Error('Invalid recorded command');
    return command;
  });
}

describe('Orchard shot book', () => {
  it("has two visible trunks and a reproducible gap around the tee's natural aim", () => {
    expect(orchard.obstacles.map((obstacle) => obstacle.kind)).toEqual(['apple', 'apple']);
    expect(aimAtBasket(orchard.tee, orchard.basket)).toBe(325);
    for (const angle of [323, 324, 325])
      for (const power of [78, 79, 80]) {
        const { state, flight } = playChainShot(initialChainRun(ORCHARD_SEED), [angle, power, 1]);
        expect(flight.outcome).toBe('basket');
        expect(flight.events.filter((event) => event.kind === 'basket')).toHaveLength(1);
        expect(flight.events.some((event) => event.kind === 'tree')).toBe(false);
        expect(state).toMatchObject({
          throwsLeft: 6,
          baskets: 1,
          aces: 1,
          holeIndex: 1,
          shotsOnHole: 0,
        });
      }
  });

  it('puts the outside drive on open grass and leaves a shorter, straight approach', () => {
    const first = playChainShot(initialChainRun(ORCHARD_SEED), wide);
    expect(first.flight.outcome).toBe('grass');
    expect(first.flight.events.map((event) => event.kind)).toEqual(['land']);
    expect(first.state.lie).toEqual(first.flight.landing);
    expect(first.state.lie.x).toBeCloseTo(80.4, 1);
    const clear = playChainShot(first.state, putt);
    expect(clear.state).toMatchObject({ throwsLeft: 5, baskets: 1, aces: 0, holeIndex: 1 });
  });

  it('shows the trunk deflection before the disc settles, then plays from that lie', () => {
    const hit = playChainShot(initialChainRun(ORCHARD_SEED), trunk);
    const impact = hit.flight.events.find((e) => e.kind === 'tree')!;
    expect(hit.flight.outcome).toBe('tree');
    expect(impact.tick).toBe(25);
    expect(hit.flight.frames[impact.tick + 5].y).toBeGreaterThan(impact.y);
    expect(hit.state.lie).toEqual(hit.flight.landing);
    expect(playChainShot(hit.state, recovery).state.baskets).toBe(1);
  });
});

describe('Chain Rattle rules', () => {
  it('awards reserve before testing exhaustion, counts each released throw, and never aces a tee rethrow', () => {
    const start = initialChainRun(ORCHARD_SEED);
    const last = playChainShot({ ...start, throwsLeft: 1, shotsOnHole: 2 }, ace);
    expect(last.state).toMatchObject({ terminal: false, throwsLeft: 2, baskets: 1, aces: 0 });
    const out = playChainShot(start, [135, 90, 1]);
    expect(out.flight.outcome).toBe('bounds');
    expect(out.state).toMatchObject({
      throwsLeft: 4,
      shotsOnHole: 1,
      lie: start.lie,
      terminal: false,
    });
    expect(out.flight.landing).not.toEqual(out.state.lie);
    const three = replayChainShots(ORCHARD_SEED, [[135, 90, 1], wide, putt]);
    expect(three).toMatchObject({ throwsLeft: 4, baskets: 1, aces: 0 });
    expect(playChainShot(out.state, ace).state.aces).toBe(0);
    const miss = playChainShot({ ...start, throwsLeft: 1 }, wide);
    expect(miss.flight.frames.at(-1)).toEqual({ ...miss.state.lie, z: 0 });
    expect(miss.state.terminal).toBe(true);
    expect(() => playChainShot(miss.state, ace)).toThrow();
  });

  it('permits carrying water and spends just one throw when landing in the pond', () => {
    const hole = authoredChainHole('mill-pond', 0, 0);
    const safe = simulateChainShot(hole, hole.tee, [330, 76, -1]);
    expect(safe.outcome).toBe('basket');
    expect(safe.frames.some((frame) => frame.z > 0 && surfaceAt(hole, frame) === 'water')).toBe(
      true,
    );
    let seed = '';
    for (let index = 0; index < 200; index++) {
      const candidate = String(index);
      if (!getChainHole(candidate, 3).variant) {
        seed = candidate;
        break;
      }
    }
    const initial = initialChainRun(seed, 3);
    const wet = playChainShot(initial, [330, 53, 1]);
    expect(wet.flight.outcome).toBe('water');
    expect(wet.state).toMatchObject({ lie: initial.lie, throwsLeft: 4, shotsOnHole: 1 });
    expect(wet.flight.events.at(-1)?.kind).toBe('water');
  });

  it('separates clean chain height, clipped metal and a high flyover', () => {
    for (const p of [15, 18, 20, 23]) {
      expect(simulateChainShot(range, range.tee, [0, p, 1]).outcome).toBe('basket');
    }
    expect(simulateChainShot(range, range.tee, [0, 25, 1]).outcome).toBe('metal');
    const high = simulateChainShot(range, range.tee, [0, 55, 1]);
    expect(high.events.map((event) => event.kind)).toContain('flyover');
    expect(high.outcome).toBe('grass');
  });

  it('distinguishes a granite skip, a grass skid and the shorter rough stop', () => {
    const shots = (['grass', 'rough', 'hard'] as const).map((surface) => {
      const hole = { ...range, basket: { x: 140, y: 110 }, patches: [patch(surface, 2, 158)] };
      return simulateChainShot(hole, hole.tee, [0, 45, 1]);
    });
    const [grass, rough, hard] = shots;
    expect(rough.landing.x).toBeLessThan(grass.landing.x);
    expect(hard.landing.x).toBeGreaterThan(grass.landing.x + 6);
    expect(hard.events.filter((e) => e.kind === 'skip')).toHaveLength(1);
    expect(grass.events.some((e) => e.kind === 'skip')).toBe(false);
    for (const flight of shots) expect(flight.ticks).toBeLessThan(CHAIN_TUNING.maxFlightTicks);
  });

  it('rejects incomplete, malformed and extra commands and ignores visual sampling for scoring', () => {
    for (const invalid of [
      null,
      {},
      [30, 1],
      [360, 1, 1],
      [45.3, 20, -1],
      [1, 101, 1],
      [0, 0, 1],
      [20, 50, 0],
      [0, 2, 1, 1],
    ]) {
      expect(isChainShot(invalid)).toBe(false);
    }
    const start = initialChainRun(ORCHARD_SEED);
    const client = playChainShot(start, trunk);
    const verifier = playChainShot(start, trunk, false);
    expect(verifier.state).toEqual(client.state);
    expect(verifier.flight).toEqual({ ...client.flight, frames: [] });
    expect(client.flight.frames).toHaveLength(client.flight.ticks + 1);
    expect(replayChainShots(ORCHARD_SEED, [trunk, recovery])).toEqual(
      playChainShot(verifier.state, recovery).state,
    );
  });
});

describe('published course rotation', () => {
  it('replays a successful approach for every authored layout and every permitted wind', () => {
    let combinations = 0;
    for (const family of CHAIN_FAMILIES)
      for (const variant of [0, 1] as const) {
        expect(isChainLayoutPublished(family, variant)).toBe(true);
        for (const wind of [0, 1, 2]) {
          const hole = authoredChainHole(family, variant, wind);
          for (const point of [hole.tee, hole.basket]) {
            expect(['water', 'bounds']).not.toContain(surfaceAt(hole, point));
            for (const obstacle of hole.obstacles) {
              expect(Math.hypot(point.x - obstacle.x, point.y - obstacle.y)).toBeGreaterThan(
                obstacle.radius + 2,
              );
            }
          }
          const route = proofFor(hole);
          let lie = hole.tee;
          for (const [index, command] of route.entries()) {
            const flight = simulateChainShot(hole, lie, command, false);
            expect(flight.outcome === 'basket').toBe(index === route.length - 1);
            expect(['water', 'bounds']).not.toContain(flight.outcome);
            lie = flight.landing;
          }
          combinations++;
        }
      }
    expect(combinations).toBe(48);
  });

  it('endlessly generates spaced holes and lets a skilled run exceed a single batch or deck', () => {
    const seed = '52701942';
    let run = initialChainRun(seed);
    const last = new Map<string, number>();
    for (let index = 0; index < 640; index++) {
      const hole = getChainHole(seed, index);
      expect(hole.index).toBe(index);
      expect(run.lie).toEqual(hole.tee);
      expect(index - (last.get(hole.family) ?? -8)).toBeGreaterThanOrEqual(5);
      last.set(hole.family, index);
      for (const command of proofFor(hole)) run = playChainShot(run, command, false).state;
      expect(run.terminal).toBe(false);
      expect(run.baskets).toBe(index + 1);
    }
    expect(run.aces).toBeGreaterThan(0);
    expect(last.size).toBe(8);
    const late = getChainHole(seed, 4294967311);
    expect(late).toEqual(getChainHole(seed, 4294967311));
    expect(getChainHole(seed, 0).family).toBe('orchard');
    expect(getChainHole(seed, 1).family).toBe('lantern-pines');
    expect(getChainHole(seed, 2).family).toBe('granite-bend');
    expect(() => getChainHole(seed, -1)).toThrow();
  });
});
