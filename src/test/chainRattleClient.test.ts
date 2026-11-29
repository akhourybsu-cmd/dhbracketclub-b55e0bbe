import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  ChainSession,
  ChainReceipt,
} from '../../supabase/functions/_shared/arcade/chainContracts';
import {
  CHAIN_RULESET,
  replayChainShots,
  type ChainShot,
} from '../../supabase/functions/_shared/arcade/chainRattle';
import { ArcadeError, arcadeRequest } from '@/lib/arcade/client';
import {
  appendChainShot,
  clearChainSave,
  easternDay,
  getLastPracticeTee,
  getPracticeBest,
  loadChainBoard,
  loadLeaderShot,
  readChainSave,
  recordPracticeBest,
  rememberLastPracticeTee,
  retryPendingChainSaves,
  savedFlightProfile,
  settleDaily,
  startDaily,
  startPractice,
  syncDaily,
} from '@/lib/arcade/chainRattleClient';

vi.mock('@/lib/arcade/client', () => ({
  arcadeClientBuild: 'test',
  arcadeRequest: vi.fn(),
  ArcadeError: class ArcadeError extends Error {
    constructor(
      readonly code: string,
      message: string,
      readonly retryable: boolean,
    ) {
      super(message);
    }
  },
}));
const owner = { userId: 'member', clubId: 'club' };
const other = { ...owner, userId: 'other' };
const day = '2026-11-28';
const ticket: ChainSession = {
  clubId: owner.clubId,
  gameKey: 'chain-rattle',
  rulesetVersion: CHAIN_RULESET,
  runId: 'run',
  seed: 'first-course',
  challengeId: 'challenge',
  courseDate: day,
  startedAt: '2026-11-29T04:50:00Z',
  expiresAt: '2026-11-29T07:50:00Z',
  acceptedShots: 0,
  checkpoint: null,
  status: 'started',
  result: null,
};
const receipt: ChainReceipt = {
  status: 'verified',
  baskets: 0,
  aces: 0,
  shots: 5,
  holeIndex: 0,
  isPersonalBest: true,
  rank: 3,
  previousRank: null,
  rankChange: null,
  personalBest: { baskets: 0, aces: 0 },
  leaderboard: {
    period: 'today',
    challengeId: 'challenge',
    courseDate: day,
    entries: [],
    totalMembers: 0,
    personalBest: null,
  },
};
const shot: ChainShot = [300, 15, 1];
const invoke = vi.mocked(arcadeRequest);
beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
});
afterEach(() => vi.restoreAllMocks());

describe('Chain Rattle client', () => {
  it('retains the original start request after a lost response, pins the day, and resumes without a new ticket', async () => {
    invoke
      .mockRejectedValueOnce(new ArcadeError('unavailable', 'Disconnected', true))
      .mockResolvedValueOnce(ticket);
    await expect(startDaily(owner)).rejects.toThrow('Disconnected');
    const saved = await startDaily(owner);
    expect(invoke.mock.calls[0][0].requestId).toEqual(invoke.mock.calls[1][0].requestId);
    expect(saved.ticket?.challengeDate).toBe(day);
    expect((await startDaily(owner)).id).toBe('run');
    expect(invoke).toHaveBeenCalledTimes(2);
  });

  it('records the throw before flight and restores exactly that lie after a reload without a network request', () => {
    const tee = startPractice(owner, 'saved-course', 5);
    const release = appendChainShot(owner, tee, shot);
    const loaded = readChainSave(owner, 'practice')!;
    expect(loaded).toEqual(release);
    expect(replayChainShots(loaded.seed, loaded.shots, loaded.startHole)).toEqual(
      replayChainShots('saved-course', [shot], 5),
    );
    expect(() => appendChainShot(owner, tee, shot)).toThrow(/another window/);
    expect(() => appendChainShot(owner, release, [361, 11, 1])).toThrow('Invalid throw');
    expect(readChainSave(other, 'practice')).toBeNull();
    expect(readChainSave({ ...owner, clubId: 'other-club' }, 'practice')).toBeNull();
    expect(readChainSave(owner, 'daily')).toBeNull();
    expect(invoke).not.toHaveBeenCalled();
  });

  it('refuses a throw whose recording cannot be committed without consuming it', () => {
    const save = startPractice(owner, 'seed');
    const real = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (key, value) {
      if (!key.includes(':batch:')) throw new Error('quota');
      real.call(this, key, value);
    });
    expect(() => appendChainShot(owner, save, shot)).toThrow(/storage/i);
    expect(readChainSave(owner, 'practice')?.shots).toEqual([]);
  });

  it('reopens the Practice disc used at the first tee and preserves the original flight for old and ranked recordings', () => {
    const legacy = startPractice(owner, 'orchard-practice');
    expect(savedFlightProfile(readChainSave(owner, 'practice')!)).toBe('standard');
    const bagChoice = { id: 'windfall', profile: 'touch' } as const;
    const next = startPractice(owner, 'orchard-practice', 0, bagChoice);
    appendChainShot(owner, next, [325, 79, 1]);
    const resumed = readChainSave(owner, 'practice')!;
    expect(resumed.practiceDisc).toEqual(bagChoice);
    expect(savedFlightProfile(resumed)).toBe('touch');
    expect(savedFlightProfile({ ...resumed, mode: 'daily' })).toBe('standard');
    expect(legacy.practiceDisc).toBeUndefined();
  });

  it('retries identical lost batches and accepts a single verified receipt', async () => {
    invoke.mockResolvedValueOnce(ticket);
    let save = await startDaily(owner);
    for (let i = 0; i < 5; i++) save = appendChainShot(owner, save, shot);
    invoke.mockRejectedValueOnce(new ArcadeError('unavailable', 'Lost receipt', true));
    await expect(settleDaily(owner, save)).rejects.toThrow('Lost receipt');
    expect(readChainSave(owner, 'daily')?.shots).toHaveLength(5);
    invoke.mockResolvedValueOnce({
      ...ticket,
      result: receipt,
      acceptedShots: 5,
      status: 'verified',
    });
    const reopened = await settleDaily(owner, readChainSave(owner, 'daily')!);
    expect(invoke.mock.calls[1][0]).toEqual(invoke.mock.calls[2][0]);
    expect(invoke.mock.calls[2][0]).toMatchObject({
      action: 'shots',
      offset: 0,
      runId: 'run',
      shots: save.shots,
    });
    expect(invoke.mock.calls[2][0]).not.toHaveProperty('score');
    expect((await settleDaily(owner, reopened)).receipt).toEqual(receipt);
    expect(invoke).toHaveBeenCalledTimes(3);
  });

  it('sends long recordings in bounded batches and persists the accepted offset', async () => {
    invoke.mockResolvedValueOnce(ticket);
    let save = await startDaily(owner);
    for (let i = 0; i < 64; i++) save = appendChainShot(owner, save, shot);
    invoke
      .mockResolvedValueOnce({ ...ticket, acceptedShots: 32 })
      .mockRejectedValueOnce(new ArcadeError('unavailable', 'Offline', true));
    await expect(syncDaily(owner, save)).rejects.toThrow('Offline');
    const loaded = readChainSave(owner, 'daily')!;
    expect(loaded.shots).toEqual(save.shots);
    invoke.mockResolvedValueOnce({ ...ticket, acceptedShots: 64 });
    await syncDaily(owner, loaded);
    expect(
      invoke.mock.calls.slice(1).map(([body]) => [body.offset, (body.shots as unknown[]).length]),
    ).toEqual([
      [0, 32],
      [32, 32],
      [32, 32],
    ]);
  });

  it('keeps a pending finished ticket across a new daily and recovers its receipt without replacing the active course', async () => {
    invoke.mockResolvedValueOnce(ticket);
    let first = await startDaily(owner);
    for (let i = 0; i < 5; i++) first = appendChainShot(owner, first, shot);
    invoke.mockRejectedValueOnce(new ArcadeError('unavailable', 'Disconnected', true));
    await expect(settleDaily(owner, first)).rejects.toThrow();
    clearChainSave(owner, first);
    invoke.mockResolvedValueOnce({
      ...ticket,
      runId: 'run-two',
      challengeId: 'tomorrow',
      courseDate: '2026-11-29',
    });
    await startDaily(owner);
    invoke.mockResolvedValueOnce({
      ...ticket,
      acceptedShots: 5,
      result: receipt,
      status: 'verified',
    });
    await retryPendingChainSaves(owner);
    expect(invoke.mock.lastCall?.[0]).toMatchObject({ action: 'shots', runId: 'run' });
    expect(readChainSave(owner, 'daily')?.ticket?.challengeId).toBe('tomorrow');
    expect(Object.keys(localStorage).filter((k) => k.endsWith(':run:run'))).toEqual([]);
  });

  it('keeps expired play local and rejects a session belonging to another club', async () => {
    invoke.mockResolvedValueOnce(ticket);
    const save = appendChainShot(owner, await startDaily(owner), shot);
    invoke.mockResolvedValueOnce({ ...ticket, status: 'expired' });
    await expect(settleDaily(owner, save)).rejects.toMatchObject({
      code: 'expired',
      retryable: false,
    });
    expect(readChainSave(owner, 'daily')?.receipt).toBeUndefined();
    invoke.mockResolvedValueOnce({ ...ticket, clubId: 'elsewhere' });
    await expect(settleDaily(owner, save)).rejects.toMatchObject({ code: 'different_session' });
  });

  it('remembers the original last tee across a fresh Daily only for its member and club', async () => {
    rememberLastPracticeTee(owner, 'last-daily-seed', 17);
    invoke.mockResolvedValueOnce(ticket);
    await startDaily(owner);
    expect(getLastPracticeTee(owner)).toEqual({ seed: 'last-daily-seed', holeIndex: 17 });
    expect(getLastPracticeTee(other)).toBeNull();
    expect(getLastPracticeTee({ ...owner, clubId: 'another-park' })).toBeNull();
    expect(() => rememberLastPracticeTee(owner, 'seed', -1)).toThrow('unavailable');
    expect(getLastPracticeTee(owner)?.holeIndex).toBe(17);
  });

  it('ranks practice by baskets then aces without mixing club/member records', () => {
    expect(recordPracticeBest(owner, 8, 1)).toEqual({ baskets: 8, aces: 1 });
    expect(recordPracticeBest(owner, 8, 2)).toEqual({ baskets: 8, aces: 2 });
    expect(recordPracticeBest(owner, 9, 0)).toEqual({ baskets: 9, aces: 0 });
    expect(recordPracticeBest(owner, 8, 4)).toEqual({ baskets: 9, aces: 0 });
    expect(getPracticeBest(other)).toBeNull();
    expect(getPracticeBest({ ...owner, clubId: 'club-two' })).toBeNull();
    expect(invoke).not.toHaveBeenCalled();
  });

  it('uses the pinned course and re-reads the current leader, including a shared earlier tee and an empty board', async () => {
    invoke.mockResolvedValueOnce(ticket);
    const save = await startDaily(owner);
    const replay = {
      challengeId: 'challenge',
      courseDate: day,
      seed: save.seed,
      rulesetVersion: CHAIN_RULESET,
      holeIndex: 2,
      shot,
      displayName: 'Sky',
      isMe: false,
    };
    invoke
      .mockResolvedValueOnce(replay)
      .mockResolvedValueOnce({ ...replay, holeIndex: 4, displayName: 'Ash' })
      .mockResolvedValueOnce(null);
    expect(await loadLeaderShot(owner, save, 4)).toMatchObject({
      owner: 'Sky',
      holeIndex: 2,
      command: shot,
    });
    expect(await loadLeaderShot(owner, save, 4)).toMatchObject({ owner: 'Ash', holeIndex: 4 });
    expect(await loadLeaderShot(owner, save, 4)).toBeNull();
    expect(invoke.mock.lastCall?.[0]).toMatchObject({
      action: 'leaderShot',
      challengeId: 'challenge',
      holeIndex: 4,
    });
    invoke.mockResolvedValueOnce(receipt.leaderboard);
    expect(await loadChainBoard(owner, 'challenge')).toEqual(receipt.leaderboard);
    expect(invoke.mock.lastCall?.[0]).not.toHaveProperty('requestId');
  });

  it('labels dates at Eastern midnight and across both daylight-saving changes', () => {
    expect(
      [
        '2026-03-08T04:59:59Z',
        '2026-03-08T05:00:00Z',
        '2026-03-09T04:00:00Z',
        '2026-11-01T03:59:59Z',
        '2026-11-01T04:00:00Z',
        '2026-11-02T05:00:00Z',
      ].map((value) => easternDay(new Date(value))),
    ).toEqual(['2026-03-07', '2026-03-08', '2026-03-09', '2026-10-31', '2026-11-01', '2026-11-02']);
  });
});
