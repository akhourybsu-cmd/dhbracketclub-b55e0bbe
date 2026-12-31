import { useState } from 'react';
import { BookOpen, FileUp, Plus, Save } from 'lucide-react';
import type { Card, Line, Props, Scene, Seed, View, Chapter } from './types';
import { name, statuses } from './types';

const id = () => crypto.randomUUID();
function Field({
  label,
  value,
  on,
  max = 500,
  rows = 0,
  placeholder = '',
  optional = false,
}: {
  label: string;
  value: string;
  on: (s: string) => void;
  max?: number;
  rows?: number;
  placeholder?: string;
  optional?: boolean;
}) {
  const attrs = { value, required: !optional, maxLength: max, placeholder };
  return (
    <label>
      {label}
      {rows ? (
        <textarea {...attrs} rows={rows} onChange={(e) => on(e.target.value)} />
      ) : (
        <input {...attrs} onChange={(e) => on(e.target.value)} />
      )}
    </label>
  );
}
function Focus({ v, scene, edit }: { v: View; scene: Scene; edit: (x: Partial<Scene>) => void }) {
  return (
    <>
      <label>
        Who needs to answer?
        <select value={scene.focus} required onChange={(e) => edit({ focus: e.target.value })}>
          <option value="">Choose a character</option>
          {scene.cast.map((k) => (
            <option key={k} value={k}>
              {name(v, k)}
            </option>
          ))}
        </select>
      </label>
      <Field
        label="Ask one question"
        value={scene.question}
        rows={2}
        on={(question) => edit({ question })}
      />
    </>
  );
}
export function Guide({ v, act, busy, thread: t }: Props & { thread: Line }) {
  const [prose, say] = useState('');
  const [q, set] = useState<Scene>({ ...t });
  const [pivot, mark] = useState('');
  return (
    <details>
      <summary>{t.pending ? 'Resolve this reply as GM' : 'Take the floor as GM'}</summary>
      <form
        className="fp-stack"
        onSubmit={(e) => {
          e.preventDefault();
          void act({ type: 'guide', ticket: t.ticket, focus: q.focus, question: q.question, prose, pivot });
        }}
      >
        <Field
          label={t.pending ? 'What happens after this reply?' : 'Set the scene or just change the question'}
          rows={4}
          max={2400}
          optional={!t.pending}
          value={prose}
          on={say}
        />
        <Focus scene={q} edit={(x) => set({ ...q, ...x })} v={v} />
        {prose.trim() && (
          <Field
            label="What changed for good? Leave blank for an ordinary beat."
            max={400}
            value={pivot}
            optional
            on={mark}
          />
        )}
        <button disabled={busy} className="fp-primary">
          Hand over the scene
        </button>
      </form>
    </details>
  );
}
export function FirstRun({ v, act, busy, existing }: Props & { existing: string[] }) {
  const [loaded, load] = useState<Seed>();
  const [error, warn] = useState('');
  const [names, write] = useState(existing.join(', '));
  const [place, where] = useState('');
  const [opening, describe] = useState('');
  const [question, ask] = useState('');
  return (
    <div className="fp-stack">
      <div className="fp-kicker">GM · First edition</div>
      <h2>Open the story</h2>
      <p>
        Bring in the private campaign file to continue your novella. Your original table, chat and character
        sheets stay available.
      </p>
      <label className="fp-box">
        <FileUp size={18} /> Import campaign
        <input
          type="file"
          accept="application/json,.json"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            load(undefined);
            warn('');
            if (!file) return;
            try {
              if (file.size > 1200000) throw Error();
              const seed = JSON.parse(await file.text());
              if (
                seed?.version !== 1 ||
                !Array.isArray(seed.parts) ||
                !seed.parts.length ||
                !Array.isArray(seed.chapters) ||
                typeof seed.scene?.place !== 'string' ||
                !seed.parts.every((p: { name: string }) => typeof p?.name === 'string')
              )
                throw Error();
              load(seed);
            } catch {
              warn('Choose a Flamingo campaign JSON file.');
            }
          }}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      {loaded ? (
        <div className="fp-stack">
          <h3>{loaded.scene.place}</h3>
          <p>
            {loaded.chapters.length} chapters · {loaded.parts.map((p) => p.name).join(', ')}
          </p>
          <p>
            Chapters will be readable by your active campaign members, including spectators. Each player can
            take one open part and read its private note.
          </p>
          <button
            className="fp-primary"
            disabled={busy}
            onClick={() => act({ type: 'setup', seed: loaded })}
          >
            Open campaign
          </button>
          <button onClick={() => load(undefined)}>Cancel</button>
        </div>
      ) : (
        <details>
          <summary>Or write a new opening</summary>
          <form
            className="fp-stack"
            onSubmit={(e) => {
              e.preventDefault();
              const parts = names
                .split(',')
                .map((n) => n.trim())
                .filter(Boolean)
                .map((name) => ({ id: id(), name, about: '', aside: '' }));
              if (!parts.length) return;
              void act({
                type: 'setup',
                seed: {
                  version: 1,
                  chapters: [],
                  cards: [],
                  parts,
                  scene: { place, opening, question, focus: parts[0].id, cast: parts.map((p) => p.id) },
                  common: 'Velvetaine, 1984.',
                },
              });
            }}
          >
            <Field
              label="Playable names, separated by commas. First name goes first."
              value={names}
              on={write}
            />
            <Field label="Location" value={place} on={where} max={90} />
            <Field label="Opening" value={opening} on={describe} rows={5} max={3500} />
            <Field label="First question" value={question} on={ask} />
            <button disabled={busy}>Start without a manuscript</button>
          </form>
        </details>
      )}
    </div>
  );
}
export function Desk(p: Props & { editor: boolean }) {
  const { v, busy, act } = p;
  const [panel, set] = useState(p.editor ? 'Editor' : 'Plans');
  return (
    <div className="fp-stack">
      <div className="fp-kicker">GM only</div>
      <h2>Director’s desk</h2>
      <div className="fp-wrap">
        {['Plans', 'Staging', 'Parts', 'Editor'].map((x) => (
          <button key={x} aria-pressed={x === panel} onClick={() => set(x)}>
            {x}
          </button>
        ))}
      </div>
      {panel === 'Plans' ? (
        <Plans {...p} />
      ) : panel === 'Editor' ? (
        <Editor {...p} key={(v.draft ? 'draft' : 'empty') + v.covered} />
      ) : panel === 'Parts' ? (
        <>
          <label>
            Gentle response window
            <select
              disabled={busy || !v.active}
              value={v.pace}
              onChange={(e) => act({ type: 'pace', hours: Number(e.target.value) })}
            >
              {[6, 12, 24, 48, 72].map((x) => (
                <option key={x} value={x}>
                  {x} hours
                </option>
              ))}
            </select>
          </label>
          <p>After this time, check in or redirect the question. No automatic passes.</p>
          <Parts {...p} />
        </>
      ) : (
        <Staging {...p} key={v.threads.map((t) => t.id).join()} />
      )}
    </div>
  );
}
function Parts({ v, busy, act }: Props) {
  const [edit, select] = useState('new');
  const current = v.parts.find((p) => p.id === edit);
  const [title, set] = useState(''),
    [about, update] = useState(''),
    [aside, note] = useState('');
  const choose = (k: string) => {
    const p = v.parts.find((q) => q.id === k);
    select(k);
    set(p?.name || '');
    update(p?.about || '');
    note(p?.aside || '');
  };
  return (
    <form
      className="fp-box fp-stack"
      onSubmit={async (e) => {
        e.preventDefault();
        if (await act({ type: 'part', part: { id: current?.id ?? id(), name: title, about, aside } }))
          choose('new');
      }}
    >
      <label>
        Playable character
        <select value={edit} onChange={(e) => choose(e.target.value)}>
          <option value="new">Add a playable part</option>
          {v.parts.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      {!current && <Field label="Name" max={64} value={title} on={set} />}
      <Field label="Cast description" max={1200} optional rows={3} value={about} on={update} />
      <Field label="Only this player and the GM" max={2000} optional rows={4} value={aside} on={note} />
      <button className="fp-primary" disabled={busy || !v.active}>
        Save part
      </button>
      {current?.taken && (
        <details>
          <summary>Change player</summary>
          <p>The next person to take this part will see its earlier scenes and private note.</p>
          <button
            type="button"
            disabled={busy || !v.active}
            onClick={() => act({ type: 'unseat', part: current.id })}
          >
            Release seat
          </button>
        </details>
      )}
    </form>
  );
}
function Plans({ v, busy, act }: Props) {
  const [draft, set] = useState<Card>();
  const [filter, show] = useState('Upcoming');
  function edit(patch: Partial<Card>) {
    set({ ...draft!, ...patch });
  }
  if (draft)
    return (
      <form
        className="fp-box fp-stack"
        onSubmit={async (e) => {
          e.preventDefault();
          if (await act({ type: 'card', card: draft })) set(undefined);
        }}
      >
        <div className="fp-grid">
          <label>
            Introduce
            <select value={draft.kind} onChange={(e) => edit({ kind: e.target.value as Card['kind'] })}>
              {['Person', 'Item', 'Event', 'Scene'].map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          <label>
            Timing
            <select
              disabled={v.cards.some((c) => c.id === draft.id && c.stage === 'seen')}
              value={draft.stage}
              onChange={(e) => edit({ stage: e.target.value as Card['stage'] })}
            >
              {Object.entries(statuses).map(([k, n]) => (
                <option value={k} key={k}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        </div>
        <Field label="Name" value={draft.name} max={90} on={(name) => edit({ name })} />
        <Field
          label="What can appear in the scene?"
          value={draft.text}
          max={1600}
          rows={4}
          on={(text) => edit({ text })}
        />
        {draft.stage !== 'seen' && (
          <Field
            label="When would it fit?"
            optional
            value={draft.when}
            max={600}
            rows={2}
            on={(when) => edit({ when })}
            placeholder="After they ask who paid for the room…"
          />
        )}
        {!v.cards.some((c) => c.id === draft.id && c.stage === 'seen') && (
          <label>
            Storyline
            <select value={draft.target} onChange={(e) => edit({ target: e.target.value })}>
              <option value="">Any storyline</option>
              {v.threads.map((t) => (
                <option value={t.id} key={t.id}>
                  {t.place}
                </option>
              ))}
            </select>
          </label>
        )}
        <Field
          label="GM only · never sent to the narrator"
          optional
          value={draft.note}
          max={2000}
          rows={3}
          on={(note) => edit({ note })}
        />
        <p className="fp-muted">
          {draft.stage === 'hold'
            ? 'Hidden from players and the director until you release it.'
            : draft.stage === 'seen'
              ? 'Adds this to the visible record now. A reveal stays revealed.'
              : draft.stage === 'ready'
                ? 'The director can use the scene text and timing when they fit. Keep spoilers in the private note.'
                : 'The director will make room for this at the next exchange. The player still decides what happens.'}
        </p>
        <div className="fp-actions">
          <button type="button" onClick={() => set(undefined)}>
            Cancel
          </button>
          <button disabled={busy || !v.active} className="fp-primary">
            <Save size={16} /> Save plan
          </button>
        </div>
      </form>
    );
  return (
    <>
      <p>Write a person, item, event or scene now. Decide when the director can bring it into play.</p>
      <button
        disabled={!v.active}
        className="fp-primary"
        onClick={() =>
          set({
            id: id(),
            kind: 'Person',
            name: '',
            text: '',
            when: '',
            stage: 'hold',
            target: '',
            note: '',
            witnesses: [],
          })
        }
      >
        <Plus size={16} /> New plan
      </button>
      <div className="fp-wrap">
        {['Upcoming', 'Introduced'].map((x) => (
          <button key={x} onClick={() => show(x)} aria-pressed={filter === x}>
            {x}
          </button>
        ))}
      </div>
      {v.cards
        .filter((c) => (c.stage === 'seen') === (filter === 'Introduced'))
        .map((c) => (
          <button className="fp-card" key={c.id} onClick={() => set(c)}>
            <small>
              {c.kind} · {statuses[c.stage]}
            </small>
            <b>{c.name}</b>
            <span>{c.when || c.text}</span>
          </button>
        ))}
    </>
  );
}
function Staging({ v, act, busy }: Props) {
  const [drafts, set] = useState<Scene[]>([]);
  const [replace, mark] = useState<string[]>([]);
  const blank = (): Scene => ({ cast: [], place: '', focus: '', question: '', opening: '' });
  function edit(i: number, patch: Partial<Scene>) {
    set(drafts.map((d, j) => (i === j ? { ...d, ...patch } : d)));
  }
  const available = v.parts.filter(
    (p) => !v.threads.some((t) => !replace.includes(t.id) && t.cast.includes(p.id)),
  );
  return (
    <form
      className="fp-stack"
      onSubmit={async (e) => {
        e.preventDefault();
        if (await act({ type: 'stage', replace, scenes: drafts })) {
          mark([]);
          set([]);
        }
      }}
    >
      <h3>Split the party or bring it together</h3>
      {v.threads.length > 1 && !drafts.length && (
        <div className="fp-box fp-stack">
          {v.reunion && (
            <>
              <small>Proposed meeting · GM only</small>
              <h3>{v.reunion.scene.place}</h3>
              <p>{v.reunion.why}</p>
              <button
                type="button"
                disabled={busy || !v.active}
                onClick={() => {
                  mark(v.threads.map((t) => t.id));
                  set([v.reunion!.scene]);
                }}
              >
                Review the shared opening
              </button>
            </>
          )}
          <button
            type="button"
            disabled={busy || !v.active || v.threads.some((t) => t.pending)}
            onClick={() => act({ type: 'reunion' })}
          >
            {v.reunion ? 'Try another connection' : 'Suggest a meeting point'}
          </button>
        </div>
      )}
      <p>
        Select the scenes you’re replacing. Write one shared arrival to reunite the group, or two openings
        to split them. Leave other scenes unchecked to keep them running.
      </p>
      {v.threads.map((t) => (
        <label className="fp-check" key={t.id}>
          <input
            type="checkbox"
            checked={replace.includes(t.id)}
            disabled={!!t.pending || !!drafts.length}
            onChange={(e) =>
              mark(e.target.checked ? [...replace, t.id] : replace.filter((k) => k !== t.id))
            }
          />
          {t.place} · {t.pending ? 'Resolve the reply first' : t.cast.map((k) => name(v, k)).join(', ')}
        </label>
      ))}
      {drafts.map((scene, i) => (
        <section key={i} className="fp-box fp-stack">
          <div className="fp-actions">
            <h3>Scene {i + 1}</h3>
            <button type="button" onClick={() => set(drafts.filter((_, k) => k !== i))}>
              Remove
            </button>
          </div>
          <Field label="Location" max={90} value={scene.place} on={(place) => edit(i, { place })} />
          <div className="fp-wrap">
            {available.map((p) => (
              <label key={p.id} className="fp-check">
                <input
                  type="checkbox"
                  checked={scene.cast.includes(p.id)}
                  disabled={drafts.some((d, j) => j !== i && d.cast.includes(p.id))}
                  onChange={(e) =>
                    edit(i, {
                      cast: e.target.checked ? [...scene.cast, p.id] : scene.cast.filter((k) => k !== p.id),
                      focus: scene.focus === p.id ? '' : scene.focus,
                    })
                  }
                />
                {p.name}
              </label>
            ))}
          </div>
          <Field
            label="What everyone here can see"
            rows={3}
            max={3500}
            value={scene.opening}
            on={(opening) => edit(i, { opening })}
          />
          <Focus v={v} scene={scene} edit={(patch) => edit(i, patch)} />
        </section>
      ))}
      {available.length > drafts.length && v.threads.length - replace.length + drafts.length < 4 && (
        <button type="button" onClick={() => set([...drafts, blank()])}>
          <Plus size={16} /> Add scene
        </button>
      )}
      {!!drafts.length && (
        <>
          <p>
            Only the new opening is shared. Prior conversations stay with their witnesses. Plans tied to a
            scene that splits will return to Hidden.
          </p>
          <button className="fp-primary" disabled={busy || !v.active}>
            Open scenes
          </button>
        </>
      )}
    </form>
  );
}
function Editor({ v, act, busy }: Props) {
  const [draft, set] = useState<Chapter>(v.draft || { title: '', body: '', through: v.pivot || v.through });
  const [confirm, publish] = useState(false);
  const [writing, write] = useState(!!v.draft);
  if (!v.through)
    return (
      <p>
        The next chapter begins with a resolved action. The opening and unanswered questions stay at the
        table.
      </p>
    );
  if (v.writing) return <p>The editor is writing the next chapter. Your players can keep going.</p>;
  const events = v.history.filter((e) => e.seq > v.covered && e.seq <= draft.through);
  return (
    <>
      <div className="fp-kicker">Chapter {v.chapters.length + 1} · Private draft</div>
      {v.pivot && <p>{v.history.find((e) => e.seq === v.pivot)?.pivot}</p>}
      {!v.draft && (
        <label>
          End after
          <select
            value={draft.through}
            onChange={(e) => set({ ...draft, through: Number(e.target.value) })}
          >
            {v.history
              .filter((e) => e.seq > v.covered && !e.start)
              .map((e) => (
                <option key={e.seq} value={e.seq}>
                  #{e.seq} · {e.place} · {(e.pivot || e.prose).slice(0, 54)}
                </option>
              ))}
          </select>
        </label>
      )}
      <details>
        <summary>Check {events.length} source moments</summary>
        {events.map((e) => (
          <article className="fp-entry" key={e.seq}>
            <small>
              #{e.seq} · {e.place}
            </small>
            {e.words && (
              <p>
                <b>{name(v, e.actor)}</b> {e.words}
              </p>
            )}
            <p>{e.prose}</p>
          </article>
        ))}
      </details>
      {!writing ? (
        <div className="fp-actions">
          <button disabled={busy || !v.active} onClick={() => write(true)}>
            Write myself
          </button>
          <button
            disabled={busy || !v.active}
            className="fp-primary"
            onClick={() => act({ type: 'write', through: draft.through })}
          >
            Draft chapter
          </button>
        </div>
      ) : (
        <form
          className="fp-stack"
          onSubmit={async (e) => {
            e.preventDefault();
            await act({ type: 'draft', chapter: draft });
            publish(false);
          }}
        >
          <Field
            label="Chapter title"
            value={draft.title}
            max={110}
            on={(title) => {
              set({ ...draft, title });
              publish(false);
            }}
          />
          <Field
            label="Chapter text"
            value={draft.body}
            rows={14}
            max={40000}
            on={(body) => {
              set({ ...draft, body });
              publish(false);
            }}
          />
          <div className="fp-actions">
            <button disabled={busy || !v.active}>Save draft</button>
            {v.draft && (
              <button
                className="fp-primary"
                type="button"
                disabled={!draft.body.trim() || !draft.title.trim() || busy || !v.active}
                onClick={() => publish(true)}
              >
                <BookOpen size={16} /> Add to novella
              </button>
            )}
          </div>
          {confirm && (
            <div className="fp-box fp-stack">
              <p>
                This adds the edited chapter permanently for all campaign readers. Check what the other
                group should learn before you publish.
              </p>
              <button
                className="fp-primary"
                type="button"
                disabled={busy}
                onClick={() => act({ type: 'publish', chapter: draft })}
              >
                Publish chapter {v.chapters.length + 1}
              </button>
              <button type="button" onClick={() => publish(false)}>
                Keep editing
              </button>
            </div>
          )}
          {v.draft && (
            <details>
              <summary>Discard draft</summary>
              <p>The source scenes will stay available.</p>
              <button
                type="button"
                disabled={busy || !v.active}
                onClick={async () => {
                  if (await act({ type: 'discard' })) write(false);
                }}
              >
                Confirm discard
              </button>
            </details>
          )}
        </form>
      )}
    </>
  );
}
