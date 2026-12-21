import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Check, ChevronRight, Loader2, Minus, Plus, Search, Trash2 } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Categories, Cover, ItemInfo, Person, Source } from './Collection';
import { categories, formatScore, keyOf, matches, parseScore, type Category, type Entry, type Item } from './model';
import { search, savePick, removePick } from './api';

export type Panel = { view: 'find'; category: Category } | { view: 'read' | 'edit'; item: Item };
type Props = {
  panel: Panel; clubId: string; userId: string; entries: Entry[]; onClose(): void;
  onSaved(item: Item, removed: boolean): void; onPerson(userId: string): void;
};

function Finder({ initial, initialTerm, clubId, entries, userId, onSelect }: {
  initial: Category; initialTerm: string; clubId: string; entries: Entry[]; userId: string; onSelect(item: Item, term: string): void;
}) {
  const [category, setCategory] = useState(initial);
  const [term, setTerm] = useState(initialTerm);
  const [debounced, setDebounced] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const trimmed = term.trim();
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(trimmed), 360);
    return () => clearTimeout(timer);
  }, [trimmed]);
  const enabled = trimmed.length >= 2 && trimmed === debounced;
  const live = useQuery({
    queryKey: ['media-search', clubId, userId, category, debounced],
    queryFn: ({ signal }) => search(clubId, category, debounced, signal),
    retry: false, enabled, gcTime: 60000, networkMode: 'always',
  });
  const items = matches(category, trimmed, enabled ? live.data || [] : [], entries);
  const busy = trimmed.length >= 2 && (!enabled || live.isFetching);
  const mine = new Set(entries.filter(e => e.user_id === userId).map(keyOf));
  return <>
    <DialogTitle>Add pick</DialogTitle>
    <DialogDescription>Choose a release to rate. Live searches go to the catalog provider.</DialogDescription>
    <Categories value={category} all={false} onChange={value => {
      if (value !== 'all') { setCategory(value); input.current?.focus(); }
    }} />
    <label className="el-search"><Search size={18} aria-hidden />
      <input type="search" aria-label="Search" placeholder={'Search ' + categories[category][0].toLowerCase()}
        value={term} ref={input} maxLength={100} onChange={e => setTerm(e.target.value)} />
    </label>
    <div role="status" className="el-meta">
      {busy ? 'Searching…' : enabled && live.isError ?
        <span>Live search unavailable. <button className="underline" onClick={() => live.refetch()}>Retry</button></span>
        : trimmed.length === 1 ? 'Type another letter for live search' : !trimmed ? 'Start here'
          : items.length ? items.length + (items.length === 1 ? ' result' : ' results') : 'No matches. Try a different title or category.'}
    </div>
    <div className="el-results" key={category + trimmed}>
      {items.map(item => <button className="el-result" key={keyOf(item)} onClick={() => onSelect(item, term)}>
        <Cover item={item} /><ItemInfo item={item} />
        {mine.has(keyOf(item)) ? <Check aria-label="In your list" size={17} /> : <ChevronRight size={17} aria-hidden />}
      </button>)}
    </div>
  </>;
}

function Editor({ item, existing, clubId, onSaved, busy, onBusy }: {
  item: Item; existing?: Entry; clubId: string; onSaved: Props['onSaved']; busy: boolean; onBusy(b: boolean): void;
}) {
  const [raw, setRaw] = useState(existing ? formatScore(existing.score) : '');
  const [review, setReview] = useState(existing?.review || '');
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState('');
  const score = parseScore(raw);
  const step = (change: number) => setRaw(formatScore(Math.max(0, Math.min(100, (score ?? 50) + change))));
  const submit = async (remove: boolean) => {
    if (busy || (remove ? !existing : score === null)) return;
    onBusy(true);
    setError('');
    try {
      if (remove) await removePick(clubId, item);
      else await savePick(clubId, item, score, review, !existing);
      onSaved(item, remove);
    } catch {
      setError(remove ? 'Couldn’t remove this pick. Check your connection and try again.' :
        existing ? 'Couldn’t confirm your changes. Try saving again.' :
          'Couldn’t confirm this release and save your pick. Retry or choose another edition.');
    } finally { onBusy(false); }
  };
  return <form className="el-edit" onSubmit={(e: FormEvent) => { e.preventDefault(); if (!confirm) void submit(false); }}>
    <fieldset disabled={busy}>
      <div className="el-score-label">
        <label htmlFor="el-rating">Score</label>
        <div className="el-number">
          <button aria-label="Lower by 0.1" type="button" onClick={() => step(-1)} disabled={score === 0}><Minus size={17} /></button>
          <input id="el-rating" type="text" inputMode="decimal" placeholder="—" autoComplete="off"
            value={raw} onChange={e => setRaw(e.target.value)} aria-invalid={!!raw && score === null}
            aria-describedby="el-score-help" onFocus={e => e.target.select()} />
          <button aria-label="Raise by 0.1" type="button" onClick={() => step(1)} disabled={score === 100}><Plus size={17} /></button>
        </div>
      </div>
      <input type="range" aria-label="Adjust score" min={0} max={10} step={0.1} value={(score ?? 50) / 10} aria-valuetext={score === null ? "Unrated" : formatScore(score)}
        onChange={e => setRaw(Number(e.target.value).toFixed(1))} />
      <small id="el-score-help" className={raw && score === null ? 'el-error' : ''}>Enter 0.0 to 10.0, up to one decimal place.</small>
      <div className="el-score-label mt-4"><label htmlFor="el-review">Review</label><small>Optional · {review.length}/3000</small></div>
      <textarea id="el-review" maxLength={3000} rows={3} value={review} onChange={e => setReview(e.target.value)}
        placeholder="What stayed with you?" />
      {error && <p role="alert" className="el-error">{error}</p>}
      {confirm ? <div className="el-confirm">
        <p>Remove this score and review from your list?</p>
        <button type="button" className="el-action" onClick={() => void submit(true)}>Remove pick</button>
        <button type="button" className="el-secondary" onClick={() => setConfirm(false)}>Keep it</button>
      </div> : <>
        <button className="el-action w-full" disabled={score === null} type="submit">
          {busy && <Loader2 size={17} className="motion-safe:animate-spin" />}{existing ? 'Save changes' : 'Save pick'}
        </button>
        {existing && <button type="button" className="el-secondary w-full" onClick={() => setConfirm(true)}><Trash2 size={16} /> Remove</button>}
      </>}
    </fieldset>
  </form>;
}

export function PickDialog({ panel, clubId, userId, entries, onClose, onSaved, onPerson }: Props) {
  const [lastSearch, setLastSearch] = useState({ category: panel.view === 'find' ? panel.category : panel.item.category, term: '' });
  const [item, setItem] = useState(panel.view === 'find' ? null : panel.item);
  const [edit, setEdit] = useState(panel.view !== 'read');
  const [busy, setBusy] = useState(false);
  const reviews = item ? entries.filter(e => keyOf(e) === keyOf(item)).sort((a, b) => b.score - a.score) : [];
  const mine = reviews.find(e => e.user_id === userId);
  const back = panel.view !== 'edit' && edit;
  const content = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!content.current || !item) return;
    content.current.scrollTop = 0;
    content.current.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
  }, [item, edit]);
  return <Dialog open onOpenChange={open => { if (!open && !busy) onClose(); }}>
    <DialogContent className="everlist el-dialog" ref={content} onInteractOutside={event => { if (edit && item) event.preventDefault(); }} onOpenAutoFocus={event => {
      if (panel.view === 'find' && !window.matchMedia('(pointer: coarse)').matches) {
        event.preventDefault();
        content.current?.querySelector('input')?.focus();
      }
    }}>
      {!item && panel.view === 'find' ? <Finder initial={lastSearch.category} initialTerm={lastSearch.term} clubId={clubId} userId={userId}
        entries={entries} onSelect={(pick, term) => { setLastSearch({ category: pick.category, term }); setItem(pick); }} /> : item && <>
        {back && <button className="el-back el-editor-back" disabled={busy} onClick={() => panel.view === 'find' ? setItem(null) : setEdit(false)}>
          <ArrowLeft size={15} />{panel.view === 'find' ? 'Search' : 'Reviews'}</button>}
        <DialogTitle tabIndex={-1} className={back ? "el-editor-title" : ""}>{edit ? (mine ? 'Edit pick' : 'Rate this pick') : 'Club reviews'}</DialogTitle>
        <DialogDescription>{edit ? 'Club members can see your score and review.' : categories[item.category][0]}</DialogDescription>
        <div className="el-detail"><Cover item={item} /><div><ItemInfo item={item} /><Source item={item} /></div></div>
        {edit ? <Editor item={item} existing={mine} clubId={clubId} busy={busy} onBusy={setBusy} onSaved={onSaved} /> :
          <>
            <button className="el-action" onClick={() => setEdit(true)}>{mine ? 'Edit pick' : 'Rate this pick'}</button>
            {reviews.map(entry => <article className="el-review" key={entry.user_id}>
              <div className="el-score-label"><button className="el-reviewer" aria-label={'Open ' + entry.display_name + '’s list'} onClick={() => onPerson(entry.user_id)}>
                <Person person={entry} /><ChevronRight size={16} aria-hidden />
              </button><span className="el-score">{formatScore(entry.score)}</span></div>
              {entry.review && <p>{entry.review}</p>}
            </article>)}
          </>}
      </>}
    </DialogContent>
  </Dialog>;
}
