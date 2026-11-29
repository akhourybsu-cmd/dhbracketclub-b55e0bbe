import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, CalendarDays, ChevronRight, History, Shield, Trophy } from 'lucide-react';
import { format } from 'date-fns';
import { useAuth } from '@/contexts/AuthContext';
import { usePickemAdmin, useSeasonStandings, useSeasonWeeks, useSeasonWeeklyLeaders } from '@/hooks/usePickem';
import { useWeeklyPickCard } from '@/hooks/useWeeklyPickCard';
import { KickoffCountdown } from '@/components/pickem/KickoffCountdown';
import { WeekStatusPill } from '@/components/pickem/WeekStatusPill';
import './nflLobby.css';

export default function PickemHomePage() {
  const { user } = useAuth();
  const slate = useWeeklyPickCard();
  const { season, week, games, saved } = slate;
  const { weeks } = useSeasonWeeks(season?.id);
  const { standings } = useSeasonStandings(season?.id);
  const { leaders } = useSeasonWeeklyLeaders(season?.id);
  const { isAdmin } = usePickemAdmin();
  const me = standings.find(row => row.user_id === user?.id);
  const recent = weeks.filter(item => item.status === 'scored').slice(-3).reverse();
  const showCountdown = season?.status === 'upcoming' && !games.length && Date.parse(season.starts_at) > Date.now();

  return <div className="nfl-lobby nfl-pick-home">
    <section className="nfl-lobby-hero nfl-pick-home-hero" aria-labelledby="pick-home-title">
      <div className="nfl-lobby-hero-body">
        {season && <p className="nfl-lobby-eyebrow">{season.name}</p>}
        <h1 id="pick-home-title">Weekly Pick’em</h1>
        {slate.failed ? <div role="alert" className="nfl-lobby-retry"><p>Couldn’t load your weekly card.</p>
          <button onClick={slate.retry}>Try again</button></div>
          : slate.loading ? <p role="status">Loading your card…</p>
          : !season ? <p>The next season hasn’t been scheduled.</p>
          : <>
            <div className="nfl-pick-week">{week?.label || 'Preseason'}{week && (slate.picksEnabled || slate.status === 'scored' ? <WeekStatusPill status={slate.status} /> : games.length > 0 && <span>View only</span>)}</div>
            <Link className="nfl-lobby-cta" to={slate.path}>{slate.label}<ArrowRight size={16} aria-hidden="true" /></Link>
          </>}
      </div>
      {!slate.loading && !slate.failed && games.length > 0 && <div className="nfl-pick-progress">
        <div><span>Games picked</span><strong>{saved} / {games.length}</strong></div>
        <progress aria-label="Games picked" value={saved} max={games.length} />
        {slate.picksEnabled && slate.lockAt && (slate.status === 'open' || slate.status === 'partially_locked') &&
          <p>Next deadline <strong>{format(slate.lockAt, 'EEE h:mm a')}</strong></p>}
      </div>}
      {!slate.loading && !slate.failed && showCountdown && season && <div className="nfl-lobby-hero-strip"><CalendarDays size={15} />
        Kickoff {format(new Date(season.starts_at), 'MMM d')}<strong><KickoffCountdown target={season.starts_at} compact /></strong>
      </div>}
    </section>

    <nav aria-label="Pick’em tools" className="nfl-pick-tools">
      <Link to="/pickem/standings"><Trophy /><span>Standings{me?.rank != null && <small>Your rank · #{me.rank}</small>}</span><ChevronRight /></Link>
      <Link to="/pickem/history"><History /><span>My history{me && <small>{me.total_correct}/{me.total_picked} correct</small>}</span><ChevronRight /></Link>
      <Link to="/pickem/rules"><BookOpen /><span>Playbook</span><ChevronRight /></Link>
      {isAdmin && <Link to="/pickem/admin"><Shield /><span>Commissioner</span><ChevronRight /></Link>}
    </nav>

    {recent.length > 0 && <section className="nfl-panel nfl-pick-results">
      <div className="nfl-panel-header"><h2>Recent results</h2></div>
      {recent.map(item => {
        const winners = leaders.filter(leader => leader.week_id === item.id);
        const names = winners.map(leader => leader.profiles?.display_name || 'Club member').join(', ');
        const winnerLabel = winners.length > 1 ? `${winners.length}-way tie · ${names}` : names || 'View results';
        return <Link key={item.id} to={`/pickem/week/${item.week_number}/results`}>
          <span className="nfl-week-number" aria-hidden="true">{item.week_number}</span>
          <span className="nfl-result-title"><strong>{item.label}</strong><small>{winnerLabel}</small></span>
          {winners[0] && <b>{winners[0].correct_picks}/{winners[0].total_picks}</b>}
          <ChevronRight size={17} />
        </Link>;
      })}
    </section>}
  </div>;
}
