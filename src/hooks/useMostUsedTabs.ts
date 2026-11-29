import { useEffect, useMemo, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { useClub } from '@/contexts/ClubContext';
import { ALL_NAV_ITEMS, navPathForRoute, pickMostUsedTabs, type AppNavItem } from '@/lib/appNavigation';
import { gameLibraryPathForRoute } from '@/lib/gameLibraries';

const PREFIX = 'dh_nav_usage_v1:';

function read(key: string): Record<string, number> {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? '{}');
    return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
  } catch { return {}; }
}

function useVisitStorageKey() {
  const { user } = useAuth();
  const { club } = useClub();
  return user && club ? `${PREFIX}${user.id}:${club.id}` : null;
}

/** Count member visits in the router, including games that have their own shell. */
export function useNavVisit() {
  const { pathname } = useLocation();
  const key = useVisitStorageKey();
  const route = gameLibraryPathForRoute(pathname) ?? pathname;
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
  const key = useVisitStorageKey();
  const snapshot = useMemo(() => key ? read(key) : {}, [key]);
  return useMemo(
    () => pickMostUsedTabs(snapshot, ALL_NAV_ITEMS.filter((item) => isAvailable(item.path))),
    [snapshot, isAvailable],
  );
}
