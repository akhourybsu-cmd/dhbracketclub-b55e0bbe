import { CREATURES } from '../assets';
import type { BattleBeat, MesomonSettings, SpeciesId } from '../types';

export const FIELD_SCREEN = { width: 160, height: 144 } as const;
// At 4× camera zoom, each 192px cel is drawn at its source resolution inside
// the same 48-unit footprint it occupies on the logical battle stage.
export const BATTLE_RENDER_SCALE = 4;
export const BATTLE_CELL = 192;
export const BATTLE_POSES = ['rest', 'ready', 'action', 'recoil'] as const;

export function battleFrame(species: SpeciesId, pose: typeof BATTLE_POSES[number]): number {
  return CREATURES.indexOf(species) * BATTLE_POSES.length + BATTLE_POSES.indexOf(pose);
}

export const BATTLE_LANDING = { ally: { x: 45, y: 98 }, enemy: { x: 116, y: 67 } } as const;
export type FighterSide = keyof typeof BATTLE_LANDING;
type Motion = 'ready' | 'act' | 'hit' | 'cast' | 'brace' | 'dodge' | 'arrive' | 'withdraw';
type Pose = { x: number; y: number; spark: boolean; cel: typeof BATTLE_POSES[number] };

export function fighterMotion(side: FighterSide, beat: BattleBeat | null, hit: FighterSide | null): Motion {
  if (!beat) return 'ready';
  if (hit === side || (beat.side === 'field' && beat.cue === 'rift-lash' && side === 'enemy')) return 'hit';
  if (beat.cue === 'dodge') return side !== beat.side ? 'dodge' : 'ready';
  if (beat.cue === 'flee' && beat.side === 'field') return side === 'ally' ? 'withdraw' : 'ready';
  if (beat.cue === 'switch' && beat.side === 'field') return side === 'ally' ? 'arrive' : 'ready';
  if (beat.side !== side || beat.kind === 'impact') return 'ready';
  switch (beat.cue) {
    case 'resonant-cry':
    case 'lantern-dust':
      return beat.kind === 'action' ? 'cast' : 'ready';
    case 'resonate':
      return 'cast';
    case 'tincture':
      return 'ready';
    case 'guard':
    case 'tidal-veil':
    case 'mud-wrap':
    case 'reedstep':
      return 'brace';
    case 'switch':
      return 'arrive';
    default:
      return beat.kind === 'action' ? 'act' : 'ready';
  }
}

/** Show the last blow before fading a defeated fighter. Never fade a reserve that just stepped forward. */
export function battleOpacity(conscious: boolean, hit: boolean, elapsedMs: number, reduced: boolean): number {
  if (conscious) return 1;
  if (!hit || reduced) return 0.35;
  return 1 - 0.65 * Math.min(1, Math.max(0, (elapsedMs - 110) / 170));
}

type Speed = MesomonSettings['battleSpeed'];

// Draw in the same time domain as the saved declaration. The last few frames
// are held so contact is still legible on a device drawing at 30 fps.
export function actionClock(elapsedMs: number, speed: Speed) {
  return Math.max(0, elapsedMs) * (speed === 'fast' ? 1 : 340 / 520);
}

const snap = (n: number) => Math.round(n * BATTLE_RENDER_SCALE) / BATTLE_RENDER_SCALE;
type Key = readonly [time: number, forward: number, lift: number];
type Gait = {
  period: number;
  breathe: readonly [from: number, to: number];
  lunge: readonly Key[];
  recoil: number;
};

// Each key is a paw position, relative to the landing. Repeated positions
// deliberately hold a silhouette through the quickest part of an exchange.
const gaits: Record<SpeciesId, Gait> = {
  rillik: {
    period: 2100, breathe: [900, 1460], recoil: 4,
    lunge: [[0, 0, 0], [56, -2, 0], [99, 5, 2], [149, 5, 2], [217, 2, 0], [289, 0, 0]],
  },
  muddren: {
    period: 2960, breathe: [920, 1860], recoil: 2,
    // A heavy stone back rears just enough to drive both forefeet down.
    lunge: [[0, 0, 0], [67, -1, 1], [104, 2, 0], [188, 2, 0], [296, 0, 0]],
  },
  gleamwing: {
    period: 860, breathe: [230, 590], recoil: 5,
    lunge: [[0, 0, 0], [47, -1, 3], [94, 8, 1], [139, 8, 1], [210, 3, 4], [290, 0, 0]],
  },
  tressel: {
    period: 1740, breathe: [790, 1140], recoil: 4,
    lunge: [[0, 0, 0], [67, -2, 0], [98, 5, 2], [181, 5, 2], [232, 1, 0], [283, 0, 0]],
  },
  'rift-wretch': {
    period: 2390, breathe: [1080, 1370], recoil: 3,
    lunge: [[0, 0, 0], [69, -2, 2], [98, 3, 2], [181, 3, 2], [214, 1, 1], [257, 1, 1], [277, 0, 0]],
  },
};

function interpolate(keys: readonly Key[], t: number) {
  for (let i = 1; i < keys.length; i++) {
    const [end, x, y] = keys[i];
    if (t > end) continue;
    const [start, x0, y0] = keys[i - 1];
    const u = (t - start) / (end - start);
    const p = u * u * (3 - 2 * u);
    return { forward: x0 + (x - x0) * p, lift: y0 + (y - y0) * p };
  }
  return { forward: 0, lift: 0 };
}
const dodge: Key[] = [[0, 0, 0], [67, -5, 3], [135, -5, 3], [195, -2, 1], [260, 0, 0]];
const recoil: Key[] = [[0, 0, 0], [32, -1, 1], [104, -1, 1], [158, -.5, .25], [245, 0, 0]];

/** No tweens or timers survive a skip. A continuous idle clock prevents the
 * inactive fighter from restarting its breathing cycle on every new line. */
export function battlePose(
  side: FighterSide, cue: Motion, elapsedMs: number, reducedMotion: boolean,
  species: SpeciesId = 'rillik', speed: Speed = 'fast', clockMs = elapsedMs,
): Pose {
  const { x, y } = BATTLE_LANDING[side];
  const facing = side === 'ally' ? 1 : -1;
  if (reducedMotion) {
    const cel = cue === 'act' || cue === 'cast' ? 'action' : cue === 'hit' ? 'recoil' : cue === 'brace' || cue === 'dodge' ? 'ready' : 'rest';
    return { x, y, cel, spark: false };
  }

  const gait = gaits[species];
  const breath = (clockMs + (side === 'enemy' ? 460 : 0)) % gait.period;
  const hover = species === 'gleamwing' ? Math.max(0, -Math.cos(2 * Math.PI * breath / gait.period)) * 2.25
    : species === 'rift-wretch' ? Math.max(0, 1 - Math.abs(1200 - breath) / 510) * 1.5 : 0;
  // Airborne fighters move relative to their own flight line. Otherwise the
  // start of a turn knocks them down to the platform for a frame.
  const pose = (cel: Pose['cel'], forward = 0, lift = 0, spark = false): Pose =>
    ({ x: snap(x + facing * forward), y: snap(y - hover - lift), cel, spark });

  // Impact, substitutions and dodges fit the shortest two-pulse window.
  const t = cue === 'act' || cue === 'cast' ? actionClock(elapsedMs, speed) : Math.max(0, elapsedMs);
  switch (cue) {
    case 'ready':
      return pose(breath >= gait.breathe[0] && breath < gait.breathe[1] ? 'ready' : 'rest');
    case 'act': {
      const { forward, lift } = interpolate(gait.lunge, t);
      return pose(t < 69 ? 'ready' : t < 213 ? 'action' : t < 274 ? 'ready' : 'rest', forward, lift);
    }
    case 'hit': {
      const { forward, lift } = interpolate(recoil, t);
      return pose(t < 164 ? 'recoil' : t < 218 ? 'ready' : 'rest', forward * gait.recoil, lift, t < 140);
    }
    case 'cast':
      return pose(t < 69 ? 'ready' : t < 235 ? 'action' : t < 272 ? 'ready' : 'rest');
    case 'brace':
      return pose('ready', 0, t < 180 ? -1 : 0);
    case 'dodge': {
      const { forward, lift } = interpolate(dodge, t);
      return pose(t < 245 ? 'ready' : 'rest', forward, lift);
    }
    case 'arrive':
    case 'withdraw': {
      const distance = cue === 'arrive' ? Math.max(0, 1 - t / 240) : Math.min(1, t / 240);
      return pose(distance > 0 && distance < 1 ? 'ready' : 'rest', -6 * distance ** 2);
    }
  }
}
