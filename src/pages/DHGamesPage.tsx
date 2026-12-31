import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type PointerEvent } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight, Disc3, Gamepad2, LayoutGrid, LoaderCircle, Play, RefreshCw, Volume2, VolumeX } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { DH1Standings } from '@/components/games/DH1Standings';
import { DH1Console } from '@/components/games/DH1Console';
import { DiscFace } from '@/components/games/DH1Disc';
import { useDriveSound } from '@/components/games/useDriveSound';
import { primeDrive } from '@/games/flamingo/intro/drive';
import { warmGame } from '@/components/games/dh1Load';
import { discArtwork, twoDigits } from '@/components/games/dh1Artwork';
import { useAuth } from '@/contexts/AuthContext';
import { useClub } from '@/contexts/ClubContext';
import { canDiscoverAsset } from '@/types/assets';
import { useClubAssets } from '@/hooks/useClubAssets';
import { discSelectionKey, MODERN_GAMES, visibleLibraryGames, type LibraryGame } from '@/lib/gameLibraries';
import '@fontsource/sora/latin-800.css';
import './dhGamesPage.css';

const launchMs = 1630;
function readSelection(key: string) {
  try { return localStorage.getItem(key); } catch { return null; }
}

function Header({ grid, toggle, muted, sound, standings }: {
  standings?: ReactNode;
  grid?: boolean; toggle?: () => void; muted?: boolean; sound?: () => void;
}) {
  return <header className="dh1-header">
    <Link to="/compete" className="dh1-icon" aria-label="Compete"><ArrowLeft /><span>Compete</span></Link>
    <h1 id="dhg-heading"><b>DH</b> Games</h1>
    <div className="dh1-toggles">
      {standings}
      {sound && <button type="button" className="dh1-icon" aria-label={muted ? 'Enable console sound' : 'Mute console sound'} onClick={sound}>{muted ? <VolumeX /> : <Volume2 />}</button>}
      {toggle && <button type="button" className="dh1-icon" aria-label={grid ? 'Back to console' : 'All games'} onClick={toggle}>{grid ? <Disc3 /> : <LayoutGrid />}</button>}
    </div>
  </header>;
}

// Signed, circular distance. A wrapped disc goes behind the stack, never over the face.
function offset(index: number, current: number, length: number) {
  let d = index - current;
  if (d > length / 2) d -= length;
  if (d < -length / 2) d += length;
  return d;
}

function discNumber(game: LibraryGame) {
  return MODERN_GAMES.findIndex(entry => entry.slug === game.slug) + 1;
}

type Flight = { slug: string; disc: DOMRect; unit: DOMRect };
function Insertion({ game, flight, skip }: { game: LibraryGame; flight: Flight; skip: () => void }) {
  const { unit, disc } = flight;
  const skipButton = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => { skipButton.current?.focus({ preventScroll: true }); }, []);
  return <div className="dh1-launch" role="dialog" aria-modal="true" aria-label={`Starting ${game.title}`}
    style={{
      '--start-x': disc.left + disc.width / 2 + 'px', '--start-y': disc.top + disc.height / 2 + 'px',
      '--start-size': disc.width+'px', '--unit-x': unit.left + unit.width / 2+'px',
      '--unit-y': unit.top + unit.height * .6+'px', '--unit-width': unit.width+'px',
      '--duration': launchMs + 'ms',
    } as CSSProperties}>
    <div className="dh1-load-unit"><DH1Console loading /></div>
    <div className="dh1-slot-mask">
      <div className="dh1-flight"><div className="dh1-spin"><DiscFace game={game} number={discNumber(game)} /></div></div>
    </div>
    <div className="dh1-boot">
      <div className="dh1-boot-mark" aria-hidden="true">DH<i>1</i></div>
      <div className="dh1-read-light" />
      <p role="status">Starting {game.title}</p>
    </div>
    <button type="button" ref={skipButton} className="dh1-skip" onClick={skip}>Skip <ChevronRight size={16} /></button>
  </div>;
}

function Console({ games, storageKey }: { games: LibraryGame[]; storageKey: string }) {
  const navigate = useNavigate();
  const [selected, setSelected] = useState(() => readSelection(storageKey));
  const [standingsOpen, setStandingsOpen] = useState(false);
  const [grid, setGrid] = useState(false);
  const [flight, setFlight] = useState<Flight | null>(null);
  const { muted, toggle, play, stop } = useDriveSound();
  const rack = useRef<HTMLUListElement>(null);
  const unit = useRef<HTMLButtonElement>(null);
  const leaving = useRef(false);
  const focusDisc = useRef(false);
  const drag = useRef<{ id: number; x: number; y: number; dx: number; moved: boolean }>();
  const suppressClick = useRef(false);
  const index = Math.max(0, games.findIndex(g => g.slug === selected));
  const current = games[index];
  const { image, accent, position } = discArtwork(current.slug);
  const inserting = flight?.slug === current.slug;
  const canBrowse = games.length > 1;
  const finish = useCallback(() => {
    if (!inserting || leaving.current) return;
    leaving.current = true;
    navigate(current.path, { state: { dh1: current.slug } });
  }, [current, inserting, navigate]);

  useEffect(() => {
    if (!flight) return;
    if (!inserting) { stop(); setFlight(null); return; }
    const timeout = window.setTimeout(finish, launchMs);
    return () => window.clearTimeout(timeout);
  }, [flight, finish, inserting, stop]);

  useLayoutEffect(() => {
    if (!focusDisc.current || inserting) return;
    focusDisc.current = false;
    const disc = rack.current?.querySelector<HTMLAnchorElement>('[aria-current=true]');
    disc?.focus({ preventScroll: true });
    if (grid) disc?.scrollIntoView?.({ block: 'nearest' });
  }, [grid, current, inserting]);

  function remember(game: LibraryGame) {
    try { localStorage.setItem(storageKey, game.slug); } catch { /* The session still works without storage. */ }
  }

  function choose(next: number, focus = false) {
    if (inserting) return;
    const game = games[(next + games.length) % games.length];
    if (game !== current) play('step');
    focusDisc.current = focus || grid;
    setGrid(false);
    setSelected(game.slug);
    remember(game);
  }

  function launch() {
    if (inserting || leaving.current || grid) return;
    const disc = rack.current?.querySelector<HTMLAnchorElement>('[aria-current=true]');
    if (!disc || !unit.current) return;
    remember(current);
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      leaving.current = true;
      navigate(current.path, { state: { dh1: current.slug } });
      return;
    }
    if (current.path === '/narrative') primeDrive(storageKey,muted);
    warmGame(current.path);
    play('insert');
    setFlight({ slug: current.slug, disc: disc.getBoundingClientRect(), unit: unit.current.getBoundingClientRect() });
  }

  function swapView() {
    focusDisc.current = true;
    setGrid(!grid);
    play('step');
  }

  useEffect(() => {
    function keyboard(event: KeyboardEvent) {
      if (standingsOpen || event.defaultPrevented || event.metaKey || event.altKey || event.ctrlKey || event.isComposing) return;
      if (inserting) {
        if (event.key === 'Tab') event.preventDefault();
        if (event.key === 'Escape') { event.preventDefault(); stop(); focusDisc.current = true; setFlight(null); }
        return;
      }
      if (event.key === 'Escape') {
        if (grid) swapView();
        else navigate('/compete');
      } else if (grid) return;
      else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        const focused = rack.current?.contains(document.activeElement);
        choose(index + (event.key === 'ArrowRight' ? 1 : -1), focused);
      } else if (event.key === 'Home' || event.key === 'End') choose(event.key === 'Home' ? 0 : games.length - 1, true);
      else if (event.key === ' ' && rack.current?.contains(document.activeElement) && !event.repeat) launch();
      else if (['Enter', ' '].includes(event.key) && !event.repeat && !(event.target as Element)?.closest?.('button, a')) launch();
      else return;
      event.preventDefault();
    }
    window.addEventListener('keydown', keyboard);
    return () => window.removeEventListener('keydown', keyboard);
  });

  function pointerStart(event: PointerEvent<HTMLUListElement>) {
    suppressClick.current = false;
    if (grid || !canBrowse || !event.isPrimary || event.button !== 0 || inserting) return;
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, dx: 0, moved: false };
    if (event.isTrusted) (event.target as Element).setPointerCapture?.(event.pointerId);
  }
  function pointerMove(event: PointerEvent<HTMLUListElement>) {
    const move = drag.current;
    if (!move || move.id !== event.pointerId) return;
    const dx = event.clientX - move.x;
    if (!move.moved && (Math.abs(dx) < 7 || Math.abs(dx) < Math.abs(event.clientY - move.y))) return;
    move.moved = true;
    move.dx = dx;
    event.currentTarget.dataset.dragging = 'true';
    event.currentTarget.style.setProperty('--pull', Math.max(-120, Math.min(120, dx * .7)) + 'px');
  }
  function pointerEnd(event: PointerEvent<HTMLUListElement>) {
    const move = drag.current;
    if (!move || move.id !== event.pointerId) return;
    drag.current = undefined;
    delete event.currentTarget.dataset.dragging;
    event.currentTarget.style.removeProperty('--pull');
    suppressClick.current = move.moved;
    if (event.type === 'pointerup' && Math.abs(move.dx) >= 32) choose(index + (move.dx < 0 ? 1 : -1));
  }

  return <section className="dh1" aria-labelledby="dhg-heading" data-mode={grid ? 'grid' : 'console'}
    data-loading={inserting} style={{ '--accent': accent } as CSSProperties}>
    <div className="dh1-atmosphere" aria-hidden="true">
      <img key={current.slug} src={image} alt="" style={{ objectPosition: position }} />
    </div>
    <Header grid={grid} toggle={canBrowse || grid ? swapView : undefined} muted={muted} sound={toggle}
      standings={<DH1Standings games={games} current={current} open={standingsOpen} onOpenChange={setStandingsOpen} />} />
    <div className="dh1-stage">
      <ul key={grid ? 'collection' : 'rack'} ref={rack} aria-label="Games" className="dh1-rack" onPointerDown={pointerStart} onPointerMove={pointerMove}
        onPointerUp={pointerEnd} onPointerCancel={pointerEnd} onClickCapture={event => {
          if (suppressClick.current && event.detail) { event.preventDefault(); event.stopPropagation(); }
          suppressClick.current = false;
        }}>
        {games.map((game, i) => {
          const distance = offset(i, index, games.length);
          const selected = game === current;
          return <li key={game.slug} data-offset={distance} data-far={Math.abs(distance) > 2}
            style={{ '--dir': Math.sign(distance), '--depth': Math.abs(distance) } as CSSProperties}>
            <Link to={game.path} data-game={game.slug} draggable={false} tabIndex={grid || selected ? 0 : -1}
              aria-label={game.title + (game.slug === 'vacancy' ? ' · Spare Keys' : '')}
              aria-current={selected ? 'true' : undefined}
              onClick={event => {
                if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey || event.button !== 0) return;
                event.preventDefault();
                if (grid || !selected) choose(i, true);
                else launch();
              }}>
              {(grid || Math.abs(distance) <= 2) && <DiscFace game={game} number={discNumber(game)} />}
              {grid && <span>{game.title}</span>}
            </Link>
          </li>;
        })}
      </ul>
      {!grid && <>
        <div className="dh1-controls">
          <div className="dh1-info" aria-live="polite" aria-atomic="true">
            <div className="dh1-count"><Disc3 size={15} aria-hidden="true" />{twoDigits(index + 1)} <span>/</span> {twoDigits(games.length)}</div>
            <h2 key={current.slug}>{current.title}</h2>
            <p>{current.genre}</p>
          </div>
          <div className="dh1-actions">
            {canBrowse && <button type="button" className="dh1-arrow" aria-label="Previous game" onClick={() => choose(index-1)}><ChevronLeft /></button>}
            <button type="button" className="dh1-play" onClick={launch}><Play size={19} fill="currentColor" aria-hidden="true" />Play game</button>
            {canBrowse && <button type="button" className="dh1-arrow" aria-label="Next game" onClick={() => choose(index+1)}><ChevronRight /></button>}
          </div>
        </div>
        <button className="dh1-unit" type="button" aria-label={`Insert ${current.title} disc`} onClick={launch} ref={unit}><DH1Console loading={false} /></button>
      </>}
    </div>
    {inserting && <Insertion flight={flight} game={current} skip={finish} />}
  </section>;
}

function LoadingLibrary() {
  return <p className="dhg-status" role="status"><LoaderCircle aria-hidden="true" /> Loading games…</p>;
}

function ClubGames({ isClubAdmin, storageKey }: { isClubAdmin: boolean; storageKey: string }) {
  const { isInstalled, isVisible, loading, installedAssetsFailed, refresh } = useClubAssets();
  if (loading) return <LoadingLibrary />;
  const games = visibleLibraryGames('/dh-games', slug => isInstalled(slug) && canDiscoverAsset(slug, isVisible(slug), isClubAdmin));
  if (installedAssetsFailed || !games.length) return <section className="dh1">
    <Header />
    <div className="dhg-empty">
      <Gamepad2 aria-hidden="true" />
      <h2>{installedAssetsFailed ? 'Couldn’t load your games' : 'No games available'}</h2>
      {installedAssetsFailed ? <p>Check your connection and try again.</p> : <p>Games enabled for your club appear here.</p>}
      <button type="button" onClick={refresh}><RefreshCw aria-hidden="true" size={16} /> Check again</button>
    </div>
  </section>;
  return <Console games={games} storageKey={storageKey} />;
}

export default function DHGamesPage() {
  const { user, loading: authLoading } = useAuth();
  const { club, loading: clubLoading, isClubAdmin } = useClub();
  if (authLoading || clubLoading) return <LoadingLibrary />;
  if (!club || !user) return <section className="dh1"><Header /><p className="dhg-empty">Select a club to open its library.</p></section>;
  const key = discSelectionKey(club.id, user.id);
  return <ClubGames key={key} storageKey={key} isClubAdmin={isClubAdmin} />;
}
