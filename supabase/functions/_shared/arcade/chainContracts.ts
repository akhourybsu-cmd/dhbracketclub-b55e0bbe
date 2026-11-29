import type { ArcadeScope, ArcadeStatus } from './contracts.ts';
import type { ChainRun, ChainShot } from './chainRattle.ts';

export const CHAIN_BATCH_LIMIT = 32;
export interface ChainBoardEntry {
  rank: number;
  displayName: string;
  avatarUrl: string | null;
  isMe: boolean;
  achievedAt: string;
  baskets: number;
  aces: number;
}
export interface ChainBoard {
  period: 'today';
  challengeId: string | null;
  courseDate: string;
  entries: ChainBoardEntry[];
  personalBest: ChainBoardEntry | null;
  totalMembers: number;
}
export interface ChainReceipt {
  status: 'verified';
  baskets: number;
  aces: number;
  shots: number;
  holeIndex: number;
  isPersonalBest: boolean;
  personalBest: { baskets: number; aces: number };
  rank: number;
  previousRank: number | null;
  rankChange: number | null;
  leaderboard: ChainBoard;
}
export interface ChainSession extends ArcadeScope {
  runId: string;
  seed: string;
  challengeId: string;
  courseDate: string;
  startedAt: string;
  expiresAt: string;
  status: ArcadeStatus;
  acceptedShots: number;
  checkpoint: ChainRun | null;
  result: ChainReceipt | null;
}
export interface ChainLeaderShot {
  challengeId: string;
  courseDate: string;
  seed: string;
  rulesetVersion: string;
  holeIndex: number;
  shot: ChainShot;
  displayName: string;
  isMe: boolean;
}
