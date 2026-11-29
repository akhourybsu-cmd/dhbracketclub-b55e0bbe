import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { History, ChevronRight } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useClub } from '@/contexts/ClubContext';
import { useActiveSeason, useSeasonWeeks } from '@/hooks/usePickem';
import { supabase } from '@/integrations/supabase/client';
import { withTimeout, QUERY_TIMEOUT_MS } from '@/lib/asyncGuards';
import { ReportHeader, ReportNotice, ReportStats, ReportLink } from '@/components/pickem/PickemReport';

export default function PickemHistoryPage() {
  const { user } = useAuth();
  const { club } = useClub();
  const season = useActiveSeason();
  const seasonId = season.season?.id;
  const weeks = useSeasonWeeks(seasonId);
  const history = useQuery({
    queryKey: ['nfl-live', club?.id, 'pick-history', seasonId, user?.id],
    enabled: !!club && !!user && !!seasonId,
    retry: 1,
    refetchInterval: 30_000,
    queryFn: async ({ signal }) => {
      const [standings, picks] = await withTimeout(Promise.all([
        supabase.from('nfl_weekly_standings').select('week_id,correct_picks,total_picks,rank')
          .eq('club_id', club!.id).eq('user_id', user!.id).eq('season_id', seasonId!).abortSignal(signal),
        supabase.from('nfl_picks').select('week_id')
          .eq('club_id', club!.id).eq('user_id', user!.id).eq('season_id', seasonId!).abortSignal(signal),
      ]), QUERY_TIMEOUT_MS, 'Pick history');
      if (standings.error || picks.error) throw new Error(standings.error?.message || picks.error?.message);
      return { standings: standings.data, picks: picks.data };
    },
  });
  const ranked = new Map((history.data?.standings || []).map(row => [row.week_id, row]));
  const played = new Set([...(history.data?.picks || []).map(row => row.week_id), ...ranked.keys()]);
  const entries = weeks.weeks.filter(week => played.has(week.id)).sort((a, b) => b.week_number - a.week_number);
  const completed = entries.filter(week => week.status === 'scored' && (ranked.get(week.id)?.total_picks ?? 0) > 0);
  const correct = completed.reduce((sum, week) => sum + ranked.get(week.id)!.correct_picks, 0);
  const total = completed.reduce((sum, week) => sum + ranked.get(week.id)!.total_picks, 0);
  const failed = season.error || weeks.error || history.isError;
  const loading = season.loading || weeks.loading || history.isLoading;
  function retry() {
    if (season.error) void season.refetch();
    if (weeks.error) void weeks.refetch();
    if (history.isError) void history.refetch();
  }

  return <div className="pk-report">
    <ReportHeader title="Pick history" subtitle={season.season?.name} icon={History}>
      {completed.length > 0 && <ReportStats stats={[
        ['Correct picks', `${correct}/${total}`], ['Accuracy', `${Math.round(correct / total * 100)}%`], ['Scored weeks', completed.length],
      ]} />}
    </ReportHeader>
    {failed ? <ReportNotice retry={retry}>Couldn’t load your pick history.</ReportNotice>
      : loading ? <ReportNotice>Loading your pick history…</ReportNotice>
      : !entries.length ? <div className="pk-report-section"><ReportNotice>Your first saved pick starts your history.</ReportNotice>
        <ReportLink to="/pickem">Open Pick’em</ReportLink></div>
      : <ul aria-label="Your weeks" className="pk-report-panel">{entries.map(week => {
        const standing = ranked.get(week.id);
        const scored = week.status === 'scored';
        const hasGrades = !!standing && standing.total_picks > 0;
        const detail = hasGrades ? `${standing.correct_picks}/${standing.total_picks} correct${standing.rank == null ? '' : ` · Rank ${standing.rank}`}` : 'Awaiting grades';
        return <li key={week.id}><Link className="pk-report-history" to={`/pickem/week/${week.week_number}${scored ? '/results' : ''}?weekId=${encodeURIComponent(week.id)}`}>
          <span className="pk-report-week">Week<strong>{week.week_number}</strong></span>
          <div><p className="pk-report-name">{week.label}</p><p className="pk-report-note">{detail}{scored && hasGrades && ' · Final'}</p></div>
          <ChevronRight size={16} aria-hidden />
        </Link></li>;
      })}</ul>}
  </div>;
}
