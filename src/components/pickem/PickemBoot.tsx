import { useEffect, useState } from 'react';

const BOOT_FLAG = 'pk_boot_played_v1';
let playedWithoutStorage = false;

/** A broadcast tally crosses the masthead once on entry. Picks remain interactive throughout. */
export function PickemBoot() {
  const [play] = useState(() => {
    try { return sessionStorage.getItem(BOOT_FLAG) !== '1'; }
    catch { return !playedWithoutStorage; }
  });

  useEffect(() => {
    if (!play) return;
    try { sessionStorage.setItem(BOOT_FLAG, '1'); }
    catch { playedWithoutStorage = true; }
  }, [play]);

  return play ? <span aria-hidden="true" className="nfl-entry-track"><i /></span> : null;
}
