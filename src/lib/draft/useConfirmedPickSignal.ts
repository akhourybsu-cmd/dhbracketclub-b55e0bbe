import { useCallback, useEffect, useRef } from 'react';

/** For a room keyed by draft and account. Null means the first pick query has not succeeded. */
export function useConfirmedPickSignal<T extends { id: string; pick_number: number }>(
  picks: readonly T[] | null,
  onConfirmed: (pick: T) => void,
) {
  const seen = useRef(new Set<string>());
  const initialized = useRef(false);
  const publish = useRef(onConfirmed);
  publish.current = onConfirmed;

  useEffect(() => {
    if (!picks) return;
    let newest: T | undefined;
    for (const pick of picks) {
      if (seen.current.has(pick.id)) continue;
      seen.current.add(pick.id);
      if (!newest || pick.pick_number >= newest.pick_number) newest = pick;
    }
    // On reconnect a batch of saved rows may arrive together. One signal is enough.
    if (initialized.current && newest && !document.hidden) publish.current(newest);
    initialized.current = true;
  }, [picks]);

  // A local insert response can precede OR follow the realtime refresh of the same row.
  return useCallback((pick: T) => {
    if (seen.current.has(pick.id)) return;
    seen.current.add(pick.id);
    if (!document.hidden) publish.current(pick);
  }, []);
}
