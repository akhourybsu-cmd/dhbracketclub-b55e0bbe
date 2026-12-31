import { VAULTBOUND } from '@/lib/lockbox/brand';
import { MEDIA_LIST_NAME } from '@/features/mediaLists/brand';
import type { LucideIcon } from 'lucide-react';
import { gameLibraryPathForRoute } from './gameLibraries';
import {
  BookOpen,
  BarChart3,
  Bookmark,
  Brackets as BracketsIcon,
  Cake,
  CalendarDays,
  FileText,
  Flame,
  Gamepad2,
  House,
  Joystick,
  Link2,
  LibraryBig,
  Settings,
  Shield,
  MessageCircle,
  MessageSquareText,
  Newspaper,
  ScrollText,
  Swords,
  TrendingUp,
  Trophy,
  User,
  Users,
} from 'lucide-react';

export type AppNavItem = {
  path: string;
  label: string;
  shortLabel?: string;
  icon: LucideIcon;
};

export type AppNavSection = {
  label: string;
  items: AppNavItem[];
};

/**
 * The canonical navigation model for the shared DH shell. Asset visibility is
 * still resolved by useClubAssets at render time; this file only owns labels,
 * routes, icons, ordering, and active-route behavior.
 */
export const APP_NAV_SECTIONS: AppNavSection[] = [
  {
    label: 'DH Club',
    items: [
      { path: '/dashboard', label: 'Home', icon: House },
      { path: '/chat', label: 'Chat', icon: MessageSquareText },
      { path: '/compete', label: 'Compete', icon: Swords },
      { path: '/club', label: 'Club', icon: Users },
    ],
  },
  {
    label: 'Club life',
    items: [
      { path: '/feed', label: 'Activity Feed', shortLabel: 'Feed', icon: Newspaper },
      { path: '/events', label: 'Events', icon: CalendarDays },
      { path: '/finds', label: 'The Drop', shortLabel: 'Drop', icon: Bookmark },
      { path: '/lore', label: 'Lore', icon: ScrollText },
      { path: '/celebrations', label: 'Celebrations', shortLabel: 'Bdays', icon: Cake },
      { path: '/polls', label: 'Polls', icon: MessageCircle },
      { path: '/media-lists', label: MEDIA_LIST_NAME, icon: BookOpen },
      { path: '/rankings', label: 'Rankings', icon: BarChart3 },
      { path: '/posts', label: 'Discussions', shortLabel: 'Discuss', icon: FileText },
      { path: '/shared', label: 'Shared Media', shortLabel: 'Media', icon: Link2 },
    ],
  },
  {
    label: 'Games',
    items: [
      { path: '/dh-pocket', label: 'DH Pocket', shortLabel: 'Pocket', icon: Gamepad2 },
      { path: '/dh-games', label: 'DH Games', shortLabel: 'Games', icon: Joystick },
    ],
  },
  {
    label: 'Competitions',
    items: [
      { path: '/drafts', label: 'Draft Arena', shortLabel: 'Drafts', icon: Bookmark },
      { path: '/nfl', label: 'NFL Game Center', shortLabel: 'NFL', icon: Trophy },
      { path: '/brackets', label: 'Brackets', icon: BracketsIcon },
      { path: '/portfolio-wars', label: 'Portfolio Wars', shortLabel: 'Stocks', icon: TrendingUp },
      { path: '/workouts', label: 'FORGE', icon: Flame },
    ],
  },
  {
    label: 'Account',
    items: [
      { path: '/feats', label: 'DH Score', shortLabel: 'Feats', icon: Trophy },
      { path: '/profile', label: 'Profile', shortLabel: 'You', icon: User },
    ],
  },
];

// Keep privileged destinations out of the member navigation and usage-based tabs.
export function adminNavigation(hasClub: boolean, isClubAdmin: boolean, isAppAdmin: boolean, isPlatformOwner: boolean): AppNavSection[] {
  const items: AppNavItem[] = [];
  if (hasClub && (isClubAdmin || isAppAdmin)) {
    items.push(
      { path: '/club/settings', label: 'Club Settings', icon: Settings },
      { path: '/club/assets', label: 'Asset Library', icon: LibraryBig },
    );
  }
  if (isAppAdmin || isPlatformOwner) items.push({ path: '/admin', label: 'Admin Portal', icon: Shield });
  return items.length ? [{ label: 'Admin', items }] : [];
}

export const MOBILE_PRIMARY_NAV: AppNavItem[] = [
  { path: '/dashboard', label: 'Home', icon: House },
  { path: '/chat', label: 'Chat', icon: MessageSquareText },
  { path: '/finds', label: 'Drop', icon: Bookmark },
  { path: '/compete', label: 'Compete', icon: Swords },
  { path: '/club', label: 'Club', icon: Users },
  { path: '/profile', label: 'You', icon: User },
];

const ROUTE_TITLES: Array<[RegExp, string]> = [
  [/^\/feats/, 'DH Score'],
  [/^\/dashboard/, 'Home'],
  [/^\/app-requests/, 'App requests'],
  [/^\/chat/, 'Chat'],
  [/^\/compete/, 'Compete'],
  [/^\/club\/settings/, 'Club Settings'],
  [/^\/club\/assets/, 'Asset Library'],
  [/^\/club\/request/, 'Club Access'],
  [/^\/club\/ai-usage/, 'AI Usage'],
  [/^\/clubs\/[^/]+\/settings/, 'Club Settings'],
  [/^\/club/, 'Club'],
  [/^\/events/, 'Events'],
  [/^\/finds/, 'The Drop'],
  [/^\/lore/, 'Lore'],
  [/^\/feed/, 'Activity'],
  [/^\/profile/, 'Profile'],
  [/^\/notifications/, 'Notifications'],
  [/^\/posts/, 'Discussions'],
  [/^\/polls/, 'Polls'],
  [/^\/media-lists(?:\/|$)/, MEDIA_LIST_NAME],
  [/^\/rankings/, 'Rankings'],
  [/^\/shared/, 'Shared Media'],
  [/^\/celebrations/, 'Celebrations'],
  [/^\/nfl/, 'NFL Game Center'],
  [/^\/pickem/, 'NFL Game Center'],
  [/^\/showdown/, 'DH Showdown'],
  [/^\/call-sheet/, 'Call Sheet Football'],
  [/^\/deep-claim/, 'Deep Claim'],
  [/^\/pinball(?:[/?#]|$)/i, 'Tiltworks'],
  [/^\/landfall(?:\/|$)/i, 'Landfall'],
  [/^\/vacancy-colony(?:\/|$)/i, 'Vacancy'],
  [/^\/mesomon(?:\/|$)/, 'Mesomon'],
  [/^\/dh-pocket\/?$/i, 'DH Pocket'],
  [/^\/dh-games(?:\/|$)/i, 'DH Games'],
  [/^\/riftwatch(?:\/practice)?\/?$/i, 'Riftwatch'],
  [/^\/drafts/, 'Draft Arena'],
  [/^\/rune-delve/, 'Rune Delve'],
  [/^\/nexus/, 'Nexus Defense'],
  [/^\/portfolio-wars/, 'Portfolio Wars'],
  [/^\/(?:vaultbound|lockbox)(?:[/?#]|$)/, VAULTBOUND.name],
  [/^\/readshift/, 'READSHIFT'],
  [/^\/workouts/, 'FORGE'],
  [/^\/narrative/, 'The Flamingo Protocol'],
  [/^\/journey/, 'The Splendid Journey'],
  [/^\/brackets/, 'Brackets'],
  [/^\/pools/, 'Pools'],
  [/^\/admin/, 'Admin'],
];

export function getRouteTitle(pathname: string): string {
  return ROUTE_TITLES.find(([pattern]) => pattern.test(pathname))?.[1] ?? 'DH Club';
}

export function isRouteActive(pathname: string, path: string): boolean {
  if (path === '/dh-pocket' || path === '/dh-games') {
    return gameLibraryPathForRoute(pathname) === path;
  }
  if (path === '/dashboard') return pathname === '/dashboard';
  if (path === '/club') return pathname === '/club';
  if (path === '/club/settings' && pathname === '/club/ai-usage') return true;
  if (path === '/compete') return pathname === '/compete';
  if (path === '/feed') return pathname === '/feed';
  if (path === '/brackets') return pathname.startsWith('/brackets') || pathname.startsWith('/pools');
  return pathname === path || pathname.startsWith(`${path}/`);
}

const CLUB_LIFE_PREFIXES = APP_NAV_SECTIONS
  .find((section) => section.label === 'Club life')
  ?.items.map((item) => item.path) ?? [];
const COMPETE_PREFIXES = APP_NAV_SECTIONS
  .filter((section) => section.label === 'Games' || section.label === 'Competitions')
  .flatMap((section) => section.items.map((item) => item.path));

/** Keeps the mobile bar oriented while a member is inside a hub destination. */
export function isMobilePrimaryActive(pathname: string, path: string): boolean {
  if (path === '/club') {
    return pathname === path || CLUB_LIFE_PREFIXES
      .filter((prefix) => prefix !== '/finds')
      .some((prefix) => isRouteActive(pathname, prefix));
  }
  if (path === '/compete') {
    return pathname === path
      || pathname.startsWith('/pickem')
      || COMPETE_PREFIXES.some((prefix) => isRouteActive(pathname, prefix));
  }
  return isRouteActive(pathname, path);
}

// Games on the disc shelf register once in gameLibraries. Include nested
// routes and aliases (e.g. /lockbox) without matching similarly named pages.
export function isDHGamesRoute(pathname: string): boolean {
  return gameLibraryPathForRoute(pathname) === '/dh-games';
}

const OTHER_SHELL_PREFIXES = [
  '/feats', '/nfl', '/pickem', '/drafts', '/mesomon', '/dh-pocket',
  '/riftwatch', '/portfolio-wars', '/workouts',
] as const;

export function isMesomonConsole(pathname: string): boolean {
  return /^\/mesomon\/?$/i.test(pathname);
}

export function isHandheldRoute(pathname: string): boolean {
  return isMesomonConsole(pathname) || /^\/(?:dh-pocket|riftwatch(?:\/practice)?)\/?$/i.test(pathname);
}

export function isGameShellRoute(pathname: string): boolean {
  return isDHGamesRoute(pathname) || OTHER_SHELL_PREFIXES.some(prefix => {
    if (prefix === '/dh-pocket' || prefix === '/mesomon' || prefix === '/riftwatch') {
      const path = pathname.toLowerCase();
      return path === prefix || path.startsWith(`${prefix}/`);
    }
    return pathname.startsWith(prefix);
  });
}

/** Every shared destination that can earn a slot in the mobile tab bar. */
export const ALL_NAV_ITEMS: AppNavItem[] = APP_NAV_SECTIONS.flatMap((section) => section.items);

/** Fallback order for members who haven't built up a usage history yet. */
export const DEFAULT_TAB_ORDER = ['/chat', '/finds', '/compete', '/club'];
export const MOBILE_USAGE_SLOTS = 3;

/** Maps any pathname to the most specific shared destination it belongs to. */
export function navPathForRoute(pathname: string, items: AppNavItem[] = ALL_NAV_ITEMS): string | null {
  const route = gameLibraryPathForRoute(pathname) ?? pathname.toLowerCase();
  if (isRouteActive(route, '/pickem')) return items.some(item => item.path === '/nfl') ? '/nfl' : null;
  let best: string | null = null;
  for (const item of items) {
    const hit = route === item.path || route.startsWith(`${item.path}/`)
      || (item.path === '/brackets' && isRouteActive(route, '/pools'));
    if (hit && (!best || item.path.length > best.length)) best = item.path;
  }
  return best;
}

/**
 * Home and installed Chat are anchored first. Remaining slots use the member's
 * most visited destinations (ties keep the default order).
 */
export function pickMostUsedTabs(
  usage: Record<string, number>,
  available: AppNavItem[],
  slots = MOBILE_USAGE_SLOTS,
): AppNavItem[] {
  const visits: Record<string, number> = {};
  for (const [path, count] of Object.entries(usage)) {
    if (!Number.isSafeInteger(count) || count <= 0) continue;
    const destination = gameLibraryPathForRoute(path) ?? path;
    visits[destination] = (visits[destination] ?? 0) + count;
  }
  const home = available.find((item) => item.path === '/dashboard');
  const chat = available.find((item) => item.path === '/chat');
  const anchored = [home, chat].filter((item): item is AppNavItem => Boolean(item));
  const pool = available.filter((item) => !['/dashboard', '/chat', '/profile'].includes(item.path));
  const rank = (path: string) => {
    const i = DEFAULT_TAB_ORDER.indexOf(path);
    return i === -1 ? DEFAULT_TAB_ORDER.length : i;
  };
  const chosen = [...pool]
    .sort((a, b) => (visits[b.path] ?? 0) - (visits[a.path] ?? 0) || rank(a.path) - rank(b.path))
    .slice(0, Math.max(0, slots - (chat ? 1 : 0)));
  return [...anchored, ...chosen];
}

/** Picks the single tab that should light up, preferring exact destinations over hubs. */
export function activeTabPath(pathname: string, tabs: AppNavItem[]): string | null {
  const direct = tabs.find((tab) => isRouteActive(pathname, tab.path));
  if (direct) return direct.path;
  return tabs.find((tab) => isMobilePrimaryActive(pathname, tab.path))?.path ?? null;
}
