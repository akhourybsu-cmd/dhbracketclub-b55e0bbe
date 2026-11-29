import { useEffect, useState } from 'react';

/**
 * Compact live-updating countdown to a target date.
 * Use an explicit end label for game locks and other non-kickoff deadlines.
 */
export function KickoffCountdown({
  target,
  className,
  compact = false,
  endLabel = 'Kickoff',
}: {
  target: string | Date;
  className?: string;
  compact?: boolean;
  endLabel?: string;
}) {
  const targetMs = typeof target === 'string' ? Date.parse(target) : target.getTime();
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!Number.isFinite(targetMs) || now >= targetMs) return;
    const update = () => setNow(Date.now());
    const timer = window.setTimeout(update, Math.min(30_000, Math.max(0, targetMs - Date.now())));
    document.addEventListener('visibilitychange', update);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, [targetMs, now]);

  if (!Number.isFinite(targetMs)) return null;
  const diff = targetMs - now;
  if (diff <= 0) return <span className={className}>{endLabel}</span>;
  if (diff < 60_000) return <span className={className}>&lt;1m</span>;

  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const mins = Math.floor((diff / (1000 * 60)) % 60);

  if (compact) {
    if (days > 0) return <span className={className}>{days}d {hours}h</span>;
    if (hours > 0) return <span className={className}>{hours}h {mins}m</span>;
    return <span className={className}>{mins}m</span>;
  }

  return (
    <span className={className}>
      {days > 0 && <>{days}d </>}
      {String(hours).padStart(2, '0')}h {String(mins).padStart(2, '0')}m
    </span>
  );
}
