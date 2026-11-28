import { useEffect, useState } from 'react';

const BOOT_FLAG = 'da_boot_played_v1';

/** A fresh visit deals the three format cards directly into their working links. */
export function useDraftArenaOpening(locationKey: string, atLobby: boolean) {
  const [entry, setEntry] = useState(() => {
    try {
      if (atLobby && !document.hidden && !window.matchMedia('(prefers-reduced-motion: reduce)').matches &&
          sessionStorage.getItem(BOOT_FLAG) !== '1') return locationKey;
    } catch { /* The lobby works when storage or media queries are unavailable. */ }
    return null;
  });

  useEffect(() => {
    // A member who arrives from a pick notification has already entered the arena.
    try { sessionStorage.setItem(BOOT_FLAG, '1'); } catch { /* optional presentation */ }
  }, []);

  useEffect(() => {
    if (entry === null) return;
    if (entry !== locationKey) { setEntry(null); return; }
    const finish = () => setEntry(null);
    const visibility = () => { if (document.hidden) finish(); };
    const timer = window.setTimeout(finish, 480);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [locationKey, entry]);

  return atLobby && entry !== null && entry === locationKey;
}
