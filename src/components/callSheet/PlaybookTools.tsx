import { useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, BookOpen, Check, PencilLine, Play as TraceIcon, Search } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import {
  createAuthoredCall,
  formations,
  setFormation,
  starterBook,
  type Formation,
  type Play,
  type Playbook,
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

function NewCall({ add, disabled }: AuthoringProps) {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<Kind>("run");
  const [formation, setForm] = useState<Formation>("Shotgun");
  const [name, setName] = useState("");
  const unit = kind === "coverage" ? "defense" : "offense";
  const draft = setFormation(createAuthoredCall(kind, "preview", name.trim() || "New call"), formation);
  function changeKind(next: Kind) {
    const nextUnit = next === "coverage" ? "defense" : "offense";
    if (nextUnit !== unit) setForm(formations[nextUnit][0]);
    setKind(next);
  }
  function create(event: FormEvent) {
    event.preventDefault();
    if (!name.trim() || disabled) return;
    add({ ...draft, id: crypto.randomUUID() });
    setOpen(false);
  }
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setName("");
          setKind("run");
          setForm("Shotgun");
        }
        setOpen(next);
      }}
    >
      <DialogTrigger asChild>
        <button type="button" className="cs-primary" disabled={disabled}>
          <PencilLine size={16} /> Create play
        </button>
      </DialogTrigger>
      <DialogContent className="cs-desk cs-library-dialog cs-create-call">
        <DialogTitle>Create play</DialogTitle>
        <DialogDescription>
          Pick a formation. On the field, select a player to draw their assignment.
        </DialogDescription>
        <form onSubmit={create}>
          <div className="cs-index-filters" role="group" aria-label="Type of call">
            {callTypes.map((item) => (
              <button
                key={item.kind}
                type="button"
                aria-pressed={item.kind === kind}
                onClick={() => changeKind(item.kind)}
              >
                {item.label}
              </button>
            ))}
          </div>
          <PlayDiagram play={draft} />
          <label className="cs-field">
            <span>Starting formation</span>
            <select value={formation} onChange={(e) => setForm(e.target.value as Formation)}>
              {formations[unit].map((f) => (
                <option key={f}>{f}</option>
              ))}
            </select>
          </label>
          <label className="cs-field">
            <span>Call name</span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={48}
              required
              autoComplete="off"
            />
          </label>
          <button type="submit" className="cs-primary" disabled={disabled || !name.trim()}>
            Create call <ArrowRight size={15} />
          </button>
        </form>
      </DialogContent>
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
                  add({ ...structuredClone(selected), id: crypto.randomUUID(), revision: 1, favorite: false });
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
      {!book.plays.length && <p>Draw your first call, or borrow one from the library.</p>}
      <div className="cs-actions">
        <NewCall add={add} disabled={locked || full} />
        <TemplateLibrary add={add} disabled={locked || full} />
        {full && <small>64-call limit reached</small>}
      </div>
    </section>
  );
}
