import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Radio, X } from 'lucide-react';
import './pickSignal.css';

export interface DraftPickSignal {
  id?: string;
  displayName: string;
  pickText: string;
  round: number;
  pickNumber: number;
  own?: boolean;
  slotLabel?: string;
}

/** A confirmed pick briefly takes the place of the room title, without moving its controls. */
export function PickAnnouncement({ pick, onHide }: { pick: DraftPickSignal | null; onHide?: () => void }) {
  const [dismissedKey, setDismissedKey] = useState<string | null>(null);
  const [hud, setHud] = useState<HTMLElement | null>(null);
  const announcement = useRef<HTMLSpanElement>(null);
  const onHideRef = useRef(onHide);
  onHideRef.current = onHide;
  const key = pick ? (pick.id ?? `${pick.pickNumber}:${pick.pickText}:${pick.displayName}`) : null;
  const active = key !== null && key !== dismissedKey;
  const visible = active && !document.hidden;
  useLayoutEffect(() => {
    const title = announcement.current?.closest<HTMLElement>('.da-pick-signal-host');
    const main = title?.closest<HTMLElement>('.da-arena-main');
    const signalSlot = main?.closest('.da-arena-shell')?.querySelector<HTMLElement>('.da-console-signal');
    if (!visible || !title || !main || !signalSlot) { setHud(null); return; }
    const place = () => {
      const label = title.getBoundingClientRect();
      const viewport = main.getBoundingClientRect();
      // Keep the complete receipt readable while someone scrolls the page under the HUD.
      setHud(label.top < viewport.top - 1 || label.bottom > viewport.bottom + 1 ? signalSlot : null);
    };
    place();
    main.addEventListener('scroll', place, { capture: true, passive: true });
    window.addEventListener('resize', place);
    window.visualViewport?.addEventListener('resize', place);
    return () => {
      main.removeEventListener('scroll', place, true);
      window.removeEventListener('resize', place);
      window.visualViewport?.removeEventListener('resize', place);
    };
  }, [visible, key]);
  function dismiss() {
    setDismissedKey(key);
    onHideRef.current?.();
  }
  useEffect(() => {
    if (!key) { setDismissedKey(null); return; }
    if (!active) return;
    const hide = () => { setDismissedKey(key); onHideRef.current?.(); };
    if (document.hidden) { hide(); return; }
    const timer = window.setTimeout(hide, 3000);
    const onVisibility = () => { if (document.hidden) hide(); };
    document.addEventListener('visibilitychange', onVisibility);
    return () => { window.clearTimeout(timer); document.removeEventListener('visibilitychange', onVisibility); };
  }, [key, active]);

  if (!pick || !visible) return null;
  const Mark = pick.own ? Check : Radio;
  const receipt = <div key={key} className="da-pick-receipt da-pick-signal" data-placement={hud ? 'hud' : 'title'} data-pick-id={pick.id} data-kind={pick.own ? 'lock' : 'arrival'}>
    {!hud && <span className="da-pick-receipt-mark" aria-hidden="true"><Mark size={16} strokeWidth={2.5} /></span>}
    <div className="da-pick-signal-copy" aria-hidden="true">
      <small>{pick.own ? 'Pick locked' : pick.displayName} · R{pick.round} / #{pick.pickNumber}{pick.slotLabel ? ` · ${pick.slotLabel}` : ''}</small>
      <strong title={pick.pickText}>{pick.pickText}</strong>
    </div>
    {!hud && <button type="button" aria-label="Dismiss pick announcement" onClick={dismiss}><X size={14} aria-hidden="true" /></button>}
  </div>;
  return <>
    <span ref={announcement} className="sr-only" role="status" aria-live="polite" aria-atomic="true">
      {pick.own ? 'Pick locked' : `New pick by ${pick.displayName}`}. {pick.pickText}. Round {pick.round}, pick {pick.pickNumber}.{pick.slotLabel ? ` ${pick.slotLabel}.` : ''}
    </span>
    {hud ? createPortal(receipt, hud) : receipt}
  </>;
}
