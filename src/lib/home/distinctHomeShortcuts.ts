import { homeShortcut } from '@/lib/home/mobileHome';
import type { InstalledAsset } from '@/types/assets';

/** Keep the first pin/installation for each destination without rewriting member preferences. */
export function distinctHomeShortcuts(installs: readonly InstalledAsset[]) {
  const paths = new Set<string>();
  return installs.flatMap(({ asset }) => {
    // Older Narrative pins sometimes carry the display name as their slug.
    const legacyNarrative = asset.slug === 'narrative rpg' || asset.name?.trim().toLowerCase() === 'narrative rpg';
    const nav = homeShortcut(asset.slug) ?? (legacyNarrative ? homeShortcut('narrative-rpg') : undefined);
    if (!nav || paths.has(nav.path)) return [];
    paths.add(nav.path);
    const library = nav.path === '/dh-games' || nav.path === '/dh-pocket';
    return [{ asset, nav, library }];
  });
}
