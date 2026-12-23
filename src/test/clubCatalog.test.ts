import { describe, expect, it } from 'vitest';
import { describeAsset, installationStatus, setupLink } from '@/components/clubAssets/catalog';
import { POCKET_CARTRIDGES } from '@/components/pocket/cartridges';
import { adminNavigation, ALL_NAV_ITEMS, isRouteActive, getRouteTitle } from '@/lib/appNavigation';
import { MODERN_GAMES } from '@/lib/gameLibraries';
import { NAV_ASSET_SLUGS, type PlatformAsset, type InstalledAsset } from '@/types/assets';

function listing(slug: string) {
  return describeAsset({ name: 'Old name', category: 'games', placement_area: 'games', slug,
    short_description: 'Old blurb', full_description: 'Old description' } as PlatformAsset);
}

describe('Club library discovery', () => {
  it('explains every registered club app and sends each game to the right library', () => {
    for (const { id, assetSlug } of POCKET_CARTRIDGES) {
      expect(listing(assetSlug)).toMatchObject({ group: 'pocket', location: 'DH Pocket', path: '/dh-pocket?game=' + id });
    }
    for (const { slug, path } of MODERN_GAMES) {
      expect(listing(slug)).toMatchObject({ group: 'games', location: 'DH Games', path });
    }
    for (const slug of Object.values(NAV_ASSET_SLUGS)) {
      const card = listing(slug);
      expect(card.path, slug).toBeTruthy();
      expect(card.name, slug).not.toEqual('Old name');
      expect(card.description, slug).not.toEqual('Old description');
      expect(card.description.length, slug).toBeGreaterThan(card.short.length);
    }
    expect(listing('media-lists')).toMatchObject({ name: 'Everlist', group: 'club' });
    expect(listing('nfl-pickem')).toMatchObject({ group: 'competitions', path: '/nfl' });
    expect(listing('draft-arena')).toMatchObject({ group: 'competitions', path: '/drafts' });
    expect(listing('nexus-defense').description).toContain('central core');
    expect(listing('unknown')).toMatchObject({ description: 'Old description', group: 'more', path: undefined });
  });

  it('keeps disabled distinct from hidden and only offers real setup routes', () => {
    for (const enabled of [false, true]) for (const visible of [false, true]) {
      const row = { enabled, visible_to_members: visible } as InstalledAsset;
      expect(installationStatus(row)).toBe(!enabled ? 'Disabled' : visible ? 'Live' : 'Hidden');
    }
    const club = { isAppAdmin: false, isPlatformOwner: false };
    const owner = { ...club, isPlatformOwner: true };
    expect(setupLink('nfl-pickem', club)).toBeUndefined();
    expect(setupLink('nfl-pickem', owner)?.to).toBe('/pickem/admin');
    expect(setupLink('workout-competition', club)?.to).toBe('/workouts/admin');
    expect(setupLink('draft-arena', owner)).toBeUndefined();
    expect(setupLink('chat', club)).toBeUndefined();
    expect(setupLink('chat', owner)).toBeUndefined();
    expect(setupLink('chat', { ...club, isAppAdmin: true })?.to).toContain('tool=chat');
  });

  it('never promotes privileged destinations into member tabs', () => {
    expect(adminNavigation(true, false, false, false)).toEqual([]);
    const club = adminNavigation(true, true, false, false)[0].items;
    expect(club.map(link => link.path)).toEqual(['/club/settings','/club/assets']);
    expect(adminNavigation(false, false, true, true)[0].items.map(link => link.path)).toEqual(['/admin']);
    expect(adminNavigation(true, true, true, false)[0].items).toHaveLength(3);
    for (const { path, label } of club) {
      expect(ALL_NAV_ITEMS.map(item => item.path)).not.toContain(path);
      expect(getRouteTitle(path)).toBe(label);
      expect(isRouteActive(path, '/club')).toBe(false);
    }
    expect(isRouteActive('/club/ai-usage', '/club/settings')).toBe(true);
  });
});
