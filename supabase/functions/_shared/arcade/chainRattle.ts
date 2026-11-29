import { getChainHole, surfaceAt } from './chainCourse.ts';
import type { ChainHole, ChainObstacle, ChainPoint, ChainSurface } from './chainCourse.ts';
export * from './chainCourse.ts';

export { CHAIN_RULESET } from './rules.ts';
export const CHAIN_TUNING = Object.freeze({
  ticksPerSecond: 60,
  maxFlightTicks: 180,
  initialThrows: 5,
  catchReward: 2,
  chargeMs: 1000,
  launchHeight: 2.2,
  gravity: 0.06,
  launchLift: 0.19,
  powerLift: 1.69,
  launchSpeed: 0.24,
  powerSpeed: 3.18,
  airDrag: 0.993,
  fadeStarts: 0.46,
  fadeRate: 1.15,
  windScale: 0.78,
  chainRadius: 4.25,
  chainMinHeight: 0.45,
  chainMaxHeight: 5.2,
  catchSpeed: 2.25,
  discRadius: 0.8,
  grassDrag: 0.77,
  roughDrag: 0.31,
  hardDrag: 0.85,
  skipSpeed: 0.7,
  skipLift: 0.33,
  skipRetention: 0.78,
  restSpeed: 0.075,
});
/** Park holes favor a low release on touch shots, a single skip on harder ground,
 * and a late turn as a drive loses airspeed. Original arcade tickets use CHAIN_TUNING. */
export const CHAIN_PARK_TUNING = Object.freeze({
  ...CHAIN_TUNING,
  launchHeight: 2.4,
  launchLift: 0.14,
  powerLift: 1.70,
  launchSpeed: 0.23,
  powerSpeed: 3.32,
  airDrag: 0.992,
  fadeRate: 1.26,
  fadeSpeedLoss: 0.14,
  fullFadeSpeedLoss: 0.39,
  grassDrag: 0.72,
  roughDrag: 0.27,
  hardDrag: 0.86,
});
/** Aim in whole clockwise degrees from screen-right, power percent, left/right late fade. */
export type ChainShot = readonly [number, number, -1 | 1];

/** Optional Practice handling. Ranked shots always use the released Standard flight. */
export type ChainLegacyFlightProfile = 'standard' | 'touch' | 'hook';
export interface ChainFlightNumbers {
  readonly speed: number;
  readonly glide: number;
  readonly turn: number;
  readonly fade: number;
}

// Published mold-v1 ratings. A future rebalance gets a new profile prefix so
// that a saved round always reconstructs the flight used when it began.
const moldRatings = {
  'park-issue': { speed: 5, glide: 5, turn: -1, fade: 2 },
  windfall: { speed: 2, glide: 3, turn: 0, fade: 1 },
  'tree-swallow': { speed: 7, glide: 6, turn: -3, fade: 1 },
  lamplighter: { speed: 7, glide: 5, turn: 0, fade: 2 },
  'quarry-line': { speed: 9, glide: 3, turn: 0, fade: 4 },
  daybreak: { speed: 11, glide: 5, turn: -2, fade: 2 },
} as const;
export type ChainMoldId = keyof typeof moldRatings;
export type ChainMoldProfile = `mold-v1:${ChainMoldId}`;
export type ChainFlightProfile = ChainLegacyFlightProfile | ChainMoldProfile;
export function chainMoldProfile(id: ChainMoldId): ChainMoldProfile {
  return `mold-v1:${id}`;
}
export function isChainMoldProfile(value: unknown): value is ChainMoldProfile {
  return typeof value === 'string' && value.startsWith('mold-v1:') &&
    Object.prototype.hasOwnProperty.call(moldRatings, value.slice(8));
}
export function isChainFlightProfile(value: unknown): value is ChainFlightProfile {
  return value === 'standard' || value === 'touch' || value === 'hook' || isChainMoldProfile(value);
}
export function chainMoldNumbers(profile: ChainMoldProfile): ChainFlightNumbers {
  return moldRatings[profile.slice(8) as ChainMoldId];
}
const practiceFade = { standard: 1, touch: 0.45, hook: 2.1 } as const;
export function chainFadeMultiplier(profile: ChainFlightProfile = 'standard'): number {
  return isChainMoldProfile(profile) ? chainMoldNumbers(profile).fade / 2 : practiceFade[profile];
}

/** Relative visual cue, prior to the late-flight ramp and the player's bend direction. */
export function chainFadeStrength(power: number, profile: ChainFlightProfile = 'standard'): number {
  const strength = Math.max(0, Math.min(100, power)) / 100;
  return strength * strength * chainFadeMultiplier(profile);
}

export interface ChainFrame extends ChainPoint {
  z: number;
}
export type ChainOutcome = ChainSurface | 'bounds' | 'basket' | 'metal' | 'tree';
export type ChainEventKind =
  'tree' | 'metal' | 'flyover' | 'skip' | 'basket' | 'land' | 'water' | 'bounds';
export interface ChainEvent extends ChainPoint {
  tick: number;
  kind: ChainEventKind;
}
export interface ChainFlight {
  frames: ChainFrame[];
  events: ChainEvent[];
  ticks: number;
  landing: ChainPoint;
  outcome: ChainOutcome;
}
export interface ChainRun {
  seed: string;
  holeIndex: number;
  lie: ChainPoint;
  throwsLeft: number;
  baskets: number;
  aces: number;
  shotsOnHole: number;
  shots: number;
  terminal: boolean;
}
export function isChainShot(value: unknown): value is ChainShot {
  return (
    Array.isArray(value) &&
    value.length === 3 &&
    Number.isInteger(value[0]) &&
    value[0] >= 0 &&
    value[0] <= 359 &&
    Number.isInteger(value[1]) &&
    value[1] >= 1 &&
    value[1] <= 100 &&
    (value[2] === -1 || value[2] === 1)
  );
}
export function aimAtBasket(lie: ChainPoint, basket: ChainPoint) {
  return (Math.round((Math.atan2(basket.y - lie.y, basket.x - lie.x) * 180) / Math.PI) + 360) % 360;
}
const q = (value: number) => Math.round(value * 1024) / 1024;
const cosine = Array.from({ length: 360 }, (_, degree) => q(Math.cos((degree * Math.PI) / 180)));
const sine = Array.from({ length: 360 }, (_, degree) => q(Math.sin((degree * Math.PI) / 180)));

function closestOnSegment(start: ChainPoint, end: ChainPoint, target: ChainPoint) {
  const dx = end.x - start.x,
    dy = end.y - start.y;
  const t = Math.max(
    0,
    Math.min(1, ((target.x - start.x) * dx + (target.y - start.y) * dy) / (dx * dx + dy * dy || 1)),
  );
  const x = start.x + dx * t,
    y = start.y + dy * t;
  return { x, y, t, distance: Math.hypot(x - target.x, y - target.y) };
}

/** Earliest intersection of a moving disc and a park obstacle's vertical cylinder.
 * A canopy drawn above the ground never enlarges the trunk's collision radius. */
function firstParkImpact(hole: ChainHole, from: ChainPoint, to: ChainPoint, z0: number, z1: number) {
  const dx = to.x - from.x, dy = to.y - from.y;
  const travel2 = dx * dx + dy * dy;
  let first: { obstacle: ChainObstacle; t: number; x: number; y: number } | undefined;
  if (travel2 === 0) return first;
  for (const obstacle of hole.obstacles) {
    const ox = from.x - obstacle.x, oy = from.y - obstacle.y;
    const dot = ox * dx + oy * dy;
    if (dot >= 0 && z0 <= obstacle.height) continue;
    const radius = obstacle.radius + CHAIN_PARK_TUNING.discRadius;
    const discriminant = dot * dot - travel2 * (ox * ox + oy * oy - radius * radius);
    if (discriminant < 0) continue;
    const span = Math.sqrt(discriminant);
    let entry = Math.max(0, (-dot - span) / travel2);
    const exit = Math.min(1, (-dot + span) / travel2);
    if (z0 + (z1 - z0) * entry > obstacle.height) {
      if (z1 >= z0) continue;
      entry = Math.max(entry, (z0 - obstacle.height) / (z0 - z1));
    }
    if (entry > exit || (first && entry >= first.t)) continue;
    first = { obstacle, t: entry, x: from.x + dx * entry, y: from.y + dy * entry };
  }
  return first;
}

/** A gradual hand-off from fast, high-lift turn to slow fade. This is relative
 * to the throwing line; applying the chosen side once mirrors the entire shot. */
function smoothRamp(value: number) {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
}
function moldRelease(numbers: ChainFlightNumbers, power: number) {
  const speedClass = numbers.speed - 5;
  const glide = numbers.glide - 5;
  const squared = power * power;
  // Fast rims gain reach at driving speed. An under-thrown distance driver
  // comes out slower than a midrange and starts fading sooner.
  const launchSpeed = 0.23 + 3.28 * power + 0.065 * speedClass * power * (2 * power - 1);
  const lift = 0.14 + 1.70 * power * (0.55 + 0.45 * power) + 0.11 * glide * squared;
  const turnThreshold = 0.34 + 0.025 * numbers.speed;
  const turn = 0.63 * numbers.turn * smoothRamp((power - turnThreshold) / (1 - turnThreshold));
  const fade = (0.76 + 1.04 * numbers.fade) * smoothRamp((power - 0.18) / 0.68);
  const fadeStart = 0.095 + 0.070 * power + 0.006 * glide - 0.004 * speedClass * (1 - power);
  return { launchSpeed, lift, drag: 0.992 + 0.00045 * glide, turn, fade, fadeStart };
}
function moldYaw(loss: number, launch: ReturnType<typeof moldRelease>) {
  const earlyTurn = smoothRamp((loss - 0.018) / 0.065) * (1 - smoothRamp((loss - 0.12) / 0.11));
  const lateFade = smoothRamp((loss - launch.fadeStart) / 0.16);
  return launch.turn * earlyTurn + launch.fade * lateFade;
}

/** Fixed-step flight, then a bounded ground roll. Quantization is part of ruleset 1.
 * Ground positions and height are independent. Flying across water costs nothing.
 * Collision order within a tick is authored obstacles, chains, then the landing surface. */
export function simulateChainShot(
  hole: ChainHole,
  lie: ChainPoint,
  command: ChainShot,
  recordFrames = true,
  profile: ChainFlightProfile = 'standard',
): ChainFlight {
  if (!isChainShot(command)) throw new Error('Invalid throw command');
  const [aim, power, bend] = command;
  const strength = power / 100;
  const mold = isChainMoldProfile(profile) ? moldRelease(chainMoldNumbers(profile), strength) : undefined;
  const park = hole.flightModel === 'park-v2' || mold !== undefined;
  const t = park ? CHAIN_PARK_TUNING : CHAIN_TUNING;
  const fadeRate = t.fadeRate * strength * strength * chainFadeMultiplier(profile);
  const launchSpeed = mold?.launchSpeed ?? (t.launchSpeed + t.powerSpeed * strength);
  let speed = launchSpeed;
  let heading = aim,
    lift = mold?.lift ?? (t.launchLift + t.powerLift * strength * (park ? 0.55 + 0.45 * strength : 1));
  let z: number = t.launchHeight;
  const airtime = (lift + Math.sqrt(lift * lift + 2 * t.gravity * z)) / t.gravity;
  let x = lie.x,
    y = lie.y,
    vx = speed * cosine[aim],
    vy = speed * sine[aim];
  let deflected = false,
    skimming = false,
    skipped = false,
    flewOver = false;
  let contact: 'tree' | 'metal' | undefined;
  const frames: ChainFrame[] = recordFrames ? [{ x, y, z }] : [];
  const events: ChainEvent[] = [];
  let tick = 0;
  const event = (kind: ChainEventKind) => events.push({ tick, kind, x, y });
  const finish = (outcome: ChainOutcome): ChainFlight => ({
    frames,
    events,
    ticks: tick,
    landing: { x, y },
    outcome,
  });
  for (tick = 1; tick <= t.maxFlightTicks; tick++) {
    const start = { x, y },
      oldZ = z;
    if (!skimming) {
      if (!deflected) {
        if (mold) {
          const loss = 1 - speed / launchSpeed;
          const offset = heading - aim + bend * moldYaw(loss, mold);
          heading = aim + Math.max(-78, Math.min(78, offset));
        } else {
          const fade = park
            ? Math.max(0, Math.min(1, (1 - speed / launchSpeed - CHAIN_PARK_TUNING.fadeSpeedLoss) /
                (CHAIN_PARK_TUNING.fullFadeSpeedLoss - CHAIN_PARK_TUNING.fadeSpeedLoss)))
            : Math.max(0, (tick / airtime - t.fadeStarts) / (1 - t.fadeStarts));
          heading += bend * fadeRate * fade;
        }
        const degree = ((Math.round(heading) % 360) + 360) % 360;
        const exposure = park ? 0.35 + 0.65 * Math.min(1, z / 9) : 1;
        const windFactor = t.windScale * strength * Math.min(1, tick / 12) * exposure;
        vx = q(speed * cosine[degree] + hole.wind.x * windFactor);
        vy = q(speed * sine[degree] + hole.wind.y * windFactor);
        speed = q(speed * (mold?.drag ?? t.airDrag));
      } else {
        vx = q(vx * t.airDrag);
        vy = q(vy * t.airDrag);
      }
      z = q(Math.max(0, z + lift));
      lift = q(lift - t.gravity);
    }
    x = q(x + vx);
    y = q(y + vy);
    // Ignore a trunk only while moving away from its face after a deflection.
    // Park courses can have dense woods. Choose the first actual contact in world space;
    // an equal-time tie retains the authored obstacle order. Legacy replays retain list order.
    const parkImpact = park ? firstParkImpact(hole, start, { x, y }, oldZ, z) : undefined;
    const collisionCandidates = park ? (parkImpact ? [parkImpact.obstacle] : []) : hole.obstacles;
    for (const obstacle of collisionCandidates) {
      const hit = parkImpact ?? closestOnSegment(start, { x, y }, obstacle);
      const radius = obstacle.radius + t.discRadius;
      if ('distance' in hit && (hit.distance > radius || oldZ + (z - oldZ) * hit.t > obstacle.height)) continue;
      let nx = hit.x - obstacle.x,
        ny = hit.y - obstacle.y;
      const length = Math.hypot(nx, ny);
      if (length < 0.001) {
        nx = -vx;
        ny = -vy;
      }
      const normal = Math.hypot(nx, ny) || 1;
      nx /= normal;
      ny /= normal;
      const normalSpeed = vx * nx + vy * ny;
      if (normalSpeed >= 0 && !parkImpact) continue;
      const inward = Math.min(0, normalSpeed);
      x = q(obstacle.x + nx * (radius + 0.04));
      y = q(obstacle.y + ny * (radius + 0.04));
      vx = q((vx - 1.45 * inward * nx) * 0.45);
      vy = q((vy - 1.45 * inward * ny) * 0.45);
      lift = Math.min(lift, 0);
      deflected = true;
      contact = obstacle.kind === 'apple' || obstacle.kind === 'pine' ? 'tree' : 'metal';
      event(contact);
      break;
    }
    const chains = closestOnSegment(start, { x, y }, hole.basket);
    // A lie beside the chains is playable. Throwing away from the pole cannot
    // count as a catch merely because the release started inside the target circle.
    const toPinX = hole.basket.x - start.x, toPinY = hole.basket.y - start.y;
    const approachingBasket = (toPinX === 0 && toPinY === 0) ||
      (x - start.x) * toPinX + (y - start.y) * toPinY > 0;
    const canTouchChains = !park || (!parkImpact && approachingBasket);
    if (chains.distance <= t.chainRadius && canTouchChains) {
      const chainHeight = oldZ + (z - oldZ) * chains.t;
      if (
        chainHeight >= t.chainMinHeight &&
        chainHeight <= t.chainMaxHeight &&
        Math.hypot(vx, vy) <= t.catchSpeed
      ) {
        x = hole.basket.x;
        y = hole.basket.y;
        z = 2.5;
        event('basket');
        if (recordFrames) frames.push({ x, y, z });
        return finish('basket');
      }
      if (chainHeight > t.chainMaxHeight + 0.8) {
        if (!flewOver) {
          event('flyover');
          flewOver = true;
        }
      } else if (
        chains.distance <= (chainHeight < t.chainMinHeight ? 1.2 : t.chainRadius) &&
        contact !== 'metal'
      ) {
        // A high-speed cage hit kicks sideways; a grounded disc can strike the pole.
        const dx = x - hole.basket.x,
          dy = y - hole.basket.y,
          length = Math.hypot(dx, dy) || 1;
        x = q(hole.basket.x + (dx / length) * (t.chainRadius + 0.15));
        y = q(hole.basket.y + (dy / length) * (t.chainRadius + 0.15));
        vx = q((dx / length) * 0.7);
        vy = q((dy / length) * 0.7);
        z = q(Math.min(z, 1.2));
        lift = 0;
        deflected = true;
        contact = 'metal';
        event('metal');
      }
    }
    if (z <= 0) {
      const surface = surfaceAt(hole, { x, y });
      if (surface === 'water' || surface === 'bounds') {
        event(surface);
        if (recordFrames) frames.push({ x, y, z: 0 });
        return finish(surface);
      }
      const groundSpeed = Math.hypot(vx, vy);
      if (!skimming && !skipped && surface === 'hard' && groundSpeed >= t.skipSpeed) {
        skipped = true;
        deflected = true;
        lift = t.skipLift;
        z = 0.12;
        vx = q(vx * t.skipRetention);
        vy = q(vy * t.skipRetention);
        event('skip');
      } else {
        if (!skimming) event('land');
        skimming = true;
        const drag =
          surface === 'rough' ? t.roughDrag : surface === 'hard' ? t.hardDrag : t.grassDrag;
        vx = q(vx * drag);
        vy = q(vy * drag);
        if (groundSpeed <= t.restSpeed) {
          if (recordFrames) frames.push({ x, y, z: 0 });
          return finish(contact ?? surface);
        }
      }
    }
    if (recordFrames) frames.push({ x, y, z });
  }
  // All reachable shots settle before this bound. Never silently score a truncated flight.
  throw new Error('Flight exceeded ruleset bound');
}
export function initialChainRun(seed: string, startHole = 0): ChainRun {
  const hole = getChainHole(seed, startHole);
  return {
    seed,
    holeIndex: startHole,
    lie: { ...hole.tee },
    throwsLeft: CHAIN_TUNING.initialThrows,
    baskets: 0,
    aces: 0,
    shotsOnHole: 0,
    shots: 0,
    terminal: false,
  };
}
export function playChainShot(
  run: ChainRun,
  command: ChainShot,
  recordFrames = true,
  profile: ChainFlightProfile = 'standard',
): { state: ChainRun; flight: ChainFlight } {
  if (run.terminal || run.throwsLeft <= 0) throw new Error('Run has ended');
  const hole = getChainHole(run.seed, run.holeIndex);
  const flight = simulateChainShot(hole, run.lie, command, recordFrames, profile);
  const scored = flight.outcome === 'basket';
  const throwsLeft = run.throwsLeft - 1 + (scored ? CHAIN_TUNING.catchReward : 0);
  const holeIndex = run.holeIndex + Number(scored);
  const hazard = flight.outcome === 'water' || flight.outcome === 'bounds';
  const lie = scored ? getChainHole(run.seed, holeIndex).tee : hazard ? run.lie : flight.landing;
  return {
    flight,
    state: {
      ...run,
      holeIndex,
      lie: { ...lie },
      throwsLeft,
      baskets: run.baskets + Number(scored),
      aces: run.aces + Number(scored && run.shotsOnHole === 0),
      shots: run.shots + 1,
      shotsOnHole: scored ? 0 : run.shotsOnHole + 1,
      terminal: throwsLeft === 0,
    },
  };
}
export function replayChainShots(
  seed: string,
  commands: readonly ChainShot[],
  startHole = 0,
  profile: ChainFlightProfile = 'standard',
): ChainRun {
  let state = initialChainRun(seed, startHole);
  for (const command of commands) state = playChainShot(state, command, false, profile).state;
  return state;
}
