import { useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  DoorOpen,
  KeyRound,
  LockKeyhole,
  Orbit,
} from "lucide-react";
import { RuneChamberMap } from "@/components/runedelve/RuneChamberMap";
import { useRuneJourneySaves } from "@/hooks/useRuneJourneySaves";
import { useAuth } from "@/contexts/AuthContext";
import { useRunePuzzleProgress } from "@/hooks/useRunePuzzles";
import { PUZZLE_CHAPTERS, PUZZLE_ROOMS } from "@/lib/runedelve/puzzles/rooms";
import {
  PuzzleChapterArt,
  PuzzleDataState,
  PuzzleStars,
} from "@/components/runedelve/RunePuzzleChrome";
import { puzzleRoomHref } from "@/lib/runedelve/puzzles/links";

import "@/components/runedelve/runeJourney.css";

export default function RunePuzzleJourneyPage() {
  const query = useRunePuzzleProgress();
  const { user } = useAuth();
  const [selection, setSelection] = useState<{ userId?: string; chapter: number } | null>(null);
  const saves = useRuneJourneySaves(user?.id, query.data?.unlocked ?? 0);
  if (query.isLoading)
    return <PuzzleDataState retry={() => void query.refetch()} />;
  if (query.isError || !query.data)
    return <PuzzleDataState error retry={() => void query.refetch()} />;
  const progress = query.data;
  const frontier = PUZZLE_CHAPTERS.find((entry) => progress.unlocked <= entry.lastRoom) ?? PUZZLE_CHAPTERS[PUZZLE_CHAPTERS.length - 1];
  const chapter = selection && selection.userId === user?.id
    ? selection.chapter
    : saves[0]?.room.chapter ?? frontier.id;
  const meta = PUZZLE_CHAPTERS.find((entry) => entry.id === chapter)!;
  const rooms = PUZZLE_ROOMS.filter((room) => room.chapter === chapter);
  const records = new Map(progress.records.map((record) => [record.room_id, record]));
  const cleared = rooms.filter((room) => records.get(room.id)?.definition_version === room.version).length;
  return (
    <section
      className="rd-screen rp-screen rp-journey"
      data-testid="puzzle-journey"
    >
      <header className="rp-heading">
        <div>
          <p className="rp-eyebrow">THE JOURNEY</p>
          <h1>Chambers of the Hollow</h1>
        </div>
        <span className="rp-total-stars">
          ✦ {progress.stars}/{PUZZLE_ROOMS.length * 3}
        </span>
      </header>
      <nav className="rp-chapter-tabs" aria-label="Puzzle chapters">
        {PUZZLE_CHAPTERS.map((item) => (
          <button
            type="button"
            key={item.id}
            aria-pressed={chapter === item.id}
            onClick={() => setSelection({ userId: user?.id, chapter: item.id })}
          >
            <span>0{item.id}</span>
            {item.title}
          </button>
        ))}
      </nav>
      <PuzzleChapterArt chapter={chapter} className="rp-journey-banner">
        <div>
          <p className="rp-eyebrow">CHAPTER {String(chapter).padStart(2, "0")} <span className="rp-banner-record">{cleared} / {rooms.length} restored</span></p>
          <h2>{meta.title}</h2>
          <p>{meta.subtitle}</p>
        </div>
      </PuzzleChapterArt>
      <div className="rp-room-grid rd-motion-collection" key={chapter}>
        {rooms.map((room) => {
          const candidate = records.get(room.id);
          const record = candidate?.definition_version === room.version ? candidate : undefined;
          const locked = room.order > progress.unlocked;
          const save = saves.find((entry) => entry.room.id === room.id);
          const next = !locked && room.order === progress.unlocked && !record;
          const action = save ? (save.pending ? "Finish save" : "Resume") : next ? "Next" : "";
          const content = (
            <>
              <span className="rp-room-number">
                {locked ? (
                  <LockKeyhole size={18} />
                ) : (
                  String(room.order).padStart(2, "0")
                )}
              </span>
              <RuneChamberMap room={room} />
              <b>{room.title}</b>
              {(room.areas?.length ?? 1) > 1 && (
                <small className="rp-room-detail">
                  <DoorOpen aria-hidden="true" />
                  {room.areas!.length} rooms
                  {room.keys?.length ? (
                    <KeyRound aria-hidden="true" />
                  ) : room.passages?.some(
                      (passage) => passage.kind === "rift",
                    ) ? (
                    <Orbit aria-hidden="true" />
                  ) : null}
                </small>
              )}
              <PuzzleStars
                count={record?.stars ?? 0}
                label={`${room.title} mastery`}
              />
              {action && (
                <span className="rp-room-current" id={`action-${room.id}`}>
                  {action} <ArrowRight size={11} />
                </span>
              )}
            </>
          );
          return locked ? (
            <button
              type="button"
              key={room.id}
              className="rp-room-card is-locked"
              disabled
              aria-label={`Chamber ${room.order}: ${room.title}. Locked.`}
            >
              {content}
            </button>
          ) : (
            <Link
              key={room.id}
              to={puzzleRoomHref(room)}
              className={`rp-room-card rd-btn-juice${action ? " is-current" : ""}`}
              aria-describedby={action ? `action-${room.id}` : undefined}
              aria-current={next ? "step" : undefined}
              aria-label={`Enter chamber ${room.order}: ${room.title}`}
            >
              {content}
            </Link>
          );
        })}
      </div>
      {meta.firstRoom > progress.unlocked && (
        <p className="rp-journey-note">Clear chamber {meta.firstRoom - 1} to enter {meta.title}.</p>
      )}
    </section>
  );
}
