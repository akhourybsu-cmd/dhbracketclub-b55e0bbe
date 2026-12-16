// Football coordinates in yards, relative to the offense's line and the ball's hash.
import { assignmentPath, type Assignment, type Play } from "./book.ts";
import type { BoardState, Point, SnapGeometry, SnapEvent } from "./engineTypes.ts";
import { clamp, type SnapDecision } from "./state.ts";

const tidy = (n: number) => Math.round(n * 100) / 100;
const width = 53.3;
export const hashY = (b: BoardState) => width / 2 + (b.ballHash ?? 0) * 3.08;

function insideSidelines(lateral: number, b: BoardState) {
  const hash = hashY(b);
  return (clamp(hash + b.direction * lateral, 0.45, width - 0.45) - hash) * b.direction;
}

// A screen can meet a back behind scrimmage. The passer must still get
// deeper than the catch window. The authored drop affects distance and time.
export function releaseSpot(qb: Assignment, b: BoardState, catchDepth?: number): [number, number] {
  const depth = Math.min(-0.5, qb.y - 2.1 + clamp(qb.depth, -6, 2), (catchDepth ?? 0) - 0.75);
  return [tidy(Math.max(-b.yard - 9.5, depth)), tidy(insideSidelines(qb.x + qb.breakX + 0.65, b))];
}

interface RouteShape {
  points: Point[]; // elapsed fraction of route, depth, lateral offset
  length: number;
  turn: number; // cumulative change in direction, in half turns
  ready: number;
}

/** Time a receiver's actual chalk landmarks. A comeback travels past the mark and plants. */
export function routeShape(a: Assignment, b: BoardState): RouteShape {
  const points: Point[] = [];
  let length = 0,
    turn = 0;
  let heading: number | undefined;
  for (const [, lateral, depth] of assignmentPath(a)) {
    const x = clamp(depth, -b.yard, 100 - b.yard);
    const y = insideSidelines(lateral, b);
    if (points.length) {
      const last = points[points.length - 1];
      const dx = x - last[1],
        dy = y - last[2];
      const leg = Math.hypot(dx, dy);
      if (leg < 0.01) continue;
      length += leg;
      const nextHeading = Math.atan2(dy, dx);
      if (heading !== undefined) turn += Math.acos(clamp(Math.cos(nextHeading - heading), -1, 1)) / Math.PI;
      heading = nextHeading;
    }
    points.push([length, x, y]);
  }
  if (points.length === 1) points.push([1, points[0][1], points[0][2]]);
  else for (const p of points) p[0] /= length;
  return { points, length, turn, ready: 1.22 + length * 0.063 + turn * 0.23 };
}

/** Stop the pattern at the catch opportunity. Never draw a cut the player didn't reach. */
export function catchWindow(shape: RouteShape, pocketSeconds: number, variationYards: number): Point[] {
  const distanceLeft = Math.max(0, shape.ready - pocketSeconds) * 6.5 - variationYards;
  const fraction = clamp(1 - distanceLeft / Math.max(1, shape.length), 0.12, 1);
  const path: Point[] = [];
  for (let i = 0; i < shape.points.length; i++) {
    const [t, x, y] = shape.points[i];
    if (t >= fraction) {
      const prev = shape.points[i - 1];
      const ratio = (fraction - prev[0]) / (t - prev[0]);
      path.push([1, tidy(prev[1] + (x - prev[1]) * ratio), tidy(prev[2] + (y - prev[2]) * ratio)]);
      break;
    }
    path.push([tidy(t / fraction), tidy(x), tidy(y)]);
  }
  return path;
}

export function runLandmarks(
  carry: Assignment,
  contactYards: number,
  b: BoardState,
): NonNullable<SnapGeometry["run"]> {
  const lane = tidy(insideSidelines(carry.x + carry.breakX, b));
  const exchangeLateral = tidy(insideSidelines(carry.x * 0.52 + lane * 0.15, b));
  return {
    lane,
    exchange: [tidy(clamp(carry.y * 0.55, -4, -1)), exchangeLateral],
    contact: [
      clamp(contactYards, -b.yard, 100 - b.yard),
      tidy(exchangeLateral + (lane - exchangeLateral) * 0.85),
    ],
  };
}

/** A whistle at the boundary is a single spot shared by the clock, next hash and film. */
export function boundarySpot(b: BoardState, yards: number, localSide: number) {
  const towardHigh = localSide * b.direction > 0;
  const x = clamp(b.yard + yards, 0, 100);
  return {
    x: b.direction === 1 ? x : 100 - x,
    y: towardHigh ? width : 0,
    side: towardHigh ? ("far" as const) : ("near" as const),
  };
}

/** A catch in the middle or an interior run needs enough open field to reach a sideline. */
export function canReachBoundary(b: BoardState, startLateral: number, localSide: number, travel: number) {
  const fromY = hashY(b) + b.direction * startLateral;
  const sideline = boundarySpot(b, 0, localSide).y;
  return travel >= Math.abs(fromY - sideline);
}

export function resolveBoundary(
  e: SnapEvent,
  call: SnapDecision,
  attack: Play,
  escapeSide: number,
  forced: boolean,
  looseBall = false,
) {
  if (!call.outOfBounds) return;
  const b = e.before;
  const gain = call.yards ?? 0;
  // A dead ball in the end zone, a strip or a throwaway has a different ruling.
  if (
    (!(looseBall && call.outcome === "fumble") && !["run", "complete", "scramble"].includes(call.outcome)) ||
    b.yard + gain <= 0 ||
    b.yard + gain >= 100
  ) {
    call.outOfBounds = false;
    return;
  }
  const last = e.geometry?.route?.at(-1);
  const start =
    call.outcome === "complete"
      ? (last?.[2] ?? 0)
      : call.outcome === "run"
        ? (e.geometry?.run?.lane ?? 0)
        : 0;
  const toward = Math.sign(start) || (call.outcome === "scramble" ? escapeSide : attack.direction);
  // The gain is longitudinal. A runner taking a wide angle also covers lateral ground.
  const travel =
    call.outcome === "complete"
      ? 3 + 2.3 * Math.max(0, gain - (call.airYards ?? 0))
      : call.outcome === "run"
        ? 5 + 1.6 * Math.max(0, gain)
        : 5 + 2.2 * Math.max(0, gain);
  if (!forced && !canReachBoundary(b, start, toward, travel)) {
    call.outOfBounds = false;
    return;
  }
  (e.geometry ??= {}).exit = boundarySpot(b, gain, toward);
}

/** Compute the official scrimmage whistle once. Film and the next snap both use it.
 * A new drive changes the offense's direction but does not mirror a stadium hash. */
export function scrimmageSpot(e: SnapEvent, call: SnapDecision, attack: Play) {
  const b = e.before;
  const geometry = (e.geometry ??= {});
  if (!e.counted) return;
  const basis = call.outcome === "fumble" ? call.basis : call.outcome;
  const pass = geometry.pass;
  const rush = basis === "scramble" || basis === "run";
  const returns = call.outcome === "interception" || (call.outcome === "fumble" && call.lost);
  const gap = geometry.run?.lane ?? attack.assignments.find((a) => a.slot === "B")?.breakX ?? 0;
  const end = pass
    ? pass.touch[1]
    : rush
      ? gap + (Math.sign(gap) || 1) * Math.min(2, Math.abs(e.yards) / 5)
      : 0;
  const lateral = end + (returns ? Math.min(3, e.returnYards / 6) : 0);
  const spot = clamp(b.yard + e.yards - (returns ? e.returnYards : 0), 0, 100);
  geometry.dead = geometry.exit
    ? { x: geometry.exit.x, y: geometry.exit.y }
    : {
        x: b.direction === 1 ? spot : 100 - spot,
        y: tidy(clamp(hashY(b) + b.direction * lateral, 0.45, width - 0.45)),
      };
}

export function nextHash(e: SnapEvent, call: SnapDecision, special: boolean) {
  const { before: b, geometry } = e;
  if (call.touchback || (e.turnover && b.yard + e.yards >= 100)) return 0;
  if (special && !geometry?.dead) return 0;
  if (!geometry?.dead || !e.counted || ["incomplete", "spike", "throwaway", "kneel"].includes(e.outcome))
    return b.ballHash ?? 0;
  return Math.round(clamp((geometry.dead.y - width / 2) / 3.08, -1, 1) * 10000) / 10000;
}
