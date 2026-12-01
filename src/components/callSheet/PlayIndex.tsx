import { useState } from "react";
import { BookOpen, Check, ChevronLeft, ChevronRight, Search, Star } from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { assignmentPath, type Play, type Playbook } from "../../../supabase/functions/_shared/call-sheet/book";

const filters = ["All", "Run", "Pass", "Defense", "Starred"] as const;
type Filter = (typeof filters)[number];
const label = (p: Play) => (p.unit === "defense" ? "Defense" : p.kind === "pass" ? "Pass" : "Run");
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
      <path d={"M2 " + sy(0) + "H52"} stroke="currentColor" opacity=".30" strokeDasharray="1.5 2" />
      {assignments.map((a) => (
        <g key={a.slot} opacity={a.read === 1 || a.task === "carry" || a.task === "rush" ? 1 : 0.72}>
          <path
            d={assignmentPath(a)
              .map(([, x, y], i) => (i ? "L" : "M") + sx(x) + " " + sy(y))
              .join(" ")}
            fill="none"
            stroke="currentColor"
            strokeWidth={a.read === 1 || a.task === "carry" ? 1.9 : 1.3}
            strokeLinejoin="round"
          />
          <circle cx={sx(a.x)} cy={sy(a.y)} r="1.5" fill="currentColor" />
        </g>
      ))}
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
  const current = book.plays.findIndex((p) => p.id === play.id);
  const choices = book.plays.filter((p) => {
    if (filter === "Starred" ? !p.favorite : filter !== "All" && filter !== label(p)) return false;
    return [p.name, p.formation, p.family, p.unit].join(" ").toLowerCase().includes(term.trim().toLowerCase());
  });
  function step(direction: number) {
    const index = (current + direction + book.plays.length) % book.plays.length;
    onChoose(book.plays[index].id);
  }
  return (
    <div className="cs-play-index">
      <button type="button" aria-label="Previous play" className="cs-step" onClick={() => step(-1)}>
        <ChevronLeft aria-hidden="true" />
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          <button type="button" aria-label="Browse plays" className="cs-index-trigger">
            <BookOpen aria-hidden="true" />
            <span key={play.id} className="cs-index-current">
              <small>
                {label(play)} · {play.formation}
              </small>
              <strong>{play.name}</strong>
            </span>
            <span className="cs-page-count">
              {current + 1}/{book.plays.length}
            </span>
          </button>
        </DialogTrigger>
        <DialogContent
          className="cs-desk cs-library-dialog"
          aria-describedby={undefined}
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            if (e.currentTarget instanceof HTMLElement)
              e.currentTarget.querySelector<HTMLButtonElement>('[data-call-filter][aria-pressed="true"]')?.focus();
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
                  onChoose(p.id);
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
      <button type="button" aria-label="Next play" className="cs-step" onClick={() => step(1)}>
        <ChevronRight aria-hidden="true" />
      </button>
    </div>
  );
}
