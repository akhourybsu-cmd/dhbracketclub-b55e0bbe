import * as switchyard from "../tiltworks/replay.ts";
import type { ArcadeSummary } from './contracts.ts';
import { verifyReplay } from './replay.ts';
import { MAX_REPLAY_EVENTS, MAX_TICKS, REPLAY_ENCODING_VERSION, RIFTWATCH_KEY, RIFTWATCH_RULESET, TICK_RATE } from './rules.ts';
import { CHAIN_RULESET, initialChainRun, playChainShot, type ChainRun, type ChainShot } from './chainRattle.ts';

export interface ArcadeValidator {
  key: string;
  version: string;
  encodingVersion: number;
  maxEvents: number;
  maxTicks: number;
  ticksPerSecond: number;
  verify: (seed: string, events: unknown, summary: ArcadeSummary) => ArcadeSummary;
}

// Register immutable ruleset versions here. Only the database's current version can issue new tickets.
export const arcadeValidators: readonly ArcadeValidator[] = [{
  key: RIFTWATCH_KEY,
  version: RIFTWATCH_RULESET,
  encodingVersion: REPLAY_ENCODING_VERSION,
  maxEvents: MAX_REPLAY_EVENTS,
  maxTicks: MAX_TICKS,
  ticksPerSecond: TICK_RATE,
  verify: verifyReplay,
}, {
  key: switchyard.GAME_KEY,
  version: switchyard.RULESET,
  encodingVersion: 1,
  maxEvents: switchyard.MAX_EVENTS,
  maxTicks: switchyard.MAX_TICKS,
  ticksPerSecond: 240,
  verify: switchyard.verifyCabinet,
}];

/** Stateless verification of the next batch against an owner-bound database checkpoint. */
export const chainShotValidator = {
  key: 'chain-rattle', version: CHAIN_RULESET, encodingVersion: 1,
  verify(seed: string, checkpoint: ChainRun | null, shots: ChainShot[]) {
    let state = checkpoint ?? initialChainRun(seed);
    const teeHoles: (number | null)[] = [];
    for (const shot of shots) {
      if (state.terminal) throw new Error('Shot after the end of the run');
      teeHoles.push(state.shotsOnHole === 0 ? state.holeIndex : null);
      state = playChainShot(state, shot, false).state;
    }
    return { state, teeHoles };
  },
};
