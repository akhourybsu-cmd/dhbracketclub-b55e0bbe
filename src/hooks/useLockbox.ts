import { VAULTBOUND } from '@/lib/lockbox/brand';
import { useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { Tables } from '@/integrations/supabase/types';
import { useAuth } from '@/contexts/AuthContext';
import { useClub } from '@/contexts/ClubContext';
import { QUERY_TIMEOUT_MS, withTimeout } from '@/lib/asyncGuards';
import {
  BASE_CRACK_POINTS,
  getEfficiencyBonus,
  getDefensePoints,
  sortCracksForBest,
  BEST_CRACK_BONUS,
} from '@/lib/lockboxScoring';
import type { CellType } from '@/lib/lockboxMazes';

type Day = Tables<'lockbox_weeks'> & { round_date: string; server_now: string };
export type ClubLock = Omit<Tables<'lockbox_locks'>, 'maze_grid'> & { maze_grid: CellType[][] | null };
export type Guess = Tables<'lockbox_guesses'> & { mine_index: number | null };
type Rival = {
  id: string;
  user_id: string;
  profiles: { display_name: string | null };
  closed: boolean;
  ends_at: string;
  server_now: string;
  maze_grid: CellType[][] | null;
  attempt: Tables<'lockbox_attempts'> | null;
  guesses: Guess[];
};
type Submission = {
  lockId: string;
  ownerId: string;
  turn: number;
  phase: 'number' | 'color' | 'maze';
  guessValue: string;
};
type Feedback = { correct: boolean; replayed: boolean; mine: number | null };

type Response<T> = { data: T; error: { message: string; code?: string } | null };
async function read<T>(request: PromiseLike<Response<T>>) {
  const { data, error } = await withTimeout(request, QUERY_TIMEOUT_MS, 'Club vaults');
  if (error?.code === 'PGRST202' || error?.code === '42883') {
    throw new Error('Club vaults are waiting for a server update. Please try again later.');
  }
  if (error) throw new Error(error.message || 'Could not reach club vaults.');
  return data;
}

function rpc<T>(action: 'day' | 'own' | 'seal' | 'rival' | 'guess', args: Record<string, unknown>) {
  // Isolate the RPC type boundary until the project's generated types refresh.
  const client = supabase as unknown as {
    rpc: (name: string, args: Record<string, unknown>) => PromiseLike<Response<T>>;
  };
  return read(client.rpc('lockbox_' + action + '_v1', args));
}

const useScope = () => {
  const { club } = useClub();
  const { user } = useAuth();
  return { clubId: club?.id, userId: user?.id, key: ['lockbox', club?.id, user?.id] as const };
};

export function formatLockDay(day: Pick<Day, 'year' | 'week_number'>) {
  // Historical rounds originally started at midnight UTC. The calendar
  // identifier is stable even when the label is read outside Eastern time.
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(
    new Date(Date.UTC(day.year, 0, day.week_number)),
  );
}

function useAtClose(data: Pick<Day, 'ends_at' | 'server_now'> | undefined, refetch: () => unknown) {
  useEffect(() => {
    if (!data) return;
    const ms = Date.parse(data.ends_at) - Date.parse(data.server_now);
    if (!(ms > 0)) return;
    const timer = window.setTimeout(() => void refetch(), ms + 100);
    return () => window.clearTimeout(timer);
  }, [data, refetch]);
}

export function useCurrentDay() {
  const { key, clubId, userId } = useScope();
  const result = useQuery({
    queryKey: [...key, 'day'],
    enabled: !!clubId && !!userId,
    queryFn: () => rpc<Day>('day', { p_club: clubId }),
    refetchOnWindowFocus: 'always',
    refetchOnMount: 'always',
    retry: false,
  });
  useAtClose(result.data, result.refetch);
  return result;
}

export function useMyLock(dayId?: string) {
  const { key, clubId, userId } = useScope();
  return useQuery({
    queryKey: [...key, 'mine', dayId],
    enabled: !!clubId && !!userId && !!dayId,
    queryFn: () => rpc<ClubLock | null>('own', { p_club: clubId, p_day: dayId }),
    retry: false,
  });
}

async function notify(clubId: string, userId: string, target?: string) {
  const { data } = await supabase.from('profiles').select('display_name').eq('id', userId).single();
  const name = data?.display_name || 'A club member';
  const { error } = await supabase.functions.invoke('send-push-notification', {
    body: {
      type: 'lockbox',
      club_id: clubId,
      sender_user_id: userId,
      target_user_id: target,
      title: target ? `${VAULTBOUND.name} · Your lock was cracked!` : `${VAULTBOUND.name} · New club lock`,
      message: target ? name + ' cracked your lock.' : name + ' sealed a new lock. Can you open it?',
      url: '/vaultbound?mode=club&tab=' + (target ? 'board' : 'crack'),
    },
  });
  if (error) throw error;
}

export function useCreateLock() {
  const { key, clubId, userId } = useScope();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (params: {
      week_id: string;
      number_code: string;
      color_code: string;
      maze_grid: CellType[][];
    }) =>
      rpc<boolean>('seal', {
        p_club: clubId,
        p_day: params.week_id,
        p_digits: params.number_code,
        p_colors: params.color_code,
        p_grid: params.maze_grid,
      }),
    onSuccess: (created) => {
      if (created && clubId && userId)
        void notify(clubId, userId).catch(() => console.warn('Club lock notification unavailable'));
    },
    onSettled: () => qc.invalidateQueries({ queryKey: key }),
  });
}

// Reuse the leaderboard's sanitized club metadata for the rival picker.
const summaryFields =
  'id, user_id, week_id, is_cracked, created_at, profiles:user_id(display_name,avatar_url)';
export function useAllDayLocks(dayId?: string) {
  const { key, clubId } = useScope();
  return useQuery({
    queryKey: [...key, 'locks', dayId],
    enabled: !!clubId && !!dayId,
    queryFn: async () =>
      (await read(
        supabase.from('lockbox_locks').select(summaryFields).eq('club_id', clubId!).eq('week_id', dayId!),
      )) ?? [],
  });
}

function useAllDayAttempts(dayId?: string) {
  const { key, clubId } = useScope();
  return useQuery({
    queryKey: [...key, 'attempts', dayId],
    enabled: !!clubId && !!dayId,
    queryFn: async () =>
      (await read(
        supabase
          .from('lockbox_attempts')
          .select('*, profiles:attacker_id(display_name,avatar_url), lockbox_locks!inner(week_id)')
          .eq('club_id', clubId!)
          .eq('lockbox_locks.week_id', dayId!),
      )) ?? [],
  });
}

export function useDayLocks(dayId?: string) {
  const { userId } = useScope();
  const locks = useAllDayLocks(dayId);
  const attempts = useAllDayAttempts(dayId);
  return {
    data: locks.data
      ?.filter((lock) => lock.user_id !== userId)
      .map((lock) => ({
        ...lock,
        myAttempt: attempts.data?.find((a) => a.lock_id === lock.id && a.attacker_id === userId) ?? null,
      })),
    error: locks.error ?? attempts.error,
    isLoading: locks.isLoading || attempts.isLoading,
    refetch: () => Promise.all([locks.refetch(), attempts.refetch()]),
  };
}

export function useRivalLock(id?: string) {
  const { key, clubId, userId } = useScope();
  const result = useQuery({
    queryKey: [...key, 'rival', id],
    enabled: !!clubId && !!userId && !!id,
    queryFn: () => rpc<Rival>('rival', { p_club: clubId, p_lock: id }),
    retry: false,
    refetchOnWindowFocus: 'always',
    refetchOnMount: 'always',
  });
  useAtClose(result.data, result.refetch);
  return result;
}

export function useSubmitGuess() {
  const { key, clubId, userId } = useScope();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (params: Submission) =>
      rpc<Feedback>('guess', {
        p_club: clubId,
        p_lock: params.lockId,
        p_turn: params.turn,
        p_phase: params.phase,
        p_guess: params.guessValue,
      }),
    onSuccess: (feedback, params) => {
      if (feedback.correct && !feedback.replayed && params.phase === 'maze' && clubId && userId) {
        void notify(clubId, userId, params.ownerId).catch(() =>
          console.warn('Club lock notification unavailable'),
        );
      }
    },
    onSettled: () => qc.invalidateQueries({ queryKey: key }),
  });
}

export function useDayScores(dayId?: string) {
  const { key, clubId } = useScope();
  return useQuery({
    queryKey: [...key, 'scores', dayId],
    enabled: !!dayId && !!clubId,
    queryFn: async () =>
      (await read(
        supabase
          .from('lockbox_scores')
          .select('*, profiles:user_id(display_name, avatar_url)')
          .eq('club_id', clubId!)
          .eq('week_id', dayId!)
          .order('rank', { ascending: true }),
      )) ?? [],
  });
}

export function usePastDays() {
  const { key, clubId } = useScope();
  return useQuery({
    queryKey: [...key, 'past'],
    enabled: !!clubId,
    refetchOnMount: 'always',
    queryFn: async () =>
      (await read(
        supabase
          .from('lockbox_weeks')
          .select('*')
          .eq('club_id', clubId!)
          .eq('status', 'complete')
          .order('ends_at', { ascending: false })
          .limit(30),
      )) ?? [],
  });
}

export function usePlayerStats(userId?: string) {
  const { key, clubId } = useScope();
  return useQuery({
    queryKey: [...key, 'stats', userId],
    enabled: !!clubId && !!userId,
    queryFn: async () => {
      const [scores, solved, locks] = await Promise.all([
        read(
          supabase
            .from('lockbox_scores')
            .select('*')
            .eq('club_id', clubId!)
            .eq('user_id', userId!)
            .order('created_at', { ascending: false }),
        ),
        read(
          supabase
            .from('lockbox_attempts')
            .select('total_attempts')
            .eq('club_id', clubId!)
            .eq('attacker_id', userId!)
            .eq('is_solved', true),
        ),
        read(
          supabase
            .from('lockbox_locks')
            .select('week_id,is_cracked')
            .eq('club_id', clubId!)
            .eq('user_id', userId!),
        ),
      ]);
      const ledger = scores ?? [];
      const attempts = (solved ?? []).map((a) => a.total_attempts);
      return {
        totalPoints: ledger.reduce((n, s) => n + s.total_points, 0),
        crackPoints: ledger.reduce((n, s) => n + s.crack_points, 0),
        defensePoints: ledger.reduce((n, s) => n + s.defense_points, 0),
        dailyWins: ledger.filter((s) => s.rank === 1).length,
        topThree: ledger.filter((s) => s.rank != null && s.rank <= 3).length,
        locksCracked: attempts.length,
        locksDefended: (locks ?? []).filter(
          (l) => !l.is_cracked && ledger.some((s) => s.week_id === l.week_id),
        ).length,
        totalLocks: locks?.length ?? 0,
        avgAttempts: attempts.length
          ? Math.round((attempts.reduce((n, t) => n + t, 0) / attempts.length) * 10) / 10
          : 0,
        bestCrack: attempts.length ? Math.min(...attempts) : 0,
        daysPlayed: ledger.length,
        placements: ledger.slice(0, 10),
      };
    },
  });
}

export function useComputedLeaderboard(dayId?: string) {
  const allLocks = useAllDayLocks(dayId);
  const allAttempts = useAllDayAttempts(dayId);
  const scores = useDayScores(dayId);
  const leaderboard = (() => {
    if (scores.data && scores.data.length > 0) return null;

    const locks = allLocks.data || [];
    const attempts = allAttempts.data || [];
    if (locks.length === 0) return [];

    const players = new Map<
      string,
      {
        userId: string;
        name: string;
        avatar: string | null;
        crackPts: number;
        defensePts: number;
        locksCracked: number;
        totalAttempts: number;
        solves: number;
      }
    >();

    const ensurePlayer = (id: string, name: string, avatar: string | null) => {
      if (!players.has(id)) {
        players.set(id, {
          userId: id,
          name,
          avatar,
          crackPts: 0,
          defensePts: 0,
          locksCracked: 0,
          totalAttempts: 0,
          solves: 0,
        });
      }
      return players.get(id)!;
    };

    for (const lock of locks) {
      ensurePlayer(lock.user_id, lock.profiles?.display_name || 'Player', lock.profiles?.avatar_url);
      const lockSolves = attempts.filter((a) => a.lock_id === lock.id && a.is_solved);
      const bestCrackAttempts =
        lockSolves.length > 0 ? Math.min(...lockSolves.map((a) => a.total_attempts)) : null;
      const defPts = getDefensePoints(lock.is_cracked, bestCrackAttempts);
      players.get(lock.user_id)!.defensePts += defPts;
    }

    for (const lock of locks) {
      const lockSolves = attempts.filter((a) => a.lock_id === lock.id && a.is_solved);

      for (const a of lockSolves) {
        const p = ensurePlayer(a.attacker_id, a.profiles?.display_name || 'Player', a.profiles?.avatar_url);
        p.crackPts += BASE_CRACK_POINTS + getEfficiencyBonus(a.total_attempts);
        p.locksCracked++;
        p.totalAttempts += a.total_attempts;
        p.solves++;
      }

      if (lockSolves.length > 0) {
        const sorted = sortCracksForBest(lockSolves);
        if (sorted.length > 0) {
          const p = players.get(sorted[0].attacker_id);
          if (p) p.crackPts += BEST_CRACK_BONUS;
        }
      }
    }

    return Array.from(players.values())
      .map((p) => ({
        ...p,
        totalPts: p.crackPts + p.defensePts,
        avgAttempts: p.solves > 0 ? Math.round((p.totalAttempts / p.solves) * 10) / 10 : 0,
      }))
      .sort((a, b) => {
        if (b.totalPts !== a.totalPts) return b.totalPts - a.totalPts;
        if (b.locksCracked !== a.locksCracked) return b.locksCracked - a.locksCracked;
        return (
          a.totalAttempts / (a.solves || 1) - b.totalAttempts / (b.solves || 1) ||
          a.userId.localeCompare(b.userId)
        );
      });
  })();

  return {
    data: leaderboard,
    formalScores: scores.data,
    locks: allLocks.data,
    attempts: allAttempts.data,
    error: allLocks.error ?? allAttempts.error ?? scores.error,
    isLoading: allLocks.isLoading || allAttempts.isLoading,
  };
}
