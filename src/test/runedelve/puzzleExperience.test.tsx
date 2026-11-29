import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  PuzzleCompletionReceipt,
  PuzzleProgress,
  PuzzleRoom,
} from "@/lib/runedelve/puzzles/types";
import RunePuzzlePlayPage from "@/pages/RunePuzzlePlayPage";
import RunePuzzleHomePage from "@/pages/RunePuzzleHomePage";
import RunePuzzleJourneyPage from "@/pages/RunePuzzleJourneyPage";
import RunePuzzleGuidePage from "@/pages/RunePuzzleGuidePage";
import {
  puzzleCheckpointKey,
  writePuzzleCheckpoint,
} from "@/lib/runedelve/puzzles/checkpoint";

const fixture = vi.hoisted(() => ({
  userId: "alice",
  error: false,
  loading: false,
  refetch: vi.fn(),
  complete: vi.fn(),
  audio: vi.fn(),
  avatar: vi.fn(),
  progress: {
    unlocked: 1,
    completed: 0,
    stars: 0,
    avatar: "warrior",
    records: [],
  } as PuzzleProgress,
  room: {
    id: "ember-01",
    version: 1,
    order: 1,
    chapter: 1,
    title: "First Light",
    lesson: "Push the blue stone onto its sigil.",
    mechanic: "runes",
    width: 6,
    height: 6,
    walls: [
      0, 1, 2, 3, 4, 5, 6, 11, 12, 17, 18, 23, 24, 29, 30, 31, 32, 33, 34, 35,
    ],
    start: 13,
    exit: 8,
    stones: [{ id: "a", color: "blue", cell: 14 }],
    sigils: [{ color: "blue", cell: 15 }],
    plates: [],
    gates: [],
    ice: [],
    treasures: [14],
    parPushes: 1,
    solution: ["right", "up"],
  } as PuzzleRoom,
  adventure: {
    id: "galleries-01",
    version: 1,
    order: 19,
    chapter: 4,
    title: "The Hidden Library",
    lesson: "Carry a discovery between rooms.",
    mechanic: "passages",
    width: 6,
    height: 6,
    areas: [
      { id: "courtyard", title: "Courtyard" },
      { id: "library", title: "Secret Library" },
    ],
    walls: [
      0, 1, 2, 3, 4, 5, 6, 11, 12, 17, 18, 23, 24, 29, 30, 31, 32, 33, 34, 35,
    ].flatMap((cell) => [cell, cell + 36]),
    start: 13,
    exit: 46,
    stones: [{ id: "a", color: "blue", cell: 14 }],
    sigils: [{ color: "blue", cell: 15 }],
    plates: [],
    gates: [],
    ice: [],
    treasures: [14],
    passages: [{ a: 22, b: 43 }],
    keys: [{ color: "blue", cell: 44 }],
    doors: [{ color: "blue", cell: 45 }],
    parPushes: 1,
    solution: [
      "right",
      "up",
      "right",
      "right",
      "down",
      "down",
      "right",
      "right",
      "right",
    ],
  } as PuzzleRoom,
}));
vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: { id: fixture.userId } }),
}));
vi.mock("@/hooks/useRunePuzzles", () => ({
  useRunePuzzleProgress: () => ({
    data: fixture.error ? null : fixture.progress,
    isLoading: fixture.loading,
    isError: fixture.error,
    refetch: fixture.refetch,
  }),
  useCompleteRunePuzzle: () => ({ mutateAsync: fixture.complete }),
  useSelectRunePuzzleAvatar: () => ({ mutateAsync: fixture.avatar }),
}));
vi.mock("@/lib/runedelve/puzzles/rooms", () => ({
  PUZZLE_ROOMS: [
    fixture.room,
    { ...fixture.room, id: "ember-02", order: 2, title: "The Second Seal" },
    { ...fixture.room, id: "ember-03", order: 3, title: "The First Trial" },
    {
      ...fixture.room,
      id: "ember-04",
      order: 4,
      title: "Beyond the Threshold",
    },
    fixture.adventure,
  ],
  getPuzzleRoom: (id: string) =>
    id === "ember-01"
      ? fixture.room
      : id === "ember-02"
        ? { ...fixture.room, id, order: 2, title: "The Second Seal" }
        : id === "ember-03"
          ? { ...fixture.room, id, order: 3, title: "The First Trial" }
          : id === "ember-04"
            ? { ...fixture.room, id, order: 4, title: "Beyond the Threshold" }
            : id === fixture.adventure.id
              ? fixture.adventure
              : undefined,
  PUZZLE_CHAPTERS: [
    {
      id: 1,
      title: "Ember Caves",
      subtitle: "Restore the sigils.",
      mechanic: "runes",
      firstRoom: 1,
      lastRoom: 6,
    },
    {
      id: 2,
      title: "Crystal Hollow",
      subtitle: "Open a passage.",
      mechanic: "gates",
      firstRoom: 7,
      lastRoom: 12,
    },
    {
      id: 3,
      title: "Shattered Vault",
      subtitle: "Read the ice.",
      mechanic: "ice",
      firstRoom: 13,
      lastRoom: 18,
    },
    {
      id: 4,
      title: "Sunken Galleries",
      subtitle: "Discover connected rooms.",
      mechanic: "passages",
      firstRoom: 19,
      lastRoom: 24,
    },
    {
      id: 5,
      title: "Verdant Keep",
      subtitle: "Bring discoveries back.",
      mechanic: "keys",
      firstRoom: 25,
      lastRoom: 30,
    },
    {
      id: 6,
      title: "Astral Observatory",
      subtitle: "Find another approach.",
      mechanic: "rifts",
      firstRoom: 31,
      lastRoom: 36,
    },
  ],
}));
vi.mock("@/hooks/useRuneDelveSfx", () => ({
  useRuneDelveSfx: () => ({ play: fixture.audio }),
}));
vi.mock("@/components/runedelve/RuneArtwork", () => ({
  RuneHeroArt: ({ cls }: { cls: string }) => (
    <span aria-hidden="true">{cls}</span>
  ),
  RuneEnemyArt: () => <span>Guardian</span>,
  RUNE_PORTAL_ART: "/portal.webp",
}));

const receipt = (requestId: string): PuzzleCompletionReceipt => ({
  requestId,
  roomId: "ember-01",
  definitionVersion: 1,
  stars: 3,
  starsGained: 3,
  pushes: 1,
  moves: 2,
  treasureCollected: true,
  firstClear: true,
  unlocked: 2,
  progress: { ...fixture.progress, stars: 3, completed: 1, unlocked: 2 },
});
function mount(route = "/rune-delve/chamber/ember-01") {
  return render(
    <MemoryRouter
      initialEntries={[route]}
      future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
    >
      <Routes>
        <Route path="/rune-delve" element={<RunePuzzleHomePage />} />
        <Route path="/rune-delve/journey" element={<RunePuzzleJourneyPage />} />
        <Route path="/rune-delve/guide" element={<RunePuzzleGuidePage />} />
        <Route
          path="/rune-delve/chamber/:roomId"
          element={<RunePuzzlePlayPage />}
        />
      </Routes>
    </MemoryRouter>,
  );
}
function move(key: string) {
  fireEvent.keyDown(window, { key });
}
function pointer(
  target: Element,
  type: "pointerdown" | "pointerup" | "pointercancel",
  x: number,
  y: number,
  pointerId = 1,
) {
  fireEvent(
    target,
    Object.assign(new Event(type, { bubbles: true }), {
      isPrimary: true,
      button: 0,
      pointerId,
      clientX: x,
      clientY: y,
    }),
  );
}
beforeEach(() => {
  vi.clearAllMocks();
  fixture.userId = "alice";
  fixture.error = false;
  fixture.loading = false;
  fixture.progress = {
    unlocked: 1,
    completed: 0,
    stars: 0,
    avatar: "warrior",
    records: [],
  };
  localStorage.clear();
  fixture.complete.mockImplementation(({ requestId }: { requestId: string }) =>
    Promise.resolve(receipt(requestId)),
  );
  fixture.avatar.mockResolvedValue(fixture.progress);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("Rune Delve spatial journey UI", () => {
  it("keeps the Solo choice when an explicit tutorial replay reloads while a fresh replay starts guided", () => {
    function CurrentLocation() {
      const location = useLocation();
      return (
        <output data-testid="test-location">
          {location.pathname}
          {location.search}
        </output>
      );
    }
    const replay = (route: string) =>
      render(
        <MemoryRouter
          initialEntries={[route]}
          future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
        >
          <Routes>
            <Route
              path="/rune-delve/chamber/:roomId"
              element={<RunePuzzlePlayPage />}
            />
          </Routes>
          <CurrentLocation />
        </MemoryRouter>,
      );
    const page = replay("/rune-delve/chamber/ember-01?tutorial=1");
    move("ArrowRight");
    fireEvent.click(screen.getByRole("button", { name: "Try on my own" }));
    const reloadRoute = screen.getByTestId("test-location").textContent!;
    expect(reloadRoute).toBe(
      "/rune-delve/chamber/ember-01?tutorial=1&guidance=off",
    );
    expect(
      screen
        .getByTestId("puzzle-board")
        .querySelector('[data-puzzle-player="true"]'),
    ).toHaveAttribute("data-puzzle-cell", "14");
    page.unmount();
    const resumed = replay(reloadRoute);
    expect(screen.getByTestId("puzzle-play")).toHaveAttribute(
      "data-guidance",
      "off",
    );
    expect(screen.queryByTestId("puzzle-coach")).toBeNull();
    expect(
      screen
        .getByTestId("puzzle-board")
        .querySelector('[data-puzzle-player="true"]'),
    ).toHaveAttribute("data-puzzle-cell", "14");
    resumed.unmount();
    replay("/rune-delve/chamber/ember-01?tutorial=1");
    expect(screen.getByTestId("puzzle-play")).toHaveAttribute(
      "data-guidance",
      "on",
    );
    expect(screen.getByTestId("puzzle-coach")).toBeVisible();
  });

  it("hands off Learn to Practice to Trial and graduates only after the third server confirmation", async () => {
    let confirmTrial!: () => void;
    fixture.complete.mockImplementation(
      ({ requestId, roomId }: { requestId: string; roomId: string }) => {
        const order = Number(roomId.slice(-2));
        const result = {
          ...receipt(requestId),
          roomId,
          unlocked: order + 1,
          progress: {
            ...fixture.progress,
            unlocked: order + 1,
            completed: order,
            stars: order * 3,
            records: [
              ...fixture.progress.records,
              {
                room_id: roomId,
                definition_version: 1,
                stars: 3,
                best_moves: 2,
                best_pushes: 1,
                treasure_collected: true,
              },
            ],
          },
        };
        const confirm = () => {
          fixture.progress = result.progress;
          return result;
        };
        return order === 3
          ? new Promise<PuzzleCompletionReceipt>((resolve) => {
              confirmTrial = () => resolve(confirm());
            })
          : Promise.resolve(confirm());
      },
    );
    mount();
    expect(screen.getByTestId("puzzle-tutorial-phase")).toHaveTextContent(
      "Learn 1/3",
    );
    move("ArrowRight");
    move("ArrowUp");
    fireEvent.click(
      await screen.findByRole("link", { name: "Enter the next chamber" }),
    );
    expect(screen.getByTestId("puzzle-tutorial-phase")).toHaveTextContent(
      "Practice 2/3",
    );
    expect(screen.getByTestId("puzzle-coach")).toHaveAttribute(
      "data-coach-phase",
      "practice",
    );
    expect(document.querySelectorAll(".rp-tile.is-coached")).toHaveLength(0);
    move("ArrowRight");
    move("ArrowUp");
    fireEvent.click(
      await screen.findByRole("link", { name: "Enter the next chamber" }),
    );
    expect(screen.getByTestId("puzzle-tutorial-phase")).toHaveTextContent(
      "Trial 3/3",
    );
    expect(screen.getByTestId("puzzle-coach")).toBeVisible();
    move("ArrowRight");
    expect(screen.queryByTestId("puzzle-coach")).toBeNull();
    move("ArrowUp");
    await screen.findByRole("button", { name: "Saving…" });
    expect(
      screen.queryByRole("heading", { name: "Tutorial complete" }),
    ).toBeNull();
    await act(async () => {
      confirmTrial();
    });
    expect(
      await screen.findByRole("heading", { name: "Tutorial complete" }),
    ).toBeVisible();
    expect(fixture.progress.records).toHaveLength(3);
    expect(screen.getByTestId("puzzle-tutorial-phase")).toHaveTextContent(
      "Trial 3/3",
    );
    fireEvent.click(
      screen.getByRole("link", { name: "Enter the next chamber" }),
    );
    expect(screen.getByTestId("puzzle-play")).toHaveAttribute(
      "data-room",
      "ember-04",
    );
    expect(screen.getByTestId("puzzle-play")).toHaveAttribute(
      "data-tutorial-phase",
      "none",
    );
    expect(screen.queryByTestId("puzzle-coach")).toBeNull();
  });

  it("lets a delver play solo, restore guidance through Help and keeps the preference account-scoped", () => {
    const page = mount();
    fireEvent.click(screen.getByRole("button", { name: "Try on my own" }));
    expect(screen.getByTestId("puzzle-play")).toHaveAttribute(
      "data-guidance",
      "off",
    );
    expect(screen.queryByTestId("puzzle-coach")).toBeNull();
    expect(
      screen.getByRole("button", { name: "Restart chamber" }),
    ).toBeEnabled();
    expect(screen.getByRole("button", { name: "Show a hint" })).toBeEnabled();
    page.unmount();
    const own = mount();
    expect(screen.getByTestId("puzzle-play")).toHaveAttribute(
      "data-guidance",
      "off",
    );
    fireEvent.click(screen.getByRole("button", { name: "Puzzle rules" }));
    fireEvent.click(screen.getByRole("button", { name: "Turn guidance on" }));
    fireEvent.click(
      screen.getByRole("button", { name: "Back to the chamber" }),
    );
    expect(screen.getByTestId("puzzle-coach")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Try on my own" }));
    own.unmount();
    fixture.userId = "bob";
    mount();
    expect(screen.getByTestId("puzzle-play")).toHaveAttribute(
      "data-guidance",
      "on",
    );
  });

  it("replays training for a veteran in a separate checkpoint without resetting mastery or trapping the main journey", async () => {
    fixture.progress = {
      ...fixture.progress,
      unlocked: 19,
      completed: 18,
      stars: 42,
      records: [1, 2, 3].map((order) => ({
        room_id: `ember-0${order}`,
        definition_version: 1,
        stars: 3,
        best_moves: 2,
        best_pushes: 1,
        treasure_collected: true,
      })),
    };
    writePuzzleCheckpoint("alice", fixture.room, { actions: ["right"] });
    const normalSave = localStorage.getItem(
      puzzleCheckpointKey("alice", "ember-01", 1),
    );
    fixture.complete.mockImplementation(
      ({ requestId, roomId }: { requestId: string; roomId: string }) =>
        Promise.resolve({
          ...receipt(requestId),
          roomId,
          starsGained: 0,
          firstClear: false,
          unlocked: 19,
          progress: fixture.progress,
        }),
    );
    const page = mount("/rune-delve/guide");
    fireEvent.click(screen.getByRole("link", { name: "Replay tutorial" }));
    expect(screen.getByTestId("puzzle-play")).toHaveAttribute(
      "data-tutorial-replay",
      "true",
    );
    expect(screen.getByTestId("puzzle-coach")).toBeVisible();
    expect(
      screen
        .getByTestId("puzzle-board")
        .querySelector('[data-puzzle-player="true"]'),
    ).toHaveAttribute("data-puzzle-cell", "13");
    for (let order = 1; order <= 3; order++) {
      move("ArrowRight");
      move("ArrowUp");
      const next = await screen.findByRole("link", {
        name: order < 3 ? "Enter the next chamber" : "Continue your journey",
      });
      if (order < 3)
        expect(next).toHaveAttribute(
          "href",
          `/rune-delve/chamber/ember-0${order + 1}?tutorial=1`,
        );
      fireEvent.click(next);
    }
    expect(screen.getByTestId("puzzle-play")).toHaveAttribute(
      "data-room",
      "galleries-01",
    );
    expect(screen.getByTestId("puzzle-play")).toHaveAttribute(
      "data-tutorial-replay",
      "false",
    );
    expect(fixture.progress.stars).toBe(42);
    expect(
      localStorage.getItem(puzzleCheckpointKey("alice", "ember-01", 1)),
    ).toBe(normalSave);
    page.unmount();
  });

  it("teaches through the live board and updates its cue after a real push and undo", () => {
    mount();
    expect(screen.getByTestId("puzzle-coach")).toHaveAttribute(
      "data-coach-step",
      "first-step",
    );
    expect(document.querySelectorAll(".rp-tile.is-coached")).toHaveLength(1);
    expect(document.querySelector(".rp-tile.is-coached")).toHaveAttribute(
      "data-puzzle-cell",
      "14",
    );
    move("ArrowRight");
    expect(screen.getByTestId("puzzle-coach")).toHaveAttribute(
      "data-coach-step",
      "first-exit",
    );
    expect(document.querySelector(".rp-tile.is-coached")).toHaveAttribute(
      "data-puzzle-cell",
      "8",
    );
    fireEvent.click(screen.getByRole("button", { name: "Undo last step" }));
    expect(screen.getByTestId("puzzle-coach")).toHaveAttribute(
      "data-coach-step",
      "first-step",
    );
  });

  it("discovers rooms on foot, keeps the map read-only and preserves keys across checkpoints", () => {
    fixture.progress.unlocked = 19;
    let page = mount("/rune-delve/chamber/galleries-01");
    const board = () => screen.getByTestId("puzzle-board");
    const player = () => board().querySelector('[data-puzzle-player="true"]');
    expect(board()).toHaveAttribute("data-area-index", "0");
    expect(screen.queryByText("Secret Library")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Open chamber map" }));
    const map = screen.getByRole("dialog", { name: "Chamber map" });
    const undiscovered = map.querySelector('[data-map-area="1"]')!;
    expect(undiscovered).toHaveAttribute("data-discovered", "false");
    expect(undiscovered).toHaveTextContent("Uncharted room");
    expect(map.querySelectorAll("article button, article a")).toHaveLength(0);
    fireEvent.click(undiscovered);
    move("ArrowRight");
    expect(player()).toHaveAttribute("data-puzzle-cell", "13");
    fireEvent.click(
      screen.getByRole("button", { name: "Return to exploration" }),
    );

    for (const key of [
      "ArrowRight",
      "ArrowUp",
      "ArrowRight",
      "ArrowRight",
      "ArrowDown",
      "ArrowDown",
    ])
      move(key);
    expect(board()).toHaveAttribute("data-area-index", "1");
    expect(player()).toHaveAttribute("data-puzzle-cell", "43");
    expect(board().querySelectorAll("[data-puzzle-cell]")).toHaveLength(36);
    expect(board().querySelector('[data-puzzle-cell="0"]')).toBeNull();
    expect(board().querySelector('[data-puzzle-cell="71"]')).not.toBeNull();
    expect(screen.getByTestId("puzzle-play")).toHaveAttribute(
      "data-puzzle-visited",
      "0,1",
    );
    expect(
      screen.getByRole("heading", { name: "Secret Library" }),
    ).toBeVisible();
    expect(board().querySelector('[data-puzzle-cell="45"]')).toHaveAttribute(
      "data-door-open",
      "false",
    );
    fireEvent.click(board().querySelector('[data-puzzle-cell="44"]')!);
    expect(player()).toHaveAttribute("data-puzzle-cell", "44");
    expect(screen.getByTestId("puzzle-play")).toHaveAttribute(
      "data-puzzle-keys",
      "blue",
    );
    expect(board().querySelector('[data-puzzle-cell="45"]')).toHaveAttribute(
      "data-door-open",
      "true",
    );
    expect(screen.getByText("Key discovered")).toBeVisible();
    page.unmount();
    page = mount("/rune-delve/chamber/galleries-01");
    expect(player()).toHaveAttribute("data-puzzle-cell", "44");
    expect(screen.getByTestId("puzzle-play")).toHaveAttribute(
      "data-puzzle-keys",
      "blue",
    );
    expect(screen.queryByText("Key discovered")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Open chamber map" }));
    expect(
      screen
        .getByRole("dialog", { name: "Chamber map" })
        .querySelector('[data-map-area="1"]'),
    ).toHaveTextContent("Secret Library");
    fireEvent.click(
      screen.getByRole("button", { name: "Return to exploration" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Undo last step" }));
    expect(player()).toHaveAttribute("data-puzzle-cell", "43");
    expect(screen.getByTestId("puzzle-play")).toHaveAttribute(
      "data-puzzle-keys",
      "",
    );
    fireEvent.click(screen.getByRole("button", { name: "Undo last step" }));
    expect(board()).toHaveAttribute("data-area-index", "0");
    expect(player()).toHaveAttribute("data-puzzle-cell", "16");
    expect(board().querySelector('[data-puzzle-cell="15"]')).toHaveAttribute(
      "data-puzzle-stone",
      "blue",
    );
    fireEvent.click(screen.getByRole("button", { name: "Restart chamber" }));
    expect(player()).toHaveAttribute("data-puzzle-cell", "13");
    expect(board().querySelector('[data-puzzle-cell="14"]')).toHaveAttribute(
      "data-puzzle-stone",
      "blue",
    );
    expect(screen.getByTestId("puzzle-play")).toHaveAttribute(
      "data-puzzle-visited",
      "0",
    );
  });

  it("resumes the most recently played accessible chamber and marks its map tile", () => {
    fixture.progress.unlocked = 19;
    const now = Date.now();
    writePuzzleCheckpoint("alice", fixture.room, { actions: ["right"] }, now - 100);
    writePuzzleCheckpoint("alice", fixture.adventure, { actions: [] }, now);
    writePuzzleCheckpoint("bob", fixture.adventure, { actions: ["right"] }, now);
    writePuzzleCheckpoint("alice:tutorial", fixture.adventure, { actions: ["right"] }, now);
    const home = mount("/rune-delve");
    expect(screen.getByRole("link", { name: /Resume chamber.*First Light.*1 move/ })).toHaveAttribute(
      "href", "/rune-delve/chamber/ember-01",
    );
    home.unmount();
    mount("/rune-delve/journey");
    expect(screen.getByRole("button", { name: /Ember Caves/ })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("link", { name: "Enter chamber 1: First Light" })).toHaveAccessibleDescription("Resume");
  });

  it("offers to finish saving a solved room before returning to another unfinished route", () => {
    fixture.progress.unlocked = 19;
    const now = Date.now();
    writePuzzleCheckpoint("alice", fixture.room, {
      actions: fixture.room.solution,
      requestId: "aaaaaaaa-1111-2222-3333-bbbbbbbbbbbb",
    }, now - 100);
    writePuzzleCheckpoint("alice", fixture.adventure, { actions: ["right"] }, now);
    mount("/rune-delve");
    expect(screen.getByRole("link", { name: /Finish saving chamber.*First Light/ })).toHaveAttribute(
      "href", "/rune-delve/chamber/ember-01",
    );
  });

  it("offers six chapter choices and opens the chapter at the unlocked frontier", () => {
    fixture.progress.unlocked = 19;
    mount("/rune-delve/journey");
    const chapters = screen.getByRole("navigation", {
      name: "Puzzle chapters",
    });
    expect(chapters.querySelectorAll("button")).toHaveLength(6);
    expect(
      screen.getByRole("button", { name: /Sunken Galleries/ }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.getByRole("link", {
        name: "Enter chamber 19: The Hidden Library",
      }),
    ).toHaveTextContent("2 rooms");
    fireEvent.click(screen.getByRole("button", { name: /Astral Observatory/ }));
    expect(
      screen.getByRole("button", { name: /Astral Observatory/ }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.getByRole("heading", { name: "Astral Observatory" }),
    ).toBeVisible();
  });

  it("moves, pushes, undoes and restarts through production controls while invalid moves cost nothing", () => {
    mount();
    const board = screen.getByTestId("puzzle-board");
    expect(board.querySelector('[data-puzzle-player="true"]')).toHaveAttribute(
      "data-puzzle-cell",
      "13",
    );
    fireEvent.click(board.querySelector('[data-puzzle-cell="12"]')!);
    expect(screen.getByText("Stone wall. Find another way.")).toBeVisible();
    expect(fixture.audio).not.toHaveBeenCalled();
    expect(
      screen.getByRole("button", { name: "Undo last step" }),
    ).toBeDisabled();
    fireEvent.click(board.querySelector('[data-puzzle-cell="14"]')!);
    expect(board.querySelector('[data-puzzle-player="true"]')).toHaveAttribute(
      "data-puzzle-cell",
      "14",
    );
    expect(board.querySelector('[data-puzzle-stone="blue"]')).toHaveAttribute(
      "data-puzzle-cell",
      "15",
    );
    fireEvent.click(screen.getByRole("button", { name: "Undo last step" }));
    expect(board.querySelector('[data-puzzle-stone="blue"]')).toHaveAttribute(
      "data-puzzle-cell",
      "14",
    );
    move("ArrowRight");
    fireEvent.click(screen.getByRole("button", { name: "Restart chamber" }));
    expect(board.querySelector('[data-puzzle-player="true"]')).toHaveAttribute(
      "data-puzzle-cell",
      "13",
    );
    expect(fixture.complete).not.toHaveBeenCalled();
    expect(
      JSON.parse(
        localStorage.getItem(puzzleCheckpointKey("alice", "ember-01", 1))!,
      ).actions,
    ).toEqual([]);
  });

  it("accepts a swipe followed by a tap without waiting for compatibility clicks or applying them twice", () => {
    mount();
    const board = screen.getByTestId("puzzle-board");
    const cell = (index: number) =>
      board.querySelector(`[data-puzzle-cell="${index}"]`)!;
    pointer(cell(13), "pointerdown", 100, 100);
    pointer(cell(13), "pointerup", 145, 100);
    expect(board.querySelector('[data-puzzle-player="true"]')).toHaveAttribute(
      "data-puzzle-cell",
      "14",
    );
    pointer(cell(20), "pointerdown", 100, 140, 2);
    pointer(cell(20), "pointerup", 100, 140, 2);
    expect(board.querySelector('[data-puzzle-player="true"]')).toHaveAttribute(
      "data-puzzle-cell",
      "20",
    );
    // A delayed compatibility click from the swipe could target the tile above
    // the delver after the next tap. It must not turn into an extra move.
    fireEvent.click(cell(14), { detail: 1 });
    fireEvent.click(cell(20), { detail: 1 });
    expect(board.querySelector('[data-puzzle-player="true"]')).toHaveAttribute(
      "data-puzzle-cell",
      "20",
    );
    pointer(cell(19), "pointerdown", 55, 140, 3);
    pointer(cell(19), "pointerup", 55, 140, 3);
    expect(
      JSON.parse(
        localStorage.getItem(puzzleCheckpointKey("alice", "ember-01", 1))!,
      ).actions,
    ).toEqual(["right", "down", "left"]);
  });

  it("ignores canceled gestures and gaps, taps the starting tile, and preserves assistive activation", () => {
    mount();
    const board = screen.getByTestId("puzzle-board");
    const cell = (index: number) =>
      board.querySelector(`[data-puzzle-cell="${index}"]`)!;
    pointer(cell(14), "pointerdown", 100, 100);
    pointer(cell(14), "pointercancel", 100, 100);
    pointer(cell(14), "pointerup", 100, 100);
    pointer(board, "pointerdown", 120, 120, 2);
    pointer(cell(14), "pointerup", 120, 120, 2);
    pointer(cell(14), "pointerdown", 100, 100, 3);
    pointer(cell(14), "pointerup", 100, 100, 4);
    expect(board.querySelector('[data-puzzle-player="true"]')).toHaveAttribute(
      "data-puzzle-cell",
      "13",
    );
    pointer(cell(14), "pointerdown", 100, 100, 5);
    pointer(cell(20), "pointerup", 105, 110, 5);
    expect(board.querySelector('[data-puzzle-player="true"]')).toHaveAttribute(
      "data-puzzle-cell",
      "14",
    );
    fireEvent.click(cell(13), { detail: 0 });
    expect(board.querySelector('[data-puzzle-player="true"]')).toHaveAttribute(
      "data-puzzle-cell",
      "13",
    );
    expect(
      JSON.parse(
        localStorage.getItem(puzzleCheckpointKey("alice", "ember-01", 1))!,
      ).actions,
    ).toEqual(["right", "left"]);
  });

  it("commits rapid inputs in order and retains the exact terminal UUID/actions when save retries", async () => {
    fixture.complete.mockRejectedValueOnce(
      new Error("Signal lost. Try again."),
    );
    mount();
    act(() => {
      move("ArrowRight");
      move("ArrowUp");
    });
    await screen.findByRole("button", { name: "Retry save" });
    expect(fixture.complete).toHaveBeenCalledTimes(1);
    const sent = fixture.complete.mock.calls[0][0];
    expect(fixture.audio.mock.calls.some((call) => call[0] === "victory")).toBe(
      false,
    );
    expect(sent.actions).toEqual(["right", "up"]);
    expect(sent.requestId).toMatch(/^[\da-f-]{36}$/);
    const pending = JSON.parse(
      localStorage.getItem(puzzleCheckpointKey("alice", "ember-01", 1))!,
    );
    expect(pending.requestId).toBe(sent.requestId);
    move("ArrowLeft");
    expect(fixture.complete).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Retry save" }));
    await screen.findByRole("link", { name: "Enter the next chamber" });
    expect(fixture.complete.mock.calls[1][0]).toEqual(sent);
    expect(
      fixture.audio.mock.calls.filter((call) => call[0] === "victory"),
    ).toHaveLength(1);
    expect(
      localStorage.getItem(puzzleCheckpointKey("alice", "ember-01", 1)),
    ).toBeNull();
    expect(
      screen.getByLabelText("Saved best mastery: 3 of 3 stars"),
    ).toBeVisible();
    expect(
      screen.getByRole("link", { name: "Enter the next chamber" }),
    ).toHaveAttribute("href", "/rune-delve/chamber/ember-02");
  });

  it("restores a canonical pending route and does not let a late Alice receipt change Bob's board", async () => {
    let resolve!: (value: PuzzleCompletionReceipt) => void;
    fixture.complete.mockImplementationOnce(
      () =>
        new Promise((done) => {
          resolve = done;
        }),
    );
    const page = mount();
    move("ArrowRight");
    move("ArrowUp");
    await waitFor(() => expect(fixture.complete).toHaveBeenCalledTimes(1));
    const requestId = fixture.complete.mock.calls[0][0].requestId;
    page.unmount();
    fixture.userId = "bob";
    mount();
    await act(async () => {
      resolve(receipt(requestId));
    });
    expect(
      screen.queryByRole("dialog", { name: "Chamber restored" }),
    ).toBeNull();
    expect(
      screen
        .getByTestId("puzzle-board")
        .querySelector('[data-puzzle-player="true"]'),
    ).toHaveAttribute("data-puzzle-cell", "13");
    expect(
      localStorage.getItem(puzzleCheckpointKey("alice", "ember-01", 1)),
    ).not.toBeNull();
  });

  it("resumes a partial board and reuses its saved receipt identity after a failed terminal save", async () => {
    fixture.complete.mockRejectedValueOnce(new Error("Offline"));
    let page = mount();
    move("ArrowRight");
    page.unmount();
    page = mount();
    expect(
      screen
        .getByTestId("puzzle-board")
        .querySelector('[data-puzzle-player="true"]'),
    ).toHaveAttribute("data-puzzle-cell", "14");
    move("ArrowUp");
    await screen.findByRole("button", { name: "Retry save" });
    const first = fixture.complete.mock.calls[0][0];
    page.unmount();
    mount();
    await screen.findByRole("link", { name: "Enter the next chamber" });
    expect(fixture.complete).toHaveBeenCalledTimes(2);
    expect(fixture.complete.mock.calls[1][0]).toEqual(first);
    expect(
      localStorage.getItem(puzzleCheckpointKey("alice", "ember-01", 1)),
    ).toBeNull();
  });

  it("keeps movement out of open dialogs and obtains a hint without taking the move", async () => {
    mount();
    fireEvent.click(screen.getByRole("button", { name: "Puzzle rules" }));
    move("ArrowRight");
    expect(
      screen
        .getByTestId("puzzle-board")
        .querySelector('[data-puzzle-player="true"]'),
    ).toHaveAttribute("data-puzzle-cell", "13");
    fireEvent.click(
      screen.getByRole("button", { name: "Back to the chamber" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Show a hint" }));
    await screen.findByText("Try moving right.");
    expect(
      screen
        .getByTestId("puzzle-board")
        .querySelector('[data-puzzle-player="true"]'),
    ).toHaveAttribute("data-puzzle-cell", "13");
    move("ArrowRight");
    expect(screen.queryByText("Try moving right.")).toBeNull();
  });

  it("rewinds a proven dead end to before the last push and preserves the earlier route", async () => {
    mount("/rune-delve/chamber/ember-01");
    move("ArrowRight"); // Correctly seated on the sigil.
    move("ArrowRight"); // Against the east wall, beyond recovery.
    move("ArrowDown");
    const board = screen.getByTestId("puzzle-board");
    expect(board.querySelector('[data-puzzle-stone="blue"]')).toHaveAttribute("data-puzzle-cell", "16");

    fireEvent.click(screen.getByRole("button", { name: "Show a hint" }));
    const rewind = await screen.findByRole("button", { name: "Undo last push and subsequent steps" });
    expect(board.querySelector('[data-puzzle-player="true"]')).toHaveAttribute("data-puzzle-cell", "21");
    fireEvent.click(rewind);

    expect(board.querySelector('[data-puzzle-player="true"]')).toHaveAttribute("data-puzzle-cell", "14");
    expect(board.querySelector('[data-puzzle-stone="blue"]')).toHaveAttribute("data-puzzle-cell", "15");
    expect(screen.getByRole("button", { name: "Show a hint" })).toBeEnabled();
    const saveKey = puzzleCheckpointKey("alice", fixture.room.id, fixture.room.version);
    expect(JSON.parse(localStorage.getItem(saveKey)!).actions).toEqual(["right"]);
  });

  it("keeps a failed avatar selection open and leaves the saved appearance intact", async () => {
    fixture.avatar.mockRejectedValueOnce(
      new Error("Could not save your delver."),
    );
    mount("/rune-delve");
    fireEvent.click(
      screen.getByRole("button", { name: "Choose delver appearance" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Mage" }));
    expect(
      await screen.findByText("Could not save your delver."),
    ).toBeVisible();
    expect(screen.getByRole("button", { name: "Warrior" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(
      screen.getByRole("dialog", { name: "Choose your delver" }),
    ).toBeVisible();
  });

  it("discards pending appearance controls across account changes, including switching back", async () => {
    let resolveOldSelection!: (progress: PuzzleProgress) => void;
    fixture.avatar.mockImplementationOnce(
      () =>
        new Promise<PuzzleProgress>((resolve) => {
          resolveOldSelection = resolve;
        }),
    );
    const home = () => (
      <MemoryRouter
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <RunePuzzleHomePage />
      </MemoryRouter>
    );
    const page = render(home());
    fireEvent.click(
      screen.getByRole("button", { name: "Choose delver appearance" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Mage" }));
    expect(screen.getByRole("button", { name: "Warrior" })).toBeDisabled();

    fixture.userId = "bob";
    page.rerender(home());
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(
      screen.getByRole("button", { name: "Choose delver appearance" }),
    );
    expect(screen.getByRole("button", { name: "Mage" })).toBeEnabled();

    fixture.userId = "alice";
    page.rerender(home());
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(
      screen.getByRole("button", { name: "Choose delver appearance" }),
    );
    await act(async () => {
      resolveOldSelection(fixture.progress);
    });
    expect(
      screen.getByRole("dialog", { name: "Choose your delver" }),
    ).toBeVisible();
    expect(screen.getByRole("button", { name: "Mage" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Warrior" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("does not present a loading failure as a fresh unlocked journey", () => {
    fixture.error = true;
    mount("/rune-delve/journey");
    expect(screen.getByText("The dungeon lost your signal")).toBeVisible();
    expect(screen.queryByRole("link", { name: /Enter chamber/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(fixture.refetch).toHaveBeenCalledTimes(1);
  });

  it("shows earned stars and keeps later chamber entry locked", () => {
    fixture.progress.records = [
      {
        room_id: "ember-01",
        definition_version: 1,
        stars: 2,
        best_pushes: 1,
        best_moves: 2,
        treasure_collected: false,
      },
    ];
    mount("/rune-delve/journey");
    expect(
      screen.getByLabelText("First Light mastery: 2 of 3 stars"),
    ).toBeVisible();
    expect(
      screen.getByRole("button", {
        name: "Chamber 2: The Second Seal. Locked.",
      }),
    ).toBeDisabled();
    expect(
      screen.getByRole("link", { name: "Enter chamber 1: First Light" }),
    ).toHaveAttribute("href", "/rune-delve/chamber/ember-01");
  });
});
