import { cleanup, fireEvent, render, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RunePuzzleBoard } from "@/components/runedelve/RunePuzzleBoard";
import { initialPuzzleState, movePuzzle } from "@/lib/runedelve/puzzles/engine";
import { PUZZLE_ROOMS } from "@/lib/runedelve/puzzles/rooms";
import type { PuzzleRoom } from "@/lib/runedelve/puzzles/types";

const iceRoom: PuzzleRoom = {
  ...PUZZLE_ROOMS[0],
  start: 12,
  walls: [6],
  stones: [{ id: "ember", color: "red", cell: 13 }],
  sigils: [{ color: "red", cell: 16 }],
  ice: [14, 15],
};
afterEach(cleanup);

function tile(board: HTMLElement, row: number, col: number) {
  return within(board).getByRole("button", { name: new RegExp(`^Row ${row}, column ${col}:`) });
}

describe("chamber board affordances", () => {
  it("previews legal pushes and where an ice slide stops, then shows the restored seal", () => {
    const state = initialPuzzleState(iceRoom);
    const props = { room: iceRoom, state, avatar: "mage" as const, onDirection: vi.fn(), motionPaused: true };
    const view = render(<RunePuzzleBoard {...props} />);
    const board = view.getByTestId("puzzle-board");
    expect(tile(board, 2, 1)).not.toHaveClass("is-neighbor");
    expect(tile(board, 3, 2)).toHaveAttribute("data-push-direction", "right");
    expect(tile(board, 3, 5)).toHaveAccessibleName(/Ember slide landing/);
    expect(tile(board, 3, 4)).not.toHaveAttribute("data-slide-landing");
    const after = movePuzzle(iceRoom, state, "right").state;
    view.rerender(<RunePuzzleBoard {...props} state={after} />);
    expect(tile(board, 3, 5)).toHaveAccessibleName(/Ember sigil, restored/);
    expect(tile(board, 3, 5).querySelector('[data-restored="true"]')).toBeInTheDocument();
    expect(tile(board, 4, 5)).toHaveAccessibleName(/restored portal/);
  });

  it("keeps the required rune visible under a wrong stone and omits impossible push cues", () => {
    const room: PuzzleRoom = { ...iceRoom, sigils: [{ color: "blue", cell: 13 }], walls: [14] };
    const view = render(<RunePuzzleBoard room={room} state={initialPuzzleState(room)} avatar="mage" onDirection={vi.fn()} />);
    const stone = tile(view.getByTestId("puzzle-board"), 3, 2);
    expect(stone).toHaveAccessibleName(/Aether sigil, Ember runestone, different sigil underneath/);
    expect(stone.querySelector('.rp-socket-mark[data-color="blue"]')).toBeInTheDocument();
    expect(stone).not.toHaveClass("is-neighbor");
    expect(stone).not.toHaveAttribute("data-push-direction");
  });

  it("distinguishes a nearby push from a walking destination and disables both inputs on request", () => {
    const walk = vi.fn(), direction = vi.fn();
    const props = { room: iceRoom, state: initialPuzzleState(iceRoom), avatar: "rogue" as const,
      walkTarget: 21, onDistantTap: walk, onDirection: direction };
    const view = render(<RunePuzzleBoard {...props} />);
    const board = view.getByTestId("puzzle-board");
    const destination = tile(board, 4, 4), adjacentStone = tile(board, 3, 2);
    expect(destination).toHaveAccessibleName(/walking destination/);
    fireEvent.click(destination);
    fireEvent.click(adjacentStone);
    fireEvent.click(board.querySelector('[data-puzzle-player="true"]')!);
    expect(walk.mock.calls).toEqual([[21], [iceRoom.start]]);
    expect(direction.mock.calls).toEqual([["right"]]);
    view.rerender(<RunePuzzleBoard {...props} disabled />);
    fireEvent.click(destination);
    fireEvent.click(adjacentStone);
    expect(walk).toHaveBeenCalledTimes(2);
    expect(direction).toHaveBeenCalledTimes(1);
  });
});
