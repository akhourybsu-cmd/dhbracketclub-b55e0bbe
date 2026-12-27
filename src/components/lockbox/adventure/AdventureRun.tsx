import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronRight, Lightbulb, RotateCcw, Star, Undo2 } from 'lucide-react';
import { instructions, labels, LEVELS, MAX_MOVES, prize, replay, solved, tap } from '@/lib/lockbox/adventure';
import { edition, nextHint } from '@/lib/lockbox/edition';
import { readBook, remember, resume, slotKey, type Receipt } from '@/lib/lockbox/service';
import { VaultArt, RelicArt, RELIC_NAMES } from './VaultArt';
import { Mechanism } from './Mechanism';

export function Stars({ count }: { count: number }) {
  return (
    <span className="lb-stars" aria-label={count + ' of 3 stars'}>
      {[0, 1, 2].map((i) => (
        <Star key={i} fill={i < count ? 'currentColor' : 'none'} aria-hidden="true" />
      ))}
    </span>
  );
}

function Reveal({
  receipt,
  level,
  home,
  next,
}: {
  receipt: Receipt;
  level: number;
  home: () => void;
  next: () => void;
}) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setOpen(true), 60);
    return () => clearTimeout(id);
  }, []);
  const relic = prize(level, receipt.day);
  const completed = level === LEVELS;
  const beforeNext = level > 0 && level < LEVELS;
  return (
    <section className="lb-win">
      <div className="lb-reveal" data-ready={open}>
        <VaultArt
          chapter={
            level ? Math.floor((level - 1) / 10) : Math.floor((Date.parse(receipt.day) / 86400000) % 6)
          }
          open={open}
        />
        {relic !== null && (
          <div className="lb-prize">
            <RelicArt kind={relic} />
          </div>
        )}
      </div>
      <div className="lb-victory">
        <div role="status">
          <Stars count={receipt.score} />
          <small>
            {completed ? 'ALL 60 VAULTS OPEN' : level ? 'LEVEL ' + level + ' COMPLETE' : 'DAILY VAULT OPEN'}
          </small>
          <h2>{relic !== null ? RELIC_NAMES[relic] : 'Vault opened'}</h2>
          <p>
            {receipt.award !== null
              ? 'Added to your treasure room'
              : relic !== null
                ? 'Already collected · Best stars kept'
                : `Next relic at level ${level + 5 - (level % 5)}`}
          </p>
        </div>
        {beforeNext && (
          <button className="lb-primary lb-next" onClick={next}>
            Level {level + 1}
            <ChevronRight />
          </button>
        )}
        <button className={beforeNext ? 'lb-text' : 'lb-primary'} onClick={home}>
          {level ? 'Back to map' : 'Back to daily'}
        </button>
      </div>
    </section>
  );
}

type Props = {
  level: number;
  book: Receipt;
  club: string;
  member: string;
  onSave: (receipt: Receipt) => void;
  home: () => void;
  next: () => void;
  play: (action: 'step' | 'insert') => void;
};
export function AdventureRun({ level, book, club, member, onSave, home, next, play }: Props) {
  // Pin the original daily until the player leaves, including across midnight.
  const [day] = useState(book.day);
  const stamp = level ? 'campaign' : day;
  const slot = slotKey(club, member, level);
  const plates = useMemo(() => edition(level, day), [level, day]);
  const [actions, setActions] = useState(() => resume(slot, stamp, plates));
  const [hint, setHint] = useState<number | null>(null);
  const [notice, say] = useState('');
  const [receipt, finish] = useState<Receipt | null>(null);
  const [retry, setRetry] = useState(0);
  const [error, setError] = useState('');
  const [local, setLocal] = useState(true);
  const index = actions.length - 1;
  const moves = actions[index],
    puzzle = plates[index];
  const board = useMemo(() => replay(puzzle, moves), [puzzle, moves]);
  const unlocked = solved(puzzle, board);
  const last = index === plates.length - 1;
  const total = actions.flat().length,
    par = plates.reduce((n, p) => n + p.par, 0);
  const expired = !level && book.day !== day;
  const callbacks = useRef({ play, onSave });
  callbacks.current = { play, onSave };
  useEffect(() => {
    if (!receipt) setLocal(remember(slot, stamp, actions));
  }, [slot, stamp, actions, receipt]);
  useEffect(() => {
    if (!unlocked || receipt || expired) return;
    if (!last) {
      const id = setTimeout(
        () => {
          setHint(null);
          say('');
          setActions((prev) => [...prev, []]);
        },
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 100 : 580,
      );
      return () => clearTimeout(id);
    }
    let live = true;
    readBook(club, member, { level, day, moves: actions })
      .then((result) => {
        if (!live) return;
        remember(slot, stamp, [[]]);
        callbacks.current.play('insert');
        callbacks.current.onSave(result);
        finish(result);
      })
      .catch((e) => {
        if (live) setError(e instanceof Error ? e.message : 'Save interrupted. Please try again.');
      });
    return () => {
      live = false;
    };
  }, [actions, unlocked, last, level, club, member, day, retry, receipt, expired, slot, stamp]);
  if (receipt) return <Reveal {...{ receipt, level, home, next }} />;
  if (expired)
    return (
      <div className="lb-notice" role="status">
        Midnight struck. The daily vault has changed.
        <button className="lb-primary" onClick={home}>
          See today’s vault
        </button>
      </div>
    );
  const update = (value: number[]) => {
    play('step');
    say('');
    setHint(null);
    setActions((prev) => [...prev.slice(0, -1), value]);
  };
  const undo = () => update(moves.slice(0, -1));
  function select(i: number) {
    if (unlocked) return;
    if (puzzle.kind === 'trail' && board[board.length - 2] === i) {
      undo();
      return;
    }
    if (moves.length >= MAX_MOVES) {
      say('Move limit reached. Undo or reset this lock.');
      return;
    }
    const result = tap(puzzle, board, i);
    if (result === board) {
      say(puzzle.kind === 'trail' ? 'Choose an unvisited tile next to the key.' : 'That piece is fixed.');
      return;
    }
    update([...moves, i]);
    if (
      puzzle.kind === 'trail' &&
      !solved(puzzle, result) &&
      puzzle.target.every((_, j) => tap(puzzle, result, j) === result)
    ) {
      say('Dead end. Undo a step to change your route.');
    }
    if (
      puzzle.kind === 'weights' &&
      !solved(puzzle, result) &&
      result.filter(Boolean).length >= puzzle.target[1]
    ) {
      say('Tap a selected weight to take it off.');
    }
  }
  function guide() {
    const index = nextHint(puzzle, board);
    play('step');
    setHint(index);
    say(index === -1 ? 'Undo a step to get back on the route.' : 'Try the glowing piece.');
  }
  return (
    <section className="lb-stage" data-cleared={unlocked}>
      <div className="lb-title" key={'title' + index}>
        <small>
          {level ? 'LEVEL ' + level : 'DAILY VAULT'} · LOCK {index + 1} OF {plates.length}
        </small>
        <h2>{labels[puzzle.kind][0]}</h2>
        <p>{instructions(puzzle)}</p>
      </div>
      <div className="lb-plate" key={index}>
        <Mechanism puzzle={puzzle} board={board} onTap={select} hint={hint} disabled={unlocked} />
        {unlocked && !error && (
          <strong role="status" className="lb-solved">
            {last ? 'Opening vault…' : 'Lock opened'}
          </strong>
        )}
      </div>
      <div className="lb-tools">
        {error ? (
          <div className="lb-retry" role="alert">
            {error}
            <button
              className="lb-primary"
              onClick={() => {
                setError('');
                setRetry((n) => n + 1);
              }}
            >
              Retry save
            </button>
          </div>
        ) : (
          <>
            <div className="lb-target">
              <span>
                {total} {total === 1 ? 'move' : 'moves'}
              </span>
              <span>
                <Stars count={3} /> ≤ {par} moves
              </span>
            </div>
            <div className="lb-feedback" role="status">
              {notice || (!local ? 'Device storage is off. Finish this vault before leaving.' : '')}
            </div>
            <div className="lb-tools-row">
              <button data-hint={hint === -1} disabled={!moves.length || unlocked} onClick={undo}>
                <Undo2 />
                Undo
              </button>
              <button className="lb-hint" disabled={unlocked} onClick={guide}>
                <Lightbulb />
                Hint
              </button>
              <button disabled={!moves.length || unlocked} onClick={() => update([])}>
                <RotateCcw />
                Reset
              </button>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
