import type { Play } from "../../../supabase/functions/_shared/call-sheet/book";

export const lanes = [
  ["left", "Left", -6],
  ["middle", "Middle", 0],
  ["right", "Right", 6],
] as const;

export function aimRun(play: Play, lane: string): Play {
  const target = lanes.find(([key]) => key === lane);
  if (!target || play.kind !== "run") return play;
  return {
    ...play,
    assignments: play.assignments.map((a) =>
      a.task === "carry" ? { ...a, breakX: Math.max(-26, Math.min(26, target[2] - a.x)) } : a,
    ),
  };
}
