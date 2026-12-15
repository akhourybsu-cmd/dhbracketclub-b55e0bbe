/** A local bench exercise. No hidden mine data, company state or economic rewards. */
export const ASSAY_VERSION = 1;

export interface AssayPuzzle {
  index: number;
  size: number;
  /** Row-major engraved track masks. N=1, E=2, S=4, W=8. The lamp is cell zero. */
  initial: number[];
  solution: number[];
  fixed: boolean[];
}

const N = 1, E = 2, S = 4, W = 8;
const sides = [N, E, S, W];
const rotate = (mask: number) => ((mask << 1) & 15) | (mask >> 3);
const opposite = (side: number) => rotate(rotate(side));

function adjacent(size: number, cell: number, side: number) {
  if (side === N) return cell < size ? -1 : cell - size;
  if (side === E) return cell % size === size - 1 ? -1 : cell + 1;
  if (side === S) return cell >= size * (size - 1) ? -1 : cell + size;
  return cell % size === 0 ? -1 : cell - 1;
}

function orientations(mask: number) {
  const options = [mask];
  for (let next = rotate(mask); next !== mask; next = rotate(next)) options.push(next);
  return options;
}

/** Seeded Mulberry32. Board numbers, including saved partial boards, must replay exactly. */
function picker(index: number) {
  let state = index ^ Math.imul(Math.floor(index / 0x100000000), 0x9e3779b1);
  return (limit: number) => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return Math.floor(((t ^ (t >>> 14)) >>> 0) * limit / 0x100000000);
  };
}

/** Grow one connected tree out from the lamp. Each added tile has one parent. */
function growVein(size: number, pick: (limit: number) => number) {
  const tiles = Array<number>(size * size).fill(0);
  const frontier: { from: number; to: number; side: number }[] = [];
  function expand(from: number) {
    for (const side of sides) {
      const to = adjacent(size, from, side);
      if (to > 0 && !tiles[to]) frontier.push({ from, to, side });
    }
  }
  expand(0);
  while (frontier.length) {
    const { from, to, side } = frontier.splice(pick(frontier.length), 1)[0];
    if (tiles[to]) continue;
    tiles[from] |= side;
    tiles[to] |= opposite(side);
    expand(to);
  }
  return tiles;
}

/**
 * Deduce orientations from the rim and opposing tracks. If two possibilities
 * remain, rivet one more anchor and resume. Each pass removes at least one
 * option, so a board needs no guessing and hints cannot reject a second solution.
 */
function anchors(size: number, solution: number[]) {
  const fixed = solution.map((mask, cell) => cell === 0 || mask === 15);
  const options = solution.map((mask, cell) => fixed[cell] ? [mask] : orientations(mask));
  for (;;) {
    let changed = false;
    for (const [cell, masks] of options.entries()) {
      if (masks.length === 1) continue;
      options[cell] = masks.filter(mask => sides.every(side => {
        const to = adjacent(size, cell, side);
        if (to < 0) return !(mask & side);
        return options[to].some(other => Boolean(mask & side) === Boolean(other & opposite(side)));
      }));
      if (options[cell].length < masks.length) changed = true;
    }
    if (changed) continue;
    const unresolved = options.findIndex(masks => masks.length > 1);
    if (unresolved < 0) return fixed;
    fixed[unresolved] = true;
    options[unresolved] = [solution[unresolved]];
  }
}

export function createAssayPuzzle(index: number): AssayPuzzle {
  if (!Number.isSafeInteger(index) || index < 0) throw new RangeError('Invalid assay number.');
  const size = index < 4 ? 3 : index < 12 ? 4 : 5;
  const pick = picker(index);
  // Intro: the lit elbow at the center turns once and wakes the entire seam.
  const solution = index === 0
    ? [E, W | S, S, S, N | E, N | W | S, N | E, W | E, N | W]
    : growVein(size, pick);
  const fixed = anchors(size, solution);
  const initial = solution.slice();
  if (index === 0) {
    initial[4] = N | W;
  } else {
    const loose = fixed.flatMap((locked, cell) => locked ? [] : [cell]);
    const changes = Math.min(index + 1, loose.length, 16 + pick(6));
    for (let i = 0; i < changes; i++) {
      const cell = loose.splice(pick(loose.length), 1)[0];
      const options = orientations(solution[cell]);
      const turns = index < 4 ? 1 : 1 + pick(options.length - 1);
      initial[cell] = options[options.length - turns];
    }
  }
  return { index, size, initial, solution, fixed };
}

/** Reject old, truncated or corrupted saves, including edits to fixed tiles. */
export function isAssayState(puzzle: AssayPuzzle, input: unknown): input is number[] {
  return Array.isArray(input) && input.length === puzzle.solution.length &&
    puzzle.solution.every((mask, cell) => puzzle.fixed[cell] ? input[cell] === mask : orientations(mask).includes(input[cell]));
}

export function turnAssayTile(puzzle: AssayPuzzle, tiles: readonly number[], cell: number): number[] {
  const next = tiles.slice();
  if (puzzle.fixed[cell] === false) next[cell] = rotate(next[cell]);
  return next;
}

export function inspectAssay(puzzle: AssayPuzzle, tiles: readonly number[]) {
  const { size } = puzzle;
  const lit = Array<boolean>(size * size).fill(false);
  let leaks = 0;
  const links = puzzle.solution.map((_, cell) => {
    const mask = tiles[cell] ?? 0;
    const neighbors: number[] = [];
    for (const side of sides) {
      if (!(mask & side)) continue;
      const to = adjacent(size, cell, side);
      if (to < 0 || !(tiles[to] & opposite(side))) leaks++;
      else neighbors.push(to);
    }
    return neighbors;
  });
  const queue = [0];
  lit[0] = true;
  for (const cell of queue) {
    for (const to of links[cell]) {
      if (lit[to]) continue;
      lit[to] = true;
      queue.push(to);
    }
  }
  const count = queue.length;
  return { lit, count, leaks, solved: count === lit.length && leaks === 0 && isAssayState(puzzle, tiles) };
}

/** Suggest the next clockwise tap, always following a correct path out from the lamp. */
export function assayHint(puzzle: AssayPuzzle, tiles: readonly number[]): number | null {
  const { size, solution } = puzzle;
  const seen = new Set([0]);
  for (const cell of seen) {
    if (tiles[cell] !== solution[cell]) return cell;
    for (const side of sides) {
      if (solution[cell] & side) seen.add(adjacent(size, cell, side));
    }
  }
  return null;
}
