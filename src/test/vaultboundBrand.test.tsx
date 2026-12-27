import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { describeAsset } from '@/components/clubAssets/catalog';
import { discArtwork } from '@/components/games/dh1Artwork';
import { VaultboundMark } from '@/components/lockbox/adventure/VaultboundMark';
import { featActionPath } from '@/lib/feats/progression';
import { gameLibraryPathForRoute, visibleLibraryGames } from '@/lib/gameLibraries';
import { getOnboarding } from '@/lib/onboarding/registry';
import { slotKey } from '@/lib/lockbox/service';
import type { PlatformAsset } from '@/types/assets';

vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));

describe('Vaultbound rebrand', () => {
  it('uses a single existing installation and preserves the member save address', () => {
    const games = visibleLibraryGames('/dh-games', slug => slug === 'lockbox');
    expect(games).toHaveLength(1);
    expect(games[0]).toMatchObject({ slug: 'lockbox', title: 'Vaultbound', path: '/vaultbound' });
    expect(visibleLibraryGames('/dh-games', () => false)).toEqual([]);
    for (const path of ['/vaultbound', '/lockbox?level=4', '/lockbox/abc', '/vaultbound/abc']) {
      expect(gameLibraryPathForRoute(path)).toBe('/dh-games');
    }
    expect(slotKey('club', 'member', 19)).toBe('dh:lockbox:v1:club:member:19');
  });

  it('uses the new name and art even when a cached listing still has its old description', () => {
    const legacy = { name: 'Lockbox', slug: 'lockbox', category: 'games', short_description: 'Daily prediction' } as PlatformAsset;
    const listing = describeAsset(legacy);
    expect(listing.name).toBe('Vaultbound');
    expect(listing.short).toMatch(/60 vaults/);
    expect(listing.search).toContain('lockbox');
    expect(getOnboarding('lockbox')?.primaryCta?.route).toBe('/vaultbound');
    const disc = discArtwork('lockbox');
    expect(disc.image).toBe('/games/dh1/vaultbound.svg');
    const { container } = render(<VaultboundMark />);
    expect(container.querySelector('image')).toHaveAttribute('href', disc.image);
  });

  it('routes the two existing feats to the matching club action', () => {
    expect(featActionPath({ category: 'lockbox', key: 'locks_created' })).toBe('/vaultbound?mode=club&tab=mylock');
    expect(featActionPath({ category: 'lockbox', key: 'locks_solved' })).toBe('/vaultbound?mode=club&tab=crack');
  });
});
