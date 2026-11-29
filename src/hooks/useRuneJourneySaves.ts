import { useEffect, useState } from "react";
import { readPuzzleCheckpoint } from "@/lib/runedelve/puzzles/checkpoint";
import { replayPuzzle } from "@/lib/runedelve/puzzles/engine";
import { PUZZLE_ROOMS } from "@/lib/runedelve/puzzles/rooms";

function readSaves(userId: string, unlocked: number) {
  const saves = PUZZLE_ROOMS.flatMap((room) => {
    if (room.order > unlocked) return [];
    const save = readPuzzleCheckpoint(userId, room);
    if (!save?.actions.length) return [];
    const pending = !!save.requestId &&
      replayPuzzle(room, save.actions).state.status === "solved";
    return [{ room, moves: save.actions.length, savedAt: save.savedAt, pending }];
  });
  return saves.sort((a, b) =>
    Number(b.pending) - Number(a.pending) || b.savedAt - a.savedAt,
  );
}

/** Use the same versioned, account-specific checkpoints that the board restores. */
export function useRuneJourneySaves(userId: string | undefined, unlocked: number) {
  const [snapshot, setSnapshot] = useState<{
    userId: string;
    unlocked: number;
    saves: ReturnType<typeof readSaves>;
  }>();
  useEffect(() => {
    if (!userId || unlocked < 1) return;
    const refresh = () => setSnapshot({ userId, unlocked, saves: readSaves(userId, unlocked) });
    const prefix = `rd-puzzle:v1:${encodeURIComponent(userId)}:`;
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key.startsWith(prefix)) refresh();
    };
    refresh();
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [userId, unlocked]);

  return snapshot && snapshot.userId === userId && snapshot.unlocked === unlocked
    ? snapshot.saves
    : [];
}
