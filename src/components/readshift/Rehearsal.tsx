import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, RotateCcw, Star, X } from 'lucide-react';
import { DEFAULT_SCORING } from '@/lib/readshift/constants';
import { scoreRound } from '@/lib/readshift/scoring';
import type { Signal } from '@/lib/readshift/types';
import { ReadTable } from './ReadTable';

// Fictional cast and answers stay on this device. Nothing enters a club round.
const cast = [
  { id: 'mira', name: 'Mira', clue: 'Runs the cinema' },
  { id: 'kit', name: 'Kit', clue: 'Baker · feeds everyone' },
  { id: 'sol', name: 'Sol', clue: 'Bus driver · punctual' },
] as const;
type Writer = (typeof cast)[number]['id'];
type Scene = {
  prompt: string;
  signal: Signal;
  cue: string;
  lines: { writer: Writer; body: string; hint: string; target?: Writer }[];
};

const scenes: Scene[] = [
  {
    prompt: 'The whole block goes dark. What do you do?',
    signal: 'TELL',
    cue: 'They want you to recognize them. Look for a clue to each job.',
    lines: [
      { writer: 'sol', body: '9:14. Headlights on. Anyone who needs a ride, hop in.', hint: 'Sol even timed the blackout.' },
      { writer: 'mira', body: 'Apologize to row G. They were about to find out who did it.', hint: 'Row G lost the last scene of the movie.' },
      { writer: 'kit', body: 'Grab a basket. Who wants a warm roll?', hint: 'Kit emptied the ovens before the bread went cold.' },
    ],
  },
  {
    prompt: 'An hour later, what are you keeping to yourself?',
    signal: 'BLUR',
    cue: 'They’re hiding their jobs. Listen for a familiar habit.',
    lines: [
      { writer: 'kit', body: 'There’s one left under the tea towel. I saved it for Dad.', hint: 'Kit tucked a roll away for family.' },
      { writer: 'sol', body: 'It’s been fifty-eight minutes, actually.', hint: 'Only Sol would correct the time.' },
      { writer: 'mira', body: 'The husband did it. Half the crowd guessed wrong.', hint: 'Mira knows the ending everyone missed.' },
    ],
  },
  {
    prompt: 'The lights are back. What did the paper get wrong?',
    signal: 'FRAME',
    cue: 'Each writer is imitating a friend. Spot the slip.',
    lines: [
      { writer: 'mira', target: 'sol', body: 'I said the last bus left at ten. That was the title. We’re showing it again tonight.', hint: 'Mira borrowed Sol’s bus for a movie title.' },
      { writer: 'kit', target: 'mira', body: 'I gave away the whole lot, yes. The last dozen went to row G.', hint: 'Kit borrowed Mira’s audience but still counts by the dozen.' },
      { writer: 'sol', target: 'kit', body: 'Fresh rolls delivered to every stop. Six minutes ahead of schedule, thank you.', hint: 'Sol borrowed Kit’s bread and kept the timetable.' },
    ],
  },
];

// Keep the table's anonymous data stable as a player taps through each set.
const authors = cast.map(({ id, name, clue }) => ({ id, name, clue }));
const cardsByScene = scenes.map(scene => scene.lines.map(({ body }, i) => ({ id: cardId(i), body })));

type Picks = { picks: Record<string, string>; strong: string | null };
function cardId(i: number) { return `line-${i + 1}`; }

function unmask(scene: Scene, ballot: Picks) {
  // Like live scoring, translate anonymous card IDs to authors only at reveal.
  const { lines, signal } = scene;
  const result = scoreRound({
    answers: lines.map(line => line.writer),
    signals: Object.fromEntries(lines.map(line => [
      line.writer, { signal, frameTargetUserId: line.target ?? null },
    ])),
    ballots: [{
      readerUserId: 'practice',
      guesses: Object.fromEntries(lines.map((line, i) => [line.writer, ballot.picks[cardId(i)]])),
      strongReadAuthorUserId: lines.find((_, i) => cardId(i) === ballot.strong)?.writer ?? null,
      complete: true,
    }],
  });
  return {
    points: result.readingPoints.practice,
    correct: result.correctReads.practice,
    strong: result.strongReadCorrect.practice,
  };
}

export default function Rehearsal({ onExit }: { onExit: () => void }) {
  const [index, setIndex] = useState(0);
  const [ballot, setBallot] = useState<Picks>({ picks: {}, strong: null });
  const [result, setResult] = useState<ReturnType<typeof unmask> | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const scene = scenes[index];
  const last = index === scenes.length - 1;
  const cards = cardsByScene[index];

  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView?.({ block: 'start' });
  }, [index, result]);

  function advance() {
    setBallot({ picks: {}, strong: null });
    setResult(null);
    setIndex(last ? 0 : index + 1);
  }

  return (
    <section className="space-y-3" aria-label="Solo practice">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 ref={heading} tabIndex={-1} className="scroll-mt-24 text-base font-black focus:outline-none">
            Practice · {index + 1} of {scenes.length}
          </h1>
          <p className="text-xs text-muted-foreground">No club scores</p>
        </div>
        <button type="button" className="rs-back !w-11 !h-11" aria-label="Exit practice" onClick={onExit}>
          <X size={18} aria-hidden />
        </button>
      </div>

      {!result ? (
        <>
          <p className="text-sm leading-snug">
            <strong className="text-amber-200 mr-2">{scene.signal}</strong>{scene.cue}
          </p>
          <ReadTable
            key={index} practice prompt={scene.prompt} cards={cards} authors={authors}
            ballot={ballot} onChange={setBallot}
            onReveal={() => {
              if (cards.every(card => ballot.picks[card.id])) setResult(unmask(scene, ballot));
            }}
          />
        </>
      ) : (
        <div className="space-y-3 motion-safe:animate-in motion-safe:fade-in">
          <div className="rs-prompt-hero text-center" role="status">
            <h2 className="text-base font-extrabold">{result.correct} of {cards.length} right · {result.points} {result.points === 1 ? 'point' : 'points'}</h2>
            <div className="flex flex-wrap justify-center gap-x-3 gap-y-1 text-xs font-bold mt-2">
              <span className="text-emerald-200">Reads +{result.correct * DEFAULT_SCORING.correctReadPoints}</span>
              <span className="text-amber-200">Strong Read +{result.strong ? DEFAULT_SCORING.strongReadBonus : 0}</span>
              <span className="text-fuchsia-200">Perfect +{result.correct === cards.length ? DEFAULT_SCORING.perfectReadBonus : 0}</span>
            </div>
          </div>
          <ol className="glass-card divide-y divide-white/10">
            {scene.lines.map((line, i) => {
              const pick = ballot.picks[cardId(i)];
              const correct = pick === line.writer;
              return (
                <li key={line.writer} className="px-4 py-3">
                  <div className="flex flex-wrap gap-2 items-center text-sm font-bold">
                    {correct ? <Check size={16} className="text-emerald-200" aria-label="Correct" /> : <X size={16} className="text-rose-200" aria-label="Incorrect" />}
                    {cast.find(person => person.id === line.writer)?.name}
                    {cardId(i) === ballot.strong && <Star size={14} className="fill-current text-amber-200" aria-label="Strong Read" />}
                    {!correct && <span className="text-xs font-medium text-rose-200">You picked {cast.find(person => person.id === pick)?.name}</span>}
                  </div>
                  <blockquote className="my-1 font-serif text-base leading-tight">“{line.body}”</blockquote>
                  <p className="text-xs text-muted-foreground">{line.hint}</p>
                </li>
              );
            })}
          </ol>
          <button type="button" className="rs-cta h-12 rounded-xl w-full" onClick={last ? onExit : advance}>
            {last ? 'Back to lobby' : 'Next scene'} <ArrowRight size={17} aria-hidden />
          </button>
          {last && (
            <button type="button" className="flex gap-2 items-center justify-center min-h-11 w-full text-sm font-bold" onClick={advance}>
              <RotateCcw size={15} aria-hidden /> Play again
            </button>
          )}
        </div>
      )}
    </section>
  );
}
