import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useClub } from '@/contexts/ClubContext';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { withTimeout, QUERY_TIMEOUT_MS, HYDRATE_TIMEOUT_MS } from '@/lib/asyncGuards';
import { pickemGameIsOpen, pickemGameLockAt } from '../../supabase/functions/_shared/chainGameRules';

export type NflTeam = {
  id: string;
  abbr: string;
  name: string;
  city: string;
  conference: 'AFC' | 'NFC';
  division: 'North' | 'South' | 'East' | 'West';
  primary_color: string | null;
  logo_url: string | null;
};

export type NflSeason = {
  id: string;
  year: number;
  name: string;
  status: 'upcoming' | 'active' | 'complete';
  current_week: number;
  starts_at: string;
  ends_at: string;
  pick_lock_minutes: number;
  hide_unresolved_future_weeks: boolean;
  visible_week_window: number | null;
  require_finalized_schedule: boolean;
};

export type NflWeek = {
  id: string;
  season_id: string;
  week_number: number;
  label: string;
  starts_at: string;
  ends_at: string;
  status: 'upcoming' | 'open' | 'partially_locked' | 'closed' | 'scored';
  featured_game_id: string | null;
};

export type NflGame = {
  id: string;
  season_id: string;
  week_id: string;
  away_team_id: string;
  home_team_id: string;
  kickoff_at: string;
  chain_lock_at?: string | null;
  crazy_chain_lock_at?: string | null;
  /** Commissioner override: while in the future, picks reopen for this matchup. */
  pickem_unlock_until?: string | null;
  status: 'scheduled' | 'live' | 'final';
  away_score: number | null;
  home_score: number | null;
  winner_team_id: string | null;
  away_team?: NflTeam;
  home_team?: NflTeam;
};

export type NflPick = {
  id: string;
  user_id: string;
  game_id: string;
  week_id: string;
  season_id: string;
  picked_team_id: string;
  is_correct: boolean | null;
  points_awarded: number;
};

export type NflPickInsight = {
  game_id: string;
  total_picks: number;
  team_counts: Record<string, number>;
};

export type NflWeeklyStanding = {
  id: string;
  user_id: string;
  week_id: string;
  season_id: string;
  correct_picks: number;
  total_picks: number;
  accuracy: number;
  tiebreak_delta: number | null;
  rank: number | null;
  profiles?: { display_name: string; avatar_url: string | null };
};

export type NflSeasonStanding = {
  id: string;
  user_id: string;
  season_id: string;
  total_correct: number;
  total_picked: number;
  accuracy: number;
  weekly_wins: number;
  avg_weekly_rank: number | null;
  rank: number | null;
  profiles?: { display_name: string; avatar_url: string | null };
};

export type NflWeeklyLeader = NflWeeklyStanding & {
  week: Pick<NflWeek, 'week_number' | 'label' | 'status'>;
};

export type NflTeamRecord = {
  team_id: string;
  season_id: string;
  wins: number;
  losses: number;
  ties: number;
  games_played: number;
  point_diff_avg: number;
  /** Newest-left up to 5 chars: "WWLWL". May be null if no completed games. */
  recent_form: string | null;
};

/** Platform admins and owners can see commissioner-only Pick'em controls. */
export function usePickemAdmin() {
  const { user } = useAuth();
  const query = useQuery({
    queryKey: ['nfl-commissioner', user?.id],
    enabled: !!user,
    staleTime: 60_000,
    queryFn: async ({ signal }) => Boolean(await nflData(supabase.from('user_roles')
      .select('role').eq('user_id', user!.id).in('role', ['admin', 'owner']).limit(1).abortSignal(signal).maybeSingle())),
  });
  return { isAdmin: query.data === true, loading: query.isLoading };
}

/** Ranked weeks shared in chat can refer to an earlier season. */
export function useActiveSeason(linkedWeek?: { id: string; number: number } | null) {
  const query = useNflQuery(['season', linkedWeek?.id, linkedWeek?.number.toString()], true, async signal => {
    if (linkedWeek) {
      if (!linkedWeek.id || !Number.isInteger(linkedWeek.number) || linkedWeek.number < 1) return null;
      const week = await nflData(supabase.from('nfl_weeks')
        .select('nfl_seasons!nfl_weeks_season_id_fkey(*)')
        .eq('id', linkedWeek.id).eq('week_number', linkedWeek.number).abortSignal(signal).maybeSingle());
      return week?.nfl_seasons ?? null;
    }
    for (const status of ['active', 'upcoming']) {
      const season = await nflData(supabase.from('nfl_seasons').select('*').eq('status', status)
        .order('year', { ascending: false }).limit(1).abortSignal(signal).maybeSingle());
      if (season) return season;
    }
    return null;
  });
  return { season: (query.data ?? null) as NflSeason | null, loading: query.isLoading, error: query.error?.message ?? null, refetch: query.refetch };
}

/* The league roster is shared across weeks. */
export function useTeams() {
  const query = useQuery({
    queryKey: ['nfl-teams'],
    staleTime: 60 * 60_000,
    queryFn: ({ signal }) => nflData(supabase.from('nfl_teams').select('*').order('abbr').abortSignal(signal)),
  });
  return { teams: (query.data ?? []) as NflTeam[], loading: query.isLoading, error: query.error?.message ?? null, refetch: query.refetch };
}

/* All weeks for a season */
export function useSeasonWeeks(seasonId?: string) {
  const query=useNflQuery(['weeks',seasonId],!!seasonId,async signal=>
    nflData(supabase.from('nfl_weeks').select('*').eq('season_id',seasonId!).order('week_number').abortSignal(signal)));
  return {weeks:(query.data || []) as NflWeek[],loading:query.isLoading,error:query.error?.message || null,refetch:query.refetch};
}

/* Current week (matches season.current_week) */
export function useCurrentWeek(season?: NflSeason | null) {
  const query = useNflQuery(['current-week', season?.id, season?.current_week.toString()], !!season, async signal => {
    if (!season) return null;
    return nflData(supabase.from('nfl_weeks').select('*')
      .eq('season_id', season.id).eq('week_number', season.current_week).abortSignal(signal).maybeSingle());
  });
  return { week: (query.data ?? null) as NflWeek | null, loading: query.isLoading, error: query.error?.message ?? null, refetch: query.refetch };
}

/* Games for a specific week, with team objects joined */
async function nflData<T>(request: PromiseLike<{data:T;error:{message:string}|null}>): Promise<T> {
  const {data,error}=await withTimeout(request,QUERY_TIMEOUT_MS,'NFL data');
  if(error) throw new Error(error.message);
  return data;
}
function useNflQuery<T>(key: (string | undefined)[], enabled: boolean, load: (signal: AbortSignal, clubId: string) => Promise<T>) {
  const { club } = useClub();
  return useQuery({
    queryKey: ['nfl-live', club?.id, ...key],
    enabled: !!club && enabled,
    retry: 1,
    staleTime: 15_000,
    refetchInterval: 30_000,
    queryFn: ({ signal }) => {
      if (!club) throw new Error('Select a club to open the NFL Game Center.');
      return withTimeout(load(signal, club.id), HYDRATE_TIMEOUT_MS, 'NFL refresh');
    },
  });
}
export function useWeekGames(weekId?: string) {
  const query=useNflQuery(['games',weekId],!!weekId,async signal=>{
    const [games,teams]=await Promise.all([
      nflData(supabase.from('nfl_games').select('*').eq('week_id',weekId!).order('kickoff_at').abortSignal(signal)),
      nflData(supabase.from('nfl_teams').select('*').abortSignal(signal)),
    ]);
    const teamMap=new Map((teams || []).map(team=>[team.id,team as NflTeam]));
    return (games || []).map(game=>({...game,away_team:teamMap.get(game.away_team_id),home_team:teamMap.get(game.home_team_id)})) as NflGame[];
  });
  return {games:query.data || [],loading:query.isLoading,error:query.error?.message || null,refetch:query.refetch};
}

export function useMyWeekPicks(weekId?: string) {
  const { user } = useAuth();
  const { club } = useClub();
  const cache = useQueryClient();
  const key = ['picks', weekId, user?.id];
  const query = useNflQuery(key, !!weekId && !!user, signal =>
    nflData(supabase.from('nfl_picks').select('*').eq('club_id', club!.id)
      .eq('week_id', weekId!).eq('user_id', user!.id).abortSignal(signal)));

  async function confirmPick(gameId: string, saved: NflPick | null) {
    const queryKey = ['nfl-live', club?.id, ...key];
    // A poll started before the write must not replace the server's receipt.
    await cache.cancelQueries({ queryKey, exact: true });
    cache.setQueryData<NflPick[]>(queryKey, current => {
      const others = (current || []).filter(pick => pick.game_id !== gameId);
      return saved ? [...others, saved] : others;
    });
    void cache.invalidateQueries({ queryKey: ['compete-nfl', club?.id, user?.id] });
  }
  return { picks: (query.data || []) as NflPick[], loading: query.isLoading, error: query.error?.message || null, refetch: query.refetch, confirmPick };
}

export function useMyTiebreaker(weekId?: string) {
  const { user } = useAuth();
  const { club } = useClub();
  const cache = useQueryClient();
  const key = ['tiebreaker', weekId, user?.id];
  const query = useNflQuery(key, !!weekId && !!user, signal =>
    nflData(supabase.from('nfl_tiebreakers').select('*').eq('club_id', club!.id)
      .eq('week_id', weekId!).eq('user_id', user!.id).abortSignal(signal).maybeSingle()));

  async function confirmTiebreaker(saved: NonNullable<typeof query.data>) {
    const queryKey = ['nfl-live', club?.id, ...key];
    await cache.cancelQueries({ queryKey, exact: true });
    cache.setQueryData(queryKey, saved);
  }
  return { tiebreaker: query.data || null, loading: query.isLoading, error: query.error?.message || null, refetch: query.refetch, confirmTiebreaker };
}

export function useWeekPickInsights(weekId?: string, revealed = false) {
  const query=useNflQuery(['insights',weekId],!!weekId && revealed,async (signal, clubId)=>{
    const rows=await nflData(supabase.from('nfl_picks').select('game_id,picked_team_id').eq('club_id', clubId).eq('week_id',weekId!).abortSignal(signal));
    const result=new Map<string,NflPickInsight>();
    for(const row of rows || []){
      const current=result.get(row.game_id) || {game_id:row.game_id,total_picks:0,team_counts:{}};
      current.total_picks++;current.team_counts[row.picked_team_id]=(current.team_counts[row.picked_team_id] || 0)+1;
      result.set(row.game_id,current);
    }
    return result;
  });
  return {insights:revealed?query.data || new Map<string,NflPickInsight>():new Map<string,NflPickInsight>(),loading:query.isLoading,refetch:query.refetch};
}

/* Save / upsert a pick */
export async function savePick(args: {
  club_id: string; user_id: string; game_id: string; week_id: string; season_id: string; picked_team_id: string;
}) {
  const { data, error } = await withTimeout(supabase.from('nfl_picks')
    .upsert(args, { onConflict: 'user_id,game_id' }).select().single(), QUERY_TIMEOUT_MS, 'Save pick');
  if (error || !data) throw new Error(error?.message || 'Pick was not confirmed.');
  return data;
}

export async function saveTiebreaker(args: {
  club_id: string; user_id: string; week_id: string; season_id: string; predicted_total: number;
}) {
  const { data, error } = await withTimeout(supabase.from('nfl_tiebreakers')
    .upsert(args, { onConflict: 'user_id,week_id' }).select().single(), QUERY_TIMEOUT_MS, 'Save tiebreaker');
  if (error || !data) throw new Error(error?.message || 'Tiebreaker was not confirmed.');
  return data;
}

/* Weekly standings (for a week) */
export function useWeeklyStandings(weekId?: string) {
  const query=useNflQuery(['weekly-standings',weekId],!!weekId,async (signal, clubId)=>{
    // Ties are common early in a season. Without the trailing sorts, tied rows
    // came back in arbitrary order and visibly reshuffled on every refresh.
    const rows=await nflData(supabase.from('nfl_weekly_standings').select('*').eq('club_id', clubId)
      .eq('week_id',weekId!).order('rank',{ascending:true,nullsFirst:false})
      .order('correct_picks',{ascending:false}).order('user_id').abortSignal(signal));
    if(!rows?.length) return [];
    const profiles=await nflData(supabase.from('profiles').select('id,display_name,avatar_url').in('id',rows.map(row=>row.user_id)).abortSignal(signal));
    return rows.map(row=>({...row,profiles:profiles?.find(profile=>profile.id===row.user_id)}));
  });
  return {standings:(query.data || []) as NflWeeklyStanding[],loading:query.isLoading,error:query.error?.message || null,refetch:query.refetch};
}

/** Rank-one finishers for every week with scored picks, newest week first. */
export function useSeasonWeeklyLeaders(seasonId?: string) {
  const query=useNflQuery(['weekly-leaders',seasonId],!!seasonId,async (signal, clubId)=>{
    const [rows,weeks]=await Promise.all([
      nflData(supabase.from('nfl_weekly_standings').select('*').eq('club_id', clubId)
        .eq('season_id',seasonId as string).eq('rank',1)
        .order('week_id').order('user_id').abortSignal(signal)),
      nflData(supabase.from('nfl_weeks').select('id,week_number,label,status')
        .eq('season_id',seasonId as string).order('week_number',{ascending:false}).abortSignal(signal)),
    ]);
    if(!rows?.length) return [];
    const userIds=[...new Set(rows.map(row=>row.user_id))];
    const profiles=await nflData(supabase.from('profiles').select('id,display_name,avatar_url').in('id',userIds).abortSignal(signal));
    const weekMap=new Map((weeks || []).map(week=>[week.id,week]));
    const profileMap=new Map((profiles || []).map(profile=>[profile.id,profile]));
    return rows
      .map(row=>({
        ...row,
        profiles:profileMap.get(row.user_id),
        week:weekMap.get(row.week_id),
      }))
      .filter((row): row is typeof row & { week: Pick<NflWeek, 'week_number' | 'label' | 'status'> } => Boolean(row.week))
      .sort((a,b)=>b.week.week_number-a.week.week_number || a.user_id.localeCompare(b.user_id));
  });
  return {leaders:(query.data || []) as NflWeeklyLeader[],loading:query.isLoading,error:query.error?.message || null,refetch:query.refetch};
}

export function useSeasonStandings(seasonId?: string) {
  const query=useNflQuery(['season-standings',seasonId],!!seasonId,async (signal, clubId)=>{
    // Stable tie ordering so the board does not reshuffle between refreshes.
    const rows=await nflData(supabase.from('nfl_season_standings').select('*').eq('club_id', clubId)
      .eq('season_id',seasonId!).order('rank',{ascending:true,nullsFirst:false})
      .order('total_correct',{ascending:false}).order('user_id').abortSignal(signal));
    if(!rows?.length) return [];
    const profiles=await nflData(supabase.from('profiles').select('id,display_name,avatar_url').in('id',rows.map(row=>row.user_id)).abortSignal(signal));
    return rows.map(row=>({...row,profiles:profiles?.find(profile=>profile.id===row.user_id)}));
  });
  return {standings:(query.data || []) as NflSeasonStanding[],loading:query.isLoading,error:query.error?.message || null,refetch:query.refetch};
}

export function useSeasonTeamRecords(seasonId?: string) {
  const { data, isLoading, refetch } = useNflQuery(['team-records', seasonId], !!seasonId, async signal => {
    const rows = await nflData(supabase.from('nfl_team_records').select('*').eq('season_id', seasonId!).abortSignal(signal));
    const records = new Map<string, NflTeamRecord>();
    for (const row of (rows ?? []) as NflTeamRecord[]) records.set(row.team_id, row);
    return records;
  });

  // Records derive from nfl_games. When a game flips to 'final', the view
  // updates automatically — but we still need a client-side trigger to
  // refetch. Listen on the underlying table.
  useEffect(() => {
    if (!seasonId) return;
    const ch = supabase.channel(`nfl-team-records-${seasonId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'nfl_games', filter: `season_id=eq.${seasonId}` },
        () => refetch())
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [seasonId, refetch]);

  return { records: data ?? new Map<string, NflTeamRecord>(), loading: isLoading, refetch };
}

/* Helpers */
export function deriveWeekStatus(
  games: NflGame[],
  persistedStatus?: NflWeek['status'],
  nowMs = Date.now(),
): NflWeek['status'] {
  if (persistedStatus === 'scored') return 'scored';
  if (games.length === 0) return 'upcoming';
  const editable = games.filter((game) => pickemGameIsOpen(game, nowMs)).length;
  if (editable === games.length) return 'open';
  return editable === 0 ? 'closed' : 'partially_locked';
}

// A commissioner can extend one matchup without changing the original frozen cutoff.
export function effectivePickDeadline(game: NflGame): number {
  const cutoff = pickemGameLockAt(game);
  const extension = Date.parse(game.pickem_unlock_until || '');
  return Number.isFinite(extension) ? Math.max(extension, Number.isFinite(cutoff) ? cutoff : -Infinity) : cutoff;
}

/**
 * Returns the next individual game deadline (or the last deadline when closed).
 * Returns null if there are no games yet.
 */
export function weekLockAt(games: NflGame[], _season?: NflSeason | null, nowMs = Date.now()): Date | null {
  const open=games.filter(game=>pickemGameIsOpen(game,nowMs)).map(effectivePickDeadline);
  if(open.length) return new Date(Math.min(...open));
  const valid=games.map(effectivePickDeadline).filter(Number.isFinite);
  return valid.length ? new Date(Math.max(...valid)) : null;
}
/** The week closes only when no matchup remains editable. */
export function isWeekLocked(games: NflGame[], _season?: NflSeason | null, nowMs = Date.now()): boolean {
  return games.length === 0 || !games.some(game=>pickemGameIsOpen(game,nowMs));
}
export function isGameLocked(game: NflGame, _games?: NflGame[], _season?: NflSeason | null, nowMs = Date.now()): boolean {
  return !pickemGameIsOpen(game,nowMs);
}
export function useWeekLock(games: NflGame[], season?: NflSeason | null) {
  const [now,setNow]=useState(Date.now);
  const lockAt = weekLockAt(games, season, now);
  const locked = isWeekLocked(games, season, now);
  const deadline = lockAt?.getTime();
  useEffect(() => {
    if (locked || deadline === undefined) return;
    const tick = () => setNow(Date.now());
    const timer = window.setTimeout(tick, Math.max(1, Math.min(30_000, deadline - Date.now())));
    window.addEventListener('focus', tick);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('focus', tick);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [deadline, locked, now]);
  return { lockAt, locked, now };
}



/** Delete a single pick (tap-to-unselect). */
export async function deleteMyPick(pick: NflPick, clubId: string) {
  const { data, error } = await withTimeout(supabase.from('nfl_picks').delete().eq('id', pick.id).eq('club_id', clubId)
    .eq('user_id', pick.user_id).eq('picked_team_id', pick.picked_team_id).select('id'),QUERY_TIMEOUT_MS,'Remove pick');
  if (error) throw error;
  if (!data?.length) throw new Error('This pick could not be removed. The game may have just locked.');
}

/**
 * Apply commissioner visibility rules to the week list for non-admins.
 * Admins always see everything.
 */
export function filterVisibleWeeks(
  weeks: NflWeek[],
  season: NflSeason | null,
  weekGameCounts: Record<string, number>,
  isAdmin: boolean,
): NflWeek[] {
  if (!season || isAdmin) return weeks;
  let list = [...weeks];

  if (season.require_finalized_schedule) {
    list = list.filter((w) => (weekGameCounts[w.id] ?? 0) > 0);
  }

  if (season.hide_unresolved_future_weeks) {
    // Show all weeks up to the first non-scored week (inclusive).
    const sorted = [...list].sort((a, b) => a.week_number - b.week_number);
    const cutoffIdx = sorted.findIndex((w) => w.status !== 'scored');
    if (cutoffIdx >= 0) list = sorted.slice(0, cutoffIdx + 1);
  }

  if (season.visible_week_window && season.visible_week_window > 0) {
    const sorted = [...list].sort((a, b) => a.week_number - b.week_number);
    const firstUnscored = sorted.findIndex((w) => w.status !== 'scored');
    const start = firstUnscored < 0 ? 0 : firstUnscored;
    const scored = sorted.slice(0, start);
    const window = sorted.slice(start, start + season.visible_week_window);
    list = [...scored, ...window];
  }

  return list;
}

/** Lightweight count-of-games-per-week for visibility filtering. */
export function useSeasonWeekGameCounts(seasonId?: string) {
  const query = useNflQuery(['week-game-counts', seasonId], !!seasonId, async signal => {
    const rows = await nflData(supabase.from('nfl_games').select('week_id').eq('season_id', seasonId!).abortSignal(signal));
    const counts: Record<string, number> = {};
    for (const game of rows ?? []) counts[game.week_id] = (counts[game.week_id] ?? 0) + 1;
    return counts;
  });
  return { counts: query.data ?? {}, loading: query.isLoading, error: query.error?.message ?? null, refetch: query.refetch };
}

/** Personal "lock my card" guard — localStorage only, per (user, week). */
export function useCardLock(userId?: string, weekId?: string) {
  const key = userId && weekId ? `dh_pickem_card_lock_v1:${userId}:${weekId}` : null;
  const [locked, setLocked] = useState<boolean>(() => {
    if (!key) return false;
    try { return localStorage.getItem(key) === '1'; } catch { return false; }
  });
  useEffect(() => {
    if (!key) { setLocked(false); return; }
    try { setLocked(localStorage.getItem(key) === '1'); } catch { setLocked(false); }
  }, [key]);
  const setAndPersist = useCallback((next: boolean) => {
    setLocked(next);
    if (!key) return;
    try {
      if (next) localStorage.setItem(key, '1');
      else localStorage.removeItem(key);
    } catch { /* ignore */ }
  }, [key]);
  return { locked, setLocked: setAndPersist };
}
