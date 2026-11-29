import { useParams, useSearchParams } from 'react-router-dom';
import { Check, Clock3, Trophy, X } from 'lucide-react';
import { format } from 'date-fns';
import { useAuth } from '@/contexts/AuthContext';
import {
  type NflGame, type NflPick, type NflTeam,
  useActiveSeason, useSeasonWeeks, useWeekGames, useMyWeekPicks, useWeeklyStandings,
} from '@/hooks/usePickem';
import { TeamLogo } from '@/components/pickem/TeamLogo';
import { ReportHeader, ReportLink, ReportNotice, ReportStats } from '@/components/pickem/PickemReport';

export default function PickemWeekResultsPage() {
  const { weekNumber } = useParams();
  const [search] = useSearchParams();
  const num = Number(weekNumber);
  const weekId = search.get('weekId');
  const { user } = useAuth();
  const season = useActiveSeason(weekId === null ? undefined : { id: weekId, number: num });
  const weeks = useSeasonWeeks(season.season?.id);
  const week = weeks.weeks.find(w => w.week_number === num && (weekId === null || w.id === weekId));
  const games = useWeekGames(week?.id);
  const picks = useMyWeekPicks(week?.id);
  const standings = useWeeklyStandings(week?.id);

  if (season.loading || weeks.loading) return <ReportNotice>Loading this week’s results…</ReportNotice>;
  if (season.error || weeks.error) return <ReportNotice retry={() => void (season.error ? season.refetch() : weeks.refetch())}>Couldn’t load this week.</ReportNotice>;
  if (!week) return <div className="pk-report"><ReportNotice>This week is unavailable.</ReportNotice><ReportLink to="/pickem">Weekly Pick’em</ReportLink></div>;

  const isFinal = games.games.length > 0 && games.games.every(game =>
    game.status === 'final' && game.home_score != null && game.away_score != null);
  const scoredWeek = week.status === 'scored' && isFinal;
  const graded = picks.picks.filter(pick => pick.is_correct != null);
  const correct = graded.filter(pick => pick.is_correct).length;
  const me = standings.standings.find(row => row.user_id === user?.id);
  const ranks = new Map<number, number>();
  for (const row of standings.standings) {
    if (row.rank != null) ranks.set(row.rank, (ranks.get(row.rank) ?? 0) + 1);
  }
  const rankLabel = (rank?: number | null) => rank == null ? '—' : `${(ranks.get(rank) ?? 0) > 1 ? 'T-' : ''}${rank}`;
  const picksByGame = new Map(picks.picks.map(pick => [pick.game_id, pick]));
  const pickedDataReady = !picks.loading && !picks.error;
  const shareWeek = weekId === null ? '' : `?weekId=${encodeURIComponent(week.id)}`;

  return <div className="pk-report">
    <ReportHeader title={week.label || `Week ${num}`} subtitle={scoredWeek ? 'Final recap' : 'Week results'} icon={Trophy}>
      <ReportStats stats={[
        ['Correct picks', pickedDataReady && graded.length ? `${correct}/${graded.length}` : '—'],
        ['Accuracy', pickedDataReady && graded.length ? `${Math.round(correct / graded.length * 100)}%` : '—'],
        [scoredWeek ? 'Final rank' : 'Live rank', rankLabel(me?.rank)],
      ]} />
      {scoredWeek && me?.rank != null && me.rank <= 3 && me.total_picks > 0 && <p className="pk-report-finish"><Trophy size={14} aria-hidden />
        {(ranks.get(me.rank) ?? 0) > 1 ? `Tied for ${['', 'first', 'second', 'third'][me.rank]}` : me.rank === 1 ? 'Week champion' : `Top ${me.rank} finish`}
      </p>}
    </ReportHeader>
    <section className="pk-report-section" aria-labelledby="pk-recap-games">
      <div className="flex items-center justify-between gap-2"><h2 id="pk-recap-games">Game results</h2>
        <ReportLink to={`/pickem/week/${num}${shareWeek}`}>View slate</ReportLink>
      </div>
      {picks.error && <ReportNotice retry={() => void picks.refetch()}>Couldn’t load your picks.</ReportNotice>}
      {games.error ? <ReportNotice retry={() => void games.refetch()}>Couldn’t load the scoreboard.</ReportNotice>
        : games.loading ? <ReportNotice>Loading the scoreboard…</ReportNotice>
        : !games.games.length ? <ReportNotice>No games are scheduled for this week.</ReportNotice>
        : <ul className="pk-report-schedule">{games.games.map(game => <MatchResult key={game.id}
          game={game} pick={picksByGame.get(game.id)} picksReady={pickedDataReady} />)}</ul>}
    </section>
    <section className="pk-report-section" aria-labelledby="pk-recap-board">
      <h2 id="pk-recap-board">Weekly leaderboard</h2>
      {standings.error ? <ReportNotice retry={() => void standings.refetch()}>Couldn’t load the weekly leaderboard.</ReportNotice>
        : standings.loading ? <ReportNotice>Loading the leaderboard…</ReportNotice>
        : !standings.standings.length ? <ReportNotice>Standings appear as picks are scored.</ReportNotice>
        : <ol className="pk-report-panel">{standings.standings.map(row => <li key={row.id} className={`pk-report-line${row.user_id === user?.id ? ' is-me' : ''}`}>
          <span className="pk-report-rank" data-place={row.rank}>{rankLabel(row.rank)}</span>
          <div><p className="pk-report-name">{row.profiles?.display_name || 'Club member'}{row.user_id === user?.id && <span className="pk-report-you">You</span>}</p>
            <p className="pk-report-note">{row.total_picks} graded{row.tiebreak_delta != null && ` · Tiebreaker off by ${row.tiebreak_delta}`}</p></div>
          <strong className="pk-report-total">{row.correct_picks}<span className="sr-only"> correct picks</span></strong>
        </li>)}</ol>}
    </section>
  </div>;
}

function MatchResult({ game, pick, picksReady }: { game: NflGame; pick?: NflPick; picksReady: boolean }) {
  const final = game.status === 'final';
  let stamp = final ? 'Final' : game.status === 'live' ? 'Live' : 'Scheduled';
  let tone = game.status === 'live' ? 'live' : 'locked';
  let Icon = Clock3;
  if (final && picksReady) {
    if (!pick) stamp = 'No pick';
    else if (pick.is_correct == null) stamp = 'Awaiting grade';
    else if (pick.is_correct) { stamp = 'Correct pick'; tone = 'correct'; Icon = Check; }
    else { stamp = 'Missed pick'; tone = 'wrong'; Icon = X; }
  }
  return <li className="pk-report-match"><div className="pk-report-match-head">
    <time dateTime={game.kickoff_at}>{format(new Date(game.kickoff_at), 'EEE, MMM d · h:mm a')}</time>
    <span className={`pk-stamp pk-stamp-${tone}`}><Icon size={12} aria-hidden />{stamp}</span>
  </div>
  <TeamResult team={game.away_team} score={game.away_score} won={game.winner_team_id === game.away_team_id} picked={pick?.picked_team_id === game.away_team_id} />
  <TeamResult team={game.home_team} score={game.home_score} won={game.winner_team_id === game.home_team_id} picked={pick?.picked_team_id === game.home_team_id} />
  </li>;
}

function TeamResult({ team, score, won, picked }: { team?: NflTeam; score: number | null; won: boolean; picked: boolean }) {
  return <div className={`pk-report-team${won ? ' is-winner' : ''}`}>
    <span aria-hidden><TeamLogo team={team} size={26} /></span>
    <strong>{team?.name || team?.abbr || 'TBD'}{won && <span className="sr-only">, winner</span>}</strong>
    <small>{picked && 'Your pick'}</small><span className="pk-report-score">{score ?? '—'}</span>
  </div>;
}
