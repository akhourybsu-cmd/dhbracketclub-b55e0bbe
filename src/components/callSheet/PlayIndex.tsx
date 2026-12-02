import { useRef, useState } from "react";
import { Check, ChevronLeft, ChevronRight, Footprints, Route, Search, Shield, Star } from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import {
  assignmentPath,
  type Play,
  type Playbook,
} from "../../../supabase/functions/_shared/call-sheet/book";

const categories = [
  { kind: "run", name: "Run", Icon: Footprints },
  { kind: "pass", name: "Pass", Icon: Route },
  { kind: "coverage", name: "Defense", Icon: Shield },
] as const;
const filters = ["All", "Run", "Pass", "Defense", "Starred"] as const;
type Filter = (typeof filters)[number];
const label = (p: Play): "Defense" | "Pass" | "Run" =>
  p.unit === "defense" ? "Defense" : p.kind === "pass" ? "Pass" : "Run";
function featured(p: Play) {
  return p.assignments.filter((a) =>
    p.unit === "defense"
      ? ["M", "FS", "SS", "LE", "W", "CB1", "CB2"].includes(a.slot)
      : p.kind === "run"
        ? ["B", "LG", "S", "Y"].includes(a.slot)
        : a.read > 0,
  );
}
/** A cropped thumbnail uses the same authored route landmarks as the editable field. */
export function CallMark({ play }: { play: Play }) {
  const assignments = featured(play);
  const range = Math.max(10, ...assignments.flatMap((a) => assignmentPath(a).map(([, , y]) => y)));
  const sx = (x: number) => 27 + x * 0.91;
  const sy = (y: number) => 33 - ((y + 7) * 28) / (range + 7);
  return (
    <svg aria-hidden="true" viewBox="0 0 54 36" className="cs-call-mark">
      <path d="M4 9h3m40 0h3M4 18h3m40 0h3M4 27h3m40 0h3" stroke="#aec1ae" opacity=".45" />
      <path d={"M2 " + sy(0) + "H52"} stroke="currentColor" opacity=".30" strokeDasharray="1.5 2" />
      {assignments.map((a) => {
        const featuredRoute = a.read === 1 || a.task === "carry" || a.task === "rush";
        return (
          <g key={a.slot} color={featuredRoute ? "#ffda8c" : "#cbdbc9"}>
            <path
              d={assignmentPath(a)
                .map(([, x, y], i) => (i ? "L" : "M") + sx(x) + " " + sy(y))
                .join(" ")}
              fill="none"
              stroke="currentColor"
              strokeWidth={featuredRoute ? 1.9 : 1.3}
              strokeLinejoin="round"
            />
            <circle cx={sx(a.x)} cy={sy(a.y)} r="1.5" fill="currentColor" />
          </g>
        );
      })}
    </svg>
  );
}
export function PlayIndex({
  book,
  play,
  onChoose,
}: {
  book: Playbook;
  play: Play;
  onChoose: (id: string) => void;
}) {
  const [open, setOpen] = useState(false),
    [filter, setFilter] = useState<Filter>("All"),
    [term, setTerm] = useState("");
  const lastInCategory = useRef<Partial<Record<Play["kind"], string>>>({});
  const categoryCalls = book.plays.filter((call) => call.kind === play.kind);
  const current = categoryCalls.findIndex((call) => call.id === play.id);
  function choose(call: Play) {
    lastInCategory.current[play.kind] = play.id;
    lastInCategory.current[call.kind] = call.id;
    onChoose(call.id);
  }
  const choices = book.plays.filter((p) => {
    if (filter === "Starred" ? !p.favorite : filter !== "All" && filter !== label(p)) return false;
    return [p.name, p.formation, p.family, p.unit]
      .join(" ")
      .toLowerCase()
      .includes(term.trim().toLowerCase());
  });
  function step(direction: number) {
    const index = (current + direction + categoryCalls.length) % categoryCalls.length;
    choose(categoryCalls[index]);
  }
  return (
    <div className="cs-call-picker">
      <span className="sr-only" aria-live="polite" aria-atomic="true">
        {play.name}, {label(play)}, {play.formation}
      </span>
      <div className="cs-call-categories" role="group" aria-label="Call categories">
        {categories.map(({ kind, name, Icon }) => {
          const calls = book.plays.filter((call) => call.kind === kind);
          return (
            <button
              key={kind}
              type="button"
              data-kind={kind}
              aria-label={name}
              aria-description={`${calls.length} saved ${calls.length === 1 ? "call" : "calls"}`}
              aria-pressed={kind === play.kind}
              disabled={!calls.length}
              onClick={() => {
                const last = calls.find((call) => call.id === lastInCategory.current[kind]);
                if (kind !== play.kind) choose(last ?? calls[0]);
              }}
            >
              <Icon size={16} aria-hidden="true" /> {name}
              <span aria-hidden="true">{calls.length}</span>
            </button>
          );
        })}
      </div>
      <div className="cs-play-index">
        <button
          type="button"
          aria-label="Previous play"
          className="cs-step"
          disabled={categoryCalls.length < 2}
          onClick={() => step(-1)}
        >
          <ChevronLeft aria-hidden="true" />
        </button>
        <Dialog
          open={open}
          onOpenChange={(nextOpen) => {
            if (nextOpen) {
              setFilter(label(play));
              setTerm("");
            }
            setOpen(nextOpen);
          }}
        >
          <DialogTrigger asChild>
            <button
              type="button"
              aria-label="Browse plays"
              aria-description={`${play.name}, ${play.formation}. Call ${current + 1} of ${categoryCalls.length}.`}
              className="cs-index-trigger"
            >
              <CallMark play={play} />
              <span key={play.id} className="cs-index-current">
                <small>
                  {label(play)} · {play.formation}
                </small>
                <strong>{play.name}</strong>
              </span>
              <span className="cs-page-count">
                <Search size={13} aria-hidden="true" />
                {current + 1}/{categoryCalls.length}
              </span>
            </button>
          </DialogTrigger>
          <DialogContent
            className="cs-desk cs-library-dialog"
            aria-describedby={undefined}
            onOpenAutoFocus={(e) => {
              e.preventDefault();
              if (e.currentTarget instanceof HTMLElement)
                e.currentTarget
                  .querySelector<HTMLButtonElement>('[data-call-filter][aria-pressed="true"]')
                  ?.focus();
            }}
          >
            <DialogTitle>Play index</DialogTitle>
            <label className="cs-index-search">
              <Search size={16} aria-hidden="true" />
              <input
                type="search"
                aria-label="Search plays"
                placeholder="Find a call or formation"
                value={term}
                onChange={(e) => setTerm(e.target.value)}
              />
            </label>
            <div className="cs-index-filters" role="group" aria-label="Play filters">
              {filters.map((f) => (
                <button
                  key={f}
                  type="button"
                  data-call-filter
                  aria-pressed={f === filter}
                  onClick={() => setFilter(f)}
                >
                  {f === "Starred" && <Star size={12} aria-hidden="true" />}
                  {f}
                </button>
              ))}
            </div>
            <div className="cs-library-results" aria-label="Available plays">
              {choices.map((p) => (
                <button
                  type="button"
                  key={p.id}
                  aria-label={"Select " + p.name}
                  aria-pressed={p.id === play.id}
                  className="cs-library-card"
                  onClick={() => {
                    choose(p);
                    setOpen(false);
                  }}
                >
                  <CallMark play={p} />
                  <span>
                    <strong>{p.name}</strong>
                    <small>
                      {label(p)} · {p.formation}
                    </small>
                  </span>
                  {p.favorite && <Star className="cs-index-star" size={13} aria-label="Starred" />}
                  {p.id === play.id && <Check size={14} className="cs-index-check" aria-hidden="true" />}
                </button>
              ))}
            </div>
            {!choices.length && (
              <p role="status">
                {filter === "Starred" && !term
                  ? "No starred plays yet. Favorite a play at the board."
                  : "No calls match this search."}
              </p>
            )}
          </DialogContent>
        </Dialog>
        <button
          type="button"
          aria-label="Next play"
          className="cs-step"
          disabled={categoryCalls.length < 2}
          onClick={() => step(1)}
        >
          <ChevronRight aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
