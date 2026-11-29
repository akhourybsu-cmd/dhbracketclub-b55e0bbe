import {
  movePuzzle,
  puzzleAreaIndex,
  puzzleNeighbor,
  PUZZLE_DIRECTIONS,
} from "./engine";
import type { PuzzleDirection, PuzzleRoom, PuzzleState } from "./types";

/** Walk to a visible tile. Pushes, pickups and passage entries are deliberate decisions. */
export function planPuzzleWalk(
  room: PuzzleRoom,
  start: PuzzleState,
  target: number,
): PuzzleDirection[] | null {
  if (
    start.status !== "playing" ||
    !Number.isInteger(target) ||
    puzzleAreaIndex(target) !== puzzleAreaIndex(start.player)
  ) return null;
  if (target === start.player) return [];

  const visited = new Set([start.player]);
  const queue: { state: PuzzleState; path: PuzzleDirection[] }[] = [
    { state: start, path: [] },
  ];
  for (let i = 0; i < queue.length; i++) {
    const { state, path } = queue[i];
    for (const direction of PUZZLE_DIRECTIONS) {
      const entry = puzzleNeighbor(room, state.player, direction);
      if (entry === null || visited.has(entry)) continue;
      const next = movePuzzle(room, state, direction);
      if (!next.moved || next.pushed) continue;
      const steps = [...path, direction];
      if (entry === target) return steps;
      if (
        next.state.player !== entry ||
        next.state.status === "solved" ||
        next.state.collected.length !== state.collected.length ||
        next.state.keys?.length !== state.keys?.length
      ) continue;
      visited.add(entry);
      queue.push({ state: next.state, path: steps });
    }
  }
  return null;
}
