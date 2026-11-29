import { ArcadeError, arcadeClientBuild, arcadeRequest } from './client';
import {
  CHAIN_RULESET,
  chainMoldProfile,
  isChainFlightProfile,
  isChainMoldProfile,
  isChainShot,
  type ChainFlightProfile,
  type ChainShot,
} from '../../../supabase/functions/_shared/arcade/chainRattle';
import type { ChainDisc } from './chainDiscs';
import {
  CHAIN_BATCH_LIMIT,
  type ChainBoard,
  type ChainLeaderShot,
  type ChainReceipt,
  type ChainSession,
} from '../../../supabase/functions/_shared/arcade/chainContracts';

export type { ChainBoard, ChainReceipt };
export type ChainMode = 'daily' | 'practice';
export interface ChainOwner {
  clubId: string;
  userId: string;
}
type Ticket = Pick<ChainSession, 'runId' | 'expiresAt' | 'challengeId' | 'courseDate'> & {
  challengeDate: string;
};
export interface ChainSave {
  id: string;
  mode: ChainMode;
  seed: string;
  startHole: number;
  shots: ChainShot[];
  practiceDisc?: Pick<ChainDisc, 'id' | 'profile'>;
  ticket?: Ticket;
  receipt?: ChainReceipt;
}
/** A versioned mold is tied to its disc. Before molds, a recording pinned one of three legacy bends. */
export function isRecordedChainDisc(value: unknown): value is Pick<ChainDisc, 'id' | 'profile'> {
  if (!value || typeof value !== 'object') return false;
  const disc = value as Partial<Pick<ChainDisc, 'id' | 'profile'>>;
  if (typeof disc.id !== 'string' || !isChainFlightProfile(disc.profile)) return false;
  const mold = chainMoldProfile(disc.id);
  return isChainMoldProfile(mold) && (!isChainMoldProfile(disc.profile) || disc.profile === mold);
}

interface Manifest extends Omit<ChainSave, 'shots'> {
  count: number;
  confirmed: number;
  pending: boolean;
}

/** Daily always uses the ranked model. Local recordings carry their original bend or versioned mold. */
export function savedFlightProfile(save: ChainSave): ChainFlightProfile {
  return save.mode === 'practice' ? (save.practiceDisc?.profile ?? 'standard') : 'standard';
}

const dayFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/New_York',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
export function easternDay(date = new Date()) {
  const parts = Object.fromEntries(
    dayFormat.formatToParts(date).map(({ type, value }) => [type, value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}`;
}
const scope = ({ clubId }: ChainOwner) => ({
  clubId,
  gameKey: 'chain-rattle',
  rulesetVersion: CHAIN_RULESET,
});
const namespace = ({ userId, clubId }: ChainOwner) =>
  ['dh', 'chain-rattle', CHAIN_RULESET, userId, clubId].map(encodeURIComponent).join(':');
const slot = (owner: ChainOwner, mode: ChainMode) => `${namespace(owner)}:${mode}`;
const manifestKey = (owner: ChainOwner, mode: ChainMode, id: string) =>
  `${slot(owner, mode)}:run:${encodeURIComponent(id)}`;
const batchKey = (key: string, count: number) =>
  `${key}:batch:${Math.floor(count / CHAIN_BATCH_LIMIT)}`;
function get<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') as T | null;
  } catch {
    return null;
  }
}
function put(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    throw new ArcadeError(
      'storage_full',
      'Your device could not save this round. Free up storage and try again.',
      true,
    );
  }
}
function erase(key: string) {
  try {
    localStorage.removeItem(key);
  } catch {
    throw new ArcadeError(
      'storage_unavailable',
      'Your device could not update this save. Try again.',
      true,
    );
  }
}
function readRun(owner: ChainOwner, mode: ChainMode, id: string): ChainSave | null {
  const key = manifestKey(owner, mode, id);
  const manifest = get<Manifest>(key);
  if (
    !manifest ||
    manifest.id !== id ||
    manifest.mode !== mode ||
    typeof manifest.seed !== 'string' ||
    !Number.isSafeInteger(manifest.count) ||
    manifest.count < 0 ||
    !Number.isSafeInteger(manifest.startHole) ||
    manifest.startHole < 0 ||
    (mode === 'practice' &&
      manifest.practiceDisc != null &&
      !isRecordedChainDisc(manifest.practiceDisc)) ||
    (mode === 'daily' && (!manifest.ticket?.challengeId || manifest.ticket.runId !== id))
  )
    return null;
  const shots: ChainShot[] = [];
  for (let offset = 0; offset < manifest.count; offset += CHAIN_BATCH_LIMIT) {
    const batch = get<ChainShot[]>(batchKey(key, offset));
    const expected = Math.min(manifest.count - offset, CHAIN_BATCH_LIMIT);
    if (!Array.isArray(batch) || batch.length < expected || batch.length > CHAIN_BATCH_LIMIT)
      return null;
    const recorded = batch.slice(0, expected);
    if (!recorded.every(isChainShot)) return null;
    shots.push(...recorded);
  }
  return {
    id,
    mode,
    seed: manifest.seed,
    startHole: manifest.startHole,
    shots,
    ...(mode === 'practice' && manifest.practiceDisc && { practiceDisc: manifest.practiceDisc }),
    ticket: manifest.ticket,
    receipt: manifest.receipt,
  };
}
export function readChainSave(owner: ChainOwner, mode: ChainMode) {
  const id = get<string>(slot(owner, mode));
  return typeof id === 'string' ? readRun(owner, mode, id) : null;
}
function openRun(owner: ChainOwner, save: ChainSave) {
  const { shots, ...identity } = save;
  const key = manifestKey(owner, save.mode, save.id);
  const existing = readRun(owner, save.mode, save.id);
  if (existing) {
    put(slot(owner, save.mode), save.id);
    return existing;
  }
  put(key, { ...identity, count: shots.length, confirmed: 0, pending: false } satisfies Manifest);
  put(slot(owner, save.mode), save.id);
  return save;
}
export function startPractice(
  owner: ChainOwner,
  seed: string,
  startHole = 0,
  disc?: Pick<ChainDisc, 'id' | 'profile'>,
) {
  if (!seed || !Number.isSafeInteger(startHole) || startHole < 0)
    throw new Error('This practice tee is unavailable.');
  const id = disc?.id ?? 'park-issue';
  const practiceDisc = { id, profile: chainMoldProfile(id) };
  if (!isRecordedChainDisc(practiceDisc)) throw new Error('This practice disc is unavailable.');
  const previous = readChainSave(owner, 'practice');
  const save = openRun(owner, {
    id: crypto.randomUUID(),
    mode: 'practice',
    seed,
    startHole,
    shots: [],
    practiceDisc,
  });
  if (previous) removeRun(owner, previous);
  return save;
}

function checkSession(owner: ChainOwner, session: ChainSession, save?: ChainSave) {
  if (
    session.clubId !== owner.clubId ||
    session.rulesetVersion !== CHAIN_RULESET ||
    session.gameKey !== 'chain-rattle' ||
    !session.challengeId ||
    (save &&
      (session.runId !== save.id ||
        session.challengeId !== save.ticket?.challengeId ||
        session.seed !== save.seed))
  ) {
    throw new ArcadeError(
      'different_session',
      'Reopen the cartridge to reconnect to your course.',
      false,
    );
  }
  if (session.status === 'expired')
    throw new ArcadeError(
      'expired',
      'This ticket expired. Your round stays on this device.',
      false,
    );
  if (session.status === 'rejected')
    throw new ArcadeError('rejected', 'The arcade could not verify this recording.', false);
}
export async function startDaily(owner: ChainOwner): Promise<ChainSave> {
  const previous = readChainSave(owner, 'daily');
  if (previous) return previous;
  const requestKey = `${slot(owner, 'daily')}:start`;
  const requestId = get<string>(requestKey) || crypto.randomUUID();
  put(requestKey, requestId);
  let session: ChainSession;
  try {
    session = await arcadeRequest<ChainSession>({
      action: 'start',
      ...scope(owner),
      requestId,
      clientBuild: arcadeClientBuild,
    });
    checkSession(owner, session);
  } catch (error) {
    if (error instanceof ArcadeError && !error.retryable && get(requestKey) === requestId)
      erase(requestKey);
    throw error;
  }
  // An earlier request can complete after a second caller has already mounted the tee.
  const current = readChainSave(owner, 'daily');
  if (current) return current;
  const { runId, expiresAt, challengeId, courseDate, seed } = session;
  const save = openRun(owner, {
    id: runId,
    mode: 'daily',
    seed,
    startHole: 0,
    shots: [],
    ticket: { runId, expiresAt, challengeId, courseDate, challengeDate: courseDate },
  });
  if (get(requestKey) === requestId) erase(requestKey);
  return save;
}

/** Commit the command before animating it. The manifest advances only after its batch is durable. */
export function appendChainShot(owner: ChainOwner, save: ChainSave, shot: ChainShot): ChainSave {
  if (!isChainShot(shot)) throw new Error('Invalid throw.');
  const key = manifestKey(owner, save.mode, save.id);
  const manifest = get<Manifest>(key);
  if (
    get(slot(owner, save.mode)) !== save.id ||
    !manifest ||
    manifest.pending ||
    manifest.receipt ||
    manifest.count !== save.shots.length
  ) {
    throw new ArcadeError(
      'stale_save',
      'This round changed in another window. Reopen it to continue.',
      false,
    );
  }
  const offset = save.shots.length % CHAIN_BATCH_LIMIT;
  const block = batchKey(key, manifest.count);
  const batch = get<ChainShot[]>(block);
  if (offset && (!Array.isArray(batch) || batch.length < offset)) {
    throw new ArcadeError(
      'missing_recording',
      'This recording is incomplete on this device.',
      false,
    );
  }
  put(block, [...(batch ?? []).slice(0, offset), shot]);
  put(key, { ...manifest, count: manifest.count + 1 });
  return { ...save, shots: [...save.shots, shot] };
}

function removeRun(owner: ChainOwner, save: ChainSave) {
  const key = manifestKey(owner, save.mode, save.id);
  const count = get<Manifest>(key)?.count ?? save.shots.length;
  for (let offset = 0; offset < count; offset += CHAIN_BATCH_LIMIT) erase(batchKey(key, offset));
  erase(key);
}
export function clearChainSave(owner: ChainOwner, save: ChainSave) {
  const key = manifestKey(owner, save.mode, save.id);
  const manifest = get<Manifest>(key);
  if (get(slot(owner, save.mode)) === save.id) erase(slot(owner, save.mode));
  // Keep an offline terminal recording under its original ticket when the player chooses Retry.
  if (manifest?.pending && !manifest.receipt) return;
  removeRun(owner, save);
}

async function sync(owner: ChainOwner, save: ChainSave, terminal: boolean): Promise<ChainSave> {
  if (save.mode !== 'daily' || !save.ticket) throw new Error('Daily ticket required.');
  const key = manifestKey(owner, save.mode, save.id);
  const manifest = get<Manifest>(key);
  if (!manifest)
    throw new ArcadeError(
      'missing_recording',
      'This recording is unavailable on this device.',
      false,
    );
  if (manifest.receipt) return { ...save, receipt: manifest.receipt };
  if (terminal) put(key, { ...manifest, pending: true });
  let offset = manifest.confirmed;
  const goal = terminal
    ? save.shots.length
    : save.shots.length - (save.shots.length % CHAIN_BATCH_LIMIT);
  while (offset < goal) {
    const shots = save.shots.slice(offset, Math.min(offset + CHAIN_BATCH_LIMIT, goal));
    const session = await arcadeRequest<ChainSession>(
      {
        action: 'shots',
        ...scope(owner),
        runId: save.id,
        offset,
        shots,
        replayEncodingVersion: 1,
      },
      30000,
    );
    checkSession(owner, session, save);
    if (
      !Number.isSafeInteger(session.acceptedShots) ||
      session.acceptedShots < offset + shots.length
    ) {
      throw new ArcadeError(
        'pending',
        'The arcade is still recording your throws. Try again.',
        true,
      );
    }
    const latest = get<Manifest>(key);
    if (!latest) throw new ArcadeError('abandoned', 'This run was closed.', false);
    offset = session.acceptedShots;
    put(key, {
      ...latest,
      confirmed: Math.max(latest.confirmed, offset),
      receipt: session.result ?? latest.receipt,
      pending: session.result ? false : latest.pending,
    });
    if (session.result) return { ...save, receipt: session.result };
  }
  if (!terminal) return save;
  const session = await arcadeRequest<ChainSession>({
    action: 'status',
    ...scope(owner),
    runId: save.id,
  });
  checkSession(owner, session, save);
  if (!session.result)
    throw new ArcadeError('pending', 'Verification is pending. Your throws are saved.', true);
  const latest = get<Manifest>(key);
  if (latest)
    put(key, {
      ...latest,
      confirmed: session.acceptedShots,
      receipt: session.result,
      pending: false,
    });
  return { ...save, receipt: session.result };
}

export async function syncDaily(owner: ChainOwner, save: ChainSave) {
  await sync(owner, save, false);
}
export function settleDaily(owner: ChainOwner, save: ChainSave) {
  return sync(owner, save, true);
}

/** Reconcile earlier finished attempts even after a fresh tee has become the active slot. */
export async function retryPendingChainSaves(owner: ChainOwner) {
  const prefix = `${slot(owner, 'daily')}:run:`;
  const active = get<string>(slot(owner, 'daily'));
  const ids: string[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(prefix)) continue;
      const tail = key.slice(prefix.length);
      if (tail.includes(':') || tail === active) continue;
      const entry = get<Manifest>(key);
      if (entry?.pending) ids.push(entry.id);
    }
  } catch {
    return 0;
  }
  let verified = 0;
  for (const id of ids) {
    const save = readRun(owner, 'daily', id);
    if (!save) continue;
    try {
      await settleDaily(owner, save);
      verified++;
      removeRun(owner, save);
    } catch (error) {
      if (!(error instanceof ArcadeError) || error.retryable) break;
      if (['expired', 'rejected'].includes(error.code)) removeRun(owner, save);
    }
  }
  return verified;
}

interface PracticeTee {
  seed: string;
  holeIndex: number;
}
function isPracticeTee(tee: PracticeTee | null) {
  return (
    !!tee &&
    typeof tee.seed === 'string' &&
    tee.seed.length > 0 &&
    Number.isSafeInteger(tee.holeIndex) &&
    tee.holeIndex >= 0
  );
}
export function getLastPracticeTee(owner: ChainOwner): PracticeTee | null {
  const tee = get<PracticeTee>(`${slot(owner, 'practice')}:last-tee`);
  return isPracticeTee(tee) ? tee : null;
}
export function rememberLastPracticeTee(owner: ChainOwner, seed: string, holeIndex: number): void {
  const tee = { seed, holeIndex };
  if (!isPracticeTee(tee)) throw new Error('This practice tee is unavailable.');
  put(`${slot(owner, 'practice')}:last-tee`, tee);
}

interface Best {
  baskets: number;
  aces: number;
}
export function getPracticeBest(owner: ChainOwner): Best | null {
  const best = get<Best>(`${slot(owner, 'practice')}:best`);
  return best &&
    Number.isSafeInteger(best.baskets) &&
    Number.isSafeInteger(best.aces) &&
    best.baskets >= best.aces &&
    best.aces >= 0
    ? best
    : null;
}
export function recordPracticeBest(owner: ChainOwner, baskets: number, aces: number) {
  const previous = getPracticeBest(owner);
  if (!Number.isSafeInteger(baskets) || !Number.isSafeInteger(aces) || aces < 0 || baskets < aces) {
    throw new Error('Invalid practice score.');
  }
  if (
    previous &&
    (previous.baskets > baskets || (previous.baskets === baskets && previous.aces >= aces))
  )
    return previous;
  const best = { baskets, aces };
  put(`${slot(owner, 'practice')}:best`, best);
  return best;
}
export function loadChainBoard(owner: ChainOwner, challengeId?: string) {
  return arcadeRequest<ChainBoard>({
    action: 'board',
    ...scope(owner),
    ...(challengeId ? { challengeId } : {}),
  });
}
export async function loadLeaderShot(owner: ChainOwner, save: ChainSave, holeIndex: number) {
  if (!save.ticket || save.mode !== 'daily') return null;
  const replay = await arcadeRequest<ChainLeaderShot | null>(
    {
      action: 'leaderShot',
      ...scope(owner),
      challengeId: save.ticket.challengeId,
      holeIndex,
    },
    undefined,
    true,
  );
  if (
    !replay ||
    replay.challengeId !== save.ticket.challengeId ||
    replay.seed !== save.seed ||
    replay.rulesetVersion !== CHAIN_RULESET ||
    !isChainShot(replay.shot) ||
    !Number.isSafeInteger(replay.holeIndex) ||
    replay.holeIndex < 0 ||
    replay.holeIndex > holeIndex
  )
    return null;
  return {
    owner: replay.displayName,
    holeIndex: replay.holeIndex,
    command: replay.shot,
    seed: replay.seed,
  };
}
