import { describe, expect, it } from 'vitest';
import { POCKET_CARTRIDGES } from '@/components/pocket/cartridges';
import { MODERN_GAMES, gameLibraryPathForRoute, gameLibraryPathForSlug, libraryHasGames, visibleLibraryGames } from '@/lib/gameLibraries';
import { NAV_ASSET_SLUGS } from '@/types/assets';

describe('game catalog destinations', () => {
  it('takes Pocket titles and links directly from the installed cartridge catalog', () => {
    const games = visibleLibraryGames('/dh-pocket', () => true);
    expect(games.map(game => [game.slug, game.path])).toEqual(
      POCKET_CARTRIDGES.map(game => [game.assetSlug, `/dh-pocket?game=${game.id}`]),
    );
    expect(games.every(game => gameLibraryPathForSlug(game.slug) === '/dh-pocket')).toBe(true);
  });

  it('assigns each modern game an actual asset and a single library', () => {
    const slugs = [...POCKET_CARTRIDGES.map(game => game.assetSlug), ...MODERN_GAMES.map(game => game.slug)];
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const game of MODERN_GAMES) {
      expect(game.slug).toBeTruthy();
      expect(NAV_ASSET_SLUGS[game.path]).toBe(game.slug);
      expect(gameLibraryPathForSlug(game.slug)).toBe('/dh-games');
      expect(gameLibraryPathForRoute(game.path)).toBe('/dh-games');
    }
  });

  it.each<[string, string | undefined]>([
    ['/riftwatch/practice', '/dh-pocket'], ['/dh-pocket?game=dead-air', '/dh-pocket'],
    ['/mesomon/', '/dh-pocket'], ['/NEXUS/battle/endless', '/dh-games'],
    ['/rune-delve/archive?run=1', '/dh-games'], ['/dh-games#top', '/dh-games'],
    ['/pinball/switchyard-13', '/dh-games'], ['/pinball-review', undefined],
    ['/nexus-report', undefined], ['/drafts/live', undefined], ['/compete', undefined],
  ])('resolves %s without matching unrelated route prefixes', (path, expected) => {
    expect(gameLibraryPathForRoute(path)).toBe(expected);
  });

  it('offers each library only when at least one of its games is playable', () => {
    const canPlay = (slug: string) => slug === 'nexus-defense';
    expect(visibleLibraryGames('/dh-games', canPlay).map(game => game.path)).toEqual(['/nexus']);
    expect(libraryHasGames('/dh-games', canPlay)).toBe(true);
    expect(libraryHasGames('/dh-pocket', canPlay)).toBe(false);
  });
});
