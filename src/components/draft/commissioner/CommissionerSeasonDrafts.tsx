import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ListPlus, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getSeasonDraftTarget, useUnassignedDrafts, type SeasonDraftCandidate, type SeasonDraftCursor } from '@/hooks/useDraftSeasons';
import type { CommissionerWorkspaceData } from '@/lib/draft/commissioner';
import type { CommissionerReviewIntent } from './CommissionerReview';

const statusLabels: Record<string, string> = { setup: 'Waiting to start', in_progress: 'Picking', judging: 'Judging', complete: 'Complete' };

interface Props {
  data: CommissionerWorkspaceData;
  busy: boolean;
  review: (intent: CommissionerReviewIntent) => void;
}

function AvailableDrafts({ seasonId, membershipKey, busy, add }: { seasonId: string; membershipKey: string; busy: boolean; add: (draft: SeasonDraftCandidate) => void }) {
  const [term, setTerm] = useState('');
  const [search, setSearch] = useState('');
  const [cursors, setCursors] = useState<SeasonDraftCursor[]>([]);
  const result = useUnassignedDrafts(seasonId, membershipKey, search, cursors.at(-1) ?? null);
  const drafts = result.data?.drafts ?? [];
  function find(value: string) {
    setTerm(value);
    setCursors([]);
    setSearch(value.trim());
  }
  return <div className="da-commissioner-candidates">
    <form role="search" aria-label="Available drafts" onSubmit={event => { event.preventDefault(); find(term); }}>
      <label className="da-commissioner-field">Find an available draft
        <input type="search" value={term} maxLength={150} placeholder="Draft topic" onChange={event => setTerm(event.target.value)} />
      </label>
      <Button type="submit" variant="outline">Search</Button>
      <Button type="button" size="icon" variant="ghost" disabled={result.isFetching} aria-label="Refresh available drafts" onClick={() => void result.refetch()}><RefreshCw size={16} aria-hidden="true" /></Button>
    </form>
    {result.isError ? <div className="da-commissioner-error" role="alert">Couldn’t load available drafts. <Button type="button" variant="outline" onClick={() => void result.refetch()}>Retry drafts</Button></div>
      : result.isPending ? <p role="status">Finding drafts…</p>
      : <>
        {!drafts.length && <p role="status">{search ? 'No available drafts match this topic.' : 'No unassigned Classic or Lineup drafts are available.'}</p>}
        {drafts.map(draft => <div key={draft.id} className="da-commissioner-ledger-row">
          <div><strong>{draft.topic}</strong><small>{statusLabels[draft.status] ?? draft.status}</small></div>
          <Button type="button" variant="outline" disabled={busy} onClick={() => add(draft)} aria-label={`Add ${draft.topic} to season`}>Add</Button>
        </div>)}
      </>}
    <div className="da-commissioner-candidate-nav">
      {cursors.length > 0 && <Button type="button" variant="outline" onClick={() => setCursors(current => current.slice(0, -1))}>Previous drafts</Button>}
      {!result.isError && result.data?.hasMore && drafts.length > 0 && <Button type="button" variant="outline" onClick={() => {
        const last = drafts[drafts.length - 1];
        setCursors(current => [...current, { id: last.id, created_at: last.created_at }]);
      }}>More drafts</Button>}
      {search && <Button type="button" variant="ghost" onClick={() => find('')}>Clear search</Button>}
    </div>
  </div>;
}

export function CommissionerSeasonDrafts({ data, busy, review }: Props) {
  const entries = data.entries.filter(entry => !entry.is_playoff);
  const target = getSeasonDraftTarget(data.season);
  const locked = data.season.status !== 'regular_season' || Boolean(data.season.archived_at);
  const room = !locked && entries.length < target;
  const membershipKey = JSON.stringify(entries.map(entry => entry.id).sort());
  const topics = new Map(data.drafts.map(draft => [draft.id, draft.topic]));
  function add(draft: SeasonDraftCandidate) {
    review({
      title: 'Add draft to season',
      description: 'This draft will count toward season standings when its results are ready.',
      confirmLabel: 'Confirm addition',
      action: 'add_draft',
      payload: { draft_id: draft.id },
      reason: 'Added this draft to the regular season.',
      detail: <p><strong>{draft.topic}</strong> · {statusLabels[draft.status] ?? draft.status}</p>,
    });
  }
  return <section className="da-commissioner-card" aria-label="Season draft membership">
    <h4><ListPlus size={18} aria-hidden="true" />Season drafts</h4>
    <p>{entries.length} of {target} slots filled{locked ? ' · Membership closed' : ''}</p>
    {room && <AvailableDrafts key={membershipKey} seasonId={data.season.id} membershipKey={membershipKey} busy={busy} add={add} />}
    {[...entries].sort((left, right) => left.week_number - right.week_number).map(entry => <div key={entry.id} className="da-commissioner-ledger-row">
      <div><strong>{topics.get(entry.draft_id) ?? 'Season draft'}</strong><small>Draft {entry.week_number}</small></div>
      <Button variant="outline" asChild><Link to={`/drafts?tab=commissioner&tool=points&season=${data.season.id}&draft=${entry.draft_id}`}>Review</Link></Button>
    </div>)}
  </section>;
}
