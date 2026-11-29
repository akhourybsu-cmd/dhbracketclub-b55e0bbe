import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ChevronLeft, ListChecks, ArrowRight, CalendarOff, Flame, Share2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useClub } from '@/contexts/ClubContext';
import { useAuth } from '@/contexts/AuthContext';
import {
  useActiveSeason, useSeasonWeeks, useWeekGames, useMyWeekPicks, useMyTiebreaker,
  useSeasonTeamRecords, useWeekPickInsights, useWeekLock, usePickemAdmin, useSeasonWeekGameCounts,
  savePick, saveTiebreaker, deleteMyPick, deriveWeekStatus, isGameLocked, filterVisibleWeeks,
} from '@/hooks/usePickem';
import { GamePickCard } from '@/components/pickem/GamePickCard';
import { TiebreakerInput } from '@/components/pickem/TiebreakerInput';
import { WeekStatusPill } from '@/components/pickem/WeekStatusPill';
import { WeekNavigator } from '@/components/pickem/WeekNavigator';
import { TurfBackdrop } from '@/components/pickem/TurfBackdrop';
import { KickoffCountdown } from '@/components/pickem/KickoffCountdown';
import { PickSlipBar } from '@/components/pickem/PickSlipBar';
import { PickemShell } from '@/components/pickem/PickemShell';
import { CommissionerUnlockCard } from '@/components/pickem/CommissionerUnlockCard';
import { useCrazyChainBoard } from '@/hooks/useCrazyChainBoard';
import { PickemChatShareSheet } from '@/components/pickem/PickemChatShareSheet';
import { useClubAssets } from '@/hooks/useClubAssets';
import { useSoundEffect } from '@/hooks/useSoundEffect';

export default function PickemWeekPage() {
  const { weekNumber } = useParams<{ weekNumber: string }>();
  const num = Number(weekNumber);
  const [search] = useSearchParams();
  const weekId = search.get('weekId');
  const { club } = useClub();
  const { user } = useAuth();
  const { isInstalled } = useClubAssets();
  const { play } = useSoundEffect();
  const [shareOpen, setShareOpen] = useState(false);

  const { season, loading: seasonLoading, error: seasonError, refetch: retrySeason } = useActiveSeason(weekId === null ? undefined : { id: weekId, number: num });
  const { weeks, loading: weeksLoading, error: weeksError, refetch: retryWeeks } = useSeasonWeeks(season?.id);
  const { counts: weekGameCounts, loading: countsLoading, error: countsError, refetch: retryCounts } = useSeasonWeekGameCounts(season?.id);
  const { isAdmin, loading: adminLoading } = usePickemAdmin();
  const visibleWeeks = useMemo(
    () => filterVisibleWeeks(weeks, season, weekGameCounts, isAdmin),
    [weeks, season, weekGameCounts, isAdmin],
  );
  const week = useMemo(() => visibleWeeks.find((w) => w.week_number === num), [visibleWeeks, num]);
  const { games, loading: gamesLoading, error: gamesError, refetch: refreshGames } = useWeekGames(week?.id);
  const { picks, loading: picksLoading, error: picksError, refetch: refetchPicks, confirmPick } = useMyWeekPicks(week?.id);
  const { tiebreaker, loading: tbLoading, error: tbError, refetch: refetchTb, confirmTiebreaker } = useMyTiebreaker(week?.id);
  const { records: teamRecords } = useSeasonTeamRecords(season?.id);

  const { lockAt: lockMoment, locked: weekLocked, now } = useWeekLock(games, season);
  const { pickemMigrationReady: migrationReady, loading: deadlinesLoading, error: deadlinesError, refetch: retryDeadlines } = useCrazyChainBoard(week?.id,games,season);
  const { insights: pickInsights } = useWeekPickInsights(week?.id, games.some(game => isGameLocked(game,undefined,undefined,now)));
  const featured = games.find((g) => g.id === week?.featured_game_id);
  const weekStatus = week ? (games.length > 0 ? deriveWeekStatus(games, week.status, now) : week.status) : 'upcoming';
  const pickedCount = picks.length;
  const totalGames = games.length;
  const remaining = games.filter(game => !isGameLocked(game,undefined,undefined,now) && !picks.some(pick => pick.game_id === game.id)).length;
  const slipStatus: 'open' | 'partial' | 'complete' | 'locked' =
    weekLocked ? 'locked'
    : remaining === 0 ? 'complete'
    : weekStatus === 'partially_locked' ? 'partial'
    : 'open';

  const boardUnavailable = !user || !club || !migrationReady || !!deadlinesError || !!gamesError;
  const interactionsBlocked = boardUnavailable || picksLoading || !!picksError;
  const tiebreakerLocked = !featured || isGameLocked(featured,undefined,undefined,now);
  const tiebreakerRequired = !!featured && !tiebreakerLocked;
  const tiebreakerReady = !tiebreakerRequired || tiebreaker?.predicted_total != null;

  async function handlePick(gameId: string, teamId: string, removing: boolean) {
    const game = games.find(item => item.id === gameId);
    if (!user || !club || !week || !season || interactionsBlocked || !game || isGameLocked(game)) {
      throw new Error('This matchup is unavailable.');
    }
    const existing = picks.find(item => item.game_id === gameId);
    play('tap');
    try {
      if (removing) {
        // Keep retry intent explicit when the first response was lost.
        if (existing?.picked_team_id !== teamId) return;
        await deleteMyPick(existing, club.id);
        await confirmPick(gameId, null);
      } else {
        if (existing?.picked_team_id === teamId) return;
        const saved = await savePick({
          club_id: club.id, user_id: user.id, game_id: gameId,
          week_id: week.id, season_id: season.id, picked_team_id: teamId,
        });
        await confirmPick(gameId, saved);
        play('pick');
      }
    } catch (error) {
      void refetchPicks();
      void refreshGames();
      throw error;
    }
  }

  async function handleTiebreakerSave(value: number) {
    if (!user || !club || !week || !season || !featured || boardUnavailable || tbLoading || tbError || isGameLocked(featured)) {
      throw new Error('The tiebreaker is unavailable.');
    }
    try {
      const saved = await saveTiebreaker({
        club_id: club.id, user_id: user.id, week_id: week.id, season_id: season.id, predicted_total: value,
      });
      await confirmTiebreaker(saved);
    } catch (error) {
      void refetchTb();
      throw error;
    }
  }

  function shareText() {
    const lines = games.map((game) => {
      const pick = picks.find((item) => item.game_id === game.id);
      const team = pick?.picked_team_id === game.away_team_id ? game.away_team : pick?.picked_team_id === game.home_team_id ? game.home_team : null;
      return `${game.away_team?.abbr ?? 'Away'} @ ${game.home_team?.abbr ?? 'Home'} — ${team?.abbr ?? 'No pick'}`;
    });
    const tb = featured && tiebreaker?.predicted_total != null ? `\nTiebreaker: ${tiebreaker.predicted_total} total points` : '';
    return `${week?.label ?? 'NFL Pick’em'} picks\n${lines.join('\n')}${tb}`;
  }

  if (seasonLoading || adminLoading || (season && (weeksLoading || countsLoading))) {
    return (
      <PickemShell>
        <div className="space-y-3">
          <div className="h-28 rounded-2xl skeleton-shimmer" />
          {[0, 1, 2].map((i) => <div key={i} className="h-24 rounded-2xl skeleton-shimmer" />)}
        </div>
      </PickemShell>
    );
  }

  if (seasonError || weeksError || countsError) {
    return <PickemShell><div className="glass-card p-4" role="alert">
      <p>Couldn’t load this week.</p>
      <button type="button" className="min-h-11 underline" onClick={() => {
        if (seasonError) void retrySeason();
        if (weeksError) void retryWeeks();
        if (countsError) void retryCounts();
      }}>Try again</button>
    </div></PickemShell>;
  }

  if (!season || !week) {
    return (
      <PickemShell>
        <div className="space-y-3">
          <Link to="/pickem" className="text-[12px] text-white/55 flex items-center gap-1">
            <ChevronLeft className="w-4 h-4" /> Back
          </Link>
          <div className="glass-card p-6 text-center">
            <p className="text-sm font-bold text-white">{season ? 'Week not found' : 'No active season'}</p>
          </div>
        </div>
      </PickemShell>
    );
  }

  return (
    <PickemShell>
    <div className="space-y-4 pb-2">
      <TurfBackdrop className="px-4 pt-3 pb-3">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-gold">Weekly board</p>
          <WeekStatusPill status={weekStatus} />
        </div>
        <div className="flex items-end justify-between gap-3 mt-0.5">
          <h1 className="text-[24px] font-extrabold tracking-tight leading-none text-white">
            {week.label}
          </h1>
          {totalGames > 0 && !picksLoading && !picksError && (
            <div className="text-[11px] font-extrabold text-white/85 tabular-nums shrink-0 pb-0.5">
              {pickedCount}<span className="text-white/55">/{totalGames}</span>{' '}
              <span className="text-gold uppercase tracking-wider text-[10px]">picked</span>
            </div>
          )}
        </div>

        {totalGames > 0 && !picksLoading && !picksError && (
          <div className="nfl-week-progress mt-2.5 h-1.5 rounded-full overflow-hidden" role="progressbar" aria-label="Weekly picks saved" aria-valuemin={0} aria-valuemax={totalGames} aria-valuenow={pickedCount}>
            <div
              className="h-full w-full origin-left rounded-full bg-gold motion-safe:transition-transform motion-safe:duration-300"
              style={{ transform: `scaleX(${Math.min(1, pickedCount / totalGames)})` }}
            />
          </div>
        )}

        {lockMoment && !weekLocked && (
          <p className="text-[11px] text-white/70 mt-2.5 flex items-center gap-1.5">
            <Flame className="w-3 h-3 text-gold" />
            Next game locks in <span className="font-bold text-white">
              <KickoffCountdown target={lockMoment} endLabel="Closed" compact />
            </span>
          </p>
        )}
      </TurfBackdrop>

      <p className="text-xs text-muted-foreground px-1">Picks save as you go. Each game normally closes 48 hours before kickoff.</p>
      {deadlinesError ? <div role="alert" className="glass-card p-3 text-sm">Couldn’t check pick deadlines. <button type="button" className="min-h-11 underline" onClick={() => void retryDeadlines()}>Retry</button></div>
        : !deadlinesLoading && !migrationReady && <p role="alert" className="glass-card p-3 text-sm">Picking is unavailable until the per-game update is installed. Your existing picks are saved.</p>}
      {picksError && <div role="alert" className="glass-card p-3 text-sm">Couldn’t load your picks. <button type="button" className="min-h-11 underline" onClick={() => void refetchPicks()}>Retry</button></div>}
      {tbError && <div role="alert" className="glass-card p-3 text-sm">Couldn’t load your tiebreaker. <button type="button" className="min-h-11 underline" onClick={() => void refetchTb()}>Retry</button></div>}
      {gamesError && <div role="alert" className="glass-card p-3 text-sm">Couldn’t refresh matchups. <button type="button" className="min-h-11 underline" onClick={() => void refreshGames()}>Retry</button></div>}

      {visibleWeeks.length > 1 && <WeekNavigator weeks={visibleWeeks} currentWeek={week.week_number} basePath="/pickem/week" />}

      {isAdmin && games.length > 0 && (
        <CommissionerUnlockCard games={games} now={now} onChanged={refreshGames} />
      )}

      {games.some(game => game.status === 'final') && (
        <Link to={`/pickem/week/${week.week_number}/results?weekId=${encodeURIComponent(week.id)}`}>
          <div className="glass-card p-3 flex items-center gap-2 hover:bg-muted/30 transition-colors">
            <ListChecks className="w-4 h-4 text-gold" />
            <p className="text-[12px] font-extrabold flex-1">{weekStatus === 'scored' ? 'View Weekly Results' : 'View Results So Far'}</p>
            <ArrowRight className="w-4 h-4 text-muted-foreground" />
          </div>
        </Link>
      )}

      {totalGames > 0 && !gamesError && !picksError && weekLocked && picks.length > 0 && (
        <button
          type="button"
          onClick={() => setShareOpen(true)}
          className="w-full glass-card p-3 flex items-center gap-2 hover:bg-muted/30 transition-colors btn-press text-left"
        >
          <Share2 className="w-4 h-4 text-primary" />
          <span className="text-[12px] font-extrabold flex-1">Share My Pick Card</span>
          <span className="text-[10px] text-muted-foreground">Picks are revealed</span>
        </button>
      )}
      <PickemChatShareSheet
        open={shareOpen}
        onOpenChange={setShareOpen}
        weekId={week.id}
        weekNumber={week.week_number}
        weekLabel={week.label}
        pickedCount={pickedCount}
        totalGames={totalGames}
        nativeText={shareText()}
        chatInstalled={isInstalled('chat')}
      />

      {/* ─────────── Game Slate ─────────── */}
      {gamesLoading ? (
        <div className="space-y-2">
          {[0, 1, 2, 3].map((i) => <div key={i} className="h-28 rounded-2xl skeleton-shimmer" />)}
        </div>
      ) : gamesError && !games.length ? null : games.length === 0 ? (
        <div className="space-y-2">
          <div className="glass-card p-7 text-center">
            <CalendarOff className="w-7 h-7 mx-auto mb-2 text-muted-foreground/50 pk-pulse" />
            <p className="text-sm font-bold mb-1">The slate is warming up</p>
            <p className="text-[11px] text-muted-foreground leading-relaxed max-w-[260px] mx-auto">
              Games for {week.label} will appear once the schedule is synced.
              Check back closer to kickoff.
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-muted-foreground px-1">
            Game Slate · {totalGames} matchup{totalGames === 1 ? '' : 's'}
          </p>
          {games.map(game => {
            const myPick = picks.find((p) => p.game_id === game.id);
            return (
              <GamePickCard
                  key={`${club?.id}:${user?.id}:${game.id}`}
                  game={game}
                  pick={myPick}
                  records={teamRecords}
                  insight={isGameLocked(game,undefined,undefined,now) ? pickInsights.get(game.id) : undefined}
                  onPick={(teamId, removing) => handlePick(game.id, teamId, removing)}
                  unavailable={interactionsBlocked}
              />
            );
          })}

          {featured && (
            <TiebreakerInput key={`${club?.id}:${user?.id}:${featured.id}`}
              game={featured}
              predicted={tiebreaker?.predicted_total}
              actual={tiebreaker?.actual_total}
              onChange={handleTiebreakerSave}
              locked={tiebreakerLocked}
              unavailable={boardUnavailable || tbLoading || !!tbError}
            />
          )}
        </div>
      )}

      {/* ─────────── Sticky Pick Card (non-gambling pick slip) ─────────── */}
      {totalGames > 0 && !picksLoading && !picksError && (
        <PickSlipBar
          picked={pickedCount}
          total={totalGames}
          remaining={remaining}
          status={slipStatus}
          tiebreakerRequired={tiebreakerRequired}
          tiebreakerReady={tiebreakerReady}
        />
      )}
    </div>
    </PickemShell>
  );
}
