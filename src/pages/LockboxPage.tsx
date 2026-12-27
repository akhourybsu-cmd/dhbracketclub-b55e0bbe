import { lazy, Suspense, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Gem,
  KeyRound,
  LockKeyhole,
  Map,
  Star,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { VAULTBOUND } from '@/lib/lockbox/brand';
import { VaultboundMark } from '@/components/lockbox/adventure/VaultboundMark';
import { useAuth } from '@/contexts/AuthContext';
import { useClub } from '@/contexts/ClubContext';
import { useDriveSound } from '@/components/games/useDriveSound';
import { chapters, frontier, LEVELS, layers, type RecordBook } from '@/lib/lockbox/adventure';
import { edition } from '@/lib/lockbox/edition';
import { readBook, resume, slotKey, type Receipt } from '@/lib/lockbox/service';
import { RelicArt, RELIC_NAMES, VaultArt } from '@/components/lockbox/adventure/VaultArt';
import { AdventureRun, Stars } from '@/components/lockbox/adventure/AdventureRun';
import '@/components/lockbox/adventure/adventure.css';

const ClubVaultPage = lazy(() => import('@/components/lockbox/adventure/ClubVaultPage'));
const modes = [
  ['adventure', 'Journey', Map],
  ['daily', 'Daily', CalendarDays],
  ['collection', 'Treasures', Gem],
  ['club', 'Club', Users],
] as const;
const themes = ['#186557', '#244b82', '#872934', '#623880', '#12697f', '#78511d'];
const sum = (numbers: number[]) => numbers.reduce((s, n) => s + n, 0);

function Loading() {
  return (
    <div className="lb-notice" role="status">
      <img className="lb-key" width={80} height={80} src={VAULTBOUND.artwork} alt="" />
      Opening the vault…
    </div>
  );
}
function Clock({ book }: { book: Receipt }) {
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    const interval = setInterval(() => setNow(performance.now()), 1000);
    return () => clearInterval(interval);
  }, []);
  const s = Math.max(0, book.remaining - Math.floor((now - book.synced) / 1000));
  return (
    <span className="lb-time">
      New vault in{' '}
      {[Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60]
        .map((n) => String(n).padStart(2, '0'))
        .join(':')}
    </span>
  );
}

function RouteMap({
  book,
  chapter,
  chosen,
  choose,
}: {
  book: RecordBook;
  chapter: number;
  chosen: number;
  choose: (level: number) => void;
}) {
  const limit = frontier(book);
  return (
    <div className="lb-map" aria-label="Chapter levels" key={chapter}>
      <svg viewBox="0 0 500 200" preserveAspectRatio="none" aria-hidden="true">
        {[
          ['#0c1316', 22],
          ['#a06a37', 13],
          ['#f9ce82', 7],
          ['#724827', 3],
        ].map(([stroke, width]) => (
          <path
            key={stroke}
            d="M50 52 Q100 26 150 48 T250 51 T350 51 T450 50 V147 Q400 175 350 149 T250 151 T150 150 T50 151"
            fill="none"
            stroke={String(stroke)}
            strokeWidth={width}
            strokeLinejoin="round"
          />
        ))}
      </svg>
      {Array.from({ length: 10 }, (_, i) => {
        const level = chapter * 10 + i + 1,
          rating = book.best[level - 1] || 0,
          locked = level > limit;
        return (
          <button
            key={level}
            disabled={locked}
            onClick={() => choose(level)}
            aria-pressed={level === chosen}
            style={{ gridArea: `${i < 5 ? 1 : 2}/${i < 5 ? i + 1 : 10 - i}` }}
            aria-label={`Level ${level}${level % 5 === 0 ? ', relic vault' : ''}, ${locked ? 'locked' : rating ? rating + ' stars' : 'ready'}`}
            className={level % 5 === 0 ? 'lb-jewel-node' : ''}
          >
            <span>{locked ? <LockKeyhole size={16} /> : level}</span>
            {level % 5 === 0 && <Gem className="lb-map-gem" size={16} />}
            {rating > 0 && <Stars count={rating} />}
          </button>
        );
      })}
    </div>
  );
}

function TreasureRoom({ book, open }: { book: Receipt; open: (level: number) => void }) {
  const [selected, select] = useState<number | null>(null);
  const earned = selected !== null && book.relics[selected] > 0;
  return (
    <div className="lb-cabinet">
      <div className="lb-title">
        <small>
          {book.relics.filter(Boolean).length} / 12 FOUND · {book.dailyCount} DAILY{' '}
          {book.dailyCount === 1 ? 'VAULT' : 'VAULTS'}
        </small>
        <h2>Treasure room</h2>
      </div>
      <div className="lb-shelves">
        {RELIC_NAMES.map((name, i) => (
          <button
            key={name}
            data-empty={!book.relics[i]}
            aria-label={`${name}, ${book.relics[i]} collected, level ${(i + 1) * 5}`}
            aria-pressed={selected === i}
            onClick={() => select(selected === i ? null : i)}
          >
            <RelicArt kind={i} />
            <span>{book.relics[i] ? '× ' + book.relics[i] : 'Lv ' + (i + 1) * 5}</span>
          </button>
        ))}
      </div>
      <div className="lb-relic-info" aria-live="polite">
        {selected === null ? (
          <p>Open every fifth vault or beat the daily to collect a relic. Tap a treasure to inspect it.</p>
        ) : (
          <>
            <RelicArt kind={selected} />
            <div>
              <h3>{RELIC_NAMES[selected]}</h3>
              <p>
                {earned ? `${book.relics[selected]} collected` : chapters[Math.floor(selected / 2)]} · Level{' '}
                {(selected + 1) * 5}
              </p>
            </div>
            {frontier(book) >= (selected + 1) * 5 && (
              <button
                className="lb-icon"
                aria-label="Play relic level"
                onClick={() => open((selected + 1) * 5)}
              >
                <ChevronRight />
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function VaultHub({
  book,
  daily,
  member,
  club,
  open,
  selected,
  setSelected,
  play,
}: {
  book: Receipt;
  daily: boolean;
  member: string;
  club: string;
  open: (level: number) => void;
  selected: number | null;
  setSelected: (n: number | null) => void;
  play: () => void;
}) {
  const limit = frontier(book),
    level = daily ? 0 : Math.min(selected ?? limit, LEVELS);
  const chapter = daily ? Math.floor((Date.parse(book.day) / 86400000) % 6) : Math.floor((level - 1) / 10);
  const unlocked = level <= limit;
  const score = daily ? book.today : book.best[level - 1];
  const draft = resume(slotKey(club, member, level), daily ? book.day : 'campaign', edition(level, book.day));
  const continuing = !!draft.flat().length;
  const change = (n: number) => {
    play();
    setSelected(n);
  };
  const buttonText = continuing ? 'Continue' : score ? 'Replay' : 'Open';
  const action = daily ? `${buttonText} daily vault` : `${buttonText} level ${level}`;
  const lockCount = layers(level);
  return (
    <section
      className={'lb-hub' + (daily ? ' lb-daily' : '')}
      aria-label={daily ? 'Daily vault' : 'Adventure map'}
    >
      <div className="lb-display" key={chapter}>
        <div className="lb-title">
          <small>{daily ? 'TODAY’S CHALLENGE' : `CHAPTER 0${chapter + 1}   /   06`}</small>
          <h2>{daily ? 'The daily vault' : chapters[chapter]}</h2>
        </div>
        <div className="lb-showpiece">
          {!daily && (
            <button
              className="lb-icon"
              disabled={chapter === 0}
              onClick={() => change(Math.max(1 + (chapter - 1) * 10, Math.min(chapter * 10, limit)))}
              aria-label="Previous chapter"
            >
              <ChevronLeft />
            </button>
          )}
          <button
            className="lb-chest"
            aria-label={unlocked ? action + ' from vault' : 'Chapter locked'}
            disabled={!unlocked}
            onClick={() => open(level)}
          >
            <VaultArt chapter={chapter} />
          </button>
          {!daily && (
            <button
              className="lb-icon"
              disabled={chapter === 5}
              onClick={() => change(Math.max((chapter + 1) * 10 + 1, Math.min(limit, (chapter + 2) * 10)))}
              aria-label="Next chapter"
            >
              <ChevronRight />
            </button>
          )}
        </div>
        <div className="lb-engraving">
          {daily ? (
            <Clock book={book} />
          ) : (
            <>
              <Gem size={15} />
              {RELIC_NAMES[2 * chapter + Number(level % 10 > 5 || level % 10 === 0)]} · Lv{' '}
              {chapter * 10 + (level % 10 > 5 || level % 10 === 0 ? 10 : 5)}
            </>
          )}
        </div>
      </div>
      <div className="lb-select">
        {daily ? (
          <div className="lb-daily-note">
            {score ? (
              <>
                <Stars count={score} />
                <h3>Today’s prize collected</h3>
                <p>Replay to improve your stars. A new treasure arrives at midnight Eastern.</p>
              </>
            ) : (
              <>
                <div className="lb-seals">
                  {[0, 1, 2].map((i) => (
                    <span key={i}>{i < draft.length - 1 ? '✓' : i + 1}</span>
                  ))}
                </div>
                <h3>Three locks. One treasure.</h3>
                <p>Everyone gets the same vault. Find the relic inside before midnight Eastern.</p>
              </>
            )}
          </div>
        ) : (
          <RouteMap book={book} chapter={chapter} chosen={level} choose={change} />
        )}
        <div className="lb-bottom-action">
          <p>
            {!unlocked
              ? `Finish level ${chapter * 10} to open this chapter`
              : score === 3
                ? 'All three stars earned'
                : continuing
                  ? `Lock ${draft.length} of ${lockCount} · Saved on this device`
                  : daily
                    ? 'One prize per day'
                    : level === 1
                      ? 'Match three dials to open your first lock'
                      : `${lockCount} ${lockCount === 1 ? 'lock' : 'locks'} · ${level % 5 === 0 ? 'Relic vault' : 'Relic at level ' + (level + 5 - (level % 5))}`}
          </p>
          <button data-start className="lb-primary" onClick={() => (unlocked ? open(level) : change(limit))}>
            <KeyRound size={21} />
            {unlocked ? action : `Back to level ${limit}`}
            <ChevronRight size={19} />
          </button>
        </div>
      </div>
    </section>
  );
}

function Lockbox({ club, member }: { club: string; member: string }) {
  const [params, set] = useSearchParams();
  const [selected, setSelected] = useState<number | null>(null);
  const mode = modes.find(([id]) => params.get('mode') === id)?.[0] ?? 'adventure';
  const key = ['lockbox-adventure-v1', club, member];
  const cache = useQueryClient();
  const query = useQuery({
    queryKey: key,
    queryFn: () => readBook(club, member),
    retry: 1,
    staleTime: 15000,
    refetchOnWindowFocus: 'always',
  });
  const book = query.data;
  const { refetch } = query;
  useEffect(() => {
    if (!book) return;
    const timer = setTimeout(
      () => void refetch(),
      Math.max(1200, book.remaining * 1000 + book.synced - performance.now() + 300),
    );
    return () => clearTimeout(timer);
  }, [book, refetch]);
  const { play, muted, toggle } = useDriveSound();
  const daily = mode === 'daily';
  const raw = params.get('level');
  const level = raw === null ? -1 : Number(raw);
  const playing =
    book &&
    Number.isInteger(level) &&
    ((daily && level === 0) || (mode === 'adventure' && level > 0 && level <= frontier(book)));
  const open = (n: number, replace = false) => {
    play('step');
    set({ mode: n ? 'adventure' : 'daily', level: String(n) }, { replace });
  };
  const close = (completed: boolean) => {
    if (!daily) setSelected(completed && book ? frontier(book) : level);
    set({ mode }, { replace: true });
  };
  const position = playing ? level : (selected ?? (book ? frontier(book) : 1));
  const chapter =
    daily && book
      ? Math.floor(Date.parse(book.day) / 86400000) % 6
      : Math.floor((Math.max(1, position) - 1) / 10);
  return (
    <div
      className="lb-world"
      data-screen={playing ? 'play' : mode}
      style={{ '--lb-aura': themes[chapter] } as React.CSSProperties}
    >
      <div className="lb-workshop" aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
        <i />
        <i />
      </div>
      <div className="lb-shell">
        <header className="lb-bar">
          {playing ? (
            <button className="lb-icon lb-home" aria-label="Back to map" onClick={() => close(false)}>
              <ArrowLeft size={20} />
            </button>
          ) : (
            <Link className="lb-icon" to="/dh-games" aria-label="Back to DH Games">
              <ArrowLeft size={20} />
            </Link>
          )}
          <h1 aria-label={VAULTBOUND.name}>
            <VaultboundMark />
          </h1>
          <button className="lb-icon" aria-label={muted ? 'Unmute sound' : 'Mute sound'} onClick={toggle}>
            {muted ? <VolumeX size={19} /> : <Volume2 size={19} />}
          </button>
        </header>
        <div className="lb-main" key={mode}>
          {mode === 'club' ? (
            <div className="lb-club">
              <Suspense fallback={<Loading />}>
                <ClubVaultPage />
              </Suspense>
            </div>
          ) : !book ? (
            query.isError ? (
              <div className="lb-notice" role="alert">
                Couldn’t load your vault.
                <button className="lb-primary" onClick={() => void refetch()}>
                  Retry
                </button>
              </div>
            ) : (
              <Loading />
            )
          ) : playing ? (
            <AdventureRun
              key={level}
              level={level}
              book={book}
              member={member}
              club={club}
              play={play}
              onSave={(value) => cache.setQueryData(key, value)}
              home={() => close(true)}
              next={() => open(level + 1, true)}
            />
          ) : mode === 'collection' ? (
            <TreasureRoom book={book} open={open} />
          ) : (
            <VaultHub
              key={mode}
              {...{ book, member, club, daily, open, selected, setSelected }}
              play={() => play('step')}
            />
          )}
        </div>
        {!playing && (
          <nav className="lb-nav" aria-label={VAULTBOUND.name}>
            {modes.map(([id, label, Icon]) => (
              <button
                key={id}
                data-tab={id}
                aria-current={mode === id ? 'page' : undefined}
                onClick={() => {
                  play('step');
                  if (id === 'adventure') setSelected(null);
                  set({ mode: id }, { replace: true });
                }}
              >
                <Icon size={20} />
                {label}
                {id === 'daily' && book && !book.today && <i />}
              </button>
            ))}
          </nav>
        )}
        {book && !playing && mode === 'adventure' && (
          <div className="lb-totals" aria-label="Campaign progress">
            <span>
              <Star size={14} />
              {sum(book.best)} / {LEVELS * 3}
            </span>
            <span>
              <Gem size={14} />
              {sum(book.relics)}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

export default function LockboxPage() {
  const { club } = useClub();
  const { user } = useAuth();
  return club && user ? <Lockbox club={club.id} member={user.id} key={club.id + user.id} /> : <Loading />;
}
