import {
  isChainShot,
  simulateChainShot,
  type ChainFlight,
  type ChainFlightProfile,
  type ChainPoint,
  type ChainShot,
} from '../../../supabase/functions/_shared/arcade/chainRattle';
import { getChainDisc, type ChainDisc } from './chainDiscs';
import {
  getChainParkCourse,
  type ChainCourseId,
  type ChainParkCourse,
  type ChainParkHole,
} from './chainParkCourses';
import type { ChainOwner } from './chainRattleClient';

export type ParkCourseId = ChainCourseId;
type ParkDisc = Pick<ChainDisc, 'id' | 'profile'>;
type ParkAction = ChainShot | 'pickup';
type Finish = 'basket' | 'cap' | 'pickup';
export interface ParkHoleScore {
  holeIndex: number;
  par: number;
  strokes: number;
  throws: number;
  penalties: number;
  finish: Finish;
}
interface Release {
  holeIndex: number;
  lie: ChainPoint;
  shot: ChainShot;
  ace: boolean;
}
export interface ParkRound {
  id: string;
  courseId: ParkCourseId;
  courseVersion: number;
  disc: ParkDisc;
  holeIndex: number;
  lie: ChainPoint;
  holeStrokes: number;
  holeThrows: number;
  holePenalties: number;
  scores: readonly ParkHoleScore[];
  totalStrokes: number;
  /** Sum of strokes minus par on finished holes only, including pickups. */
  toPar: number;
  baskets: number;
  aces: number;
  terminal: boolean;
  revision: number;
  lastRelease: Release | null;
}
export interface ParkPlayback {
  hole: ChainParkHole;
  lie: ChainPoint;
  shot: ChainShot;
  flight: ChainFlight;
  ace: boolean;
}
export interface ParkBest {
  totalStrokes: number;
  toPar: number;
  roundId: string;
}
interface Journal {
  id: string;
  disc: ParkDisc;
  actions: readonly ParkAction[];
}
interface Recorded {
  journal: Journal;
  round: ParkRound;
}
interface Book {
  active: Recorded | null;
  last: Recorded | null;
  best: Recorded | null;
}
interface StoredBook extends ChainOwner {
  version: 1;
  courseId: ParkCourseId;
  courseVersion: number;
  active: Journal | null;
  last: Journal | null;
  best: Journal | null;
}
interface BookSnapshot {
  raw: string | null;
  book: Book;
}

const parkRules = 'park-v2-stroke-1';
const emptyBook = (): Book => ({ active: null, last: null, best: null });
const cache = new Map<string, BookSnapshot>();
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const profiles: readonly ChainFlightProfile[] = ['standard', 'touch', 'hook'];
const keyFor = (owner: ChainOwner, course: ChainParkCourse) =>
  ['dh', 'chain-rattle', parkRules, owner.clubId, owner.userId, course.id, String(course.version)]
    .map(encodeURIComponent)
    .join(':');
const capFor = (par: number) => par + 4;
const point = (p: ChainPoint): ChainPoint => Object.freeze({ x: p.x, y: p.y });

function initial(course: ChainParkCourse, id: string, disc: ParkDisc): ParkRound {
  return Object.freeze({
    id,
    courseId: course.id,
    courseVersion: course.version,
    disc: Object.freeze({ ...disc }),
    holeIndex: 0,
    lie: point(course.holes[0].tee),
    holeStrokes: 0,
    holeThrows: 0,
    holePenalties: 0,
    scores: Object.freeze([]),
    totalStrokes: 0,
    toPar: 0,
    baskets: 0,
    aces: 0,
    terminal: false,
    revision: 0,
    lastRelease: null,
  });
}

function advance(course: ChainParkCourse, before: ParkRound, action: ParkAction, frames: boolean) {
  if (before.terminal) throw new Error('This scorecard is complete.');
  const hole = course.holes[before.holeIndex];
  const cap = capFor(hole.par);
  let flight: ChainFlight | null = null;
  let finish: Finish | null = null;
  let strokes = before.holeStrokes;
  let throws = before.holeThrows;
  let penalties = before.holePenalties;
  let lie = before.lie;
  let release = before.lastRelease;
  if (action === 'pickup') {
    strokes = cap;
    finish = 'pickup';
  } else {
    flight = simulateChainShot(hole, lie, action, frames, before.disc.profile);
    throws++;
    strokes++;
    const relief = flight.outcome === 'water' || flight.outcome === 'bounds';
    if (relief && strokes < cap) {
      strokes++;
      penalties++;
    }
    if (!relief) lie = point(flight.landing);
    const caught = flight.outcome === 'basket';
    release = Object.freeze({
      holeIndex: before.holeIndex,
      lie: before.lie,
      shot: action,
      ace: caught && throws === 1,
    });
    finish = caught ? 'basket' : strokes >= cap ? 'cap' : null;
  }

  const next: ParkRound = {
    ...before,
    holeStrokes: strokes,
    holeThrows: throws,
    holePenalties: penalties,
    lie,
    totalStrokes: before.totalStrokes + strokes - before.holeStrokes,
    revision: before.revision + 1,
    lastRelease: release,
  };
  if (finish) {
    const row = Object.freeze({
      holeIndex: before.holeIndex,
      par: hole.par,
      strokes,
      throws,
      penalties,
      finish,
    });
    next.scores = Object.freeze([...before.scores, row]);
    next.toPar += strokes - hole.par;
    if (finish === 'basket') {
      next.baskets++;
      if (throws === 1) next.aces++;
    }
    next.terminal = next.scores.length === course.holes.length;
    if (!next.terminal) {
      next.holeIndex++;
      next.lie = point(course.holes[next.holeIndex].tee);
      next.holeStrokes = 0;
      next.holePenalties = 0;
      next.holeThrows = 0;
    }
  }
  return { round: Object.freeze(next), flight };
}

function restore(
  course: ChainParkCourse,
  journal: Journal | null,
  completed: boolean,
): Recorded | null {
  if (
    !journal ||
    typeof journal.id !== 'string' ||
    !uuid.test(journal.id) ||
    !journal.disc ||
    typeof journal.disc.id !== 'string' ||
    getChainDisc(journal.disc.id).id !== journal.disc.id ||
    !profiles.includes(journal.disc.profile) ||
    !Array.isArray(journal.actions)
  )
    return null;
  const maxActions = course.holes.reduce((sum, hole) => sum + capFor(hole.par), 0);
  if (journal.actions.length > maxActions) return null;
  let round = initial(course, journal.id, journal.disc);
  for (const action of journal.actions) {
    if (round.terminal || (action !== 'pickup' && !isChainShot(action))) return null;
    if (action !== 'pickup') Object.freeze(action);
    round = advance(course, round, action, false).round;
  }
  return round.terminal === completed ? { journal, round } : null;
}

function readRaw(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function remember(key: string, snapshot: BookSnapshot) {
  if (cache.size >= 8 && !cache.has(key)) cache.delete(cache.keys().next().value);
  cache.set(key, snapshot);
  return snapshot;
}
function load(owner: ChainOwner, course: ChainParkCourse): BookSnapshot {
  const key = keyFor(owner, course);
  const raw = readRaw(key);
  const cached = cache.get(key);
  if (cached?.raw === raw) return cached;
  const book = emptyBook();
  // The complete active, last and best 18-hole recordings fit within this bound.
  if (raw && raw.length <= 64000) {
    try {
      const saved = JSON.parse(raw) as StoredBook;
      if (
        saved.version === 1 &&
        saved.clubId === owner.clubId &&
        saved.userId === owner.userId &&
        saved.courseId === course.id &&
        saved.courseVersion === course.version
      ) {
        book.active = restore(course, saved.active, false);
        book.last = restore(course, saved.last, true);
        book.best =
          saved.best?.id && saved.best.id === book.last?.journal.id
            ? book.last
            : restore(course, saved.best, true);
        if (
          book.last &&
          (!book.best || book.last.round.totalStrokes < book.best.round.totalStrokes)
        )
          book.best = book.last;
      }
    } catch {
      /* An unreadable book can be replaced by explicitly starting a fresh card. */
    }
  }
  return remember(key, { raw, book });
}

class StaleParkRound extends Error {
  constructor() {
    super('This scorecard changed in another window. Reopen the course to continue.');
  }
}
function commit(owner: ChainOwner, course: ChainParkCourse, expected: BookSnapshot, book: Book) {
  const key = keyFor(owner, course);
  const payload: StoredBook = {
    version: 1,
    ...owner,
    courseId: course.id,
    courseVersion: course.version,
    active: book.active?.journal ?? null,
    last: book.last?.journal ?? null,
    best: book.best?.journal ?? null,
  };
  const raw = JSON.stringify(payload);
  // A separate short-lived intent per writer prevents overlapping read/check/write sections in
  // two tabs. Abandoned intents expire. Nobody waits on the main thread to acquire the card.
  const claimPrefix = key + ':writing:';
  const claim = claimPrefix + crypto.randomUUID();
  try {
    const now = Date.now();
    localStorage.setItem(claim, String(now + 10000));
    for (const other of Object.keys(localStorage)) {
      if (other === claim || !other.startsWith(claimPrefix)) continue;
      const expires = Number(localStorage.getItem(other));
      if (expires > now && expires <= now + 20000) throw new StaleParkRound();
      localStorage.removeItem(other);
    }
    if (readRaw(key) !== expected.raw) throw new StaleParkRound();
    localStorage.setItem(key, raw);
  } catch (error) {
    if (error instanceof StaleParkRound) throw error;
    throw new Error('Your device could not save this scorecard. Free up storage and try again.');
  } finally {
    // The single scorecard write above is the commit. Cleanup cannot undo a successful release.
    try {
      localStorage.removeItem(claim);
    } catch {
      /* A blocked browser will age out its intent. */
    }
  }
  remember(key, { raw, book });
}

/** A fresh page can inspect a card independently of either arcade mode or a network connection. */
export function readParkRound(owner: ChainOwner, courseId: ParkCourseId): ParkRound | null {
  const { book } = load(owner, getChainParkCourse(courseId));
  return book.active?.round ?? book.last?.round ?? null;
}
export function readParkLast(owner: ChainOwner, courseId: ParkCourseId): ParkRound | null {
  return load(owner, getChainParkCourse(courseId)).book.last?.round ?? null;
}
export function readParkBest(owner: ChainOwner, courseId: ParkCourseId): ParkBest | null {
  const best = load(owner, getChainParkCourse(courseId)).book.best?.round;
  return best ? { totalStrokes: best.totalStrokes, toPar: best.toPar, roundId: best.id } : null;
}

export function startParkRound(
  owner: ChainOwner,
  courseId: ParkCourseId,
  disc: ParkDisc,
): ParkRound {
  if (!owner.clubId || !owner.userId)
    throw new Error('Open this course from your club to start a scorecard.');
  const course = getChainParkCourse(courseId);
  const saved = load(owner, course);
  if (saved.book.active) return saved.book.active.round;
  const selected = getChainDisc(disc.id);
  const round = initial(course, crypto.randomUUID(), {
    id: selected.id,
    profile: selected.profile,
  });
  const journal: Journal = { id: round.id, disc: round.disc, actions: [] };
  commit(owner, course, saved, { ...saved.book, active: { journal, round } });
  return round;
}

function record(owner: ChainOwner, expected: ParkRound, action: ParkAction) {
  const course = getChainParkCourse(expected.courseId);
  const saved = load(owner, course);
  const active = saved.book.active;
  if (!active || active.round.id !== expected.id || active.round.revision !== expected.revision)
    throw new StaleParkRound();
  const { round, flight } = advance(course, active.round, action, action !== 'pickup');
  const played = {
    round,
    journal: { ...active.journal, actions: [...active.journal.actions, action] },
  };
  const book = { ...saved.book, active: round.terminal ? null : played };
  if (round.terminal) {
    book.last = played;
    if (!book.best || round.totalStrokes < book.best.round.totalStrokes) book.best = played;
  }
  commit(owner, course, saved, book);
  return { round, flight };
}

export function throwParkShot(
  owner: ChainOwner,
  round: ParkRound,
  shot: ChainShot,
): { round: ParkRound; playback: ParkPlayback } {
  if (!isChainShot(shot)) throw new Error('Invalid throw command.');
  const release: ChainShot = Object.freeze([shot[0], shot[1], shot[2]]);
  const played = record(owner, round, release);
  const mark = played.round.lastRelease!;
  const hole = getChainParkCourse(round.courseId).holes[mark.holeIndex];
  return {
    round: played.round,
    playback: { hole, lie: mark.lie, shot: mark.shot, flight: played.flight!, ace: mark.ace },
  };
}

export function pickUpParkHole(owner: ChainOwner, round: ParkRound): ParkRound {
  return record(owner, round, 'pickup').round;
}
export function discardParkRound(owner: ChainOwner, round: ParkRound): void {
  const course = getChainParkCourse(round.courseId);
  const saved = load(owner, course);
  if (
    !saved.book.active ||
    saved.book.active.round.id !== round.id ||
    saved.book.active.round.revision !== round.revision
  ) {
    throw new StaleParkRound();
  }
  commit(owner, course, saved, { ...saved.book, active: null });
}
export function lastParkShot(round: ParkRound): ParkPlayback | null {
  const mark = round.lastRelease;
  if (!mark) return null;
  const hole = getChainParkCourse(round.courseId).holes[mark.holeIndex];
  return {
    ...mark,
    hole,
    flight: simulateChainShot(hole, mark.lie, mark.shot, true, round.disc.profile),
  };
}
