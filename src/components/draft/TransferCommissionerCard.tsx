import { useState } from 'react';
import { Crown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { formatSeasonTitle } from '@/hooks/useDraftSeasons';
import type { CommissionerWorkspaceData } from '@/lib/draft/commissioner';
import type { CommissionerReviewIntent } from './commissioner/CommissionerReview';

interface Props {
  data: CommissionerWorkspaceData;
  review: (intent: CommissionerReviewIntent) => void;
  busy: boolean;
}

export function TransferCommissionerCard({ data, review, busy }: Props) {
  const { user } = useAuth();
  const [selection, setSelection] = useState<{ season: string; member: string } | null>(null);
  const season = data.season;
  const current = data.profiles.find(person => person.id === season.commissioner_user_id);
  const members = new Set(data.members.map(member => member.user_id));
  const candidates = data.profiles.filter(person => members.has(person.id) && person.id !== season.commissioner_user_id)
    .sort((a, b) => a.display_name.localeCompare(b.display_name));
  const selected = candidates.find(person => selection?.season === season.id && selection.member === person.id);
  const title = formatSeasonTitle(season);
  function reviewTransfer() {
    if (!selected || busy) return;
    review({
      title: 'Transfer commissioner',
      description: `${selected.display_name} will manage ${title}, including its standings, playoffs and pick disputes.`,
      action: 'transfer_commissioner',
      payload: { user_id: selected.id },
      reason: `Hand over ${title} to ${selected.display_name}.`,
      confirmLabel: 'Confirm transfer',
      detail: <div className="da-commissioner-rule">
        <b>{current?.display_name ?? 'Unassigned'} → {selected.display_name}</b>
        {user?.id === season.commissioner_user_id && <p>Your commissioner assignment ends when you confirm.</p>}
      </div>,
    });
  }

  return <section className="da-commissioner-card" aria-label="Commissioner assignment">
    <h4><Crown size={18} aria-hidden="true" />Season commissioner</h4>
    <p>{current?.display_name ?? (season.commissioner_user_id ? 'Assigned member' : 'Unassigned')}{current && user?.id === current.id && ' · You'}</p>
    {candidates.length ? <>
      <label className="da-commissioner-field">New season commissioner
        <select disabled={busy} value={selected?.id ?? ''} onChange={event => setSelection({ season: season.id, member: event.target.value })}>
          <option value="">Choose a club member</option>
          {candidates.map(person => <option key={person.id} value={person.id}>{person.display_name}</option>)}
        </select>
      </label>
      <Button type="button" variant="outline" disabled={busy || !selected} onClick={reviewTransfer}>Review transfer</Button>
    </> : <p>No other club members are available for this role.</p>}
  </section>;
}
