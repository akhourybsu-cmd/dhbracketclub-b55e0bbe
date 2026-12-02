import { BookOpen, Check, ChevronRight, ClipboardList, Film, Users } from "lucide-react";
import { useId } from "react";
import type { franchiseReadiness } from "@/lib/callSheet/franchiseSetup";

type Readiness = ReturnType<typeof franchiseReadiness>;
export type SeasonStop = "roster" | "book" | "sheet" | "film";

const stops = [
  {
    id: "roster",
    label: "Roster",
    icon: Users,
    instruction: "Build a player from scratch or generate one to edit. Sign 53 players and dress 48.",
  },
  {
    id: "book",
    label: "Playbook",
    icon: BookOpen,
    instruction:
      "Draw a play or generate one to edit. Add at least one run, one pass and one defensive call.",
  },
  {
    id: "sheet",
    label: "Call sheet",
    icon: ClipboardList,
    instruction:
      "Choose your opening calls and split six practice periods. Review the sheet, then lock it for kickoff.",
  },
  {
    id: "film",
    label: "Game film",
    icon: Film,
    instruction:
      "Once both coaches lock their sheets, the game runs even while you’re away. Watch the film, then scout next week’s opponent.",
  },
] as const;

export function FirstSeasonRoute({
  expanded = false,
  readiness,
  sheetLocked,
  filmReady,
  onVisit,
  follow = (visit) => visit(),
}: {
  expanded?: boolean;
  readiness?: Readiness;
  sheetLocked?: boolean;
  filmReady?: boolean;
  onVisit?: Partial<Record<SeasonStop, () => void>>;
  follow?: (visit: () => void) => void;
}) {
  const groupId = useId();
  const covered = readiness && Object.values(readiness.calls).filter((n) => n > 0).length;
  const current = !readiness
    ? undefined
    : !readiness.rosterReady
      ? "roster"
      : !readiness.bookReady
        ? "book"
        : sheetLocked
          ? "film"
          : "sheet";
  const done = {
    roster: readiness?.rosterReady,
    book: readiness?.bookReady,
    sheet: sheetLocked,
    film: false,
  };
  const counts = {
    roster:
      readiness &&
      (readiness.signed < 53 ? `${readiness.signed}/53 signed` : `${readiness.dressed}/48 dressed`),
    book: readiness && `${covered}/3 types`,
    sheet: sheetLocked ? "Locked" : readiness && !onVisit?.sheet ? "At matchup" : undefined,
    film: filmReady ? "Ready" : undefined,
  };
  const quotas = readiness && {
    roster: readiness.signed < 53 ? [readiness.signed, 53] : [readiness.dressed, 48],
    book: [covered ?? 0, 3],
  };
  return (
    <ol
      className={expanded ? "csf-coach-guide" : "csf-coach-route"}
      aria-label={expanded ? "How a season works" : "Season setup progress"}
    >
      {stops.map(({ id, label, icon: Icon, instruction }) => {
        const visit = onVisit?.[id];
        const quota = quotas && (id === "book" || id === "roster") ? quotas[id] : null;
        const stop = (
          <>
            <span className="csf-route-icon" aria-hidden="true">
              {done[id] ? <Check size={15} /> : <Icon size={16} />}
            </span>
            <span className="csf-route-copy">
              <strong>{label}</strong>
              <span id={groupId + id}>
                {counts[id] && <small>{counts[id]}</small>}
                {quota && (
                  <span className="csf-route-meter" aria-hidden="true">
                    <i style={{ transform: `scaleX(${Math.min(1, quota[0] / quota[1])})` }} />
                  </span>
                )}
                {done[id] && <span className="sr-only">, complete</span>}
                {expanded && <span className="csf-route-instruction">{instruction}</span>}
              </span>
            </span>
            {expanded && visit && <ChevronRight className="csf-route-arrow" size={15} aria-hidden="true" />}
          </>
        );
        return (
          <li key={id} data-done={done[id] || undefined} aria-current={current === id ? "step" : undefined}>
            {visit ? (
              <button
                type="button"
                className="csf-route-stop"
                aria-label={`Open ${label.toLowerCase()}`}
                aria-describedby={groupId + id}
                onClick={() => follow(visit)}
              >
                {stop}
              </button>
            ) : (
              <div className="csf-route-stop">{stop}</div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
