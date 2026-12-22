// DH Club Home — QuickBar persistence + selection state
//
// Account layouts supersede the previous on-device pins once customized.

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useClub } from '@/contexts/ClubContext';
import { homeShortcut } from '@/lib/home/mobileHome';
import type { InstalledAsset } from '@/types/assets';

const STORAGE_PREFIX = 'dh_home_quickbar_v1';
const MAX_PINNED = 6;
const DEFAULT_PINNED = 4;

function storageKey(userId: string, clubId: string | null) {
  return `${STORAGE_PREFIX}:${userId}:${clubId ?? 'noclub'}`;
}

function readPinned(userId: string, clubId: string | null): string[] | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(storageKey(userId, clubId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((s): s is string => typeof s === 'string') : null;
  } catch { return null; }
}

function writePinned(userId: string, clubId: string | null, slugs: string[]) {
  try { window.localStorage.setItem(storageKey(userId, clubId), JSON.stringify(slugs)); } catch { /* ignore */ }
}

export interface UseQuickBarReturn {
  /** Resolved, in-order InstalledAsset rows the user has pinned. */
  pinned: InstalledAsset[];
  /** All installed assets that aren't currently pinned (for the picker). */
  available: InstalledAsset[];
  /** Pin an asset by slug. No-op if already pinned or at MAX. */
  pin: (slug: string) => void;
  /** Remove an asset from the pinned list. */
  unpin: (slug: string) => void;
  /** Move a pinned slug up/down by one position. */
  move: (slug: string, direction: 'up' | 'down') => void;
  /** Reset to the default selection (first N installed assets by sort_order). */
  reset: () => void;
  /** Maximum pin count. Useful for the editor UI. */
  max: number;
  replace?: (slugs: string[] | null) => void;
}

// Store a library destination independently of which game currently represents it.
export function keyFor(slug: string) {
  const path = homeShortcut(slug)?.path;
  return path === '/dh-games' || path === '/dh-pocket' ? path.slice(1) : slug;
}

export function useQuickBar(installedAssets: InstalledAsset[], accountPins?: string[] | null): UseQuickBarReturn {
  const { user } = useAuth();
  const userId = user?.id;
  const { club } = useClub();
  const [localPins, setPinnedSlugs] = useState<string[]>([]);
  const destinations = useMemo(() => {
    const items = new Map<string, InstalledAsset>();
    for (const row of [...installedAssets].sort((a, b) => a.sort_order - b.sort_order)) {
      if (!row.enabled || row.asset.is_active === false) continue;
      const key = keyFor(row.asset.slug);
      if (homeShortcut(row.asset.slug) && !items.has(key)) items.set(key, row);
    }
    return items;
  }, [installedAssets]);

  useEffect(() => {
    if (!userId) { setPinnedSlugs([]); return; }
    const stored = readPinned(userId, club?.id ?? null);
    const defaults = [...destinations.keys()].slice(0, DEFAULT_PINNED);
    setPinnedSlugs(stored === null ? defaults : [...new Set(stored.map(keyFor))].filter(key => destinations.has(key)).slice(0, MAX_PINNED));
  }, [userId, club?.id, destinations]);

  const pinnedSlugs = accountPins === undefined ? localPins
    : accountPins === null ? [...destinations.keys()].slice(0, DEFAULT_PINNED)
    : [...new Set(accountPins.map(keyFor))].filter(key => destinations.has(key)).slice(0, MAX_PINNED);

  const persist = useCallback((next: string[]) => {
    if (!user) return;
    setPinnedSlugs(next);
    writePinned(user.id, club?.id ?? null, next);
  }, [user, club]);

  const pin = useCallback((slug: string) => {
    const key = keyFor(slug);
    if (!destinations.has(key) || pinnedSlugs.includes(key) || pinnedSlugs.length >= MAX_PINNED) return;
    persist([...pinnedSlugs, key]);
  }, [destinations, pinnedSlugs, persist]);

  const unpin = useCallback((slug: string) => {
    const key = keyFor(slug);
    if (pinnedSlugs.includes(key)) persist(pinnedSlugs.filter(s => s !== key));
  }, [pinnedSlugs, persist]);

  const move = useCallback((slug: string, direction: 'up' | 'down') => {
    const idx = pinnedSlugs.indexOf(keyFor(slug));
    if (idx < 0) return;
    const next = pinnedSlugs.slice();
    const swap = direction === 'up' ? idx - 1 : idx + 1;
    if (swap < 0 || swap >= next.length) return;
    [next[idx], next[swap]] = [next[swap], next[idx]];
    persist(next);
  }, [pinnedSlugs, persist]);

  const reset = useCallback(() => {
    persist([...destinations.keys()].slice(0, DEFAULT_PINNED));
  }, [destinations, persist]);

  const pinned = pinnedSlugs.map(key => destinations.get(key)).filter((row): row is InstalledAsset => !!row);
  const available = [...destinations].filter(([key]) => !pinnedSlugs.includes(key)).map(([, row]) => row);

  return { pinned, available, pin, unpin, move, reset, max: MAX_PINNED, replace: keys => keys === null ? reset() : persist(keys) };
}
