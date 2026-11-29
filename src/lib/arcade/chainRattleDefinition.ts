import { CHAIN_RULESET } from '../../../supabase/functions/_shared/arcade/rules';

// Metadata is shared by the shelf and Apps. Loading it never starts the simulator.
export const CHAIN_RATTLE = {
  key: 'chain-rattle',
  name: 'Chain Rattle',
  thumbnailAsset: '/games/chain-rattle/cartridge.png',
  route: '/dh-pocket?game=chain-rattle',
  shortDescription: 'Shape a disc through the trees. Five throws in hand, two back for a basket.',
  rulesetVersion: CHAIN_RULESET,
  supportsRankedScores: true,
  supportsPractice: true,
  leaderboardPeriods: ['today'],
  accentColor: '#eaa351',
} as const;
