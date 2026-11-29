import { Link } from 'react-router-dom';
import { ArrowRight, Clock3, Flame, ListChecks, Radio, Shield, Trophy, Zap } from 'lucide-react';
import { format } from 'date-fns';
import { useAuth } from '@/contexts/AuthContext';
import { usePickemAdmin, useSeasonStandings, useWeekGames, type NflGame, type NflTeam } from '@/hooks/usePickem';
import { useWeeklyPickCard } from '@/hooks/useWeeklyPickCard';
import { useCrazyChainMarkets, useCrazyChainStandings, useMyCrazyChainEntry } from '@/hooks/useCrazyChain';
import { chooseChainBoardWeek, useCrazyChainWeeks } from '@/hooks/useCrazyChainWeeks';
import { useCrazyChainBoard } from '@/hooks/useCrazyChainBoard';
import { chainGameIsOpen } from '../../supabase/functions/_shared/chainGameRules';
import { NflCheckButton } from '@/components/pickem/NflCheckButton';
import { TeamLogo } from '@/components/pickem/TeamLogo';
import { KickoffCountdown } from '@/components/pickem/KickoffCountdown';
import './nflLobby.css';

export default function NFLGameCenterPage() {
  const { user } = useAuth();
  const slate = useWeeklyPickCard();
  const { season, week, games } = slate;
  const { weeks: chainWeeks, error: weeksError, loading: weeksLoading } = useCrazyChainWeeks(season?.id);
  const chainWeek = chooseChainBoardWeek(chainWeeks, 0, season?.current_week);
  const chainGames = useWeekGames(chainWeek?.id);
  const chainBoard = useCrazyChainBoard(chainWeek?.id, chainGames.games, season);
  const marketQuery = useCrazyChainMarkets(chainWeek?.id);
  const entryQuery = useMyCrazyChainEntry(chainWeek?.id);
  const chainRankings = useCrazyChainStandings(season?.id);
  const pickemRankings = useSeasonStandings(season?.id);
  const { standings: chainStandings } = chainRankings;
  const { standings: pickemStandings } = pickemRankings;
  const { isAdmin } = usePickemAdmin();

  const myChain = chainStandings.find(row => row.user_id === user?.id);
  const myPickem = pickemStandings.find(row => row.user_id === user?.id);
  const finalGames = games.filter(game => game.status === 'final').length;
  const liveGames = games.filter(game => game.status === 'live').length;
  const priority = { live: 0, scheduled: 1, final: 2 };
  const featuredGames = [...games].sort((a, b) =>
    priority[a.status] - priority[b.status] || Date.parse(a.kickoff_at) - Date.parse(b.kickoff_at),
  ).slice(0, 4);

  const released = new Set(chainBoard.board?.games?.filter(game => game.unlocked).map(game => game.game_id));
  const openGameIds = new Set(chainGames.games.filter(game => chainBoard.migrationReady
    && released.has(game.id) && chainGameIsOpen(game, chainBoard.now)).map(game => game.id));
  const openMarkets = marketQuery.markets.filter(market => market.status === 'open' && openGameIds.has(market.game_id)).length;
  const chainFailed = weeksError || chainGames.error || chainBoard.error || marketQuery.error || entryQuery.error;
  const chainLoading = (weeksLoading && !chainWeeks.length) || chainGames.loading || chainBoard.loading || marketQuery.loading || entryQuery.loading;
  const savedLinks = entryQuery.entry?.links_risked ?? entryQuery.entry?.legs?.length ?? 0;
  const chainDetail = chainFailed ? 'Board unavailable' : chainLoading ? 'Loading board…'
    : entryQuery.entry ? `${savedLinks} link${savedLinks === 1 ? '' : 's'} on your card`
    : openMarkets ? `${openMarkets} open prediction${openMarkets === 1 ? '' : 's'}`
    : marketQuery.markets.length ? 'Predictions closed' : 'Awaiting predictions';

  return <div className="nfl-command nfl-lobby">
    <section className="nfl-lobby-hero" aria-labelledby="nfl-slate-title">
      <div className="nfl-lobby-hero-body">
        {season && <p className="nfl-lobby-eyebrow">{season.name}</p>}
        <h1 id="nfl-slate-title">{week?.label || (season ? `Week ${season.current_week}` : 'Game Center')}</h1>
        {slate.failed ? <div role="alert" className="nfl-lobby-retry">
          <p>Couldn’t load the weekly slate.</p><button onClick={slate.retry}>Try again</button>
        </div> : slate.loading ? <p role="status">Loading weekly slate…</p> : <>
          <p className="nfl-lobby-summary">{games.length > 0
            ? <><strong>{games.length}</strong> games <span>·</span> <strong>{liveGames}</strong> live <span>·</span> <strong>{finalGames}</strong> final</>
            : week ? 'Matchups haven’t been scheduled yet.' : 'The weekly schedule will appear here.'}</p>
          {week && <Link className="nfl-lobby-cta" to={slate.path}>{slate.label}<ArrowRight size={16} aria-hidden="true" /></Link>}
        </>}
      </div>
      {!slate.loading && !slate.failed && games.length > 0 && <div className="nfl-lobby-hero-strip">
        {liveGames ? <><Radio size={15} />Games in progress</> : slate.picksEnabled && slate.lockAt && (slate.status === 'open' || slate.status === 'partially_locked')
          ? <><Clock3 size={15} />Next pick deadline <strong>{format(slate.lockAt, 'EEE h:mm a')}</strong></>
          : <><ListChecks size={15} />{slate.status === 'scored' ? 'Week scored' : slate.picksEnabled ? 'Picks closed' : 'Weekly slate'}</>}
      </div>}
    </section>

    <section className="nfl-lobby-modes" aria-label="Prediction games">
      <ModeLink path="/pickem" title="Pick'em" detail={slate.failed ? 'Card unavailable' : slate.loading ? 'Loading card…'
        : games.length ? `${slate.saved} of ${games.length} games picked` : 'Awaiting matchups'} />
      <ModeLink chain path={chainWeek ? `/nfl/crazy-chain?week=${chainWeek.week_number}` : '/nfl/crazy-chain'}
        title="Crazy Chain" detail={chainDetail} />
    </section>

    <div className="nfl-lobby-columns">
      <section className="nfl-panel" aria-labelledby="nfl-slate-heading">
        <div className="nfl-panel-header"><h2 id="nfl-slate-heading">Scoreboard</h2>
          {week && <Link to={slate.weekPath} className="nfl-text-link">Full slate <ArrowRight /></Link>}
        </div>
        {featuredGames.length ? <div className="nfl-matchup-list">{featuredGames.map(game => <MatchupRow key={game.id} game={game} />)}</div>
          : <p className="nfl-empty-slate">{slate.failed ? 'Scores unavailable.' : slate.loading ? 'Loading matchups…' : 'No games scheduled yet.'}</p>}
      </section>
      <aside className="nfl-lobby-races">
        <Race participants={pickemStandings.length} title="Pick'em standings" to="/pickem/standings"
          loading={pickemRankings.loading} failed={Boolean(pickemRankings.error)}
          rows={pickemStandings.slice(0, 3).map(row => ({
            id: row.user_id, name: row.profiles?.display_name, rank: row.rank, score: `${row.total_correct} correct`,
          }))}
          personal={myPickem?.rank ? `Your rank · #${myPickem.rank}` : undefined} />
        <Race chain title="Chain leaders" to="/nfl/crazy-chain/leaderboard"
          loading={chainRankings.loading} failed={Boolean(chainRankings.error)}
          rows={chainStandings.filter(row => row.total_cards > 0).slice(0, 3).map(row => ({
            id: row.user_id, name: row.profiles?.display_name, rank: row.rank, score: `Best ${row.best_chain}`,
          }))}
          personal={myChain ? `Your chain · ${myChain.current_chain} current · ${myChain.best_chain} best` : undefined} />
        <Link className="nfl-lobby-secondary" to="/nfl/crazy-chain/history">My chain history <ArrowRight size={16} /></Link>
      </aside>
    </div>

    {isAdmin && <section className="nfl-admin-strip">
      <h2 className="flex items-center gap-2"><Shield size={18} />Commissioner tools</h2>
      <div className="flex flex-wrap gap-2">
        {season && <NflCheckButton seasonYear={season.year} currentWeek={week?.week_number ?? season.current_week} />}
        <Link to="/nfl/admin/crazy-chain" className="nfl-admin-link">Chain control <ArrowRight /></Link>
      </div>
    </section>}
  </div>;
}

function ModeLink({ path, title, detail, chain }: { path: string; title: string; detail: string; chain?: boolean }) {
  const Icon = chain ? Zap : ListChecks;
  return <Link to={path} className={`nfl-lobby-mode${chain ? ' nfl-lobby-chain' : ''}`}>
    <span className="nfl-lobby-mode-icon" aria-hidden="true"><Icon /></span>
    <div><h2>{title}</h2><p>{detail}</p></div><ArrowRight className="nfl-lobby-arrow" aria-hidden="true" />
  </Link>;
}

function MatchupRow({ game }: { game: NflGame }) {
  const scheduled = game.status === 'scheduled';
  return <div className="nfl-matchup-row">
    <div className="nfl-matchup-time">
      <span className={game.status === 'live' ? 'is-live' : undefined}>{scheduled ? format(new Date(game.kickoff_at), 'EEE') : game.status}</span>
      {scheduled && <strong>{format(new Date(game.kickoff_at), 'h:mm a')}</strong>}
    </div>
    <TeamIdentity team={game.away_team} score={scheduled ? null : game.away_score} />
    <span className="nfl-matchup-at">@</span>
    <TeamIdentity team={game.home_team} score={scheduled ? null : game.home_score} home />
    <div className="nfl-matchup-clock">{scheduled ? <KickoffCountdown target={game.kickoff_at} compact /> : game.status === 'live' ? <Radio aria-hidden="true" /> : null}</div>
  </div>;
}

function TeamIdentity({ team, score, home }: { team?: NflTeam; score: number | null; home?: boolean }) {
  return <div className={home ? 'nfl-team is-home' : 'nfl-team'}>
    <TeamLogo key={team?.logo_url || team?.id} team={team} size={30} />
    <div><strong>{team?.abbr || 'TBD'}</strong><span>{team?.city}</span></div>
    {score !== null && <b>{score}</b>}
  </div>;
}

function Race({ title, to, rows, personal, failed, loading, chain, participants }: {
  title: string; to: string; rows: { id: string; name?: string | null; rank: number | null; score: string }[];
  personal?: string; failed: boolean; loading: boolean; chain?: boolean; participants?: number;
}) {
  return <section className="nfl-panel nfl-standings-panel">
    <div className="nfl-panel-header"><div><h2>{title}</h2>{Boolean(participants) && <small className="nfl-lobby-participants">{participants} competitor{participants === 1 ? '' : 's'}</small>}</div>
      <Link to={to} aria-label={`View ${title}`} className="nfl-icon-link"><ArrowRight /></Link></div>
    {rows.length ? <ol className="nfl-leader-list">{rows.map((row, index) => <li key={row.id} className="nfl-leader-row">
      <span>{row.rank || index + 1}</span><strong>{row.name || 'Club member'}</strong><b>{row.score}</b>
    </li>)}</ol> : <p className="nfl-empty-leaders">{failed ? 'Standings unavailable.' : loading ? 'Loading standings…' : 'No ranked scores yet.'}</p>}
    {personal && <div className="nfl-my-standing">{chain ? <Flame /> : <Trophy />}{personal}</div>}
  </section>;
}
