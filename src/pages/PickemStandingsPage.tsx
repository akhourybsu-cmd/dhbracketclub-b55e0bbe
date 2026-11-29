import { Link } from 'react-router-dom';
import { ChevronRight, Trophy } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useActiveSeason, useSeasonStandings, useSeasonWeeklyLeaders, type NflWeeklyLeader } from '@/hooks/usePickem';
import { ReportHeader, ReportNotice, ReportStats } from '@/components/pickem/PickemReport';

export default function PickemStandingsPage() {
  const { user } = useAuth();
  const season = useActiveSeason();
  const seasonBoard = useSeasonStandings(season.season?.id);
  const weekBoard = useSeasonWeeklyLeaders(season.season?.id);
  const { standings } = seasonBoard;

  const me = standings.find(row => row.user_id === user?.id);
  const rankCounts = new Map<number, number>();
  for (const { rank } of standings) {
    if (rank != null) rankCounts.set(rank, (rankCounts.get(rank) ?? 0) + 1);
  }
  const rankLabel = (rank: number | null) => rank == null ? '—' : `${(rankCounts.get(rank) ?? 0) > 1 ? 'T-' : ''}${rank}`;
  const weekGroups = new Map<string, NflWeeklyLeader[]>();
  for (const row of weekBoard.leaders) {
    if (!weekGroups.has(row.week_id)) weekGroups.set(row.week_id, []);
    weekGroups.get(row.week_id)!.push(row);
  }

  return <div className="pk-report">
    <ReportHeader title="Season standings" subtitle={season.season?.name} icon={Trophy}>
      {me && <ReportStats stats={[
        ['Your rank', rankLabel(me.rank)], ['Correct picks', me.total_correct],
        ['Accuracy', me.total_picked ? `${Math.round(me.accuracy * 100)}%` : '—'], ['Weeks won', me.weekly_wins],
      ]} />}
    </ReportHeader>
    {season.error ? <ReportNotice retry={() => void season.refetch()}>Couldn’t load the season.</ReportNotice>
      : season.loading ? <ReportNotice>Loading the season…</ReportNotice>
      : !season.season ? <ReportNotice>Standings open when a season is available.</ReportNotice>
      : <div className="pk-report pk-report-columns">
        <section className="pk-report-section" aria-labelledby="pk-season-rank"><h2 id="pk-season-rank">Overall standings</h2>
          {seasonBoard.error ? <ReportNotice retry={() => void seasonBoard.refetch()}>Couldn’t load the season standings.</ReportNotice>
            : seasonBoard.loading ? <ReportNotice>Loading standings…</ReportNotice>
            : !standings.length ? <ReportNotice>Standings appear as picks are scored.</ReportNotice>
            : <ol className="pk-report-panel">{standings.map(row => <li key={row.id} className={`pk-report-line${row.user_id === user?.id ? ' is-me' : ''}`}>
              <span className="pk-report-rank" data-place={row.rank}>{rankLabel(row.rank)}</span>
              <div><p className="pk-report-name">{row.profiles?.display_name || 'Club member'}{row.user_id === user?.id && <span className="pk-report-you">You</span>}</p>
                <p className="pk-report-note">{row.total_picked ? `${Math.round(row.accuracy * 100)}% accuracy` : 'Awaiting grades'}
                  {row.weekly_wins > 0 && ` · ${row.weekly_wins} week${row.weekly_wins === 1 ? '' : 's'} won`}</p></div>
              <strong className="pk-report-total">{row.total_correct}<span className="sr-only"> correct picks</span></strong>
            </li>)}</ol>}
        </section>
        <section className="pk-report-section" aria-labelledby="pk-week-leaders"><h2 id="pk-week-leaders">Weekly leaders</h2>
          {weekBoard.error ? <ReportNotice retry={() => void weekBoard.refetch()}>Couldn’t load the weekly leaders.</ReportNotice>
            : weekBoard.loading ? <ReportNotice>Loading weekly leaders…</ReportNotice>
            : !weekGroups.size ? <ReportNotice>Weekly leaders appear as games are scored.</ReportNotice>
            : <ul className="pk-report-panel">{Array.from(weekGroups, ([weekId, leaders]) => {
              const first = leaders[0];
              const names = leaders.map(row => row.profiles?.display_name || 'Club member');
              return <li key={weekId}><Link className="pk-report-history" to={`/pickem/week/${first.week.week_number}/results?weekId=${encodeURIComponent(weekId)}`}>
                <span className="pk-report-week">Week<strong>{first.week.week_number}</strong></span>
                <div><p className="pk-report-name">{names.join(' · ')}</p>
                  <p className="pk-report-note">{leaders.length > 1 && 'Tied · '}{first.correct_picks} correct · {first.week.status === 'scored' ? 'Final' : 'Provisional'}</p></div>
                <ChevronRight size={16} aria-hidden />
              </Link></li>;
            })}</ul>}
        </section>
      </div>}
  </div>;
}
