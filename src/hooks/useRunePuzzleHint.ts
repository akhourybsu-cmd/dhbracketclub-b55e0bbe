import { useCallback, useEffect, useRef, useState } from "react";
import { puzzleStateKey, solvePuzzle } from "@/lib/runedelve/puzzles/solver";
import {
  initialPuzzleState,
  MAX_PUZZLE_ACTIONS,
  movePuzzle,
} from "@/lib/runedelve/puzzles/engine";
import type {
  PuzzleDirection,
  PuzzleRoom,
  PuzzleSolveResult,
  PuzzleState,
} from "@/lib/runedelve/puzzles/types";

/** A hint is a suggestion, never an automatic input or a paid advantage. */
export function useRunePuzzleHint(room: PuzzleRoom) {
  const worker = useRef<Worker | null>(null);
  const sequence = useRef(0);
  const fallbackTimer = useRef<number>();
  const [busy, setBusy] = useState(false);
  const [direction, setDirection] = useState<PuzzleDirection | null>(null);
  const [message, setMessage] = useState("");
  const [deadEnd, setDeadEnd] = useState(false);
  const invalidate = useCallback(() => {
    sequence.current++;
    window.clearTimeout(fallbackTimer.current);
    worker.current?.terminate();
    worker.current = null;
  }, []);
  const accept = useCallback((id: number, result?: PuzzleSolveResult) => {
    if (sequence.current !== id) return;
    setBusy(false);
    setDeadEnd(result?.status === "unsolvable");
    const next = result?.status === "solved" ? result.actions[0] : null;
    setDirection(next ?? null);
    setMessage(
      next
        ? `Try moving ${next}.`
        : result?.status === "unsolvable"
          ? "There’s no route to the portal from here. Try undoing a move."
          : "No hint found yet. Try a different approach.",
    );
  }, []);
  useEffect(() => invalidate, [room.id, room.version, invalidate]);
  const clear = useCallback(() => {
    invalidate();
    setDirection(null);
    setMessage("");
    setBusy(false);
    setDeadEnd(false);
  }, [invalidate]);
  const request = useCallback(
    (state: PuzzleState) => {
      if (state.status !== "playing") return;
      invalidate();
      const id = sequence.current;
      setBusy(true);
      setDeadEnd(false);
      setDirection(null);
      setMessage("Finding a way through…");
      // An authored solution prefix can supply a verified next step without
      // searching. It remains a suggestion; the board never moves itself.
      const currentKey = puzzleStateKey(state);
      let canonical = initialPuzzleState(room);
      for (const [index, action] of room.solution.entries()) {
        if (
          state.moves + room.solution.length - index <= MAX_PUZZLE_ACTIONS &&
          puzzleStateKey(canonical) === currentKey
        ) {
          accept(id, {
            status: "solved",
            actions: [action],
            pushes: 0,
            explored: 0,
          });
          return;
        }
        const moved = movePuzzle(room, canonical, action);
        if (!moved.moved) break;
        canonical = moved.state;
      }
      const fallback = () => {
        fallbackTimer.current = window.setTimeout(() => {
          try {
            accept(id, solvePuzzle(room, state, {
              maxStates: 12_000,
              preferTreasure: true,
            }));
          } catch {
            accept(id);
          }
        }, 20);
      };
      try {
        const next = new Worker(
          new URL("../lib/runedelve/puzzles/hint.worker.ts", import.meta.url),
          { type: "module" },
        );
        worker.current = next;
        next.onmessage = (
          event: MessageEvent<{ id: number; result?: PuzzleSolveResult }>,
        ) => {
          if (worker.current !== next || event.data.id !== id) return;
          next.terminate();
          worker.current = null;
          accept(id, event.data.result);
        };
        next.onerror = () => {
          if (worker.current !== next) return;
          next.terminate();
          worker.current = null;
          fallback();
        };
        next.postMessage({ id, room, state });
      } catch {
        worker.current?.terminate();
        worker.current = null;
        fallback();
      }
    },
    [room, accept, invalidate],
  );
  return { busy, direction, message, deadEnd, clear, request };
}
