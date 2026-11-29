import { Check, ChevronUp, ListChecks, Lock } from 'lucide-react';
import { useId, useState } from 'react';

type Props = {
  picked: number;
  total: number;
  remaining: number;
  status: 'open' | 'partial' | 'complete' | 'locked';
  tiebreakerRequired?: boolean;
  tiebreakerReady?: boolean;
};

export function PickSlipBar({ picked, total, remaining, status, tiebreakerRequired, tiebreakerReady = true }: Props) {
  const [expanded, setExpanded] = useState(false);
  const helpId = useId();
  if (!total) return null;
  const complete = !remaining && tiebreakerReady;
  const Icon = status === 'locked' ? Lock : complete ? Check : ListChecks;
  let label = `${remaining} pick${remaining === 1 ? '' : 's'} remaining`;
  if (status === 'locked') label = 'All picks locked';
  else if (!remaining && !tiebreakerReady) label = 'Add your tiebreaker';
  else if (complete) label = picked < total ? 'All open games picked' : 'Your card is complete';

  return <aside aria-label="Pick card summary" className="nfl-week-slip">
    <button type="button" aria-expanded={expanded} aria-controls={helpId} onClick={() => setExpanded(!expanded)}>
      <Icon size={19} aria-hidden="true" />
      <span><small>Pick card</small><strong>{label}</strong></span>
      <b>{picked}<small>/{total}</small></b>
      <ChevronUp size={16} className={expanded ? 'is-expanded' : undefined} aria-hidden="true" />
    </button>
    <div id={helpId} hidden={!expanded} className="nfl-slip-help">
      {status === 'locked' ? 'This slate is closed.' : 'Tap a team to save it. Tap your pick again to remove it before the deadline.'}
      {tiebreakerRequired && !tiebreakerReady && ' Save a total for the featured game.'}
    </div>
  </aside>;
}
