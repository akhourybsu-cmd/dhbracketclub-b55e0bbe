import {
  deriveWeekStatus, isGameLocked, useActiveSeason, useCurrentWeek,
  useMyWeekPicks, useWeekGames, useWeekLock,
} from '@/hooks/usePickem';

/** The two football lobbies must offer the same action the weekly card allows. */
export function useWeeklyPickCard() {
  const seasonQuery = useActiveSeason();
  const { season } = seasonQuery;
  const weekQuery = useCurrentWeek(season);
  const { week } = weekQuery;
  const gamesQuery = useWeekGames(week?.id);
  const { games } = gamesQuery;
  const picksQuery = useMyWeekPicks(week?.id);
  const { lockAt, now } = useWeekLock(games, season);
  const picked = new Set(picksQuery.picks.map(pick => pick.game_id));
  const saved = games.filter(game => picked.has(game.id)).length;
  const openGames = games.filter(game => !isGameLocked(game, undefined, undefined, now));
  const remaining = openGames.filter(game => !picked.has(game.id)).length;
  const status = deriveWeekStatus(games, week?.status, now);
  const weekPath = week ? `/pickem/week/${week.week_number}` : '/pickem';
  const loading = seasonQuery.loading || Boolean(season && weekQuery.loading)
    || Boolean(week && (gamesQuery.loading || picksQuery.loading));
  const failed = [seasonQuery, weekQuery, gamesQuery, picksQuery].filter(query => query.error);

  const picksEnabled = Boolean(week && games.length && !loading && !failed.length);
  let path = weekPath;
  let label = 'View weekly slate';
  if (!week) {
    path = '/pickem/rules';
    label = 'View playbook';
  } else if (status === 'scored') {
    path = weekPath + '/results';
    label = 'View week results';
  } else if (picksEnabled && openGames.length && remaining) {
    label = saved ? 'Finish picks' : 'Make picks';
  } else if (saved) {
    label = 'Review picks';
  }

  return {
    season, week, games, saved, remaining, openCount: openGames.length, lockAt, status, weekPath, path, label, loading, picksEnabled,
    failed: failed.length > 0, retry: () => { for (const query of failed) void query.refetch(); },
  };
}
