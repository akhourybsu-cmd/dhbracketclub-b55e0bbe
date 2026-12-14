import { useId, useLayoutEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpRight, Check, ChevronDown, ListPlus, Loader2, LockKeyhole, Star, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import './selectionDesk.css';
import { useDraftDesk } from '@/hooks/useDraftDesk';

interface PersonalDraftDeskProps {
  draftId?: string; userId?: string; taken: Set<string>; onChoose?: (title: string) => void; compact?: boolean;
}

export function PersonalDraftDesk(props: PersonalDraftDeskProps) {
  return <DraftDeskSession key={JSON.stringify([props.userId ?? null, props.draftId ?? null])} {...props} />;
}

function errorMessage(error: unknown, fallback: string) {
  const message = error && typeof error === 'object' && 'message' in error ? error.message : null;
  return typeof message === 'string' && message ? message : fallback;
}

/** Private form and query state belongs to one account and one draft. */
function DraftDeskSession({ draftId, userId, taken, onChoose, compact = false }: PersonalDraftDeskProps) {
  const desk = useDraftDesk(draftId, userId);
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [expanded, setExpanded] = useState(!compact);
  const panelId = useId();
  const [filter, setFilter] = useState<'All' | 'Available' | 'Favorites'>('All');
  const [saving, setSaving] = useState(false);
  const savePending = useRef(false);
  const active = useRef(true);
  useLayoutEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);
  const save = async () => {
    if (!title.trim() || savePending.current) return;
    savePending.current = true;
    setSaving(true);
    try {
      await desk.add(title, notes);
      if (!active.current) return;
      setTitle(''); setNotes(''); setFilter('All'); toast.success('Added to your desk');
    }
    catch (err: unknown) { if (active.current) toast.error(errorMessage(err, 'Could not save that idea')); }
    finally {
      savePending.current = false;
      if (active.current) setSaving(false);
    }
  };
  const act = async (work: Promise<void>) => { try { await work; } catch (err: unknown) { if (active.current) toast.error(errorMessage(err, 'Your desk could not be updated')); } };
  const normalizedTaken = (value: string) => taken.has(value.trim().toLowerCase());
  const available = desk.items.filter(item => !normalizedTaken(item.title));
  const favorites = desk.items.filter(item => item.is_favorite);
  const groups = { All: desk.items, Available: available, Favorites: favorites };
  const visible = groups[filter];
  // Quick picks are a preview only. The full list keeps the owner's saved order.
  const quickPicks = !expanded && onChoose
    ? available.sort((a, b) => Number(b.is_on_deck) - Number(a.is_on_deck)
      || Number(b.is_favorite) - Number(a.is_favorite)).slice(0, 3)
    : [];

  return <section className={cn('da-desk da-shortlist', compact && 'da-desk-compact')}>
    <button type="button" className="da-desk-heading" onClick={() => setExpanded(value => !value)}
      aria-expanded={expanded} aria-controls={expanded ? panelId : undefined}>
      <span className="da-desk-mark"><ListPlus size={19} aria-hidden="true" /></span>
      <span className="min-w-0 flex-1 text-left">
        <strong className="dl-display">My Draft Desk</strong>
        <small><LockKeyhole size={12} aria-hidden="true" />Private · {available.length} available</small>
      </span>
      <span className="da-desk-toggle">{expanded ? 'Close' : 'Open'}<ChevronDown size={16} aria-hidden="true" /></span>
    </button>
    {onChoose && !!quickPicks.length && (
      <div className="da-desk-quick" role="group" aria-label="Quick picks">
        {quickPicks.map(item => (
          <button key={item.id} type="button" onClick={() => onChoose(item.title)} aria-label={`Choose ${item.title}`}>
            {item.is_on_deck ? <span>On deck</span> : item.is_favorite && <Star size={14} fill="currentColor" aria-hidden="true" />}
            <strong>{item.title}</strong><ArrowUpRight size={15} aria-hidden="true" />
          </button>
        ))}
      </div>
    )}
    {expanded && <div className="da-desk-body" id={panelId}>
      <div className="da-desk-add">
        <Input value={title} disabled={saving} onChange={event => setTitle(event.target.value)}
          placeholder="Save an idea…" aria-label="Idea" maxLength={100} onKeyDown={event => {
            if (event.key === 'Enter' && !event.nativeEvent.isComposing && event.nativeEvent.keyCode !== 229) void save();
          }} />
        <Textarea value={notes} disabled={saving} onChange={event => setNotes(event.target.value)}
          placeholder="Private note (optional)" aria-label="Private note (optional)" maxLength={500} className="min-h-11 h-11 resize-none" />
        <Button type="button" onClick={() => void save()} disabled={!title.trim() || saving} aria-busy={saving} aria-label="Add idea">
          {saving ? <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" /> : <ListPlus className="h-4 w-4" aria-hidden="true" />}
          Add
        </Button>
      </div>
      {desk.error && <div role="alert" className="da-desk-error"><span>{desk.error}</span><Button variant="ghost" size="sm" onClick={() => void desk.refresh()}>Retry</Button></div>}
      {desk.items.length > 0 && <div className="da-desk-filters" role="group" aria-label="Filter ideas">
        {(['All', 'Available', 'Favorites'] as const).map(name => (
          <button key={name} type="button" aria-pressed={filter === name} onClick={() => setFilter(name)}>
            {name}<span>{groups[name].length}</span>
          </button>
        ))}
      </div>}
      <div className="da-desk-list">
        {desk.loading ? <p className="text-xs text-muted-foreground motion-safe:animate-pulse">Opening your desk…</p>
          : visible.length === 0 ? <p className="da-desk-empty">{!desk.items.length ? 'Keep your next move ready here.'
            : filter === 'Favorites' ? 'Star an idea to save it here.' : 'All your ideas have been picked.'}</p>
          : visible.map((item, index) => {
          const unavailable = normalizedTaken(item.title);
          return <div key={item.id} role="group" aria-label={item.title} className={cn('da-desk-item', item.is_on_deck && !unavailable && 'is-on-deck', unavailable && 'is-taken')}>
            <button type="button" className="da-desk-star" onClick={() => void act(desk.patch(item.id, { is_favorite: !item.is_favorite }))}
              aria-label={item.is_favorite ? 'Remove favorite' : 'Favorite'} aria-pressed={item.is_favorite}>
              <Star aria-hidden="true" className={cn('h-4 w-4', item.is_favorite && 'fill-current')} />
            </button>
            <div className="da-idea">
              {unavailable ? <span className="da-desk-taken">Already picked</span> : item.is_on_deck && <span>On deck</span>}
              <p>{item.title}</p>{item.notes && <small>{item.notes}</small>}
            </div>
            {!unavailable && onChoose && <Button type="button" size="sm" variant={item.is_on_deck ? 'default' : 'outline'} onClick={() => onChoose(item.title)}>Choose</Button>}
            <div className="da-desk-actions">
              {filter === 'All' && <>
                <button type="button" onClick={() => void act(desk.move(item.id, -1))} disabled={index === 0} aria-label="Move up"><ArrowUp /></button>
                <button type="button" onClick={() => void act(desk.move(item.id, 1))} disabled={index === visible.length - 1} aria-label="Move down"><ArrowDown /></button>
              </>}
              <button type="button" onClick={() => void act(desk.patch(item.id, { is_on_deck: true }))} aria-label="Set on deck" aria-pressed={item.is_on_deck}><Check /><span>On deck</span></button>
              <button type="button" onClick={() => void act(desk.remove(item.id))} aria-label="Delete idea"><Trash2 /></button>
            </div>
          </div>;
        })}
      </div>
    </div>}
  </section>;
}
