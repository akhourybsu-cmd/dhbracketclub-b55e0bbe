import { MEDIA_LIST_NAME } from "./brand";
import { useCatalogSearch } from "./client";
import { useState, useEffect, useLayoutEffect, useRef, type FormEvent } from "react";
import {
  ArrowDownUp,
  BadgeCheck,
  Check,
  Minus,
  Plus,
  Search,
  Link2,
  Trash2,
  Users,
  LoaderCircle,
  ChevronDown,
  ChevronRight,
  X,
} from "lucide-react";
import {
  labels,
  singular,
  providerName,
  type Media,
  type Person,
  type Filter,
  type Rating,
  norm,
  matches,
  mediaLink,
  scoreLabel,
  parseScore,
  place,
} from "./model";
import { curated } from "./featured";
import { Cover, Modal, Metadata, Avatar, Icon, Score, ScopeMark, CategoryGrid, type Scope } from "./ui";
export type RankAction =
  | { action: "rate"; pick: string; score: number; review: string }
  | { action: "remove"; pick: string };
export type BrowsePosition = { browsing: boolean; limit: number; scrollTop: number };

export function Browse({
  close,
  category,
  results,
  clubPicks,
  people,
  initial,
  position,
  pick,
  visit,
  mine,
  rankMode,
}: {
  close: () => void;
  category: Filter;
  results: Map<string, Media>;
  clubPicks: Media[];
  people: Person[];
  initial: string;
  position?: BrowsePosition;
  pick: (m: Media, q: string, f: Filter, position: BrowsePosition) => void;
  visit: (p: Person) => void;
  mine: Map<string, Rating>;
  rankMode: boolean;
}) {
  const [scope, filter] = useState<Scope>(category);
  const [choosing, showCategories] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const scopeName = scope === "people" ? "People" : scope === "all" ? "All media" : labels[scope];
  const directory = scope === "people";
  const kind = directory ? "all" : scope;
  const [text, query] = useState(initial);
  const [browsing, browse] = useState(position?.browsing ?? false);
  const [limit, setLimit] = useState(position?.limit ?? 12);
  const list = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (list.current && position) list.current.scrollTop = position.scrollTop;
  }, [position]);
  const [retry, requestRetry] = useState(0);
  const [response, setResponse] = useState<{
    key: string;
    items: Media[];
    partial: boolean;
  }>();
  const input = useRef<HTMLInputElement>(null);
  const q = text.trim();
  const term = norm(q);
  const link = directory ? null : mediaLink(q);
  const tooLong = !link && q.length > 100;
  const live = !directory && !tooLong && (!!link || (kind !== "video" && q.length >= 2 && !!term));
  const key = JSON.stringify([scope, q, retry]);
  const current = live && response?.key === key ? response : null;
  const loading = live && !current;
  const lookup = useCatalogSearch();
  useEffect(() => {
    // Touch users should be able to browse the first row without a keyboard over it.
    if (!window.matchMedia("(pointer: coarse)").matches) input.current?.focus();
  }, []);
  useEffect(() => {
    if (!live) return;
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const data = await lookup(q, kind, ctrl.signal);
        if (!ctrl.signal.aborted) setResponse({ key, ...data });
      } catch {
        if (!ctrl.signal.aborted)
          setResponse({ key, items: [], partial: true });
      }
    }, link ? 100 : 360);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [q, kind, lookup, key, live, link]);

  // Keep saved metadata when a local suggestion and a provider hit share an ID.
  const unique = new Map<string, Media>();
  const suggestions = browsing ? curated : clubPicks;
  for (const m of link || directory ? [] : q ? [...curated, ...results.values()] : suggestions) {
    if ((kind === "all" || kind === m.kind) && (!q || (term && matches(m, q))))
      unique.set(m.id, m);
  }
  for (const m of current?.items ?? []) {
    if (link || kind === "all" || m.kind === kind) unique.set(m.id, results.get(m.id) ?? m);
  }
  const order = (m: Media) =>
    norm(m.title) === term ? 0 : norm(m.title).startsWith(term) ? 1 : 2;
  const rows = Array.from(unique.values())
    .sort((a, b) => order(a) - order(b))
    .slice(0, q ? 50 : limit);
  const peopleResults =
    directory
      ? people.filter((p) => norm(p.name).includes(term)).slice(0, 30)
      : [];
  function dismissCategories() {
    showCategories(false);
    trigger.current?.focus({ preventScroll: true });
  }
  function chooseScope(next: Scope) {
    if (scope !== next) {
      // Don't send a private member query to a public catalog (or vice versa).
      if (directory !== (next === "people")) query("");
      browse(false);
      setLimit(12);
      filter(next);
    }
    dismissCategories();
    if (!window.matchMedia("(pointer: coarse)").matches) input.current?.focus();
  }
  function edit(value: string) {
    browse(false);
    setLimit(12);
    if (!directory && mediaLink(value)) filter("all");
    query(value);
  }
  const empty = !directory && !q && !rows.length;
  return (
    <Modal
      title={rankMode ? "Add a pick" : "Search " + MEDIA_LIST_NAME}
      close={close}
      cancel={choosing ? dismissCategories : undefined}
      wide
      toolbar={
        <button className="ml-choose" ref={trigger} aria-label={"Category: " + scopeName}
          aria-expanded={choosing} data-media={scope} onClick={() => showCategories(!choosing)}>
          <ScopeMark scope={scope} />
          {scopeName}
          <ChevronDown size={16} aria-hidden />
        </button>
      }
    >
      <div className="query ml-search">
        {link || kind === "video" ? <Link2 size={20} /> : <Search size={20} />}
        <input
          ref={input}
          type="search"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={directory ? 100 : 2048}
          placeholder={directory ? "Search club members…" : kind === "video"
            ? "YouTube or Vimeo link" : "Search by title or paste a link"}
          aria-label={directory ? "Search club members" : "Search catalog"}
          value={text}
          onFocus={() => showCategories(false)}
          onChange={e => edit(e.target.value)}
        />
        {text && (
          <button aria-label="Clear search" onClick={() => { edit(""); input.current?.focus(); }}>
            <X size={17} />
          </button>
        )}
      </div>
      {choosing && (
        <CategoryGrid value={scope} onPick={chooseScope}
          onPeople={rankMode ? undefined : () => chooseScope("people")} />
      )}
      <div className={browsing ? "results ml-gallery" : "results"} hidden={choosing}
        data-solo={!browsing && !directory && rows.length === 1 && !loading}
        ref={list} key={JSON.stringify([scope, q, browsing])}>
        {directory ? (
          <>
            <h3>People</h3>
            {!peopleResults.length && <p className="empty-text">No matching members.</p>}
            {peopleResults.map((p) => (
              <button className="result" key={p.id} onClick={() => visit(p)}>
                <Avatar p={p} />
                <span className="grow">{p.name}</span><ChevronRight size={18} aria-hidden />
              </button>
            ))}
          </>
        ) : <>
          {!empty && <div className="row-head">
            <h3>{link ? "From your link" : q ? "Search results" : browsing ? "Starter titles" : "Club picks"}</h3>
            {browsing && <button className="link" onClick={() => browse(false)}>Back to search</button>}
            <span role="status" className="minor inline">
              {loading ? (
                <>
                  <LoaderCircle size={15} className="spin" aria-hidden />
                  {link ? "Looking up…" : "Searching…"}
                </>
              ) : q ? (
                rows.length + (rows.length === 1 ? " result" : " results")
              ) : null}
            </span>
          </div>}
          {loading && !rows.length && <div className="ml-looking" aria-hidden><i /><i /><i /></div>}
          {current?.partial && (
            <p className="hint" role="alert">
              {link ? "Couldn’t load that release. Check the link is public." :
                rows.length ? "Some catalogs couldn’t load." : "Live search is unavailable."}{" "}
              <button className="link" onClick={() => requestRetry(n => n + 1)}>Retry</button>
            </p>
          )}
          {tooLong && <p className="hint">Use a shorter title or paste the release link.</p>}
          {term && q.length === 1 && kind !== "video" && <p className="hint">Enter one more character to search online.</p>}
          {rows.map((m) => (
            <Result
              key={m.id}
              m={m}
              rating={mine.get(m.id)}
              choose={() => pick(m, text, kind, { browsing, limit, scrollTop: list.current?.scrollTop ?? 0 })}
            />
          ))}
          {empty && <PickerStart kind={kind} />}
          {!q && !browsing && kind !== "video" && (
            <button className="ml-browse" onClick={() => { browse(true); setLimit(12); }}>
              Browse starter titles <ChevronRight size={17} aria-hidden />
            </button>
          )}
          {!q && unique.size > limit && <button className="ml-browse" onClick={() => setLimit(n => n + 24)}>Show more</button>}
          {q && !loading && !current?.partial && !rows.length && (
            <p className="empty-text">
              {link ? "We couldn’t match this link. Try the public release page or search by title."
                : kind === "video" ? "Paste a public YouTube or Vimeo link to add a video."
                  : "No matching titles with artwork. Try a shorter title or a different category."}
            </p>
          )}
        </>}
      </div>
      <div className="footnote" hidden={choosing}>
        {directory ? <><Users size={17} /> Member searches stay on this device.</> :
          <details className="link-help">
            <summary><Link2 size={17} />Which links can I use?<ChevronDown size={15} /></summary>
            <p>Paste a public YouTube or Vimeo video, an IMDb or TVmaze title, a Steam game or an Open Library book.</p>
            <p>For audio, use an Apple Music or Deezer release, an Apple Podcasts show, or a Spotify song, album or episode.</p>
            <p>Use a direct link. Live title searches go to providers. Only releases with verified artwork can be ranked.</p>
          </details>}
      </div>
    </Modal>
  );
}
function PickerStart({ kind }: { kind: Filter }) {
  const watch = kind === "tv" || kind === "movie";
  return (
    <div className="ml-picker-start" data-media={kind}>
      <span className="ml-stack" aria-hidden>
        <i /><i /><span><Icon kind={kind} size={36} /></span>
      </span>
      <h3>{kind === "video" ? "Got a video link?" : watch ? "What have you been watching?"
        : kind === "game" ? "What have you been playing?" : kind === "book" ? "What have you been reading?"
        : kind === "all" ? "Find a favorite" : "What’s been on repeat?"}</h3>
      <p>{kind === "video" ? "Paste a public YouTube or Vimeo link to add a video."
        : "Search by title or paste a link to find the right release."}</p>
    </div>
  );
}

function Result({
  m,
  rating,
  choose,
}: {
  m: Media;
  rating?: Rating;
  choose: () => void;
}) {
  const [ok, set] = useState<boolean | null>(null);
  return (
    <button className="result" data-media={m.kind} onClick={choose} disabled={ok === false && !rating}>
      <span className="ml-cover-slot"><Cover m={m} onStatus={set} /></span>
      <span className="grow">
        <b>{m.title}</b>
        <Metadata m={m} full />
        <small>{ok === false && !rating ? "No cover" : providerName(m)}</small>
      </span>
      {rating ? <Score value={scoreLabel(rating.score)} /> : (
        <span className="ml-go"><ChevronRight size={17} aria-hidden /></span>
      )}
    </button>
  );
}
export function Summary({
  m,
  check,
}: {
  m: Media;
  check?: (v: boolean) => void;
}) {
  return (
    <div className="summary ml-release">
      <Cover
        styleName={m.kind === "video" ? "video-cover" : ["song", "album", "podcast"].includes(m.kind) ? "album" : "portrait"}
        m={m}
        onStatus={check}
      />
      <div>
        <h2>{m.title}</h2>
        <Metadata m={m} full />
        <a
          className="source"
          href={m.link}
          target="_blank"
          rel="noopener noreferrer"
        >
          <BadgeCheck size={16} />
          View on {providerName(m)}
        </a>
      </div>
    </div>
  );
}
export function RankForm({
  m,
  close,
  rating,
  others,
  me,
  action,
  back,
}: {
  m: Media;
  close: () => void;
  rating?: Rating;
  others: Rating[];
  me: Person;
  action: (payload: RankAction) => Promise<void>;
  back?: () => void;
}) {
  const [review, write] = useState(rating?.review ?? ""),
    [value, change] = useState(rating ? scoreLabel(rating.score) : ""),
    [error, report] = useState(""),
    [busy, wait] = useState(false),
    [remove, confirm] = useState(false),
    [ok, check] = useState<boolean | null>(null);
  const score = parseScore(value);
  const blocked = score === null || (!rating && ok !== true);
  const pending = useRef(false);
  const alert = useRef<HTMLParagraphElement>(null);
  const removeButton = useRef<HTMLButtonElement>(null);
  const prevConfirm = useRef(false);
  useEffect(() => {
    if (prevConfirm.current !== remove) {
      prevConfirm.current = remove;
      removeButton.current?.focus();
    }
  }, [remove]);
  useEffect(() => {
    if (error) alert.current?.focus();
  }, [error]);
  function update(n: number) {
    change(scoreLabel(Math.min(100, Math.max(0, n))));
    report("");
  }
  async function submit(payload: RankAction) {
    if (pending.current) return;
    pending.current = true;
    wait(true);
    report("");
    try {
      await action(payload);
    } catch (e) {
      report(e instanceof Error ? e.message : "Couldn’t save changes. Try again.");
    } finally {
      pending.current = false;
      wait(false);
    }
  }
  function save(e: FormEvent) {
    e.preventDefault();
    if (remove || score === null || blocked) return;
    void submit({ action: "rate", pick: m.id, score, review });
  }
  return (
    <Modal
      title={
        remove
          ? "Remove this pick?"
          : rating
            ? "Edit ranking"
            : "Rank this " +
              (m.kind === "tv" ? "TV show" : singular[m.kind].toLowerCase())
      }
      close={close}
      back={remove ? undefined : back}
      busy={busy}
      dismissOutside={false}
    >
      <form className="ml-scorecard" onSubmit={save} aria-busy={busy}>
        <Summary m={m} check={check} />
        {remove ? (
          <p>
            Remove <b>{m.title}</b> and your review from your list? This can’t
            be undone.
          </p>
        ) : (
          <>
            <div className="score-row">
              <label htmlFor="score">Your score</label>
              <span className="adjust">
                <button
                  type="button"
                  className="round"
                  aria-label="Lower score"
                  disabled={busy || score === 0}
                  onClick={() => update((score ?? 50) - 1)}
                >
                  <Minus size={17} />
                </button>
                <input
                  id="score"
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="—"
                  disabled={busy}
                  aria-invalid={!!value && score === null}
                  aria-describedby="score-projection"
                  value={value}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => {
                    change(e.target.value);
                    report("");
                  }}
                  onBlur={() => {
                    if (score !== null) update(score);
                  }}
                />
                <span>/ 10</span>
                <button
                  type="button"
                  className="round"
                  aria-label="Raise score"
                  disabled={busy || score === 100}
                  onClick={() => update((score ?? 50) + 1)}
                >
                  <Plus size={17} />
                </button>
              </span>
            </div>
            <div className="ml-slider">
              <span aria-hidden><span style={{ width: (score ?? 0) + "%" }} /></span>
              <input
                aria-label="Score slider"
                aria-describedby="score-projection"
                type="range"
                min={0}
                max={100}
                step={1}
                disabled={busy}
                aria-valuetext={
                  score === null ? "No score" : scoreLabel(score) + " out of 10"
                }
                value={score ?? 50}
                onPointerUp={(e) => update(e.currentTarget.valueAsNumber)}
                onChange={(e) => update(e.target.valueAsNumber)}
              />
            </div>
            <div className="ticks" role="group" aria-label="Whole scores">
              {Array.from({ length: 11 }, (_, n) => (
                <button key={n} type="button" aria-pressed={score === n * 10} disabled={busy} onClick={() => update(n * 10)}>
                  {n}
                </button>
              ))}
            </div>
            <div id="score-projection" className="projection" data-ranked={score !== null} role="status">
              {score !== null ? (
                <>
                  <ArrowDownUp size={16} aria-hidden />
                  {others.some((r) => r.score === score) ? "Tied for " : ""}#
                  {place(others, score)} of {others.length + 1} in your{" "}
                  {labels[m.kind]} list
                </>
              ) : value ? (
                "Use 0 to 10 with up to one decimal place."
              ) : (
                "Choose a score or type one, like 8.7."
              )}
            </div>
            <div className="row-head">
              <label htmlFor="review">
                Review <small>Optional</small>
              </label>
              <small>{review.length} / 3,000</small>
            </div>
            <textarea
              id="review"
              aria-label="Review"
              disabled={busy}
              placeholder="What stood out to you?"
              rows={3}
              maxLength={3000}
              value={review}
              onChange={(e) => { write(e.target.value); report(""); }}
            />
            <p className="hint">
              {me.name !== "You" && <>Posting as {me.name} · </>}Only visible to this club
            </p>
            {ok === false && !rating && (
              <p className="error" role="alert">This cover couldn’t load. Try a different release.</p>
            )}
          </>
        )}
        {error && (
          <p className="error" role="alert" tabIndex={-1} ref={alert}>
            {error}
          </p>
        )}
        <div className="actions">
          {rating && (
            <button
              ref={removeButton}
              type="button"
              className={remove ? "plain" : "plain danger"}
              disabled={busy}
              onClick={() => { report(""); confirm(!remove); }}
            >
              {remove ? "Cancel" : <><Trash2 size={16} /> Remove</>}
            </button>
          )}
          <button
            key={remove ? "delete" : "save"}
            className={"primary " + (remove ? "destructive" : "")}
            type={remove ? "button" : "submit"}
            onClick={remove ? () => void submit({ action: "remove", pick: m.id }) : undefined}
            disabled={busy || (!remove && blocked)}
          >
            {busy ? (
              <LoaderCircle className="spin" size={18} />
            ) : remove ? (
              <Trash2 size={17} />
            ) : (
              <Check size={18} />
            )}
            {busy
              ? (remove ? "Removing…" : "Saving…")
              : remove
                ? "Remove pick"
                : rating
                  ? "Save changes"
                  : "Save ranking"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
