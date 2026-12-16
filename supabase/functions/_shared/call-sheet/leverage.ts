// DH Pro 5 only. Use installed assignments and the ball's actual hash to price
// the time and space available before the throw and after first contact.
import type { Assignment, Play } from "./book.ts";
import type { BoardState } from "./engineTypes.ts";
import { passSet, rushLandmarks, type LineSpot } from "./rushLane.ts";
import { hashY } from "./spatialGeometry.ts";
import { clamp, integer } from "./state.ts";

const length = (a: LineSpot, b: LineSpot) => Math.hypot(b[0] - a[0], b[1] - a[1]);

function clearance(set: LineSpot, a: LineSpot, b: LineSpot) {
  const x = b[0] - a[0], y = b[1] - a[1];
  const t = clamp(((set[0] - a[0]) * x + (set[1] - a[1]) * y) / (x * x + y * y || 1), 0, 1);
  return Math.hypot(set[0] - a[0] - t * x, set[1] - a[1] - t * y);
}

// A protector can pick up a blitzer or chip one engaged rusher. Assign him
// once, nearest lane first, including the rush's final leg toward the QB.
export function extraProtection(rush: Assignment[], blockers: Assignment[], release: LineSpot) {
  const pickups = new Map<Assignment, Assignment>();
  for (const blocker of blockers) {
    if (blocker.slot !== "B" && blocker.slot !== "Y") continue;
    const set = passSet(blocker);
    let nearest: Assignment | undefined;
    let distance = 1.9;
    for (const rusher of rush) {
      if (pickups.has(rusher)) continue;
      const { bend, end } = rushLandmarks(rusher);
      const gap = Math.min(clearance(set, bend, end), clearance(set, end, release));
      // Pick up a free second-level rush before helping a lineman.
      const priority = gap - (rusher.y > 2 ? 0.6 : 0);
      if (gap < 1.9 && priority < distance) {
        nearest = rusher;
        distance = priority;
      }
    }
    if (nearest) pickups.set(nearest, blocker);
  }
  return pickups;
}

// The pass rush moves toward the actual launch point. Long or wide drops also
// take longer to set up, so moving the quarterback cannot buy unlimited time.
export function pocketTravel(rusher: Assignment, release: LineSpot) {
  const { end } = rushLandmarks(rusher);
  return clamp((length(end, release) - 4) * 0.052, -0.14, 0.24);
}

export function setupTime(qb: Assignment, release: LineSpot) {
  const snap = Math.hypot(qb.x, qb.y);
  const drop = length([qb.y, qb.x], release);
  return clamp((snap - 5) * 0.033 + (drop - 2.2) * 0.083, -0.09, 1.25);
}

// A man defender's first steps determine his inside/outside leverage. An
// off-man cushion protects deep grass at the expense of underneath routes.
export function manDistance(a: Assignment, route: Assignment, depth: number, turn: number) {
  const stem = Math.abs(a.x - route.x);
  const angle = Math.abs(a.x + a.breakX - route.x - route.breakX);
  const cushion = a.y + a.depth;
  return stem * 0.43 + Math.max(0, a.y - 7) * 0.24 + angle * 0.21 +
    Math.max(0, cushion - depth - 2) * 0.23 + Math.max(0, depth - cushion - 6) * 0.13 + turn;
}

export interface Window {
  route: Assignment;
  depth: number;
  distance: number[];
}

// Respect occupied coverage. A defender assigned to a primary window cannot
// simultaneously bracket a different throw. One remaining safety or hook can
// travel to a second window, including carrying an inside vertical stem.
export function assignCoverage(windows: Window[], defenders: Assignment[]) {
  const available = new Set(defenders.map((_, i) => i));
  const primary = windows.map(() => -1);
  for (let n = 0; n < windows.length && available.size; n++) {
    let best = Infinity, target = -1, db = -1;
    for (let i = 0; i < windows.length; i++) {
      if (primary[i] !== -1) continue;
      for (const j of available) {
        if (windows[i].distance[j] < best) {
          best = windows[i].distance[j];
          target = i;
          db = j;
        }
      }
    }
    primary[target] = db;
    available.delete(db);
  }
  return windows.map(({ route, depth, distance }, i) => {
    const cover = primary[i] < 0 ? distance.indexOf(Math.min(...distance)) : primary[i];
    let helper = -1, help = 0;
    for (const j of available) {
      const a = defenders[j];
      if (["fit", "spy", "contain"].includes(a.task)) continue;
      const carries = depth > 10 && (a.task.startsWith("deep") || a.task === "quarter" ||
        (a.task === "hook" && Math.abs(route.x + route.breakX - a.x) < 5));
      const reach = carries ? 19 : 13;
      const grade = clamp(1 - distance[j] / reach, 0, 1);
      if (grade > help) { helper = j; help = grade; }
    }
    return { defender: defenders[cover], helper: defenders[helper], help };
  });
}

// A back attacking vertically arrives sooner. A slow-developing handoff can
// wait for a puller. Motion toward the called gap gives a running start.
export function carryLeverage(play: Play, carry: Assignment, lead: number) {
  const stride = clamp(carry.depth - 3, -5, 6);
  // On an interior draw the back must plant after crossing the formation.
  const momentum = play.motion === carry.slot ? Math.sign(carry.breakX) * play.direction || -0.5 : 0;
  return stride * (lead > 0.65 ? -0.024 : 0.041) + momentum * 0.19;
}

// The first missed tackle is not a fixed yardage award. Open-field pursuit
// starts at the lane, with less escape room against the short sideline.
export function openField(
  b: BoardState, lateral: number, speedEdge: number, support: Assignment[], roll: () => number,
) {
  const y = hashY(b) + b.direction * lateral;
  const room = clamp(Math.min(y, 53.3 - y) / 10, 0, 1);
  const pursuit = support.reduce((top, a) => Math.max(top,
    clamp((a.y + a.depth) / 14, 0, 1) / (1 + Math.abs(a.x + a.breakX - lateral) / 7)), 0);
  const escape = clamp(0.14 + speedEdge * 0.003 + room * 0.055 - pursuit * 0.13, 0.04, 0.32);
  const chase = 1 + speedEdge * 0.006 + room * 0.12 - pursuit * 0.18;
  const gain = roll() < escape ? 22 + Math.floor(80 * Math.pow(roll(), 2.8)) : integer(roll, 7, 18);
  return Math.round(gain * chase);
}

export function carrySeconds(
  b: BoardState, origin: LineSpot, lateral: number, gain: number, speed: number, setup: number,
) {
  const path = Math.hypot(clamp(gain, -b.yard, 100 - b.yard) - origin[0], lateral - origin[1]);
  return Math.round(setup + path / clamp(7.6 + (speed - 75) * 0.08, 5, 10));
}
