import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Check, CheckCheck, ChevronDown, Clock3, Link2, LoaderCircle, LockKeyhole, RefreshCw, X, Zap } from 'lucide-react';
import { format } from 'date-fns';
import { useQueryClient } from '@tanstack/react-query';
import { useActiveSeason, useWeekGames, type NflGame, type NflSeason } from '@/hooks/usePickem';
import { saveCrazyChainGame, useCrazyChainMarkets, useCrazyChainStandings, useMyCrazyChainEntry, useMyCrazyChainGameCards } from '@/hooks/useCrazyChain';
import { useAuth } from '@/contexts/AuthContext';
import { useClub } from '@/contexts/ClubContext';
import './crazyChainPicks.css';
import { CHAIN_MARKET_LABELS, formatThreshold } from '@/lib/nfl/crazyChain';
import { Button } from '@/components/ui/button';
import { TeamLogo } from '@/components/pickem/TeamLogo';
import { TurfBackdrop } from '@/components/pickem/TurfBackdrop';
import { Input } from '@/components/ui/input';
import { chooseChainBoardWeek, useCrazyChainWeeks, type CrazyChainBoardWeek } from '@/hooks/useCrazyChainWeeks';
import { useCrazyChainBoard } from '@/hooks/useCrazyChainBoard';
import { chainAvailabilityNote } from '@/lib/nfl/chainAvailability';
import { chainGameIsOpen, chainGameLockAt } from '../../supabase/functions/_shared/chainGameRules';

export default function CrazyChainPage() {
  const { user } = useAuth();
  const { club } = useClub();
  const { season, loading: seasonLoading } = useActiveSeason();
  const { weeks, loading, error, refetch } = useCrazyChainWeeks(season?.id);
  const [params, setParams] = useSearchParams();
  const week = chooseChainBoardWeek(weeks, Number(params.get('week')), season?.current_week);
  useEffect(() => {
    if (week && Number(params.get('week')) !== week.week_number) setParams({ week: String(week.week_number) }, { replace: true });
  }, [week, params, setParams]);
  if (seasonLoading || (loading && !weeks.length)) return <div className="h-64 rounded-2xl pk-skeleton" />;
  if (error) return <div className="glass-card p-5"><p role="alert">{error.message}</p><Button onClick={() => void refetch()}>Retry</Button></div>;
  if (!season || !week) return <p className="glass-card p-5">No active NFL week.</p>;
  return <CrazyChainWeek key={JSON.stringify([club?.id, user?.id, week.id])} season={season} week={week}>
    <label className="block space-y-1">
      <span className="text-xs font-bold text-muted-foreground">Week</span>
      <select aria-label="Crazy Chain week" value={week.week_number} onChange={event => setParams({ week: event.target.value })} className="w-full min-h-11 rounded-xl border border-input bg-background px-3 text-sm">
        {weeks.map(item => <option key={item.id} value={item.week_number}>{item.label || 'Week ' + item.week_number} · {item.marketCount} predictions</option>)}
      </select>
    </label>
  </CrazyChainWeek>;
}

function CrazyChainWeek({ season, week, children }: { season: NflSeason; week: CrazyChainBoardWeek; children: ReactNode }) {
  const { user } = useAuth();
  const cache = useQueryClient();
  const { games, loading: gamesLoading, error: gamesError, refetch: refreshGames } = useWeekGames(week.id);
  const { markets, loading: marketsLoading, error: marketsError, refetch: refreshMarkets } = useCrazyChainMarkets(week.id);
  const { entry, loading: entryLoading, error: entryError, refetch: refreshEntry } = useMyCrazyChainEntry(week.id);
  const { standings, error: standingsError } = useCrazyChainStandings(season.id);
  const { board, migrationReady, availabilityReady, now, loading: boardLoading, error: boardError, refetch: refreshBoard } = useCrazyChainBoard(week.id, games, season);
  const { cards, error: cardsError } = useMyCrazyChainGameCards(week.id, undefined, migrationReady);
  const [drafts, setDrafts] = useState<Record<string, string[]>>({});
  const [saving, setSaving] = useState<string | null>(null);
  const inFlight = useRef(false);
  const [receipt, setReceipt] = useState<{ gameId: string; removed: boolean } | null>(null);
  const [failure, setFailure] = useState<{ gameId: string; message: string } | null>(null);
  const [search, setSearch] = useState('');
  const [gameFilter, setGameFilter] = useState('all');
  const mine = standings.find(row => row.user_id === user?.id);
  const marketMap = useMemo(() => new Map(markets.map(m => [m.id,m])), [markets]);
  const savedByGame = useMemo(() => {
    const result = new Map<string,string[]>();
    for (const leg of entry?.legs || []) {
      const gameId = marketMap.get(leg.market_id)?.game_id;
      if (gameId) result.set(gameId,[...(result.get(gameId) || []),leg.market_id]);
    }
    return result;
  }, [entry,marketMap]);
  const isOpen = (game: NflGame) => migrationReady && !boardError && chainGameIsOpen(game,now)
    && board?.games?.find(item => item.game_id === game.id)?.unlocked === true;
  const loading = gamesLoading || marketsLoading || entryLoading || boardLoading;
  const error = gamesError || marketsError || entryError || boardError?.message;
  const visible = games.filter(game => markets.some(m => m.game_id === game.id) && (gameFilter === 'all' || game.id === gameFilter));
  const term = search.trim().toLowerCase();
  const matchups = visible.map(game => {
    const rows = markets.filter(market => market.game_id === game.id && (!term ||
      [market.display_text, game.home_team?.abbr, game.away_team?.abbr, game.home_team?.name, game.away_team?.name]
        .join(' ').toLowerCase().includes(term)));
    return { game, rows };
  }).filter(matchup => matchup.rows.length);

  async function saveGame(game: NflGame, selections: string[]) {
    if (inFlight.current || !isOpen(game)) return;
    inFlight.current = true;
    setSaving(game.id);
    setFailure(null);
    setReceipt(null);
    try {
      await saveCrazyChainGame(game.id, selections);
    } catch (error) {
      setFailure({ gameId: game.id, message: error instanceof Error ? error.message : 'Couldn’t save these picks. Try again.' });
      void Promise.allSettled([refreshMarkets(), refreshEntry(), refreshBoard()]);
      inFlight.current = false;
      setSaving(null);
      return;
    }

    // Only the save RPC can confirm a card. A later standings refresh is independent.
    setReceipt({ gameId: game.id, removed: selections.length === 0 });
    try {
      const refreshed = await refreshEntry();
      if (!refreshed.isError) {
        setDrafts(current => {
          const next = { ...current };
          delete next[game.id];
          return next;
        });
      }
    } finally {
      inFlight.current = false;
      setSaving(null);
      void Promise.allSettled(['crazy-chain-game-cards', 'crazy-chain-standings', 'crazy-chain-history']
        .map(key => cache.invalidateQueries({ queryKey: [key] })));
    }
  }
  return <div className="member-page nfl-chain-page space-y-4 pb-8">
    <TurfBackdrop className="nfl-chain-hero p-4 sm:p-5">
      <p className="pk-section-label flex items-center gap-2"><Zap className="w-3 h-3 text-gold" aria-hidden /> {week.label || `Week ${week.week_number}`}</p>
      <h1 className="nfl-chain-title mt-2">Crazy Chain</h1>
      <p className="nfl-chain-copy mt-2 max-w-prose">Pick as many predictions as you like for a game. Hit them all to grow your chain. One miss breaks it.</p>
      <div className="nfl-chain-stats mt-4">
        {[['Current',mine?.current_chain || 0],['Best',mine?.best_chain || 0],['Pending picks',entry?.legs.filter(l => l.status === 'pending').length || 0]].map(([label,value]) =>
          <div key={label} className="nfl-chain-stat"><p>{value}</p><span>{label}</span></div>)}
      </div>
      {standingsError && <p role="alert" className="text-xs text-white/75 mt-2">Standings could not refresh. Last available totals shown.</p>}
    </TurfBackdrop>
    <details className="nfl-chain-rules">
      <summary><Clock3 aria-hidden size={15} /><span>Crazy Chain picks lock 30 minutes before kickoff.</span><ChevronDown aria-hidden size={15} /></summary>
      <div>
        <p>Each matchup locks separately. Games at the same kickoff are scored together. Missing stats stay pending until verified.</p>
        <p>You can pick a player with an availability warning. If they’re ruled out before kickoff, the pick is void and your chain is safe. Save any replacement before that game’s deadline.</p>
        {board?.checked_at && <p>Availability checked {format(new Date(board.checked_at), 'MMM d, h:mm a')}.</p>}
      </div>
    </details>
    {children}
    {!loading && !migrationReady && <p role="alert" className="rounded-xl border border-primary/30 p-3 text-sm">The Crazy Chain 30-minute SQL update is required before new picks can be saved. Existing picks are preserved.</p>}
    {migrationReady && !availabilityReady && <p role="alert" className="rounded-xl border border-primary/30 p-3 text-sm">Install the player availability SQL update and deploy the availability checker to enable advisory-only checks and automatic cancellations.</p>}
    {cardsError && <p role="alert" className="text-sm text-destructive">{cardsError}</p>}
    {error ? <div className="glass-card p-4"><p role="alert" className="text-sm">{error}</p><Button className="mt-2" variant="outline" onClick={() => void Promise.all([refreshGames(),refreshMarkets(),refreshEntry(),refreshBoard()])}><RefreshCw className="w-4 h-4 mr-2" /> Retry</Button></div>
      : loading ? <div className="h-40 rounded-xl pk-skeleton" role="status"><span className="sr-only">Loading predictions</span></div>
      : <>
        <div className="grid sm:grid-cols-2 gap-2">
          <Input aria-label="Search predictions" placeholder="Search a player or team…" value={search} onChange={event => setSearch(event.target.value)} className="min-h-11" />
          <select aria-label="Filter by matchup" value={gameFilter} onChange={event => setGameFilter(event.target.value)} className="min-h-11 min-w-0 rounded-md border border-input bg-background px-3 text-sm">
            <option value="all">All matchups</option>
            {games.filter(g => markets.some(m => m.game_id === g.id)).map(g => <option key={g.id} value={g.id}>{g.away_team?.abbr} @ {g.home_team?.abbr}</option>)}
          </select>
        </div>
        {!matchups.length && (search.trim() || gameFilter !== 'all' ? <div className="glass-card p-4">
          <p role="status" className="text-sm">No predictions match these filters.</p>
          <Button variant="outline" className="mt-2 min-h-11" onClick={() => { setSearch(''); setGameFilter('all'); }}>Clear filters</Button>
        </div> : <p className="glass-card p-5 text-sm text-muted-foreground">No predictions published for these games yet.</p>)}
        <div className="nfl-chain-game-grid">
        {matchups.map(({ game, rows }) => {
          const open = isOpen(game);
          const saved = savedByGame.get(game.id) || [];
          // Polls update results without replacing unsaved drafts. Expired drafts
          // are never presented as saved picks and cannot be submitted.
          const selected = open ? (drafts[game.id] ?? saved).filter(id => saved.includes(id) || marketMap.get(id)?.status === 'open') : saved;
          const activeSelected = selected.filter(id => marketMap.get(id)?.status === 'open').length;
          const changed = selected.length !== saved.length || selected.some(id => !saved.includes(id));
          const card = cards.find(c => c.game_id === game.id);
          const busy = saving === game.id;
          const confirmed = !changed && receipt?.gameId === game.id;
          const errorMessage = failure?.gameId === game.id && failure.message;
          return <section key={game.id} className="glass-card nfl-chain-board-card overflow-hidden" data-confirmed={confirmed || undefined}>
            <GameHeader game={game} open={open} />
            {card && <div className="px-3.5 py-2 bg-muted/30 border-b border-border text-xs flex flex-wrap gap-x-3 gap-y-1">
              <span className="font-bold">{card.voids === card.links_risked ? 'Voided · chain preserved' : card.status === 'locked' ? (game.status === 'final' ? 'Awaiting verified stats' : open ? 'Saved · editable' : 'Picks locked') : card.status === 'won' ? 'Perfect game · ' + card.hits + ' hits' : card.status === 'lost' ? 'Game missed' : 'Voided · chain preserved'}</span>
              <span className="text-muted-foreground">{card.hits} hit · {card.misses} missed · {card.pending} pending{card.voids ? ' · ' + card.voids + ' void' : ''}</span>
            </div>}
            <div className="divide-y divide-border">
              {rows.map(market => {
                const leg = entry?.legs.find(l => l.market_id === market.id);
                const chosen = selected.includes(market.id);
                const note = chainAvailabilityNote(market,now);
                const result = leg?.status !== 'pending' ? leg?.status : null;
                const cancelled = market.status === 'void' || result === 'void';
                const reason = leg?.void_reason || market.void_reason;
                return <button key={market.id} type="button" aria-pressed={chosen}
                  disabled={!open || busy || market.status !== 'open'}
                  onClick={() => {
                    if (receipt?.gameId === game.id) setReceipt(null);
                    if (errorMessage) setFailure(null);
                    setDrafts(current => ({ ...current, [game.id]: chosen ? selected.filter(id => id !== market.id) : [...selected, market.id] }));
                  }}
                  className="nfl-chain-market w-full text-left px-3.5 py-3 flex items-start gap-3 disabled:cursor-default"
                  data-pick-result={result || undefined}>
                  <span aria-hidden className="nfl-chain-socket mt-0.5 shrink-0">
                    {cancelled ? <X className="w-4 h-4 text-muted-foreground" /> : result === 'miss' ? <X className="w-4 h-4" /> : chosen ? <Check className="w-4 h-4" /> : null}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold leading-snug">{leg?.display_text || market.display_text}</span>
                    <span className="block text-xs text-muted-foreground mt-1">{CHAIN_MARKET_LABELS[market.market_type]} · {formatThreshold(market.operator,market.threshold)}</span>
                    {note && market.status === 'open' && <span className="block text-xs text-muted-foreground mt-1">{note}</span>}
                    {cancelled && <span className="block text-xs text-muted-foreground mt-1">{reason || 'Prediction voided; no link earned and no chain penalty.'}</span>}
                  </span>
                  {(result || cancelled) && <span className={'text-xs font-bold shrink-0 ' + (result === 'miss' ? 'text-destructive' : 'text-primary')}>{cancelled ? 'Void' : result}{leg?.actual_value != null ? ' · ' + leg.actual_value : ''}</span>}
                </button>;
              })}
            </div>
            {errorMessage && <p role="alert" className="px-3.5 py-2 text-sm text-destructive">{errorMessage}</p>}
            {open ? <div className="nfl-chain-slip">
              <div className="nfl-chain-slip-status" aria-live="polite" aria-atomic="true">
                <strong>{busy ? 'Saving…' : changed ? 'Unsaved changes' : saved.length ? 'Picks saved' : confirmed && receipt?.removed ? 'Picks removed' : 'Choose predictions'}</strong>
                <span>{activeSelected} active pick{activeSelected === 1 ? '' : 's'}{!changed && saved.length > 0 ? ' · Editable' : ''}</span>
              </div>
              <Button aria-label={'Save picks for ' + game.away_team?.abbr + ' at ' + game.home_team?.abbr}
                onClick={() => void saveGame(game, selected)} disabled={!changed || saving !== null} aria-busy={busy}
                className="nfl-chain-commit min-h-11 gap-2">
                {busy ? <LoaderCircle aria-hidden size={16} className="nfl-chain-saving" /> : !changed && saved.length ? <CheckCheck aria-hidden size={16} /> : <Link2 aria-hidden size={16} />}
                {busy ? 'Saving' : changed && !selected.length ? 'Remove picks' : !changed && saved.length ? 'Saved' : 'Save picks'}
              </Button>
            </div> : <p className="px-3.5 py-2.5 border-t border-border text-xs text-muted-foreground flex items-center gap-2"><LockKeyhole className="w-3.5 h-3.5 shrink-0" aria-hidden />{migrationReady ? 'Picks closed for this game.' : 'Database update required to enable per-game picks.'}</p>}
          </section>;
        })}
        </div>
      </>}
  </div>;
}
function GameHeader({game,open}:{game:NflGame;open:boolean}) {
  return <div className="p-3.5 bg-muted/25 border-b border-border space-y-2">
    <div className="flex items-center gap-2">
      <TeamLogo team={game.away_team} size={22} /><p className="text-sm font-black flex-1">{game.away_team?.abbr} @ {game.home_team?.abbr}</p><TeamLogo team={game.home_team} size={22} />
      {game.status !== 'scheduled' && <span className="text-sm font-bold tabular-nums">{game.away_score ?? '—'}–{game.home_score ?? '—'} · {game.status}</span>}
    </div>
    <p className="text-xs text-muted-foreground">Kickoff {format(new Date(game.kickoff_at),'EEE, MMM d · h:mm a')}</p>
    <p className="text-xs font-semibold">{open ? 'Pick by ' : 'Deadline: '}{format(new Date(chainGameLockAt(game)),'EEE, MMM d · h:mm a')} · 30m before kickoff</p>
  </div>;
}
