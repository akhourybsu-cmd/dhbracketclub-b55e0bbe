import '@/components/lockbox/adventure/adventure.css';
import { VAULTBOUND } from '@/lib/lockbox/brand';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import {
  ArrowLeft,
  Bomb,
  Check,
  CircleDot,
  Flag,
  KeyRound,
  Lock,
  RotateCcw,
  Undo2,
  Unlock,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { useSubmitGuess, useRivalLock, type Guess } from '@/hooks/useLockbox';
import { LOCKBOX_COLORS, LOCKBOX_DIGITS, type CellType } from '@/lib/lockboxMazes';
import { logActivity } from '@/lib/activityLogger';
import { getEfficiencyBonus, BASE_CRACK_POINTS } from '@/lib/lockboxScoring';

const rivals = '/vaultbound?mode=club&tab=crack';
const board = '/vaultbound?mode=club&tab=board';
const mechanisms = [
  { id: 'number', label: 'Digits' },
  { id: 'color', label: 'Colors' },
  { id: 'maze', label: 'Maze' },
] as const;

function Pin({ value }: { value?: string }) {
  const color = LOCKBOX_COLORS.find((c) => c.name === value);
  return (
    <span
      aria-label={value}
      style={{ backgroundColor: color?.value }}
      className="grid h-full w-full place-items-center rounded-lg border border-current/20 bg-muted/20 font-mono font-black"
    >
      {color ? (
        <span className="rounded-md bg-black/55 px-1 text-white">{color.name[0]}</span>
      ) : (
        (value ?? '·')
      )}
    </span>
  );
}

type Controls = {
  guesses: Guess[];
  submit: (value: string) => void;
  pending: boolean;
};

function GuessPhase({ digits, guesses, pending, submit }: Controls & { digits: boolean }) {
  const [selected, setSelected] = useState<string[]>([]);
  const values = digits ? LOCKBOX_DIGITS.map(String) : LOCKBOX_COLORS.map((color) => color.name);
  function toggle(value: string) {
    setSelected((before) =>
      before.includes(value)
        ? before.filter((v) => v !== value)
        : before.length < 3
          ? [...before, value]
          : before,
    );
  }
  return (
    <div className="space-y-4">
      <section className="glass-card p-4 text-center">
        <h2 className="text-lg font-black">{digits ? 'Set the dials' : 'Set the pins'}</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Pick three different {digits ? 'digits' : 'colors'} in order. Tap again to remove.
        </p>
        <div className="my-5 flex justify-center gap-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-14 w-14 text-xl">
              <Pin value={selected[i]} />
            </div>
          ))}
        </div>
        <div className={`mb-4 grid gap-1 ${digits ? 'grid-cols-6' : 'grid-cols-5'}`}>
          {values.map((v) => (
            <button
              key={v}
              type="button"
              aria-label={v}
              aria-pressed={selected.includes(v)}
              disabled={pending}
              onClick={() => toggle(v)}
              className="h-12 rounded-lg text-lg transition-transform active:scale-95 aria-pressed:ring-2 aria-pressed:ring-primary"
            >
              <Pin value={v} />
            </button>
          ))}
        </div>
        <Button
          disabled={selected.length !== 3 || pending}
          onClick={() => submit(selected.join(','))}
          className="h-12 w-full font-bold"
        >
          {pending ? 'Checking…' : 'Submit guess'}
        </Button>
      </section>
      {guesses.length > 0 && (
        <section aria-live="polite" className="glass-card space-y-3 p-4">
          <h3 className="font-bold">Clues</h3>
          <p className="text-xs text-muted-foreground">Counts apply to the whole guess.</p>
          {[...guesses].reverse().map((g) => (
            <div key={g.id} className="flex items-center gap-1">
              {g.guess_value.split(',').map((v, i) => (
                <div key={i} className="h-8 w-8">
                  <Pin value={v} />
                </div>
              ))}
              <div className="ml-auto text-right text-xs font-bold">
                <p className="text-primary">{g.correct_position} in place</p>
                <p>{g.correct_value} misplaced</p>
              </div>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}

const adjacent = (a: number, b: number) =>
  Math.abs(Math.floor(a / 5) - Math.floor(b / 5)) + Math.abs((a % 5) - (b % 5)) === 1;

// Trace locally, check one complete route atomically. The unmasked maze never
// reaches a rival's device. Remember mines the server has already revealed.
function MazePhase({ grid, guesses, pending, submit }: Controls & { grid: CellType[][] }) {
  const cells = grid.flat();
  const start = cells.indexOf(3);
  const [path, setPath] = useState([start]);
  const position = path[path.length - 1];
  const mines = guesses.map((g) => g.mine_index);
  const reachedExit = cells[position] === 4;
  function trace(index: number) {
    if (pending || reachedExit) return;
    const previous = path.indexOf(index);
    const next = previous === -1 ? [...path, index] : path.slice(0, previous + 1);
    setPath(next);
    if (cells[index] === 4) submit(next.join(','));
  }
  return (
    <section className="glass-card space-y-3 p-4 text-center">
      <h2 className="text-lg font-black">Trace a safe route</h2>
      <p className="text-xs text-muted-foreground">
        Tap adjacent tiles to reach the flag. The exit checks for hidden mines. Each route costs one try.
      </p>
      {mines.some((i) => i != null) && (
        <p className="text-xs font-bold" role="status">
          Mine hit. Avoid the marked tiles.
        </p>
      )}
      <div className="mx-auto grid w-full max-w-[340px] grid-cols-5 gap-1">
        {cells.map((cell, i) => {
          const mine = mines.includes(i);
          const label =
            cell === 1 ? 'Wall' : mine ? 'Mine' : cell === 3 ? 'Start' : cell === 4 ? 'Exit' : 'Tile';
          const canMove = !pending && !reachedExit && !mine && cell !== 1 && adjacent(position, i);
          const onPath = path.includes(i);
          return (
            <button
              type="button"
              key={i}
              onClick={() => trace(i)}
              disabled={!canMove}
              aria-label={`${label}, row ${1 + Math.floor(i / 5)}, column ${1 + (i % 5)}${position === i ? ', here' : ''}`}
              className={`grid aspect-square place-items-center rounded-xl border transition-colors enabled:active:scale-95
           ${cell === 1 ? 'border-transparent bg-muted/40' : mine ? 'border-destructive/40 text-destructive' : onPath ? 'border-primary/50 bg-primary/20 text-primary' : canMove ? 'border-primary' : 'border-muted-foreground/25'}`}
            >
              {mine ? (
                <Bomb size={18} />
              ) : cell === 4 ? (
                <Flag size={20} />
              ) : position === i ? (
                <KeyRound size={20} />
              ) : onPath ? (
                <CircleDot size={13} />
              ) : canMove ? (
                <span aria-hidden="true">·</span>
              ) : null}
            </button>
          );
        })}
      </div>
      {pending ? (
        <p role="status">Checking route…</p>
      ) : reachedExit ? (
        <Button onClick={() => submit(path.join(','))}>Retry route</Button>
      ) : (
        <div className="flex justify-center gap-3">
          <Button variant="outline" disabled={path.length === 1} onClick={() => setPath(path.slice(0, -1))}>
            <Undo2 size={16} />
            Undo
          </Button>
          <Button variant="outline" disabled={path.length === 1} onClick={() => setPath([start])}>
            <RotateCcw size={16} />
            Reset
          </Button>
        </div>
      )}
    </section>
  );
}

function SuccessScreen({ total }: { total: number }) {
  const bonus = getEfficiencyBonus(total);
  return (
    <section className="glass-card space-y-4 p-6 text-center">
      <Unlock size={42} className="mx-auto text-primary" />
      <h2 className="text-xl font-black">Vault opened</h2>
      <p className="text-3xl font-black text-primary">+{BASE_CRACK_POINTS + bonus} points</p>
      <p className="text-sm">
        {total} tries · {BASE_CRACK_POINTS} base + {bonus} efficiency
      </p>
      <p className="text-xs text-muted-foreground">Best crack earns 2 more points when the round closes.</p>
      <div className="grid gap-2 sm:grid-cols-2">
        <Button asChild variant="outline">
          <Link replace to={rivals}>
            More locks
          </Link>
        </Button>
        <Button asChild>
          <Link replace to={board}>
            Leaderboard
          </Link>
        </Button>
      </div>
    </section>
  );
}

export default function LockboxCrackPage() {
  const { lockId } = useParams();
  const { user } = useAuth();
  const rival = useRivalLock(lockId);
  const guess = useSubmitGuess();
  const reduced = useReducedMotion();
  const lock = rival.data;
  const attempt = lock?.attempt;
  const phase = attempt?.phase ?? 'number';
  const tries = attempt?.total_attempts ?? 0;
  const current = mechanisms.findIndex((p) => p.id === phase);
  const unavailable =
    lock?.user_id === user?.id
      ? 'This is your own lock.'
      : lock?.closed
        ? 'This round has ended. A new club vault opens at midnight Eastern.'
        : null;

  function submit(value: string) {
    if (!lock || !user || unavailable || guess.isPending || current < 0) return;
    guess.mutate(
      {
        lockId: lock.id,
        ownerId: lock.user_id,
        turn: tries + 1,
        phase: mechanisms[current].id,
        guessValue: value,
      },
      {
        onSuccess: (result) => {
          if (result.correct && !result.replayed && phase === 'maze') {
            logActivity(user.id, {
              event_type: 'lockbox_cracked',
              target_type: 'lockbox_lock',
              target_id: lock.id,
              metadata: { lock_owner: lock.profiles?.display_name },
            });
          }
        },
      },
    );
  }
  const controls = {
    guesses: lock?.guesses.filter((g) => g.phase === phase) ?? [],
    pending: guess.isPending,
    submit,
  };
  return (
    <div className="lb-club">
      <div className="mx-auto w-full max-w-[480px] space-y-4 px-3 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))]">
        <div className="flex items-center justify-between gap-2">
          <Link to={rivals} replace className="inline-flex min-h-11 items-center gap-2 text-sm font-bold">
            <ArrowLeft size={18} /> Club vaults
          </Link>
          <span className="flex items-center gap-1.5 font-serif font-bold text-primary">
            <img src={VAULTBOUND.artwork} width="26" height="26" className="rounded-full" alt="" />
            {VAULTBOUND.name}
          </span>
        </div>
        {rival.isLoading ? (
          <p role="status">Loading vault…</p>
        ) : rival.error || !lock ? (
          <div role="alert" className="space-y-4">
            <p>{rival.error?.message ?? 'This vault is unavailable.'}</p>
            <Button onClick={() => void rival.refetch()}>Retry</Button>
          </div>
        ) : (
          <>
            <header className="flex items-center gap-3">
              <Lock aria-hidden="true" />
              <h1 className="min-w-0 flex-1 truncate text-xl font-black">
                {lock.profiles?.display_name ?? 'Member'}’s lock
              </h1>
              <span className="text-sm font-bold">
                {tries} {tries === 1 ? 'try' : 'tries'}
              </span>
            </header>
            {attempt?.is_solved ? (
              <SuccessScreen total={tries} />
            ) : unavailable ? (
              <p role="status">{unavailable}</p>
            ) : (
              <>
                <ol className="flex gap-2" aria-label="Lock sequence">
                  {mechanisms.map((m, i) => (
                    <li
                      key={m.id}
                      aria-current={i === current ? 'step' : undefined}
                      className={`flex flex-1 items-center justify-center gap-1 rounded-xl border p-2 text-xs font-bold ${i <= current ? 'border-primary text-primary' : 'border-border text-muted-foreground'}`}
                    >
                      {i < current ? <Check size={14} /> : i + 1} {m.label}
                    </li>
                  ))}
                </ol>
                {guess.error && (
                  <p className="text-sm" role="alert">
                    {guess.error.message}
                  </p>
                )}
                <motion.div
                  key={lock.id + phase + tries}
                  initial={reduced ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                >
                  {phase === 'maze' ? (
                    lock.maze_grid ? (
                      <MazePhase grid={lock.maze_grid} {...controls} />
                    ) : (
                      <p>There is no maze in this older lock. Choose a different vault.</p>
                    )
                  ) : (
                    <GuessPhase digits={phase === 'number'} {...controls} />
                  )}
                </motion.div>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
