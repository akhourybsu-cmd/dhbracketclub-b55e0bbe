import { useId, useRef, useState } from "react";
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
const shellNames = { man: "Man", cover2: "Cover 2", cover3: "Cover 3", quarters: "Quarters" };
function callDetail(p: Play) {
  if (p.unit === "defense") return `${shellNames[p.shell]} · ${p.pressure} rush`;
  if (p.kind === "pass") {
    const read = p.assignments.find((a) => a.read === 1);
    return read ? `${read.slot} · ${read.task}` : `${p.protection} in protection`;
  }
  const carrier = p.assignments.find((a) => a.task === "carry");
  if (!carrier) return p.family;
  const lane = carrier.x + carrier.breakX;
  return `${carrier.slot} · ${Math.abs(lane) <= 2 ? "Inside" : lane < 0 ? "Left lane" : "Right lane"}`;
}

/** Draw the authored routes and formation on the same miniature field. */
export function CallMark({ play }: { play: Play }) {
  const arrow = useId();
  const routes = featured(play).map((a) => ({ a, path: assignmentPath(a) }));
  const depths = routes.flatMap(({ path }) => path.map(([, , y]) => y));
  const near = Math.min(-7, ...play.assignments.map((a) => a.y), ...depths);
  const far = Math.max(10, ...play.assignments.map((a) => a.y), ...depths);
  const sx = (x: number) => 27 + x * 0.91;
  const sy = (y: number) => 32 - ((y - near) * 28) / (far - near);
  const defense = play.unit === "defense";
  return (
    <svg aria-hidden="true" viewBox="0 0 54 36" className="cs-call-mark" focusable="false">
      <defs>
        <marker id={arrow} viewBox="0 0 4 4" refX="3" refY="2" markerWidth="4" markerHeight="4" markerUnits="userSpaceOnUse" orient="auto">
          <path d="M0 0 4 2 0 4 1 2Z" fill="#ffce79" />
        </marker>
      </defs>
      <path d="M1 8h52M1 18h52M1 28h52" fill="none" stroke="#b0c7b3" opacity=".14" strokeWidth=".5" />
      <path d="M4 8h3m40 0h3M4 18h3m40 0h3M4 28h3m40 0h3" stroke="#b4c7b4" opacity=".55" />
      <path d={"M2 " + sy(0) + "H52"} stroke="#dbcd9c" opacity=".55" strokeDasharray="1.5 2" strokeWidth=".65" />
      {routes.map(({ a, path }) => (
        <path
          key={a.slot}
          className="cs-thumb-route"
          pathLength="1"
          d={path.map(([, x, y], i) => (i ? "L" : "M") + sx(x) + " " + sy(y)).join(" ")}
          fill="none"
          stroke={a.read === 1 || a.task === "carry" || a.task === "rush" ? "#ffce79" : "#b8d8c7"}
          markerEnd={a.read === 1 || a.task === "carry" ? `url(#${arrow})` : undefined}
          strokeWidth={a.read === 1 || a.task === "carry" ? 1.55 : 1.05}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
      {play.assignments.map((a) => (
        defense
          ? <path key={a.slot} transform={`translate(${sx(a.x)} ${sy(a.y)})`} d="m-1.3 -1.3 2.6 2.6m0 -2.6-2.6 2.6" stroke={a.task === "rush" ? "#ffce79" : "#f4f0d7"} strokeWidth="1.12" />
          : <circle key={a.slot} cx={sx(a.x)} cy={sy(a.y)} r="1.4" fill={a.read === 1 || a.task === "carry" ? "#ffce79" : "#f4f0d7"} stroke="#1c382e" strokeWidth=".5" />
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
    <div className="cs-call-picker" data-call-kind={play.kind}>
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
              aria-description={calls.length ? `${calls.length} saved ${calls.length === 1 ? "call" : "calls"}` : "Need one for kickoff"}
              aria-pressed={kind === play.kind}
              disabled={!calls.length}
              onClick={() => {
                const last = calls.find((call) => call.id === lastInCategory.current[kind]);
                if (kind !== play.kind) choose(last ?? calls[0]);
              }}
            >
              <Icon size={16} aria-hidden="true" /> {name}
              <span aria-hidden="true">{calls.length || "Need 1"}</span>
            </button>
          );
        })}
      </div>
      <div className="cs-play-index" data-single={categoryCalls.length === 1}>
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
              aria-description={`${play.name}, ${play.formation}, ${callDetail(play)}. Call ${current + 1} of ${categoryCalls.length}.`}
              aria-keyshortcuts="ArrowLeft ArrowRight"
              onKeyDown={(event) => {
                if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || categoryCalls.length < 2) return;
                if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
                event.preventDefault();
                step(event.key === "ArrowLeft" ? -1 : 1);
              }}
              className="cs-index-trigger"
            >
              <span className="cs-index-plate" aria-hidden="true">
                <CallMark key={play.id} play={play} />
                <span className="cs-page-count">
                  <Search size={11} />
                  {categoryCalls.length > 1 ? `${current + 1}/${categoryCalls.length}` : "Browse"}
                </span>
              </span>
              <span key={play.id} className="cs-index-current">
                <small>
                  {play.favorite && <Star size={12} aria-label="Starred" fill="currentColor" />}
                  {label(play)} · {play.formation}
                </small>
                <strong>{play.name}</strong>
                <span className="cs-call-duty">{callDetail(play)}</span>
              </span>
            </button>
          </DialogTrigger>
          <DialogContent
            className="cs-desk cs-library-dialog cs-index-dialog"
            aria-describedby={undefined}
            onOpenAutoFocus={(e) => {
              e.preventDefault();
              if (e.currentTarget instanceof HTMLElement)
                e.currentTarget
                  .querySelector<HTMLButtonElement>('[data-call-filter][aria-pressed="true"]')
                  ?.focus();
            }}
          >
            <DialogTitle>
              Play index
              <span aria-hidden="true">{choices.length} / {book.plays.length}</span>
            </DialogTitle>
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
            <div className="cs-library-results" aria-label="Available plays" key={filter}>
              {choices.map((p) => (
                <button
                  type="button"
                  key={p.id}
                  aria-label={"Select " + p.name}
                  aria-pressed={p.id === play.id}
                  aria-description={`${label(p)}, ${p.formation}, ${callDetail(p)}`}
                  data-kind={p.kind}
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
                    <small className="cs-library-detail">{callDetail(p)}</small>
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
