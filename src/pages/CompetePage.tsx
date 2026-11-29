import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { ArrowUpRight, BarChart3, ChevronRight, Dumbbell, LineChart, MessageCircle, Swords, Trophy } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import draftEmblem from '@/assets/draft-emblem.webp';
import pickemEmblem from '@/assets/pickem-emblem.png';
import { DHGamesLogo } from '@/components/games/DHGamesLogo';
import { useAuth } from '@/contexts/AuthContext';
import { useClub } from '@/contexts/ClubContext';
import { useClubAssets } from '@/hooks/useClubAssets';
import { useCurrentSeason, useSeasonEntries } from '@/hooks/useDraftSeasons';
import { useCurrentChallenge } from '@/hooks/usePortfolioWars';
import { useWorkoutLog } from '@/hooks/useWorkoutLog';
import { supabase } from '@/integrations/supabase/client';
import { HYDRATE_TIMEOUT_MS, QUERY_TIMEOUT_MS, withTimeout } from '@/lib/asyncGuards';
import { visibleLibraryGames } from '@/lib/gameLibraries';
import { pickemGameIsOpen } from '../../supabase/functions/_shared/chainGameRules';
import './compete.css';

function LibraryEntrance({ pocket = false, count }: { pocket?: boolean; count: number }) {
  const title = pocket ? 'DH Pocket' : 'DH Games';
  const format = pocket ? 'cartridge' : 'game';
  return <Link to={pocket ? '/dh-pocket' : '/dh-games'} className={`compete-library compete-library--${pocket ? 'pocket' : 'games'}`}>
    <span className="compete-library-art" aria-hidden="true">
      {pocket
        ? <span className="compete-handheld"><i className="compete-lcd" /><i className="compete-dpad" /><i className="compete-keys" /></span>
        : <DHGamesLogo decorative />}
    </span>
    <span className="compete-library-caption"><strong>{title}</strong><span>{count} {format}{count === 1 ? '' : 's'}</span></span>
    <ArrowUpRight className="compete-library-arrow" size={17} aria-hidden="true" />
  </Link>;
}

function CompetitionRow({ title, path, detail, action, art, tone }: {
  title: string; path: string; detail: string; action: string; art: ReactNode; tone: string;
}) {
  return <Link to={path} className="compete-row">
    <span aria-hidden="true" className={`compete-row-art compete-art--${tone}`}>{art}</span>
    <div className="compete-row-copy"><h3>{title}</h3><p>{detail}</p></div>
    <span className="compete-row-action">{action}<ChevronRight size={16} aria-hidden="true" /></span>
  </Link>;
}

function DraftCompetition() {
  const { season } = useCurrentSeason();
  const { entries } = useSeasonEntries(season?.id);
  const active = entries.find(entry => entry.drafts?.status === 'in_progress');
  const detail = active?.drafts?.topic
    ? `${active.is_playoff ? 'Playoffs' : 'Drafting now'} · ${active.drafts.topic}`
    : season?.name || 'Classic · Lineup · Live';
  return <CompetitionRow title="Draft Arena" path="/drafts" detail={detail} action="Enter" tone="draft"
    art={<img src={draftEmblem} alt="" width={48} height={48} />} />;
}

function ForgeCompetition() {
  const { club } = useClub();
  const { user } = useAuth();
  const { activeSession, clubWeekPoints } = useWorkoutLog(club?.id, user?.id);
  const { data: week } = useQuery({
    queryKey: ['compete-forge-week', club?.id], enabled: !!club, staleTime: 60_000,
    queryFn: ({ signal }) => withTimeout((async () => {
      const { data: week, error } = await supabase.from('workout_weeks').select('id,title,ends_at')
        .eq('club_id', club!.id).eq('status', 'active').order('starts_at', { ascending: false }).limit(1).abortSignal(signal).maybeSingle();
      if (error) throw error;
      if (!week) return null;
      const { data: logs, error: logError } = await supabase.from('workout_activities').select('user_id')
        .eq('week_id', week.id).eq('status', 'active').limit(1000).abortSignal(signal);
      if (logError) throw logError;
      return { ...week, entries: logs?.length ?? 0, participants: new Set(logs?.map(log => log.user_id)).size };
    })(), HYDRATE_TIMEOUT_MS, 'Compete FORGE week'),
  });
  const detail = [week && `${week.title} · ends ${format(new Date(week.ends_at), 'MMM d')}`,
    week && `${week.entries} logs · ${week.participants} active`, `${clubWeekPoints.toLocaleString()} club fuel`].filter(Boolean).join(' · ');
  return <CompetitionRow title="FORGE" path="/workouts" detail={detail} action={activeSession ? 'Resume log' : 'Log workout'} tone="forge" art={<Dumbbell />} />;
}

function FootballCompetition() {
  const { club } = useClub();
  const { user } = useAuth();
  const { data } = useQuery({
    queryKey: ['compete-nfl', club?.id, user?.id], enabled: !!club && !!user, staleTime: 30_000, refetchInterval: 60_000,
    queryFn: ({ signal }) => withTimeout((async () => {
      const { data: season, error } = await supabase.from('nfl_seasons').select('id,name,current_week,status')
        .order('year', { ascending: false }).limit(1).abortSignal(signal).maybeSingle();
      if (error) throw error;
      if (!season) return null;
      const [weekResult, standingResult] = await Promise.all([
        supabase.from('nfl_weeks').select('id,label,status').eq('season_id', season.id).eq('week_number', season.current_week).abortSignal(signal).maybeSingle(),
        supabase.from('nfl_season_standings').select('rank,total_correct,total_picked').eq('club_id', club!.id)
          .eq('season_id', season.id).eq('user_id', user!.id).abortSignal(signal).maybeSingle(),
      ]);
      if (weekResult.error || standingResult.error) throw weekResult.error || standingResult.error;
      const week = weekResult.data;
      const [games, picks] = week ? await Promise.all([
        supabase.from('nfl_games').select('id,kickoff_at,status,chain_lock_at,pickem_unlock_until').eq('week_id', week.id).abortSignal(signal),
        supabase.from('nfl_picks').select('game_id').eq('week_id', week.id).eq('club_id', club!.id).eq('user_id', user!.id).abortSignal(signal),
      ]) : [{ data: [], error: null }, { data: [], error: null }];
      if (games.error || picks.error) throw games.error || picks.error;
      const chosen = new Set(picks.data?.map(pick => pick.game_id));
      const remaining = games.data?.filter(game => !chosen.has(game.id) && pickemGameIsOpen(game)).length ?? 0;
      return { season, week, standing: standingResult.data, remaining, picked: chosen.size };
    })(), HYDRATE_TIMEOUT_MS, 'Compete NFL week'),
  });
  const upcoming = data?.season.status === 'upcoming' || data?.week?.status === 'upcoming';
  const live = data?.season.status === 'active' && data.week && !upcoming;
  const standing = data?.standing;
  const detail = [data?.week?.label || data?.season.name || 'Weekly NFL picks',
    live && data.remaining ? `${data.remaining} left to pick` : '', standing?.rank && `#${standing.rank} · ${standing.total_correct}/${standing.total_picked} correct`].filter(Boolean).join(' · ');
  const action = upcoming ? 'View schedule' : live ? (data.remaining ? (data.picked ? 'Finish picks' : 'Make picks') : 'Track scores') : 'Open';
  return <CompetitionRow title="NFL Game Center" path="/nfl" detail={detail} action={action} tone="football"
    art={<img src={pickemEmblem} alt="" width={48} height={48} />} />;
}

function PortfolioCompetition() {
  const { data: week } = useCurrentChallenge();
  const { data: entries } = useQuery({
    queryKey: ['compete-portfolio-entries', week?.id], enabled: !!week?.id, staleTime: 60_000,
    queryFn: async ({ signal }) => {
      const { count, error } = await withTimeout(supabase.from('pw_entries').select('id', { count: 'exact', head: true })
        .eq('challenge_id', week!.id).abortSignal(signal), QUERY_TIMEOUT_MS, 'Portfolio entry count');
      if (error) throw error;
      return count ?? 0;
    },
  });
  const open = week?.status === 'upcoming' && new Date(week.lock_at).getTime() > Date.now();
  const label = !week ? 'Weekly stock picks' : open ? `Picks lock ${format(new Date(week.lock_at), 'EEE h:mm a')}`
    : week.status === 'active' ? 'Trading live' : ['completed', 'archived'].includes(week.status) ? 'Final standings' : 'Picks locked';
  const detail = entries == null ? label : `${label} · ${entries} entered`;
  return <CompetitionRow title="Portfolio Wars" path="/portfolio-wars" detail={detail} action={open ? 'Enter picks' : 'View market'} tone="portfolio" art={<LineChart />} />;
}

function BracketCompetition() {
  return <CompetitionRow title="Brackets" path="/brackets" detail="Tournament pools" action="View pools" tone="brackets" art={<Trophy />} />;
}

const competitions = [
  { slug: 'draft-arena', Row: DraftCompetition }, { slug: 'nfl-pickem', Row: FootballCompetition },
  { slug: 'brackets', Row: BracketCompetition },
  { slug: 'portfolio-wars', Row: PortfolioCompetition }, { slug: 'workout-competition', Row: ForgeCompetition },
];
const activities = [
  { slug: 'rankings', path: '/rankings', title: 'Rankings', Icon: BarChart3 },
  { slug: 'polls', path: '/polls', title: 'Polls', Icon: MessageCircle },
];

export default function CompetePage() {
  const { loading, installedAssetsFailed, refresh, isInstalled, isVisible } = useClubAssets();
  const { club, isClubAdmin } = useClub();
  const canPlay = (slug: string) => isInstalled(slug) && (isClubAdmin || isVisible(slug));
  const pocket = visibleLibraryGames('/dh-pocket', canPlay);
  const games = visibleLibraryGames('/dh-games', canPlay);
  const rows = competitions.filter(item => canPlay(item.slug));
  const community = activities.filter(item => canPlay(item.slug));
  return <div className="member-page compete-page" key={club?.id}>
    <header className="page-header"><div className="page-header-icon"><Swords size={20} aria-hidden="true" /></div><div><h1 className="page-header-title">Compete</h1></div></header>
    {(pocket.length > 0 || games.length > 0) && <section className="compete-section" aria-label="Game libraries">
      <h2>Game libraries</h2><div className="compete-library-grid">
        {pocket.length > 0 && <LibraryEntrance count={pocket.length} pocket />}
        {games.length > 0 && <LibraryEntrance count={games.length} />}
      </div>
    </section>}
    {rows.length > 0 && <section className="compete-section" aria-label="Competitions">
      <h2>Competitions</h2><div className="compete-rows">{rows.map(({ slug, Row }) => <Row key={slug} />)}</div>
    </section>}
    {community.length > 0 && <section className="compete-section" aria-label="Club activities">
      <h2>Club activities</h2><div className="compete-activities">{community.map(({ path, title, Icon }) =>
        <Link key={path} to={path}><Icon size={17} aria-hidden="true" />{title}</Link>)}</div>
    </section>}
    {installedAssetsFailed && <div className="compete-empty" role="alert">
      <p>Couldn’t load your club activities.</p>
      <button type="button" onClick={() => void refresh()}>Try again</button>
    </div>}
    {!installedAssetsFailed && !pocket.length && !games.length && !rows.length && !community.length && <p className="compete-empty" role="status">{loading ? 'Loading club activities…' : 'Your club has no games or competitions available yet.'}</p>}
  </div>;
}
