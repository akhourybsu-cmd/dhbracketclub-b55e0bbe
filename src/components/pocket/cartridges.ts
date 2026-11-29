import { BELLWAKE } from '@/lib/arcade/bellwakeDefinition';
import type { ComponentType } from 'react';
import { CHAIN_RATTLE } from '@/lib/arcade/chainRattleDefinition';
import { RIFTWATCH } from '@/lib/arcade/riftwatchDefinition';

export type PocketMovementControl = 'dpad' | 'joystick';

export interface PocketGameProps {
  movementControl?: PocketMovementControl;
  onExitPocketGame: () => void;
}

export interface PocketCartridge {
  movementControl?: PocketMovementControl;
  id: string;
  assetSlug: string;
  title: string;
  edition: string;
  labelArtwork: string;
  arcade?: {
    rulesetVersion: string;
    supportsRankedScores: boolean;
    supportsPractice: boolean;
    practiceRoute?: string;
    leaderboardPeriods: readonly ('today' | 'week' | 'all_time')[];
    shortDescription: string;
    route: string;
    accentColor: string;
  };
  load: () => Promise<{ default: ComponentType<PocketGameProps> }>;
}

// The home launcher also reads this catalog. Game code loads only on insertion.
export const POCKET_CARTRIDGES: readonly PocketCartridge[] = [
  {
    id: 'mesomon',
    assetSlug: 'mesomon',
    title: 'Mesomon',
    edition: 'Port Marche',
    labelArtwork: '/games/mesomon/cover.webp?v=5',
    load: () => import('@/pages/MesomonPage').then(module => ({ default: module.PocketMesomon })),
  },
  {
    id: RIFTWATCH.key,
    assetSlug: RIFTWATCH.key,
    title: RIFTWATCH.name,
    edition: 'Formation arcade',
    labelArtwork: RIFTWATCH.thumbnailAsset,
    arcade: RIFTWATCH,
    load: () => import('@/pages/RiftwatchPage'),
  },
  {
    id: 'dead-air',
    assetSlug: 'dead-air',
    title: 'Dead Air',
    edition: 'Camera Two',
    labelArtwork: '/games/dead-air/cover.webp',
    load: () => import('@/games/dead-air/DeadAirPocket'),
  },
  {
    id: BELLWAKE.key,
    assetSlug: BELLWAKE.key,
    title: BELLWAKE.name,
    edition: 'The Drowned Parish',
    labelArtwork: BELLWAKE.thumbnailAsset,
    movementControl: 'joystick',
    arcade: BELLWAKE,
    load: () => import('@/games/bellwake/BellwakePocket'),
  },
  {
    id: CHAIN_RATTLE.key,
    assetSlug: CHAIN_RATTLE.key,
    title: CHAIN_RATTLE.name,
    edition: 'Park circuit',
    labelArtwork: CHAIN_RATTLE.thumbnailAsset,
    arcade: CHAIN_RATTLE,
    load: () => import('@/pages/ChainRattlePage'),
  },
];

export function hasPocketCartridges(installed: ReadonlySet<string>) {
  return POCKET_CARTRIDGES.some(cartridge => installed.has(cartridge.assetSlug));
}
