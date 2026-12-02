import { useLayoutEffect, useRef, useState, type FormEvent } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Dice5,
  PencilLine,
  Play as TraceIcon,
  Search,
} from "lucide-react";
import { generatePlay } from "@/lib/callSheet/playGenerator";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import {
  createAuthoredCall,
  defenseTasks,
  formations,
  isRoute,
  routes,
  setFormation,
  setRoute,
  starterBook,
  validatePlay,
  type Assignment,
  type Formation,
  type Play,
  type Playbook,
  type Route,
} from "../../../supabase/functions/_shared/call-sheet/book";
import { CallMark } from "./PlayIndex";
import { PlayDiagram } from "./PlayDiagram";

const callTypes = [
  { kind: "run", label: "Run" },
  { kind: "pass", label: "Pass" },
  { kind: "coverage", label: "Defense" },
] as const;
const examples = starterBook().plays;
type Kind = Play["kind"];
type AuthoringProps = { add: (call: Play) => void; disabled: boolean };

function NewCall({
  add,
  disabled,
  firstKind,
  generated = false,
}: AuthoringProps & { firstKind: Kind; generated?: boolean }) {
  const [draft, setDraft] = useState<Play | null>(null);
  const [slot, setSlot] = useState("");
  const title = generated ? "Generate play" : "Create play";
  const selected =
    draft?.assignments.find((a) => a.slot === slot) ??
    draft?.assignments.find((a) => a.read === 1 || a.task === "carry" || a.slot === "M");
  const errors = draft ? validatePlay({ ...draft, name: draft.name.trim() || "Untitled" }) : [];

  function start(kind: Kind, previous?: Play) {
    const id = crypto.randomUUID();
    const base = generated
      ? generatePlay(kind, id, previous?.templateId)
      : createAuthoredCall(kind, id, previous?.name ?? "");
    setDraft(!generated && previous?.unit === base.unit ? setFormation(base, previous.formation) : base);
    setSlot("");
  }
  function editAssignment(change: Partial<Assignment>) {
    if (!draft || !selected) return;
    const assignments = draft.assignments.map((a) => (a.slot === selected.slot ? { ...a, ...change } : a));
    setDraft({
      ...draft,
      assignments,
      pressure:
        draft.unit === "defense" ? assignments.filter((a) => a.task === "rush").length : draft.pressure,
    });
  }
  function accept(event: FormEvent) {
    event.preventDefault();
    if (!draft?.name.trim() || disabled || errors.length) return;
    add({ ...draft, name: draft.name.trim() });
    setDraft(null);
  }

  return (
    <Dialog open={draft !== null} onOpenChange={(next) => (next ? start(firstKind) : setDraft(null))}>
      <DialogTrigger asChild>
        <button type="button" className={generated ? undefined : "cs-primary"} disabled={disabled}>
          {generated ? <Dice5 size={16} /> : <PencilLine size={16} />} {title}
        </button>
      </DialogTrigger>
      {draft && selected && (
        <DialogContent className="cs-desk cs-library-dialog cs-create-call">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {generated
              ? "Try a call. Add it when it fits your playbook."
              : "Start with a formation and draw your call."}
          </DialogDescription>
          <form onSubmit={accept}>
            <div className="cs-index-filters" role="group" aria-label="Type of call">
              {callTypes.map((item) => (
                <button
                  key={item.kind}
                  type="button"
                  aria-pressed={item.kind === draft.kind}
                  onClick={() => item.kind !== draft.kind && start(item.kind, draft)}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <PlayDiagram
              play={draft}
              selected={selected.slot}
              onSelect={setSlot}
              onMove={(depth, breakX) => editAssignment({ depth, breakX })}
            />
            <div className="cs-pair">
              <label className="cs-field">
                <span>Starting formation</span>
                <select
                  value={draft.formation}
                  onChange={(e) => setDraft(setFormation(draft, e.target.value as Formation))}
                >
                  {formations[draft.unit].map((f) => (
                    <option key={f}>{f}</option>
                  ))}
                </select>
              </label>
              <label className="cs-field">
                <span>Call name</span>
                <input
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  maxLength={48}
                  required
                  autoComplete="off"
                />
              </label>
            </div>
            <details className="cs-fold">
              <summary>Edit assignment</summary>
              <div className="cs-fold-body">
                <label className="cs-field">
                  <span>Player</span>
                  <select value={selected.slot} onChange={(e) => setSlot(e.target.value)}>
                    {draft.assignments.map((a) => (
                      <option key={a.slot} value={a.slot}>
                        {a.slot} · {a.task}
                      </option>
                    ))}
                  </select>
                </label>
                {isRoute(selected.task) && (
                  <label className="cs-field">
                    <span>Route</span>
                    <select
                      value={selected.task}
                      onChange={(e) => setDraft(setRoute(draft, selected.slot, e.target.value as Route))}
                    >
                      {routes.map((route) => (
                        <option key={route}>{route}</option>
                      ))}
                    </select>
                  </label>
                )}
                {draft.unit === "defense" && (
                  <label className="cs-field">
                    <span>Responsibility</span>
                    <select value={selected.task} onChange={(e) => editAssignment({ task: e.target.value })}>
                      {defenseTasks.map((task) => (
                        <option key={task}>{task}</option>
                      ))}
                    </select>
                  </label>
                )}
                <div className="cs-pair">
                  <label className="cs-field">
                    <span>Depth · {selected.depth} yd</span>
                    <input
                      type="range"
                      aria-label="Assignment depth"
                      min={-6}
                      max={32}
                      value={selected.depth}
                      onChange={(e) => editAssignment({ depth: Number(e.target.value) })}
                    />
                  </label>
                  <label className="cs-field">
                    <span>Lateral break · {selected.breakX} yd</span>
                    <input
                      type="range"
                      aria-label="Lateral break"
                      min={Math.max(-26, -26 - selected.x)}
                      max={Math.min(26, 26 - selected.x)}
                      value={selected.breakX}
                      onChange={(e) => editAssignment({ breakX: Number(e.target.value) })}
                    />
                  </label>
                </div>
              </div>
            </details>
            {errors.length > 0 && <p role="alert">{errors[0]}</p>}
            <div className="cs-actions">
              {generated && (
                <button type="button" onClick={() => start(draft.kind, draft)}>
                  <Dice5 size={15} /> Generate another
                </button>
              )}
              <button
                type="submit"
                className="cs-primary"
                disabled={disabled || !draft.name.trim() || errors.length > 0}
              >
                {generated ? "Add to playbook" : "Create call"} <ArrowRight size={15} />
              </button>
            </div>
          </form>
        </DialogContent>
      )}
    </Dialog>
  );
}

function TemplateLibrary({ add, disabled }: AuthoringProps) {
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<Kind | "all">("all");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Play>();
  const [trace, setTrace] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const firstFilter = useRef<HTMLButtonElement>(null);
  const returnTo = useRef<string | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const choices = examples.filter(
    (p) =>
      (filter === "all" || p.kind === filter) &&
      (p.name + " " + p.formation + " " + p.family).toLowerCase().includes(search.trim().toLowerCase()),
  );
  useLayoutEffect(() => {
    if (selected) heading.current?.focus({ preventScroll: true });
    else if (open && returnTo.current) {
      list.current?.querySelector<HTMLButtonElement>(`[data-template="${returnTo.current}"]`)?.focus();
      returnTo.current = null;
    }
  }, [selected, open]);
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setSelected(undefined);
          setFilter("all");
          setSearch("");
          returnTo.current = null;
        }
        setOpen(next);
      }}
    >
      <DialogTrigger asChild>
        <button type="button">
          <BookOpen size={16} /> Template library
        </button>
      </DialogTrigger>
      <DialogContent
        className="cs-desk cs-library-dialog cs-template-library"
        aria-describedby={undefined}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          firstFilter.current?.focus();
        }}
      >
        <DialogTitle>Template library</DialogTitle>
        {selected ? (
          <div className="cs-template-preview">
            <button type="button" className="cs-template-back" onClick={() => setSelected(undefined)}>
              <ArrowLeft size={14} /> All templates
            </button>
            <h3 ref={heading} tabIndex={-1}>
              {selected.name}
            </h3>
            <small>
              {selected.formation} · {selected.family}
            </small>
            <PlayDiagram play={selected} preview={trace} />
            <div className="cs-actions">
              <button type="button" onClick={() => setTrace((n) => n + 1)}>
                <TraceIcon size={14} /> Trace call
              </button>
              <button
                className="cs-primary"
                type="button"
                disabled={disabled}
                onClick={() => {
                  add({
                    ...structuredClone(selected),
                    id: crypto.randomUUID(),
                    revision: 1,
                    favorite: false,
                  });
                  setOpen(false);
                }}
              >
                Add to playbook <ArrowRight size={14} />
              </button>
            </div>
          </div>
        ) : (
          <>
            <label className="cs-index-search">
              <Search size={16} aria-hidden="true" />
              <input
                type="search"
                aria-label="Search templates"
                placeholder="Find a call or formation"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </label>
            <div className="cs-index-filters" role="group" aria-label="Template filters">
              <button
                ref={firstFilter}
                type="button"
                aria-pressed={filter === "all"}
                onClick={() => setFilter("all")}
              >
                All {examples.length}
              </button>
              {callTypes.map((item) => (
                <button
                  key={item.kind}
                  type="button"
                  onClick={() => setFilter(item.kind)}
                  aria-pressed={filter === item.kind}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <div className="cs-library-results" aria-label="Reference calls" ref={list}>
              {choices.map((p) => (
                <button
                  type="button"
                  className="cs-library-card"
                  key={p.id}
                  data-template={p.id}
                  aria-label={"Preview " + p.name}
                  onClick={() => {
                    returnTo.current = p.id;
                    setSelected(p);
                    setTrace(0);
                  }}
                >
                  <CallMark play={p} />
                  <span>
                    <strong>{p.name}</strong>
                    <small>
                      {p.formation} · {p.family}
                    </small>
                  </span>
                  <ArrowRight size={14} />
                </button>
              ))}
              {!choices.length && <p role="status">No matching templates.</p>}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function PlaybookTools({
  book,
  add,
  locked,
}: {
  book: Playbook;
  add: (play: Play) => void;
  locked: boolean;
}) {
  const full = book.plays.length >= 64;
  const firstKind = callTypes.find(({ kind }) => !book.plays.some((p) => p.kind === kind))?.kind ?? "run";
  return (
    <section className="cs-playbook-tools" aria-label="Build your playbook">
      <div className="cs-book-progress" aria-label="Kickoff play requirements">
        {callTypes.map(({ kind, label }) => {
          const count = book.plays.filter((p) => p.kind === kind).length;
          return (
            <span key={kind} data-ready={count > 0}>
              <span>{label}</span>
              <b>{count}</b>
              {count > 0 ? <Check size={13} aria-label="Ready" /> : <small>need 1</small>}
            </span>
          );
        })}
      </div>
      <div className="cs-actions">
        <NewCall add={add} disabled={locked || full} firstKind={firstKind} />
        <NewCall add={add} disabled={locked || full} firstKind={firstKind} generated />
        <TemplateLibrary add={add} disabled={locked || full} />
        {full && <small>64-call limit reached</small>}
      </div>
    </section>
  );
}
