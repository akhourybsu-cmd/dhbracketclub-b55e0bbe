/** DH Lockbox • First edition. Stable board rules shared by play and the edition author. */
export const kinds = ['dials', 'trail', 'lamps', 'pipes', 'weights', 'mosaic'] as const;
export type Kind = (typeof kinds)[number];
export type Puzzle = {
  kind: Kind;
  size: number;
  initial: number[];
  target: number[];
  linked: boolean;
  par: number;
};
export type Plate = Puzzle & { guide: number[] };
export const LEVELS = 60;
export const MAX_MOVES = 160;
export const chapters = [
  'The Locksmith’s Shop',
  'Sapphire Wharf',
  'The Ruby Express',
  'The Glasshouse',
  'Sunken Treasury',
  'The Midnight Vault',
];
export const labels: Record<Kind, [string, string]> = {
  dials: ['Tumblers', 'Tap each dial to match the number above it. After 5 comes 0.'],
  trail: [
    'Gold thread',
    'Drag the key or tap nearby tiles. Visit every open tile once and finish on the gold lock.',
  ],
  lamps: ['Lanterns', 'Light every lamp. Tapping one flips it and its neighbors above, below and beside it.'],
  pipes: [
    'Conduits',
    'Tap pipes to turn them. Connect the glowing inlet on the left to the outlet on the right.',
  ],
  weights: ['Counterweights', 'Pick the exact number of weights shown. Their sum must match the target.'],
  mosaic: ['Mosaic', 'Match the small pattern. Arrows slide a row or column. Tiles wrap around.'],
};
export function instructions(p: Puzzle) {
  return p.linked
    ? 'Match the digits above. Each tap also turns the dial to its right. Work from left to right.'
    : labels[p.kind][1];
}

function equal(a: number[], b: number[]) {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}
export function adjacent(n: number, a: number, b: number) {
  return Math.abs((a % n) - (b % n)) + Math.abs(Math.floor(a / n) - Math.floor(b / n)) === 1;
}
export const turn = (v: number) => ((v * 2) % 16) + (v >> 3);

/** North, east, south, west are the four bits of a pipe tile. */
export function flow(p: Puzzle, board: number[]): number[] {
  const n = p.size,
    start = p.target[0] * n;
  if (!(board[start] & 8)) return [];
  const cells = [start];
  for (const i of cells) {
    [-n, 1, n, -1].forEach((d, side) => {
      const j = i + d;
      if (
        board[i] & (1 << side) &&
        board[j] & (1 << (side + 2) % 4) &&
        adjacent(n, i, j) &&
        !cells.includes(j)
      )
        cells.push(j);
    });
  }
  return cells;
}

/** Invalid taps preserve object identity. Player mistakes can always be undone. */
export function tap(p: Puzzle, board: number[], i: number): number[] {
  const { kind, size: n, target } = p,
    next = board.slice();
  if (
    !Number.isInteger(i) ||
    i < 0 ||
    i >= (kind === 'mosaic' ? 2 * n : kind === 'trail' ? n * n : board.length)
  )
    return board;
  switch (kind) {
    case 'dials':
      next[i] = (board[i] + 1) % 6;
      if (p.linked && i + 1 < n) next[i + 1] = (board[i + 1] + 1) % 6;
      break;
    case 'trail': {
      const last = board[board.length - 1];
      if (!target[i] || board.includes(i) || target[last] === 3 || !adjacent(n, last, i)) return board;
      next.push(i);
      break;
    }
    case 'lamps':
      board.forEach((v, j) => {
        if (i === j || adjacent(n, i, j)) next[j] = 1 - v;
      });
      break;
    case 'pipes':
      if (!board[i] || board[i] === 15) return board;
      next[i] = turn(board[i]);
      break;
    case 'weights':
      next[i] = 1 - board[i];
      break;
    case 'mosaic':
      for (let a = 0; a < n; a++) {
        const b = (a + n - 1) % n;
        if (i < n) next[i * n + a] = board[i * n + b];
        else next[a * n + i - n] = board[b * n + i - n];
      }
      break;
  }
  return equal(next, board) ? board : next;
}
export function solved(p: Puzzle, board: number[]) {
  const { kind, size: n, target: t } = p;
  if (kind === 'trail') return board.length === t.filter(Boolean).length && t[board[board.length - 1]] === 3;
  if (kind === 'lamps') return board.every(Boolean);
  if (kind === 'pipes') {
    const end = t[1] * n + n - 1;
    return !!(board[end] & 2) && flow(p, board).includes(end);
  }
  if (kind === 'weights')
    return (
      board.filter(Boolean).length === t[1] && board.reduce((sum, on, i) => sum + on * t[i + 2], 0) === t[0]
    );
  return equal(t, board);
}
export function replay(p: Puzzle, moves: number[]) {
  let board = p.initial;
  for (const i of moves) board = tap(p, board, i);
  return board;
}
export function stars(moves: number, par: number) {
  return moves <= par ? 3 : moves <= par + Math.max(2, Math.floor(par / 2)) ? 2 : 1;
}
export function dayNumber(iso: string) {
  return Math.floor(Date.parse(iso + 'T00:00:00Z') / 86400000);
}
export function prize(level: number, day: string) {
  return level === 0 ? dayNumber(day) % 12 : level % 5 === 0 ? level / 5 - 1 : null;
}
export function layers(level: number) {
  if (!level || level % 10 === 0) return 3;
  return level % 5 === 0 || level > 30 ? 2 : 1;
}
// Each daily has a different opening, middle and final lock. The 8 variants
// per family vary independently of the date's family rotation.
export function dailyIds(day: string) {
  const d = dayNumber(day);
  return [0, 1, 2].map(
    (i) =>
      1000 +
      i * 48 +
      ((d + [0, 2, 4][i] + (i === 1 ? Math.floor(d / 6) % 2 : 0)) % 6) * 8 +
      ((Math.floor(d / 6) + (i === 0 ? 0 : Math.floor(d / [1, 48, 384][i]))) % 8),
  );
}

export type RecordBook = {
  day: string;
  remaining: number;
  best: number[];
  relics: number[];
  today: number;
  dailyCount: number;
};
export const frontier = (book: RecordBook) => Math.min(LEVELS, book.best.length + 1);
