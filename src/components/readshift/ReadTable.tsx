import { useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Star, VenetianMask } from 'lucide-react';
import { chooseAuthor, strongTotal, type ReadBallot } from '@/lib/readshift/ballot';
import { DEFAULT_SCORING } from '@/lib/readshift/constants';
import './readTable.css';

interface TableProps {
  prompt: string;
  cards: { id: string; body: string }[];
  authors: { id: string; name: string; clue?: string }[];
  ballot: ReadBallot;
  onChange: (next: ReadBallot) => void;
  pending?: boolean;
  disabled?: boolean;
  practice?: boolean;
  onReveal?: () => void;
  early?: boolean;
}

export function ReadTable({ prompt, cards, authors, ballot, onChange, pending, disabled, practice, onReveal, early }: TableProps) {
  const [focus, setFocus] = useState(() => cards.find(c => !ballot.picks[c.id])?.id ?? cards[0]?.id);
  const [armed, setArmed] = useState<string | null>(null);
  const [overview, setOverview] = useState(false);
  const index = Math.max(0, cards.findIndex(c => c.id === focus));
  const current = cards[index];
  const filled = cards.filter(c => ballot.picks[c.id]).length;
  if (!current || !authors.length) return <p role="status">Waiting for the other writers.</p>;

  const id = current.id;
  const picked = ballot.picks[id];
  const starred = ballot.strong === id;
  const primed = !picked && armed === id;
  const done = filled === cards.length;
  const blocked = !!(disabled || pending);
  const go = (next: number) => {
    setFocus(cards[(next + cards.length) % cards.length].id);
    setArmed(null);
    setOverview(false);
  };
  function advance() {
    for (let offset = 1; offset < cards.length; offset++) {
      const next = (index + offset) % cards.length;
      if (!ballot.picks[cards[next].id]) return go(next);
    }
    if (practice && done) onReveal?.();
    else setOverview(true);
  }
  const score = DEFAULT_SCORING;
  return (
    <section className="rs-table" aria-label="Match the writers">
      <div className="rs-reading-head">
        <button type="button" onClick={() => setOverview(!overview)} aria-expanded={overview}>
          <VenetianMask size={18} /> {overview ? 'Back to answer' : 'My reads'}
          <span>{filled}/{cards.length}</span>
        </button>
        <span role="status">
          {pending ? 'Saving…' : disabled ? 'Paused' : done ? practice ? 'All matched' : 'Ballot saved' : 'Match every answer'}
        </span>
      </div>
      <div className="rs-score-track" aria-hidden>
        {cards.map(card => <i key={card.id} data-filled={!!ballot.picks[card.id]} data-active={card.id === id} />)}
      </div>
      <h2 className="rs-question">{prompt}</h2>

      {overview ? (
        <div className="rs-recap">
          {cards.map((c, i) => (
            <button key={c.id} type="button" onClick={() => go(i)}>
              <span>{i + 1}</span>
              <span>{c.body}<b>{authors.find(a => a.id === ballot.picks[c.id])?.name ?? 'Pick a writer'}</b></span>
              {ballot.strong === c.id && <Star aria-label="Strong Read" size={17} fill="currentColor" />}
              <ChevronRight size={18} />
            </button>
          ))}
          {practice && done && <button className="rs-cta" onClick={onReveal}>Reveal answers</button>}
        </div>
      ) : (
        <>
          <div className="rs-stage-note" aria-live="polite">
            <button type="button" aria-label="Previous answer" onClick={() => go(index - 1)}><ChevronLeft /></button>
            <div key={id} className="rs-note-paper" data-long={current.body.length > 110}>
              <small>Answer {index + 1} of {cards.length}</small>
              <blockquote>{current.body}</blockquote>
            </div>
            <button type="button" aria-label="Next answer" onClick={() => go(index + 1)}><ChevronRight /></button>
          </div>
          <div className="rs-cast-title">
            <h3>Who wrote it?</h3>
            <button type="button" className="rs-confidence" aria-pressed={starred || primed}
              disabled={blocked} onClick={() => {
                if (!picked) setArmed(primed ? null : id);
                else onChange({ ...ballot, strong: starred ? null : id });
              }}>
              <Star size={16} fill={starred || primed ? 'currentColor' : 'none'} />
              Strong Read +{score.strongReadBonus}
            </button>
          </div>
          <div className="rs-cast">
            {authors.map((person, i) => (
              <button key={person.id} type="button" aria-pressed={picked === person.id} disabled={blocked}
                onClick={() => { setArmed(null); onChange(chooseAuthor(ballot, id, person.id, primed)); }}>
                <span aria-hidden className="rs-avatar" data-tint={i % 3}>
                  {picked === person.id ? <Check size={17} /> : person.name.split(/\s+/).slice(0, 2).map(n => n[0]).join('').toUpperCase()}
                </span>
                <span>{person.name}{person.clue && <small>{person.clue}</small>}</span>
              </button>
            ))}
          </div>
          <p className="rs-tip" aria-live="polite">
            {primed ? 'Pick a writer to place your one star here.' :
              starred ? 'Tap the star to remove it or a different answer’s star to move it.' :
              early && !picked && filled + 1 === cards.length ? 'Last pick can start the reveal. Star this answer first if you’re sure.' :
              picked ? 'Tap the same name to clear it. You can use a name again.' :
              'Star one answer you’re sure about, before or after picking.'}
          </p>
          <button type="button" disabled={blocked || !picked} className="rs-next rs-cta" onClick={advance}>
            {done ? practice ? 'Reveal answers' : 'Review my reads' : 'Next unmatched answer'} <ChevronRight size={18} />
          </button>
        </>
      )}
      <p className="rs-score-rule">{score.correctReadPoints} per correct read · {strongTotal} if starred · +{score.perfectReadBonus} for a perfect ballot</p>
    </section>
  );
}
