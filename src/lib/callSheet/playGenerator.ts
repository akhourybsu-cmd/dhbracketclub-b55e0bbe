import {
  formations,
  isRoute,
  mirrorPlay,
  setFormation,
  setProtection,
  setRoute,
  starterBook,
  type Play,
  type Route,
} from "../../../supabase/functions/_shared/call-sheet/book";

const concepts = starterBook().plays;
type Draw = () => number;

function pick<T>(choices: readonly T[], draw: Draw): T {
  return choices[Math.floor(draw() * choices.length)];
}
function between(low: number, high: number, draw: Draw) {
  return low + Math.floor(draw() * (high - low + 1));
}
function toLandmark(origin: number, target: number) {
  return Math.max(-26, -26 - origin, Math.min(26, 26 - origin, target - origin));
}

const routeDepths: Record<Route, readonly [number, number]> = {
  flat: [1, 4],
  out: [4, 9],
  slant: [3, 6],
  cross: [6, 12],
  seam: [13, 22],
  go: [19, 28],
  curl: [7, 13],
  corner: [10, 18],
  screen: [-2, 0],
};

function drawPass(base: Play, draw: Draw): Play {
  // Keep the featured receiver and the high/low combination. The backside
  // receiver can work a different release, and the back may stay in to block.
  let play = setProtection(base, base.family === "screen" ? 5 : pick([5, 5, 6, 7], draw));
  const releases = play.assignments.filter((a) => ["X", "Z"].includes(a.slot) && a.read > 1);
  const receiver = pick(releases, draw);
  play = setRoute(play, receiver.slot, pick(["slant", "go", "out", "curl", "cross"] as const, draw));
  return {
    ...play,
    assignments: play.assignments.map((a) => {
      if (!isRoute(a.task)) return a;
      const [low, high] = routeDepths[a.task];
      return { ...a, depth: between(low, high, draw) };
    }),
  };
}

function drawRun(play: Play, draw: Draw): Play {
  const outside = ["outside zone", "pin pull"].includes(play.family);
  const hole = outside ? between(7, 11, draw) : between(0, 4, draw);
  return {
    ...play,
    assignments: play.assignments.map((a) => {
      if (a.task === "carry" || a.task === "lead" || a.task === "pull") {
        return { ...a, breakX: toLandmark(a.x, hole), depth: between(1, 4, draw) - a.y };
      }
      if (a.task === "block") {
        const step = outside ? between(1, 3, draw) : between(-1, 1, draw);
        return { ...a, depth: between(1, 3, draw), breakX: toLandmark(a.x, a.x + step) };
      }
      return a;
    }),
  };
}

function drawCoverage(play: Play, draw: Draw): Play {
  return {
    ...play,
    assignments: play.assignments.map((a) => {
      const boundary = Math.sign(a.x);
      if (a.task === "rush") {
        return { ...a, depth: -between(3, 6, draw), breakX: -boundary * between(1, 3, draw) };
      }
      const deep = a.task.startsWith("deep") || a.task === "quarter";
      const depth = deep
        ? between(9, 16, draw)
        : a.task === "spy"
          ? between(0, 2, draw)
          : between(2, 7, draw);
      const drift = a.task === "flat" ? boundary * between(2, 5, draw) : between(-2, 2, draw);
      return { ...a, depth, breakX: toLandmark(a.x, a.x + drift) };
    }),
  };
}

/** Produces an editable suggestion. Only the coach's normal save installs it. */
export function generatePlay(
  kind: Play["kind"],
  id: string,
  previousConcept?: string,
  draw: Draw = Math.random,
): Play {
  const concept = pick(
    concepts.filter((p) => p.kind === kind && p.templateId !== previousConcept),
    draw,
  );
  const aligned = setFormation(concept, pick(formations[concept.unit], draw));
  const variant =
    kind === "run"
      ? drawRun(aligned, draw)
      : kind === "pass"
        ? drawPass(aligned, draw)
        : drawCoverage(aligned, draw);
  const play = draw() < 0.5 ? mirrorPlay(variant) : variant;
  const side = play.direction < 0 ? "Left" : "Right";
  const signal = pick(["Blue", "Gold", "Red", "White", "Green", "Silver"], draw);
  return { ...play, id, name: `${signal} ${play.name} ${side}`, revision: 1, favorite: false };
}
