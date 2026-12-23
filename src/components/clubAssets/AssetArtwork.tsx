import { useState } from 'react';
import cake from '@/assets/celebrations/kris-cake.webp';
import draftEmblem from '@/assets/draft-emblem.webp';
import stadium from '@/assets/draft-stadium.svg';
import clubhouse from '@/assets/home-clubhouse.webp';
import { MODERN_GAMES } from '@/lib/gameLibraries';
import { cn } from '@/lib/utils';
import type { PlatformAsset } from '@/types/assets';
import { POCKET_CARTRIDGES } from '../pocket/cartridges';
import './assetArtwork.css';

// Share each game's own edition artwork. Additional covers are named by slug.
// Keep even small vectors external so a filtered shelf only downloads what it shows.
const covers = new Map<string, string>([
  ['birthdays-milestones', cake],
  ['draft-arena', stadium],
  ['nfl-pickem', '/games/call-sheet/clubhouse.webp'],
  ['rune-delve', '/images/rune-delve/sanctum.webp'],
]);
for (const game of MODERN_GAMES) {
  if (game.art) covers.set(game.slug, game.art);
}
for (const game of POCKET_CARTRIDGES) {
  covers.set(game.assetSlug, game.labelArtwork);
}
const illustrations = import.meta.glob<string>('/src/assets/club/*.{svg,png,webp}', {
  eager: true, import: 'default', query: '?url&no-inline',
});
for (const [path, url] of Object.entries(illustrations)) {
  covers.set(path.slice(path.lastIndexOf('/') + 1, path.lastIndexOf('.')), url);
}

interface AssetArtworkProps {
  asset: Pick<PlatformAsset, 'slug' | 'category'>;
  className?: string;
}

/** Purely decorative. The surrounding tile or sheet supplies the accessible title. */
export function AssetArtwork({ asset, className }: AssetArtworkProps) {
  const [failed, setFailed] = useState<string[]>([]);
  const cover = covers.get(asset.slug);
  const showCover = cover && !failed.includes(cover);
  const src = showCover ? cover : clubhouse;

  return (
    <span
      aria-hidden="true"
      className={cn('club-art relative block h-full w-full overflow-hidden pointer-events-none', className)}
      data-cover={showCover ? asset.slug : 'clubhouse'}
    >
      {!failed.includes(src) && (
        <img
          key={src}
          className="h-full w-full object-cover"
          alt=""
          src={src}
          loading="lazy"
          decoding="async"
          draggable={false}
          onError={() => setFailed(urls => [...urls, src])}
        />
      )}
      {showCover && asset.slug === 'draft-arena' && (
        <img
          className="absolute inset-0 m-auto h-4/5 w-full object-contain"
          alt=""
          src={draftEmblem}
          loading="lazy"
          decoding="async"
          draggable={false}
          onError={event => { event.currentTarget.hidden = true; }}
        />
      )}
    </span>
  );
}
