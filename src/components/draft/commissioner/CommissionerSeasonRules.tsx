import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { CommissionerWorkspaceData } from '@/lib/draft/commissioner';
import type { CommissionerReviewIntent } from './CommissionerReview';

// An edit belongs to the value the commissioner saw. Refreshes expose a new saved
// value without silently resubmitting an older copy of the same setting.
function useSeasonField(saved: string) {
  const [edit, setEdit] = useState<{ from: string; value: string } | null>(null);
  return [edit?.from === saved ? edit.value : saved, (value: string) => setEdit({ from: saved, value })] as const;
}

export function CommissionerSeasonRules({ data, busy, review }: {
  data: CommissionerWorkspaceData;
  busy: boolean;
  review: (intent: CommissionerReviewIntent) => void;
}) {
  const season = data.season;
  const savedTarget = season.regular_season_drafts || season.regular_season_weeks || 12;
  const savedBestOf = season.best_of || 10;
  const [subtitle, setSubtitle] = useSeasonField(season.subtitle ?? '');
  const [target, setTarget] = useSeasonField(String(savedTarget));
  const [bestOf, setBestOf] = useSeasonField(String(savedBestOf));
  const minimumTarget = Math.max(1, data.entries.filter(entry => !entry.is_playoff).length);
  const locked = season.status !== 'regular_season' || Boolean(season.archived_at);
  const valid = Number.isInteger(Number(target)) && Number(target) >= minimumTarget && Number(target) <= 50
    && Number.isInteger(Number(bestOf)) && Number(bestOf) >= 1 && Number(bestOf) <= Number(target);
  const changes = {
    ...(subtitle.trim() !== (season.subtitle ?? '') && { subtitle: subtitle.trim() }),
    ...(Number(target) !== savedTarget && { regular_season_drafts: Number(target) }),
    ...(Number(bestOf) !== savedBestOf && { best_of: Number(bestOf) }),
  };

  function preview() {
    review({
      title: 'Update season format',
      description: 'Changing the format recalculates the standings from the saved reports.',
      confirmLabel: 'Confirm season format',
      action: 'update_season',
      payload: changes,
      detail: <div className="da-commissioner-rule">
        {'regular_season_drafts' in changes && <p>Regular draft target {savedTarget} → {target}</p>}
        {'best_of' in changes && <p>Counted results {savedBestOf} → {bestOf}</p>}
        {'subtitle' in changes && <p>Subtitle {season.subtitle || 'None'} → {subtitle.trim() || 'None'}</p>}
      </div>,
    });
  }
  return <section className="da-commissioner-card" aria-label="Season rules">
    <h4>Season format</h4>
    {locked ? <p>Season format is locked after regular play.</p>
      : <p>Choose how many drafts to play and how many finishes count for each player.</p>}
    <label className="da-commissioner-field">Season subtitle
      <Input maxLength={60} disabled={busy || locked} value={subtitle} onChange={event => setSubtitle(event.target.value)} />
    </label>
    <div className="da-commissioner-rule-fields">
      <label className="da-commissioner-field">Regular draft target
        <Input type="number" inputMode="numeric" min={minimumTarget} max={50} disabled={busy || locked} value={target} onChange={event => setTarget(event.target.value)} />
      </label>
      <label className="da-commissioner-field">Best-of results
        <Input type="number" inputMode="numeric" min={1} max={Number(target) || 50} disabled={busy || locked} value={bestOf} onChange={event => setBestOf(event.target.value)} />
      </label>
    </div>
    {!valid && !locked && <p className="da-commissioner-warning">Choose {minimumTarget}–50 drafts and a best-of count between 1 and the draft target.</p>}
    <Button variant="outline" disabled={busy || locked || !valid || !Object.keys(changes).length} onClick={preview}>Review season format</Button>
  </section>;
}
