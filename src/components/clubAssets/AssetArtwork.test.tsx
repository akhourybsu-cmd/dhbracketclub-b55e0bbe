import { existsSync } from 'node:fs';
import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { POCKET_CARTRIDGES } from '@/components/pocket/cartridges';
import { NAV_ASSET_SLUGS } from '@/types/assets';
import { AssetArtwork } from './AssetArtwork';

const slugs = new Set([
  ...Object.values(NAV_ASSET_SLUGS),
  ...POCKET_CARTRIDGES.map(game => game.assetSlug),
]);

describe('AssetArtwork', () => {
  it('gives every current app, including Pocket titles, distinct local cover art', () => {
    const { container } = render(
      <>{Array.from(slugs, slug => <AssetArtwork key={slug} asset={{ slug, category: 'games' }} />)}</>,
    );
    const covers = new Set<string>();
    for (const slug of slugs) {
      const tile = container.querySelector(`[data-cover="${slug}"]`);
      expect(tile, slug).toHaveAttribute('aria-hidden', 'true');
      const img = tile!.querySelector('img')!;
      expect(img).toHaveAttribute('alt', '');
      expect(img).toHaveAttribute('loading', 'lazy');
      const path = img.getAttribute('src')!.split('?')[0];
      expect(path).toMatch(/^\//);
      expect(existsSync(path.startsWith('/src/') ? `.${path}` : `public${path}`), path).toBe(true);
      covers.add(path);
    }
    expect(covers.size).toBe(slugs.size);
  });

  it('uses the clubhouse for new slugs and handles failed downloads without a retry loop', () => {
    const { container, rerender } = render(<AssetArtwork asset={{ slug: 'new-app', category: 'social' }} />);
    const fallback = container.querySelector('img')!.src;
    rerender(<AssetArtwork asset={{ slug: 'chat', category: 'social' }} />);
    expect(container.querySelector('img')!.src).not.toBe(fallback);
    fireEvent.error(container.querySelector('img')!);
    expect(container.querySelector('img')!.src).toBe(fallback);
    fireEvent.error(container.querySelector('img')!);
    expect(container.querySelector('img')).toBeNull();
    rerender(<AssetArtwork asset={{ slug: 'events', category: 'events' }} />);
    expect(container.querySelector('img')).not.toBeNull();
  });
});
