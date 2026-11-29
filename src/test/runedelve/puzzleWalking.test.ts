import { describe, expect, it } from "vitest";
import { initialPuzzleState, movePuzzle, replayPuzzle } from "@/lib/runedelve/puzzles/engine";
import { PUZZLE_ROOMS } from "@/lib/runedelve/puzzles/rooms";
import type { PuzzleRoom } from "@/lib/runedelve/puzzles/types";
import { planPuzzleWalk } from "@/lib/runedelve/puzzles/walking";

const first = PUZZLE_ROOMS[0];
const corridor = (overrides: Partial<PuzzleRoom> = {}): PuzzleRoom => ({
  ...first,
  walls: Array.from({ length: 36 }, (_, i) => i).filter((i) => i < 7 || i > 10),
  stones: [],
  sigils: [],
  treasures: [],
  exit: 10,
  ...overrides,
});

describe("tap-to-walk", () => {
  it("finds a shortest walking route around a stone with only replayable inputs", () => {
    const start = initialPuzzleState(first);
    const path = planPuzzleWalk(first, start, 16)!;
    expect(path).toHaveLength(4);
    const replay = replayPuzzle(first, path);
    expect(replay.valid).toBe(true);
    expect(replay.state).toMatchObject({ player: 16, moves: 4, pushes: 0, stones: start.stones });
    expect(start).toEqual(initialPuzzleState(first));
  });
  it("leaves inaccessible tiles, walls, and distant pushes to the player", () => {
    const room = corridor({ stones: [{ id: "block", cell: 8, color: "red" }] });
    const state = initialPuzzleState(room);
    for (const target of [0, 8, 9, 36, -1, NaN, 7.1]) {
      expect(planPuzzleWalk(room, state, target)).toBeNull();
    }
    expect(planPuzzleWalk(room, state, 7)).toEqual([]);
    expect(movePuzzle(room, state, "right").pushed).toBe(true);
  });
  it.each(["key", "cache", "exit", "passage"] as const)("only chooses a %s when it was tapped", (feature) => {
    const room = corridor({
      keys: feature === "key" ? [{ cell: 8, color: "gold" }] : [],
      treasures: feature === "cache" ? [8] : [],
      exit: feature === "exit" ? 8 : 10,
      passages: feature === "passage" ? [{ a: 8, b: 10, kind: "rift" }] : [],
    });
    const start = initialPuzzleState(room);
    expect(planPuzzleWalk(room, start, 9)).toBeNull();
    expect(planPuzzleWalk(room, start, 8)).toEqual(["right"]);
    const stepped = movePuzzle(room, start, "right").state;
    if (feature === "exit") expect(planPuzzleWalk(room, stepped, 9)).toBeNull();
    if (feature === "passage") expect(stepped.player).toBe(10);
    if (feature === "cache" || feature === "key") {
      const backAtStart = movePuzzle(room, stepped, "left").state;
      expect(planPuzzleWalk(room, backAtStart, 9)).toEqual(["right", "right"]);
    }
  });
  it("respects pressure plate timing and locked doors", () => {
    const room = corridor({ plates: [8], gates: [9] });
    expect(planPuzzleWalk(room, initialPuzzleState(room), 9)).toEqual(["right", "right"]);
    const locked = corridor({ doors: [{ cell: 8, color: "gold" }] });
    expect(planPuzzleWalk(locked, initialPuzzleState(locked), 9)).toBeNull();
  });
});
