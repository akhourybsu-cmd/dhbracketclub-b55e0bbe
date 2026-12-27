import { adjacent, dailyIds, kinds, layers, replay, solved, tap, turn, type Plate } from './adventure';

// Edition 1 is immutable. The publishing script freezes the same boards in
// Postgres, without guide moves. Rebalances must use a new edition.
function random(seed: number) {
  return (limit: number) => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return Math.floor((seed / 4294967296) * limit);
  };
}
const indices = (n: number) => Array.from({ length: n }, (_, i) => i);
export function plate(id: number, layer = 0): Plate {
  const daily = id >= 1000;
  const rank = daily ? Math.floor((id - 1000) / 48) * 2 + 1 : Math.floor((id - 1) / 10);
  const mode = daily ? Math.floor((id - 1000) / 8) % 6 : (id - 1 + layer * 2) % 6;
  const kind = kinds[mode];
  const randomInt = random(id * 91843 + layer * 123457);
  const shuffled = (length: number) => {
    const a = indices(length);
    for (let i = length - 1; i > 0; --i) {
      const j = randomInt(i + 1);
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  for (let attempt = 0; attempt < 500; attempt++) {
    const n = 3 + Number(rank >= 2) + Number(rank >= 4);
    const cells = indices(n * n);
    const p: Plate = { kind, size: n, initial: [], target: [], linked: false, par: 0, guide: [] };
    const solution: number[] = [];
    switch (kind) {
      case 'dials': {
        p.linked = rank >= 2;
        p.size = rank >= 3 ? 4 : 3;
        p.initial = indices(p.size).map(() => randomInt(6));
        for (let i = 0; i < p.size; i++)
          solution.push(...Array(1 + randomInt(rank === 0 ? 2 : rank === 1 ? 3 : 5)).fill(i));
        p.target = replay(p, solution);
        break;
      }
      case 'trail': {
        // Carve a continuous path first. Dead space becomes solid brass.
        const path = [randomInt(n * n)];
        const length = n * n - (n === 3 ? randomInt(2) : 1 + randomInt(n));
        while (path.length < length) {
          const options = cells.filter((j) => !path.includes(j) && adjacent(n, j, path[path.length - 1]));
          if (!options.length) break;
          path.push(options[randomInt(options.length)]);
        }
        if (path.length < length) continue;
        p.initial = [path[0]];
        p.target = cells.map((i) =>
          i === path[0] ? 2 : i === path[path.length - 1] ? 3 : Number(path.includes(i)),
        );
        solution.push(...path.slice(1));
        break;
      }
      case 'lamps': {
        p.initial = cells.map(() => 1);
        solution.push(...shuffled(n * n).slice(0, 2 + rank));
        p.initial = replay(p, solution);
        break;
      }
      case 'pipes': {
        const start = randomInt(n);
        let row = start;
        const route = [row * n];
        // Cross columns one at a time, turning vertically when the row changes.
        for (let x = 0; x < n; x++) {
          const dest = randomInt(n);
          while (row !== dest) {
            row += Math.sign(dest - row);
            route.push(row * n + x);
          }
          if (x + 1 < n) route.push(row * n + x + 1);
        }
        if (route.length < n + 2) continue;
        p.target = [start, row];
        const sockets = [0, 0, 3, 6, 9, 12, 5, 10];
        p.initial = cells.map(() => (rank < 2 ? 0 : sockets[randomInt(sockets.length)]));
        const side = (d: number) => (d === 1 ? 2 : d === -1 ? 8 : d === n ? 4 : 1);
        route.forEach((i, k) => {
          const piece = side(k ? route[k - 1] - i : -1) | side(k + 1 < route.length ? route[k + 1] - i : 1);
          const steps =
            randomInt(10) < (rank < 2 ? 5 : 8)
              ? 1 + randomInt(piece === 10 || piece === 5 || rank === 0 ? 1 : 3)
              : 0;
          p.initial[i] = piece;
          for (let j = 0; j < (4 - steps) % 4; j++) p.initial[i] = turn(p.initial[i]);
          solution.push(...Array(steps).fill(i));
        });
        if (solution.length < 2 + rank) continue;
        break;
      }
      case 'weights': {
        p.size = rank < 2 ? 6 : 9;
        const nums = shuffled(8 + rank * 3)
          .slice(0, p.size)
          .map((x) => x + 1);
        p.initial = nums.map(() => 0);
        solution.push(...shuffled(p.size).slice(0, rank < 2 ? 2 : rank < 4 ? 3 : 4));
        p.target = [solution.reduce((sum, i) => sum + nums[i], 0), solution.length, ...nums];
        break;
      }
      case 'mosaic': {
        p.size = rank >= 3 ? 4 : 3;
        p.initial = shuffled(p.size * p.size).map((i) => i % p.size);
        for (let i = 0; i < 2 + rank; i++) solution.push(randomInt(p.size) + (i % 2 ? p.size : 0));
        p.target = replay(p, solution);
        break;
      }
    }
    if (solved(p, p.initial)) continue;
    let board = p.initial;
    for (const i of solution) {
      const after = tap(p, board, i);
      if (after === board) continue;
      p.guide.push(i);
      board = after;
      if (solved(p, board)) break;
    }
    p.par = p.guide.length;
    if (p.par >= 2 && solved(p, board)) return p;
  }
  throw new Error('Missing lock ' + id + '/' + layer);
}
export function edition(level: number, day: string) {
  return level === 0
    ? dailyIds(day).map((id) => plate(id))
    : indices(layers(level)).map((i) => plate(level, i));
}

/** Find a useful tap without requiring the player to follow a particular order.
 * When a route is boxed in, -1 is a hint to undo the latest choice. */
export function nextHint(p: Plate, board: number[]) {
  if (p.kind === 'dials') return board.findIndex((v, i) => v !== p.target[i]);
  if (p.kind === 'weights') {
    const count = board.filter(Boolean).length;
    const available = board.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0);
    const left = p.target[0] - board.reduce((sum, v, i) => sum + v * p.target[i + 2], 0);
    const fits = (start: number, n: number, goal: number): boolean =>
      n === 0
        ? goal === 0
        : n > 0 &&
          goal > 0 &&
          available.slice(start).some((id, k) => fits(k + start + 1, n - 1, goal - p.target[2 + id]));
    return (
      available.find((id) =>
        fits(available.indexOf(id) + 1, p.target[1] - count - 1, left - p.target[id + 2]),
      ) ?? -1
    );
  }
  if (p.kind === 'pipes') {
    const end = replay(p, p.guide);
    return board.findIndex((v, i) => v !== end[i]);
  }
  if (p.kind === 'lamps') {
    // Trying the first row fixes all subsequent rows. At most 32 cases.
    let best: number[] = [];
    for (let mask = 0; mask < 2 ** p.size; mask++) {
      const actions: number[] = [];
      let next = board;
      for (let i = 0; i < board.length; i++) {
        if (i < p.size ? mask & (1 << i) : !next[i - p.size]) {
          actions.push(i);
          next = tap(p, next, i);
        }
      }
      if (solved(p, next) && (!best.length || best.length > actions.length)) best = actions;
    }
    return best[0] ?? -1;
  }
  const step = p.guide.findIndex(
    (_, k) =>
      replay(p, p.guide.slice(0, k)).every((x, i) => board[i] === x) &&
      (p.kind !== 'trail' || k === board.length - 1),
  );
  return p.guide[step] ?? -1;
}
