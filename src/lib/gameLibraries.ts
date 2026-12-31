import protocolArt from '@/components/narrative/protocol/velvetaine.webp';
import { VAULTBOUND } from '@/lib/lockbox/brand';
import { POCKET_CARTRIDGES } from '@/components/pocket/cartridges';
import { NAV_ASSET_SLUGS } from '@/types/assets';

export type GameLibraryPath = '/dh-pocket' | '/dh-games';

export interface LibraryGame {
  slug: string;
  title: string;
  path: string;
  genre: string;
  art?: string;
}

export function discSelectionKey(clubId: string, memberId: string) {
  return `dh-games:selection:${clubId}:${memberId}`;
}

function modernGame(path: string, title: string, genre: string): LibraryGame {
  return { path, slug: NAV_ASSET_SLUGS[path], title, genre };
}

export const MODERN_GAMES: readonly LibraryGame[] = [
  { ...modernGame('/call-sheet', 'Call Sheet Football', 'Club football league'), art: '/games/call-sheet/under-lights.webp' },
  modernGame('/nexus', 'Nexus Defense', 'Endless defense'),
  modernGame('/rune-delve', 'Rune Delve', 'Dungeon RPG'),
  modernGame('/deep-claim', 'Deep Claim', 'Mining & management'),
  { ...modernGame('/vacancy-colony', 'Vacancy', 'Cooperative colony survival'), art: '/vacancy/assets/arrival.webp' },
  { ...modernGame('/landfall', 'Landfall', 'Real estate strategy'), art: '/landfall/cover.svg' },
  modernGame('/showdown', 'DH Showdown', 'Head-to-head puzzles'),
  { ...modernGame('/vaultbound', VAULTBOUND.name, 'Puzzle adventure'), art: VAULTBOUND.artwork },
  modernGame('/readshift', 'READSHIFT', 'Social deduction'),
  { ...modernGame('/narrative', 'Narrative RPG', 'The Flamingo Protocol'), art: protocolArt },
  modernGame('/journey', 'The Splendid Journey', 'Story adventure'),
  { ...modernGame('/pinball', 'Tiltworks', 'Pinball · Switchyard 13'), art: '/games/dh1/tiltworks.svg' },
];

const pocketGames: readonly LibraryGame[] = POCKET_CARTRIDGES.map(cartridge => ({
  slug: cartridge.assetSlug,
  title: cartridge.title,
  path: `/dh-pocket?game=${encodeURIComponent(cartridge.id)}`,
  genre: cartridge.edition,
  art: cartridge.labelArtwork,
}));

const libraries = { '/dh-pocket': pocketGames, '/dh-games': MODERN_GAMES } as const;

export function gameLibraryPathForSlug(slug: string): GameLibraryPath | undefined {
  if (pocketGames.some(game => game.slug === slug)) return '/dh-pocket';
  if (MODERN_GAMES.some(game => game.slug === slug)) return '/dh-games';
}

export function gameLibraryPathForRoute(pathname: string): GameLibraryPath | undefined {
  const root = /^\/[^/?#]+/.exec(pathname)?.[0].toLowerCase();
  if (!root) return;
  if (root === '/dh-pocket' || root === '/dh-games') return root;
  const slug = NAV_ASSET_SLUGS[root];
  if (slug) return gameLibraryPathForSlug(slug);
}

export function visibleLibraryGames(path: GameLibraryPath, canPlay: (slug: string) => boolean) {
  return libraries[path].filter(game => canPlay(game.slug));
}

export function libraryHasGames(path: GameLibraryPath, canPlay: (slug: string) => boolean) {
  return libraries[path].some(game => canPlay(game.slug));
}
