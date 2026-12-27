import { useEffect, useMemo, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { useClub } from '@/contexts/ClubContext';
import { ALL_NAV_ITEMS, navPathForRoute, pickMostUsedTabs, type AppNavItem } from '@/lib/appNavigation';
import { NAV_ASSET_SLUGS } from '@/types/assets';
import { discSelectionKey, gameLibraryPathForRoute } from '@/lib/gameLibraries';

const PREFIX = 'dh_nav_usage_v1:';

function read(key: string): Record<string, number> {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? '{}');
    return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
  } catch { return {}; }
}

function useVisitStorageKeys() {
  const { user } = useAuth();
  const { club } = useClub();
  return {
    key: user && club ? `${PREFIX}${user.id}:${club.id}` : null,
    selection: user && club ? discSelectionKey(club.id, user.id) : null,
  };
}

/** Count member visits in the router, including games that have their own shell. */
export function useNavVisit() {
  const { pathname } = useLocation();
  const { key, selection } = useVisitStorageKeys();
  const route = gameLibraryPathForRoute(pathname) ?? pathname;
  // Deep links (including match invites) can skip the console entirely.
  const disc = route === '/dh-games' ? NAV_ASSET_SLUGS['/' + pathname.split('/')[1]?.toLowerCase()] : undefined;
  useEffect(() => {
    if (!selection || !disc) return;
    try { localStorage.setItem(selection, disc); } catch { /* Storage is optional. */ }
  }, [selection, disc]);
  const lastVisit = useRef<{ key: string | null; route: string }>();
  useEffect(() => {
    if (lastVisit.current?.key === key && lastVisit.current.route === route) return;
    lastVisit.current = { key, route };
    const path = navPathForRoute(route);
    if (!key || !path || path === '/dashboard') return;
    const usage = read(key);
    const prior = usage[path];
    usage[path] = (Number.isSafeInteger(prior) && prior > 0 ? prior : 0) + 1;
    try { localStorage.setItem(key, JSON.stringify(usage)); } catch { /* storage full */ }
  }, [route, key]);
}

/** Hold the member's preferred destinations steady while they use the shared shell. */
export function useMostUsedTabs(isAvailable: (path: string) => boolean): AppNavItem[] {
  const { key } = useVisitStorageKeys();
  const snapshot = useMemo(() => key ? read(key) : {}, [key]);
  return useMemo(
    () => pickMostUsedTabs(snapshot, ALL_NAV_ITEMS.filter((item) => isAvailable(item.path))),
    [snapshot, isAvailable],
  );
}
