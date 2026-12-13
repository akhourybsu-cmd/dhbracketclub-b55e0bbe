import { Play as TraceIcon } from "lucide-react";
import {
  assignmentPath,
  isRoute,
  routes,
  setCoverageShell,
  setRoute,
  type Assignment,
  type Play,
  type Shell,
} from "../../../supabase/functions/_shared/call-sheet/book";
import { CallMark } from "./PlayIndex";
import { PlayDiagram } from "./PlayDiagram";
import { aimRun, lanes } from "./runLane";

// Fit the actual assignment, including the sideline clamp and the player's side of the field,
// into each key. A shared minimum span keeps a flat visibly shorter than a deep out.
function PathKey({ assignment }: { assignment: Assignment }) {
  const path = assignmentPath(assignment);
  const xs = path.map(([, x]) => x);
  const ys = path.map(([, , y]) => y);
  const xMid = (Math.max(...xs) + Math.min(...xs)) / 2;
  const yMid = (Math.max(...ys) + Math.min(...ys)) / 2;
  const scale = 20 / Math.max(9, Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  const points = path.map(([, x, y]) => [15 + (x - xMid) * scale, 15 - (y - yMid) * scale]);
  const [endX, endY] = points[points.length - 1];
  const previous = points.slice().reverse().find(([x, y]) => x !== endX || y !== endY);
  return (
    <svg viewBox="0 0 30 30" aria-hidden="true" width="28" height="28">
      <circle cx={points[0][0]} cy={points[0][1]} r="2.6" fill="currentColor" />
      <polyline points={points.map(([x, y]) => x + "," + y).join(" ")} strokeWidth="2" stroke="currentColor"
        strokeLinecap="round" strokeLinejoin="round" fill="none" />
      {previous && (
        <path d="M-4 -3L2 0L-4 3Z" fill="currentColor"
          transform={`translate(${endX} ${endY}) rotate(${Math.atan2(endY - previous[1], endX - previous[0]) * 180 / Math.PI})`} />
      )}
    </svg>
  );
}

const shells: [Shell, string][] = [
  ["man", "Man"], ["cover2", "Cover 2"], ["cover3", "Cover 3"], ["quarters", "Quarters"],
];

function QuickCalls({ play, selected, change }: { play: Play; selected: Assignment; change: (p: Play) => void }) {
  if (play.unit === "defense") {
    return (
      <div className="cs-quick-keys cs-shell-keys" role="group" aria-label="Team coverage">
        {shells.map(([shell, label]) => {
          const next = setCoverageShell(play, shell);
          return (
            <button type="button" key={shell} aria-label={"Set " + label} aria-pressed={play.shell === shell}
              onClick={() => { if (play.shell !== shell) change(next); }}>
              <CallMark play={next} />{label}
            </button>
          );
        })}
      </div>
    );
  }
  if (selected.task === "carry") {
    const x = selected.x + selected.breakX;
    const lane = x < -2 ? "left" : x > 2 ? "right" : "middle";
    return (
      <div className="cs-quick-keys" role="group" aria-label="Aim the run">
        {lanes.map(([key, label, target]) => {
          const next = aimRun(play, key);
          const runner = next.assignments.find((a) => a.slot === selected.slot)!;
          return (
            <button type="button" key={key} aria-label={"Run " + label} aria-pressed={key === lane}
              disabled={runner.x + runner.breakX !== target} onClick={() => change(next)}>
              <PathKey assignment={runner} />{label}
            </button>
          );
        })}
      </div>
    );
  }
  if (!isRoute(selected.task)) return null;
  return (
    <div className="cs-quick-keys" role="group" aria-label={selected.slot + " route tree"}>
      {routes.map((route) => {
        const next = setRoute(play, selected.slot, route);
        const assignment = next.assignments.find((a) => a.slot === selected.slot)!;
        return (
          <button type="button" key={route} aria-label={selected.slot + " run " + route}
            aria-pressed={selected.task === route} onClick={() => change(next)}>
            <PathKey assignment={assignment} />{route}
          </button>
        );
      })}
    </div>
  );
}

interface ChalkboardProps {
  play: Play;
  selected: Assignment;
  pick: (slot: string) => void;
  move: (depth: number, breakX: number) => void;
  change: (next: Play) => void;
  trace: () => void;
  preview: number;
  locked?: boolean;
}

/** One drawing surface shared by new, generated and installed calls. */
export function Chalkboard({ play, selected, pick, move, change, trace, preview, locked }: ChalkboardProps) {
  return (
    <div className="cs-play-board">
      <PlayDiagram
        key={play.id}
        play={play}
        selected={selected.slot}
        onSelect={pick}
        onMove={locked ? undefined : move}
        preview={preview}
      />
      <div className="cs-board-caption">
        <strong>{selected.slot}</strong>
        <span aria-live="polite">
          {selected.task}{selected.read > 0 && " · read " + selected.read}
          {selected.depth !== 0 && " · " + (selected.depth > 0 ? "+" : "") + selected.depth + " yd"}
        </span>
        <button type="button" className="cs-trace-action" onClick={trace}>
          <TraceIcon size={14} aria-hidden="true" /> Trace call
        </button>
      </div>
      {!locked && <QuickCalls play={play} selected={selected} change={change} />}
    </div>
  );
}
