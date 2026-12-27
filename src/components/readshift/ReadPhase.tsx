import { useEffect, useMemo, useRef, useState } from 'react';
import { Clock } from 'lucide-react';
import { formatDistanceToNowStrict } from 'date-fns';
import * as api from '@/lib/readshift/api';
import { loadBallot, type ReadBallot } from '@/lib/readshift/ballot';
import { QUERY_TIMEOUT_MS, withTimeout } from '@/lib/asyncGuards';
import { CumulativeStandings } from './CumulativeStandings';
import { ReadTable } from './ReadTable';
import type { RsGame, RsRound, RsReadCard, RsGuess, RsParticipant, RsAnswer } from '@/lib/readshift/dbTypes';

interface Props {
  game: RsGame;
  round: RsRound;
  readCards: RsReadCard[];
  authorPool: string[];
  myGuesses: RsGuess[];
  myAnswer: RsAnswer | null;
  participants: RsParticipant[];
  progress: { submitted: number; total: number };
  userId: string;
  onSaved: () => void;
}

export function ReadPhase({ game, round, readCards, authorPool, myGuesses, myAnswer, participants, progress, userId, onSaved }: Props) {
  const cards = useMemo(() => readCards
    .filter(c => c.answer_id !== myAnswer?.id)
    .map(c => ({ id: c.answer_id, body: c.body }))
    .sort((a, b) => a.id.localeCompare(b.id)), [readCards, myAnswer?.id]);
  const authors = useMemo(() => authorPool.filter(uid => uid !== userId)
    .map(id => ({ id, name: participants.find(p => p.user_id === id)?.profiles?.display_name || 'Player' }))
    .sort((a, b) => a.name.localeCompare(b.name)), [authorPool, participants, userId]);
  const [ballot, show] = useState(() => loadBallot(myGuesses, userId));
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<{ message: string; retry: ReadBallot } | null>(null);
  const busy = useRef(false);
  const alive = useRef(true);
  const [now, setNow] = useState(Date.now);
  const deadline = game.phase_deadline ? Date.parse(game.phase_deadline) : null;
  const expired = deadline !== null && now >= deadline;

  useEffect(() => {
    alive.current = true;
    const timer = window.setInterval(() => setNow(Date.now()), 10000);
    return () => { alive.current = false; window.clearInterval(timer); };
  }, []);

  useEffect(() => {
    if (busy.current) return;
    show(loadBallot(myGuesses, userId));
    setFailure(null);
  }, [myGuesses, userId]);

  useEffect(() => {
    if (expired) void api.pokeAdvance(game.id);
  }, [expired, game.id]);

  async function save(next: ReadBallot) {
    if (busy.current || expired) return;
    busy.current = true;
    setPending(true);
    setFailure(null);
    show(next);
    try {
      await withTimeout(api.savePick(round.id, userId, ballot, next), QUERY_TIMEOUT_MS, 'Saving pick');
      const complete = cards.every(card => next.picks[card.id]);
      const wasComplete = cards.every(card => ballot.picks[card.id]);
      if (complete && game.early_advance) {
        void api.pokeAdvance(game.id).finally(() => { if (alive.current) onSaved(); });
      } else if (alive.current && (complete || wasComplete)) onSaved();
    } catch (err) {
      show(ballot);
      setFailure({
        message: err instanceof Error && /Reload|Retry/.test(err.message)
          ? err.message : 'Save not confirmed. Retry or reload your ballot.',
        retry: next,
      });
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return (
    <div className="space-y-3">
      <div className="rs-pace">
        <span>{progress.submitted}/{progress.total} finished</span>
        {deadline !== null && <span><Clock size={14} />{expired ? 'Voting ended' : formatDistanceToNowStrict(deadline) + ' left'}</span>}
      </div>
      {failure && <div role="alert" className="rs-save-error">
        <span>{failure.message}</span>
        {failure.message.includes('Retry') && <button onClick={() => void save(failure.retry)}>Retry</button>}
        <button onClick={onSaved}>Reload</button>
      </div>}
      {expired && <button className="rs-cta w-full min-h-11" onClick={onSaved}>Check for reveal</button>}
      <ReadTable prompt={round.prompt_snapshot || 'Who wrote these answers?'} cards={cards}
        authors={authors} ballot={ballot} pending={pending} early={game.early_advance}
        disabled={!!failure || expired || round.phase !== 'read'} onChange={save} />
      {myAnswer && <details className="rs-my-answer"><summary>Your answer · Excluded from your ballot</summary><p>{myAnswer.body}</p></details>}
      <CumulativeStandings game={game} participants={participants} refreshKey={round.id} variant="compact" />
    </div>
  );
}
