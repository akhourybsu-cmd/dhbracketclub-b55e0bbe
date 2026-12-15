import { describe, expect, it } from 'vitest';
import {
  ASSAY_VERSION, assayHint, createAssayPuzzle, inspectAssay, isAssayState, turnAssayTile, type AssayPuzzle,
} from '@/lib/deepClaim/assayPuzzle';

// Independently enumerate rotations that fit the rim and all neighboring tracks.
// Always place above and left first so neither of those edges can be changed later.
function countFits({ size, fixed, initial }: AssayPuzzle) {
  const placed: number[] = [];
  function place(cell: number): number {
    if (cell === initial.length) return 1;
    const north = cell >= size && !!(placed[cell - size] & 4);
    const west = cell % size !== 0 && !!(placed[cell - 1] & 2);
    let mask = initial[cell], total = 0;
    do {
      if (!!(mask & 1) === north && !!(mask & 8) === west &&
          (cell % size !== size - 1 || !(mask & 2)) && (cell < initial.length - size || !(mask & 4))) {
        placed[cell] = mask;
        total += place(cell + 1);
      }
      mask = (mask >> 1) | ((mask & 1) << 3);
    } while (!fixed[cell] && mask !== initial[cell]);
    return total;
  }
  return place(0);
}

describe('Deep Claim • Assay Bench', () => {
  it('teaches the lamp and track with a single clockwise turn at the lit center', () => {
    const puzzle = createAssayPuzzle(0);
    const initial = Object.freeze(puzzle.initial.slice());
    expect(inspectAssay(puzzle, initial)).toEqual({
      count: 3, leaks: 2, lit: [true, true, false, false, true, false, false, false, false], solved: false,
    });
    expect(assayHint(puzzle, initial)).toBe(4);
    const turned = turnAssayTile(puzzle, initial, 4);
    expect(turned[4]).toBe(1 | 2);
    expect(inspectAssay(puzzle, turned)).toMatchObject({ count: 9, leaks: 0, solved: true });
    expect(assayHint(puzzle, turned)).toBeNull();
    expect(initial).toEqual(puzzle.initial);
  });

  it('replays saved field plates and stays within a phone-sized grid indefinitely', () => {
    expect(ASSAY_VERSION).toBe(1);
    const puzzle = createAssayPuzzle(11);
    expect(puzzle).toMatchObject({
      size: 4, initial: [6, 1, 12, 1, 9, 5, 15, 12, 2, 7, 11, 10, 8, 3, 4, 8],
    });
    const played = turnAssayTile(puzzle, puzzle.initial, 1);
    expect(played[1]).toBe(2);
    const replay = createAssayPuzzle(11);
    expect(replay).toEqual(puzzle);
    expect(isAssayState(replay, JSON.parse(JSON.stringify(played)))).toBe(true);
    expect([0, 3, 4, 11, 12, 10_000, Number.MAX_SAFE_INTEGER].map(i => createAssayPuzzle(i).size))
      .toEqual([3, 3, 4, 4, 5, 5, 5]);
    for (const invalid of [-1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
      expect(() => createAssayPuzzle(invalid)).toThrow(RangeError);
    }
  });

  it('keeps the lamp and anchors immovable and rejects malformed saves', () => {
    const puzzle = createAssayPuzzle(11);
    const { initial } = puzzle;
    expect(puzzle.fixed[6]).toBe(true);
    for (const index of [-1, 0, 6, 16]) expect(turnAssayTile(puzzle, initial, index)).toEqual(initial);
    for (const invalid of [null, {}, '6', initial.slice(1), initial.concat(0), new Array(initial.length),
      [3, ...initial.slice(1)], [6, 3, ...initial.slice(2)], [6, '1', ...initial.slice(2)]]) {
      expect(isAssayState(puzzle, invalid)).toBe(false);
      if (Array.isArray(invalid)) expect(inspectAssay(puzzle, invalid).solved).toBe(false);
    }
  });

  it('never conducts over a row boundary or through a one-sided track', () => {
    const puzzle = createAssayPuzzle(0);
    const dangling = [2, 10, 2, 8, 2, 8, 2, 10, 8];
    expect(inspectAssay(puzzle, dangling)).toMatchObject({ count: 2, leaks: 3, solved: false });
    dangling[2] = 10;
    expect(inspectAssay(puzzle, dangling)).toMatchObject({ count: 3, leaks: 2, solved: false });
  });

  it('stops on cycles and requires every cell to receive power even without leaks', () => {
    const puzzle = createAssayPuzzle(0);
    const loop = [6, 12, 4, 3, 9, 5, 2, 10, 9];
    expect(inspectAssay(puzzle, loop)).toMatchObject({ count: 4, leaks: 0, solved: false });
  });

  it('generates unique, connected spanning trees with one deducible solution, including deep runs', () => {
    const boards = new Set<string>();
    for (let index = 0; index < 192; index++) {
      const puzzle = createAssayPuzzle(index);
      const { size, solution, initial, fixed } = puzzle;
      expect(isAssayState(puzzle, initial)).toBe(true);
      expect(fixed[0]).toBe(true);
      expect(inspectAssay(puzzle, initial).solved).toBe(false);
      expect(inspectAssay(puzzle, solution)).toMatchObject({ solved: true, leaks: 0, count: size * size });
      const directedEdges = solution.reduce((sum, mask) => sum + mask.toString(2).replace(/0/g, '').length, 0);
      expect(directedEdges).toBe(2 * (size * size - 1));
      expect(countFits(puzzle)).toBe(1);
      boards.add(initial.join(','));
    }
    expect(boards.size).toBe(192);
  });

  it('guides arbitrary edits back to a solution in at most three taps per tile', () => {
    for (let index = 0; index < 54; index++) {
      const puzzle = createAssayPuzzle(index);
      let tiles = puzzle.initial;
      for (let cell = 0; cell < tiles.length; cell += 2) tiles = turnAssayTile(puzzle, tiles, cell);
      for (let remaining = tiles.length * 3; remaining > 0; remaining--) {
        const hint = assayHint(puzzle, tiles);
        if (hint === null) break;
        expect(puzzle.fixed[hint]).toBe(false);
        tiles = turnAssayTile(puzzle, tiles, hint);
      }
      expect(tiles).toEqual(puzzle.solution);
      expect(assayHint(puzzle, tiles)).toBeNull();
    }
  });
});
