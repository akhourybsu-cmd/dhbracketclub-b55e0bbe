import { useEffect, useRef, useState } from 'react';

interface VisitRecord {
  c: number;
  t: string;
  /** Legacy records only held the number of picks, excluding any passed slots. */
  lastSlot?: number;
}

/** Returning members can review picks that landed since they last saw the board. */
export function useDraftLastVisit(
  draftId: string | undefined,
  userId: string | undefined,
  picks: { id: string; pick_number: number; picked_at?: string }[],
  ready: boolean,
): Set<string> {
  const [newPickIds, setNewPickIds] = useState<Set<string>>(new Set());
  const recorded = useRef<string | null>(null);

  useEffect(() => {
    if (!ready || !draftId || !userId) return;
    const key = `da_last_visit_v1:${userId}:${draftId}`;
    const observe = () => {
      if (document.hidden) return;
      try {
        const raw = localStorage.getItem(key);
        const prev = raw ? JSON.parse(raw) as VisitRecord : null;
        if (recorded.current !== key) {
          const fresh = prev ? picks.filter(pick => pick.picked_at
            ? Date.parse(pick.picked_at) > Date.parse(prev.t)
            : pick.pick_number > (prev.lastSlot ?? prev.c)) : [];
          setNewPickIds(new Set(fresh.map(pick => pick.id)));
          recorded.current = key;
        }
        // Use server pick times. A stale response in another tab or an inaccurate
        // device clock must not mark picks the member hasn't seen as read.
        let lastSlot = prev?.lastSlot ?? prev?.c ?? 0;
        let timestamp = prev ? Date.parse(prev.t) || 0 : 0;
        for (const pick of picks) {
          lastSlot = Math.max(lastSlot, pick.pick_number);
          if (pick.picked_at) timestamp = Math.max(timestamp, Date.parse(pick.picked_at) || 0);
        }
        const next = JSON.stringify({ c: picks.length, lastSlot, t: new Date(timestamp).toISOString() } satisfies VisitRecord);
        if (next !== raw) localStorage.setItem(key, next);
      } catch { /* This indicator is optional when browser storage is unavailable. */ }
    };
    observe();
    document.addEventListener('visibilitychange', observe);
    return () => document.removeEventListener('visibilitychange', observe);
  }, [ready, draftId, userId, picks]);

  return newPickIds;
}
