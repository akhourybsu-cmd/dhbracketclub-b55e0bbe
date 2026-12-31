import { useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  ChevronRight,
  Clapperboard,
  Clock3,
  Film,
  RefreshCw,
  Send,
  Users,
  UserRound,
  PenLine,
  VenetianMask,
} from 'lucide-react';
import { FirstRun, Desk, Guide } from './Studio';
import { Reader } from './Reader';
import type { Props, Line } from './types';
import { name, number } from './types';
import './protocol.css';

type Controls = {
  back: () => void;
  classic: () => void;
  members?: () => void;
  refresh: () => void;
  notice: string;
  dismiss: () => void;
  existing: string[];
};

export function Edition(p: Props & Controls) {
  const { v, busy, notice } = p;
  const gm = v.role === 'gm';
  const [tab, choose] = useState(
    v.role === 'reader' ? 'Novella' : v.exists && !gm && !v.mine ? 'Cast' : 'Scene',
  );
  const [track, pick] = useState('');
  const [editing, openEditor] = useState(false);
  const top = useRef<HTMLElement>(null);
  const current =
    v.threads.find((t) => t.id === track) ?? v.threads.find((t) => t.pending || t.overdue) ?? v.threads[0];
  const tabs = v.role === 'reader' ? ['Novella'] : ['Scene', 'Cast', 'Novella', ...(gm ? ['Studio'] : [])];
  function go(where: string, editor = false) {
    choose(where);
    openEditor(editor);
    top.current?.scrollIntoView({ block: 'start' });
  }
  return (
    <section className="fp-room" ref={top} aria-label="The Flamingo Protocol">
      <div className="fp-inner">
        <header className="fp-bar">
          <button onClick={p.back}>
            <ArrowLeft size={17} /> Campaigns
          </button>
          <div className="fp-row">
            {p.members && (
              <button onClick={p.members}>
                <Users size={16} /> Invite
              </button>
            )}
            <button onClick={p.classic}>Original table</button>
            <button aria-label="Refresh scene" disabled={busy} onClick={p.refresh}>
              <RefreshCw size={15} />
            </button>
          </div>
        </header>
        <div className="fp-mast">
          <div>
            <small>THE</small>
            <strong>FLAMINGO</strong>
            <b>PROTOCOL</b>
            <span>Velvetaine &nbsp; / &nbsp; 1984</span>
          </div>
        </div>
        {v.exists && (
          <nav aria-label="Campaign sections">
            {tabs.map((t) => {
              const I =
                t === 'Scene'
                  ? Film
                  : t === 'Cast'
                    ? VenetianMask
                    : t === 'Novella'
                      ? BookOpen
                      : Clapperboard;
              return (
                <button key={t} aria-pressed={tab === t} onClick={() => go(t)}>
                  <I size={16} />
                  {t}
                  {t === 'Studio' && (v.draft || v.pivot) && <i />}
                </button>
              );
            })}
          </nav>
        )}
        <div className="fp-page">
          {!v.active && <p className="fp-toast">Reading only · This campaign is not active.</p>}
          {busy && (
            <p className="fp-toast" role="status">
              Saving your place…
            </p>
          )}
          {notice && (
            <div className="fp-toast" role="alert">
              {notice}
              <button onClick={p.dismiss}>Dismiss</button>
            </div>
          )}
          {!v.exists ? (
            gm && v.active ? (
              <FirstRun {...p} />
            ) : (
              <div className="fp-stack">
                <h2>Before the next chapter</h2>
                <p>The GM hasn’t opened this edition yet. Your original story is still available.</p>
                <button onClick={p.classic}>Visit the original table</button>
              </div>
            )
          ) : tab === 'Novella' ? (
            <Reader v={v} />
          ) : tab === 'Cast' ? (
            <Cast {...p} play={() => go('Scene')} />
          ) : tab === 'Studio' && gm ? (
            <Desk {...p} editor={editing} />
          ) : (
            <>
              {gm && (v.draft || v.pivot || v.writing) && (
                <button className="fp-banner" onClick={() => go('Studio', true)}>
                  <PenLine size={17} />
                  {v.writing
                    ? 'Drafting the next chapter…'
                    : v.draft
                      ? 'Review chapter ' + (v.chapters.length + 1)
                      : 'A turning point is ready to edit'}{' '}
                  <ChevronRight size={17} />
                </button>
              )}
              {gm && v.threads.length > 1 && (
                <div className="fp-wrap">
                  {[...v.threads]
                    .sort((a, b) => a.since - b.since)
                    .map((t) => (
                      <button key={t.id} aria-pressed={t.id === current?.id} onClick={() => pick(t.id)}>
                        {t.place} · {name(v, t.focus)}
                      </button>
                    ))}
                </div>
              )}
              {current ? (
                <div className="fp-layout">
                  <div className="fp-stack">
                    <div className="fp-kicker">
                      Chapter {number(v.chapters.length + 1)} <span>/</span> In progress
                    </div>
                    <h2>{current.place}</h2>
                    <SceneText v={v} thread={current} />
                    {gm && current.suggest && (
                      <p className="fp-toast">Director’s suggestion · {current.suggest}</p>
                    )}
                    <Turn {...p} key={current.ticket} thread={current} studio={() => go('Studio')} />
                    <History v={v} />
                  </div>
                  <aside className="fp-stack">
                    <div className="fp-kicker">In this scene</div>
                    {current.cast.map((id) => (
                      <div key={id} className="fp-person">
                        <span>{name(v, id).slice(0, 1)}</span>
                        <div>
                          <b>
                            {name(v, id)} {v.mine === id ? '· You' : ''}
                          </b>
                          <small>
                            {!v.parts.find((x) => x.id === id && x.taken && !x.inactive)
                              ? 'Open seat'
                              : current.focus === id
                                ? current.pending
                                  ? 'Response saved'
                                  : 'Has the floor'
                                : 'Present'}
                          </small>
                        </div>
                      </div>
                    ))}
                    {v.mine && v.parts.find((x) => x.id === v.mine)?.aside && (
                      <details>
                        <summary>Your private note</summary>
                        <p>{v.parts.find((x) => x.id === v.mine)?.aside}</p>
                      </details>
                    )}
                    {v.otherCount > 0 && (
                      <p className="fp-muted">
                        Meanwhile, {v.otherCount === 1 ? 'another group is' : v.otherCount + ' groups are'}{' '}
                        playing separately.
                      </p>
                    )}
                    {v.chapters.length > 0 && (
                      <button className="fp-booklink" onClick={() => go('Novella')}>
                        <BookOpen size={18} /> Read chapter {v.chapters.length}
                      </button>
                    )}
                  </aside>
                </div>
              ) : (
                <div className="fp-stack">
                  <h2>{v.mine ? 'Between scenes' : 'Take a part'}</h2>
                  <p>
                    {v.mine
                      ? 'The director will call you when your character is needed.'
                      : 'Choose a character to join the story, or read along.'}
                  </p>
                  <button onClick={() => go(v.mine ? 'Novella' : 'Cast')}>
                    {v.mine ? 'Read the novella' : 'See the cast'}
                  </button>
                  {v.mine && <History v={v} />}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
}
function SceneText({ v, thread: t }: { v: Props['v']; thread: Line }) {
  const events = v.history.filter((e) => e.thread === t.id);
  const last = events.at(-1);
  return (
    <div className="fp-prose">
      {last?.words && (
        <div className="fp-response">
          <small>{name(v, last.actor)}</small>
          <p>{last.words}</p>
        </div>
      )}
      {(last?.prose || t.opening).split(/\n+/).map((line, i) => (
        <p key={i}>{line}</p>
      ))}
    </div>
  );
}
function History({ v }: { v: Props['v'] }) {
  return (
    <details>
      <summary>Story so far · {v.history.length}</summary>
      {[...v.history].reverse().map((e) => (
        <article className="fp-entry" key={e.seq}>
          <small>
            {e.place} · {number(e.seq)}
          </small>
          {e.words && (
            <p>
              <b>{name(v, e.actor)}</b> &nbsp;{e.words}
            </p>
          )}
          <p>{e.prose}</p>
        </article>
      ))}
    </details>
  );
}
function Turn(p: Props & { thread: Line; studio: () => void }) {
  const { thread: t, v, busy, act } = p;
  const [words, set] = useState('');
  const [leaving, split] = useState(false);
  const [destination, location] = useState('');
  const [passing, pass] = useState(false);
  const own = v.mine === t.focus;
  const open = v.parts.find((x) => x.id === t.focus);
  const movable = t.cast.some(
    (id) => id !== t.focus && v.parts.some((x) => x.id === id && x.taken && !x.inactive),
  );
  const gm = v.role === 'gm';
  const pending = t.pending;
  const send = (skip: boolean) =>
    act({
      type: 'reply',
      ticket: t.ticket,
      pass: skip,
      words: words.trim(),
      destination: leaving ? destination.trim() : '',
    });
  return (
    <section className="fp-turn fp-stack">
      <div className="fp-kicker">
        <i />
        {pending
          ? 'Response saved'
          : own
            ? 'Your turn'
            : open?.taken && !open?.inactive
              ? 'Waiting for ' + (open.player ? open.player + ' · ' : '') + name(v, t.focus)
              : 'Open role · ' + name(v, t.focus)}
      </div>
      <h3>
        {own ? name(v, t.focus) + ' · ' : ''}
        {t.question}
      </h3>
      {pending ? (
        <>
          <p className="fp-muted">
            {pending.words ||
              (pending.pass ? 'The player passed this moment.' : 'The player has responded.')}
          </p>
          {pending.destination && <p>Leaving for {pending.destination}</p>}
          <p>
            {pending.failed
              ? 'The director paused. The GM can take over.'
              : pending.wait > Date.now()
                ? 'Cutting to the other group. Resume by ' +
                  new Date(pending.wait).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) +
                  '.'
                : pending.working
                  ? 'The director is writing…'
                  : 'Ready for the next beat.'}
          </p>
          {pending.canRetry && v.active && (
            <button disabled={busy} onClick={() => act({ type: 'retry', ticket: t.ticket })}>
              Continue scene
            </button>
          )}
        </>
      ) : own && v.active ? (
        <form
          className="fp-stack"
          onSubmit={(e) => {
            e.preventDefault();
            void send(false);
          }}
        >
          <textarea
            rows={3}
            aria-label="Your response"
            placeholder="What do you say or do?"
            value={words}
            required
            maxLength={1800}
            onChange={(e) => set(e.target.value)}
          />
          {leaving && (
            <label>
              Where are you going?
              <input
                required
                maxLength={90}
                value={destination}
                onChange={(e) => location(e.target.value)}
                placeholder="A place your character can reach"
              />
            </label>
          )}
          <div className="fp-actions">
            {movable && (
              <>
                <button
                  className="fp-text"
                  type="button"
                  aria-pressed={leaving}
                  onClick={() => split(!leaving)}
                >
                  {leaving ? 'Stay here' : 'Break away'}
                </button>
                <button className="fp-text" type="button" onClick={() => pass(!passing)}>
                  Pass
                </button>
              </>
            )}
            <button
              className="fp-primary"
              disabled={busy || !words.trim() || (leaving && !destination.trim())}
            >
              <Send size={16} /> Respond
            </button>
          </div>
          {passing && (
            <div className="fp-stack">
              <p>
                Leave your choice open and give someone else the floor? Your written draft won’t be sent.
              </p>
              <button type="button" disabled={busy} onClick={() => send(true)}>
                Confirm pass
              </button>
            </div>
          )}
        </form>
      ) : null}
      <div className="fp-time">
        <Clock3 size={14} /> {t.overdue ? 'Time for a check-in' : v.pace + 'h response window'} · No
        automatic choices
      </div>
      {gm && v.active && (
        <>
          <Guide {...p} thread={t} />
          <button className="fp-text" onClick={p.studio}>
            Plan a reveal or change scenes <ChevronRight size={16} />
          </button>
        </>
      )}
    </section>
  );
}
function Cast({ v, act, busy, play }: Props & { play: () => void }) {
  return (
    <div className="fp-stack">
      <div className="fp-kicker">Dramatis personae</div>
      <h2>Cast & evidence</h2>
      {v.role === 'player' && !v.mine && (
        <p>Choose the part you want to play. You control that character’s words and actions.</p>
      )}
      <div className="fp-grid">
        {v.parts.map((q) => (
          <article className="fp-box fp-stack" key={q.id}>
            <small>
              <UserRound size={13} />{' '}
              {v.mine === q.id
                ? 'Your part'
                : q.inactive
                  ? 'Player away'
                  : q.taken
                    ? q.player || 'Playing'
                    : 'Open seat'}
            </small>
            <h3>{q.name}</h3>
            <p>{q.about}</p>
            {q.aside && (
              <details>
                <summary>Private note</summary>
                <p>{q.aside}</p>
              </details>
            )}
            {!v.mine && v.role === 'player' && v.active && !q.taken && (
              <button
                className="fp-primary"
                disabled={busy}
                onClick={async () => {
                  if (await act({ type: 'claim', part: q.id })) play();
                }}
              >
                Play {q.name}
              </button>
            )}
          </article>
        ))}
      </div>
      {v.cards
        .filter((c) => c.stage === 'seen')
        .map((c) => (
          <details key={c.id}>
            <summary>
              {c.name} · {c.kind}
            </summary>
            <p>{c.text}</p>
          </details>
        ))}
    </div>
  );
}
