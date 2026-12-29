import { describe, expect, it } from 'vitest';
import {
  APP_NAV_SECTIONS,
  ALL_NAV_ITEMS,
  activeTabPath,
  navPathForRoute,
  pickMostUsedTabs,
  getRouteTitle,
  isGameShellRoute,
  isHandheldRoute,
  isMobilePrimaryActive,
  isRouteActive,
} from '@/lib/appNavigation';

describe('shared app navigation', () => {
  it('keeps shared route paths unique', () => {
    const paths = APP_NAV_SECTIONS.flatMap((section) => section.items.map((item) => item.path));
    expect(new Set(paths).size).toBe(paths.length);
  });

  it('starts new members on Home, Chat, Drop, Compete', () => {
    expect(pickMostUsedTabs({}, ALL_NAV_ITEMS).map((i) => i.path)).toEqual(['/dashboard', '/chat', '/finds', '/compete']);
  });

  it('keeps Chat after Home and promotes the two most used remaining destinations', () => {
    const tabs = pickMostUsedTabs({ '/drafts': 9, '/portfolio-wars': 5, '/chat': 2, '/finds': 1 }, ALL_NAV_ITEMS);
    expect(tabs.map((i) => i.path)).toEqual(['/dashboard', '/chat', '/drafts', '/portfolio-wars']);
  });

  it('never lets usage history displace or duplicate Chat', () => {
    const tabs = pickMostUsedTabs({ '/drafts': 100, '/portfolio-wars': 90, '/workouts': 80, '/finds': 70 }, ALL_NAV_ITEMS);
    expect(tabs.map((i) => i.path)).toEqual(['/dashboard', '/chat', '/drafts', '/portfolio-wars']);
    expect(tabs.filter((i) => i.path === '/chat')).toHaveLength(1);
  });

  it('keeps Chat anchored even when fewer usage slots are requested', () => {
    expect(pickMostUsedTabs({ '/drafts': 100 }, ALL_NAV_ITEMS, 1).map((i) => i.path)).toEqual(['/dashboard', '/chat']);
  });

  it('respects an unavailable Chat asset and fills the freed slot', () => {
    const available = ALL_NAV_ITEMS.filter((i) => i.path !== '/chat');
    expect(pickMostUsedTabs({ '/chat': 100 }, available).map((i) => i.path)).toEqual(['/dashboard', '/finds', '/compete', '/club']);
  });

  it('never offers an uninstalled app as a tab', () => {
    const available = ALL_NAV_ITEMS.filter((i) => i.path !== '/drafts');
    expect(pickMostUsedTabs({ '/drafts': 50 }, available).map((i) => i.path)).not.toContain('/drafts');
  });

  it('counts nested routes toward their destination', () => {
    expect(navPathForRoute('/drafts/abc/magazine')).toBe('/drafts');
    expect(navPathForRoute('/pickem/week/3')).toBe('/nfl');
  });

  it('offers two game collections and keeps competition destinations directly accessible', () => {
    expect(APP_NAV_SECTIONS.find(section => section.label === 'Games')?.items.map(item => item.path)).toEqual(['/dh-pocket', '/dh-games']);
    expect(APP_NAV_SECTIONS.find(section => section.label === 'Competitions')?.items.map(item => item.path)).toEqual([
      '/drafts', '/nfl', '/brackets', '/portfolio-wars', '/workouts',
    ]);
  });

  it.each([
    ['/mesomon', '/dh-pocket'], ['/dh-pocket', '/dh-pocket'], ['/riftwatch/practice', '/dh-pocket'],
    ['/landfall', '/dh-games'], ['/nexus/battle/endless', '/dh-games'], ['/deep-claim', '/dh-games'], ['/showdown/duel', '/dh-games'],
    ['/pinball', '/dh-games'], ['/pinball/switchyard-13', '/dh-games'],
    ['/readshift', '/dh-games'], ['/rune-delve', '/dh-games'], ['/narrative/campaign', '/dh-games'],
    ['/journey', '/dh-games'], ['/lockbox/code', '/dh-games'], ['/vaultbound/code', '/dh-games'], ['/dh-games', '/dh-games'],
  ])('groups %s under %s in usage, drawer and tab context', (route, collection) => {
    expect(navPathForRoute(route)).toBe(collection);
    expect(isRouteActive(route, collection)).toBe(true);
    expect(activeTabPath(route, ALL_NAV_ITEMS)).toBe(collection);
    expect(activeTabPath(route, ALL_NAV_ITEMS.filter(item => item.path !== collection))).toBe('/compete');
  });

  it('combines saved visits across games with new library visits once, without changing competitive rankings', () => {
    const usage = { '/dh-pocket': 1, '/mesomon': 5, '/riftwatch': 3, '/dh-games': 2, '/nexus': 3, '/showdown': 3, '/drafts': 7 };
    expect(pickMostUsedTabs(usage, ALL_NAV_ITEMS).map(item => item.path)).toEqual(['/dashboard', '/chat', '/dh-pocket', '/dh-games']);
    const available = ALL_NAV_ITEMS.filter(item => item.path !== '/dh-pocket');
    expect(pickMostUsedTabs(usage, available).map(item => item.path)).toEqual(['/dashboard', '/chat', '/dh-games', '/drafts']);
    expect(navPathForRoute('/riftwatch/practice', available)).toBeNull();
    expect(navPathForRoute('/dh-games-club')).toBeNull();
  });

  it('keeps Tiltworks inside DH Games without adding a separate tab', () => {
    expect(ALL_NAV_ITEMS.some(item => item.path === '/pinball')).toBe(false);
    for (const path of ['/pinball', '/pinball/switchyard-13']) {
      expect(isGameShellRoute(path)).toBe(true);
      expect(isHandheldRoute(path)).toBe(false);
      expect(getRouteTitle(path)).toBe('Tiltworks');
    }
    expect(getRouteTitle('/pinball-review')).toBe('DH Club');
  });

  it('lights only the exact tab, not its hub', () => {
    const tabs = pickMostUsedTabs({}, ALL_NAV_ITEMS);
    expect(activeTabPath('/finds/123', tabs)).toBe('/finds');
  });

  it('does not make hub tabs active on their nested feature routes', () => {
    expect(isRouteActive('/club', '/club')).toBe(true);
    expect(isRouteActive('/club/settings', '/club')).toBe(false);
    expect(isRouteActive('/compete', '/compete')).toBe(true);
    expect(isRouteActive('/drafts/123', '/compete')).toBe(false);
  });

  it('groups legacy pool routes under Brackets', () => {
    expect(isRouteActive('/pools/abc/leaderboard', '/brackets')).toBe(true);
  });

  it('keeps mobile hub context active on nested destinations', () => {
    expect(isMobilePrimaryActive('/events/123', '/club')).toBe(true);
    expect(isMobilePrimaryActive('/brackets', '/compete')).toBe(true);
    expect(isMobilePrimaryActive('/nfl/crazy-chain', '/compete')).toBe(true);
    expect(isMobilePrimaryActive('/pickem/week/2', '/compete')).toBe(true);
    expect(isMobilePrimaryActive('/chat', '/club')).toBe(false);
  });

  it('identifies immersive game routes without treating community routes as games', () => {
    expect(isGameShellRoute('/nexus/battle/1')).toBe(true);
    expect(isGameShellRoute('/LANDFALL/')).toBe(true);
    expect(isGameShellRoute('/landfall-news')).toBe(false);
    expect(getRouteTitle('/landfall')).toBe('Landfall');
    expect(isGameShellRoute('/workouts/log')).toBe(true);
    expect(isGameShellRoute('/nfl/crazy-chain')).toBe(true);
    expect(isGameShellRoute('/chat')).toBe(false);
    expect(isGameShellRoute('/club')).toBe(false);
  });

  it('recognizes the Pocket console on direct launch and leaves unrelated paths alone', () => {
    expect(isHandheldRoute('/DH-POCKET/')).toBe(true);
    expect(isGameShellRoute('/dh-pocket')).toBe(true);
    expect(isGameShellRoute('/DH-GAMES/')).toBe(true);
    expect(isGameShellRoute('/vaultbound/rival')).toBe(true);
    expect(isGameShellRoute('/vaultbound-news')).toBe(false);
    expect(isGameShellRoute('/lockbox')).toBe(true);
    expect(isGameShellRoute('/lockbox/rival')).toBe(true);
    expect(isGameShellRoute('/lockbox-news')).toBe(false);
    expect(isGameShellRoute('/dh-games-club')).toBe(false);
    expect(getRouteTitle('/dh-pocket')).toBe('DH Pocket');
    expect(isHandheldRoute('/dh-pocket-news')).toBe(false);
    expect(isGameShellRoute('/dh-pocket-news')).toBe(false);
  });

  it('provides stable shell titles with a safe fallback', () => {
    expect(getRouteTitle('/club/settings')).toBe('Club Settings');
    expect(getRouteTitle('/notifications')).toBe('Notifications');
    expect(getRouteTitle('/future-surface')).toBe('DH Club');
  });
});
