// Offensive coordinates in yards. The rush and the blocker set are the same
// landmarks used by the pocket contest and by both players on the film.
import type { Assignment } from "./book.ts";

export type LineSpot = [depth: number, split: number];

export function passSet(blocker: Assignment): LineSpot {
  const back = blocker.slot === "B";
  const depth = back ? -3 : blocker.slot === "Y" ? -1.7 : -1.25;
  const split = blocker.x + blocker.breakX;
  return [depth + Math.max(-2, Math.min(1, blocker.depth)), back ? split * 0.7 : split];
}

export function rushLandmarks(rusher: Assignment): { bend: LineSpot; end: LineSpot } {
  return {
    bend: [rusher.y + rusher.depth * 0.45, rusher.x + rusher.breakX * 0.25],
    end: [rusher.y + rusher.depth, rusher.x + rusher.breakX],
  };
}

export function protectionContest(rusher: Assignment, blockers: Assignment[]) {
  const { bend, end } = rushLandmarks(rusher);
  let blocker = blockers[0], distance = Infinity;
  let engagement: LineSpot = bend;
  let crossings = 0;
  for (const candidate of blockers) {
    const set = passSet(candidate);
    // The first leg is the get-off; a looping stunt attacks its gap on the
    // second leg. Measure the nearest point of that leg to each real pass set.
    const dy = end[0] - bend[0];
    const dx = end[1] - bend[1];
    const fraction = Math.max(0, Math.min(1, (
      (set[0] - bend[0]) * dy + (set[1] - bend[1]) * dx
    ) / (dy * dy + dx * dx || 1)));
    const depth = bend[0] + dy * fraction;
    const split = bend[1] + dx * fraction;
    const separation = Math.hypot(depth - set[0], split - set[1]);
    if (separation <= 1.65) crossings++;
    if (separation < distance) {
      distance = separation;
      engagement = [depth, split];
      blocker = candidate;
    }
  }
  const travel = Math.hypot(rusher.breakX * 0.25, rusher.depth * 0.45)
    + Math.hypot(rusher.breakX * 0.75, rusher.depth * 0.55);
  // An uncovered edge gains time; a long loop or a second crossed blocker
  // costs time. Reference a normal four-yard get-off and a single pass set.
  const delay = Math.max(-0.38, Math.min(0.8,
    (travel - 4.6) * 0.035 + Math.max(0, crossings - 1) * 0.075
    - Math.min(4, Math.max(0, distance - 1)) * 0.09 + Math.max(0, end[0] + 2) * 0.045,
  ));
  return { rusher, blocker, engagement, engaged: distance <= 2.2, delay };
}
