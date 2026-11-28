import { Check } from 'lucide-react';
import type { PickReveal, RevealablePick } from './usePickReveals';
import './livePickSignal.css';

type PickRevealOverlayProps = {
  reveal: PickReveal | null;
  reduceMotion: boolean;
  /** The private screen keeps its latest selection beside the clock between arrivals. */
  latest?: RevealablePick & { name: string };
  playerScreen?: boolean;
};

export function PickRevealOverlay({ reveal, reduceMotion, latest, playerScreen }: PickRevealOverlayProps) {
  const pick = reveal?.pick ?? latest;
  const name = reveal?.name ?? latest?.name;
  if (!pick && !playerScreen) return null;

  return <div className={playerScreen ? 'da-player-pick-signal' : 'da-projector-pick-signal'}>
    <div key={pick?.id} className={reveal ? 'da-live-pick-line da-kiosk-reveal' : 'da-live-pick-line'}
      data-live-pick-id={reveal?.pick.id} data-motion={reduceMotion ? 'reduced' : undefined}>
      <span className="da-live-pick-index" aria-hidden="true">{pick ? '#' + pick.pick_number : '—'}</span>
      <div className="da-live-pick-detail">
        <p><span>{reveal ? <><Check aria-hidden="true" /> Pick locked</> : 'Latest pick'}</span>{name && <span>{name}</span>}</p>
        {pick ? <strong className="dl-display">{pick.pick_text}</strong> : <strong>Awaiting first pick</strong>}
      </div>
    </div>
    <span className="sr-only" role="status" aria-atomic="true">{reveal && `Pick ${reveal.pick.pick_number}. ${reveal.name} selected ${reveal.pick.pick_text}.`}</span>
  </div>;
}
