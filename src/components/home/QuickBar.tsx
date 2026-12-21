// DH Club Home — QuickBar
//
// Member pins retain their saved order. Games sharing a library use one tile.

import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Pencil, type LucideIcon } from 'lucide-react';
import type { InstalledAsset } from '@/types/assets';
import { distinctHomeShortcuts } from '@/lib/home/distinctHomeShortcuts';
import draftEmblem from '@/assets/draft-emblem.webp';
import pickemEmblem from '@/assets/pickem-emblem-small.webp';

const TILE_ART: Record<string, { tint: string; emblem?: string }> = {
  '/dh-games': { tint: '195 82% 62%' },
  '/dh-pocket': { tint: '152 64% 58%' },
  '/drafts': { tint: '45 95% 55%', emblem: draftEmblem },
  '/nfl': { tint: '0 80% 60%', emblem: pickemEmblem },
  '/portfolio-wars': { tint: '152 80% 55%' },
  '/brackets': { tint: '210 80% 60%' },
  '/chat': { tint: '195 80% 65%' },
  '/events': { tint: '38 100% 60%' },
  '/lore': { tint: '270 70% 65%' },
  '/feed': { tint: '195 80% 65%' },
  '/polls': { tint: '38 95% 60%' },
  '/media-lists': { tint: '14 100% 64%' },
  '/rankings': { tint: '195 80% 60%' },
  '/posts': { tint: '195 80% 65%' },
  '/shared': { tint: '195 80% 65%' },
};

interface Props {
  pinned: InstalledAsset[];
  /** Club accent (HSL parts) for tiles without a custom tint. */
  accent: string;
  onEditClick: () => void;
}

export function QuickBar({ pinned, accent, onEditClick }: Props) {
  const shortcuts = distinctHomeShortcuts(pinned);
  if (shortcuts.length === 0) return null;

  return (
    <motion.section
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      className="mb-6"
      aria-label="Pinned apps"
    >
      <div className="flex items-end justify-between gap-3 mb-2.5">
        <h2 className="text-[14px] font-extrabold tracking-tight text-foreground/90 leading-none">
          Quick access
        </h2>
        <button
          type="button"
          onClick={onEditClick}
          className="text-[12px] font-semibold text-muted-foreground hover:text-foreground transition-colors inline-flex items-center gap-1 flex-shrink-0 min-h-11 lg:min-h-0 px-2 lg:px-0 -mr-2 lg:mr-0 rounded-lg active:bg-muted/40 lg:active:bg-transparent"
          aria-label="Customize quick access"
        >
          <Pencil className="w-3 h-3" strokeWidth={2.4} />
          Edit
        </button>
      </div>
      <div className="flex items-start gap-1.5">
        {shortcuts.map(({ asset, nav, library }) => (
          <QuickTile key={nav.path} path={nav.path} name={library ? nav.label : asset.name} icon={nav.icon} fallbackAccent={accent} />
        ))}
      </div>
    </motion.section>
  );
}

/**
 * Calm-shell tile: neutral glass surface that matches every other quick-action
 * tile, with the app's accent color reserved for the emblem/icon ONLY.
 */
function QuickTile({ path, name, icon: Icon, fallbackAccent }: { path: string; name: string; icon: LucideIcon; fallbackAccent: string }) {
  const art = TILE_ART[path];
  const tint = art?.tint ?? fallbackAccent;

  return (
    <Link
      to={path}
      className="flex-1 min-w-0 active:scale-[0.94] transition-transform duration-100 flex flex-col items-center gap-1.5"
      title={name}
      aria-label={name}
    >
      <div
        className="relative w-full h-[60px] rounded-2xl flex items-center justify-center overflow-hidden bg-card border border-border/45"
        style={{ boxShadow: 'inset 0 1px 0 hsl(var(--foreground) / 0.04)' }}
      >
        <span
          aria-hidden
          className="absolute inset-x-3 bottom-0 h-px"
          style={{ background: `linear-gradient(90deg, transparent, hsl(${tint} / 0.55), transparent)` }}
        />
        {art?.emblem ? (
          <img
            src={art.emblem}
            alt=""
            aria-hidden="true"
            className="w-8 h-8 object-contain relative"
            style={{ filter: `drop-shadow(0 1px 3px hsl(${tint} / 0.45))` }}
          />
        ) : (
          <Icon
            className="w-[22px] h-[22px] relative"
            style={{ color: `hsl(${tint})` }}
            strokeWidth={2.2}
          />
        )}
      </div>
      <p className="text-[11px] font-bold tracking-tight text-foreground/80 leading-tight text-center w-full truncate px-0.5">
        {name}
      </p>
    </Link>
  );
}
