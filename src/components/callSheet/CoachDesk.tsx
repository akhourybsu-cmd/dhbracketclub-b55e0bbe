import {
  acknowledgedFields,
  conflicted,
  fieldRevision,
  releaseDeskFields,
  restoreDeskDraft,
  restorePlayedProfiles,
  stageDeskDraft,
  storeDeskDraft,
} from "./deskDraft";
import {
  ArrowUp,
  ArrowDown,
  BookOpen,
  ClipboardList,
  FlipHorizontal2,
  ArrowRight,
  Shirt,
  Star,
  Timer,
  LockKeyhole,
  Save,
  Check,
  LoaderCircle,
  X,
} from "lucide-react";
import { CallMark, PlayIndex } from "./PlayIndex";
import { PlaybookTools } from "./PlaybookTools";
import type { FranchiseAppearance } from "./FranchiseMark";
import { LockerRoom } from "./LockerRoom";
import { rosterNameConflicts } from "@/lib/callSheet/recruitment";
import type { RosterProfileLocks } from "@/lib/callSheet/api";
import { RosterRecruitment } from "./RosterRecruitment";
import { PracticePeriods } from "./PracticePeriods";
import { useEffect, useMemo, useRef, useState, type ReactNode, type CSSProperties } from "react";
import {
  callWeights,
  createAuthoredCall,
  defenseTasks,
  effectiveCoverage,
  hasCustomDuty,
  restoreShellDuty,
  setCoverageShell,
  formations,
  isRoute,
  matchesSituation,
  mirrorPlay,
  routes,
  selectCall,
  setFormation,
  setMotion,
  setProtection,
  setRead,
  publicOffenseConcept,
  setRoute,
  situationNames,
  unitSituations,
  starterBook,
  validateBookDraft,
  validatePlan,
  validatePlay,
  validateRosterDraft,
  type Assignment,
  type CallContext,
  type Formation,
  type Play,
  type Playbook,
  type Player,
  type Route,
  type Shell,
  type Situation,
  type Unit,
  type WeeklyPlan,
} from "../../../supabase/functions/_shared/call-sheet/book";
import { Chalkboard } from "./Chalkboard";
import { aimRun } from "./runLane";
import "./coach-desk.css";
import "./call-categories.css";
import "./coaching-controls.css";
import "./playbook-folio.css";

export interface CoachPatch {
  book?: Playbook;
  plan?: WeeklyPlan;
  roster?: Player[];
}
interface DeskProps {
  section?: CoachSection;
  onSectionChange?: (section: CoachSection) => void;
  book: Playbook;
  plan: WeeklyPlan;
  roster: Player[];
  profileLocks?: RosterProfileLocks;
  franchise?: FranchiseAppearance;
  onSave: (patch: CoachPatch, baseRevision?: number | string) => Promise<unknown>;
  draftKey?: string;
  franchiseDraftKey?: string;
  locked?: boolean;
  canPlan?: boolean;
  condition?: Record<
    string,
    { stamina: number; development: number; unavailable: boolean; workload: number; week: number }
  >;
  revision?: number | string;
  onDirtyChange?: (dirty: boolean) => void;
  teamId?: string;
  seasonStarted?: boolean;
  onShare?: (play: Play) => Promise<unknown>;
}
export type CoachSection = "Call sheet" | "Playbook" | "Locker room" | "Training";
const workspaces = [
  ["Call sheet", ClipboardList], ["Playbook", BookOpen], ["Locker room", Shirt], ["Training", Timer],
] as const;

function Choice({
  label,
  value,
  options,
  change,
}: {
  label: string;
  value: string;
  options: (string | [string, string])[];
  change: (v: string) => void;
}) {
  return (
    <label className="cs-field">
      <span>{label}</span>
      <select aria-label={label} value={value} onChange={(e) => change(e.target.value)}>
        {options.map((opt) => {
          const [id, text] = typeof opt === "string" ? [opt, opt] : opt;
          return (
            <option key={id} value={id}>
              {text}
            </option>
          );
        })}
      </select>
    </label>
  );
}
function Counter({
  label,
  value,
  min,
  max,
  change,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  change: (v: number) => void;
}) {
  return (
    <label className="cs-field">
      <span>{label}</span>
      <input
        type="number"
        min={min}
        max={max}
        step="1"
        value={value}
        onChange={(e) => change(Number(e.target.value))}
      />
    </label>
  );
}
function Slider({ label, value, change }: { label: string; value: number; change: (v: number) => void }) {
  return (
    <label className="cs-slider" style={{ "--cs-rate": value + "%" } as CSSProperties}>
      <span>
        {label}
        <b>{value}%</b>
      </span>
      <input type="range" min="0" max="100" value={value} onChange={(e) => change(Number(e.target.value))} />
    </label>
  );
}
function Fold({ title, children, open = false }: { title: string; children: ReactNode; open?: boolean }) {
  return (
    <details open={open || undefined} className="cs-fold">
      <summary>{title}</summary>
      <div className="cs-fold-body">{children}</div>
    </details>
  );
}
const dirs: [string, string][] = [
  ["left", "Left sideline"],
  ["middle", "Middle"],
  ["right", "Right sideline"],
];
function WeeklyEditor({
  book,
  plan,
  edit,
  disabled,
  openPlaybook,
  pickId,
  setPick,
}: {
  book: Playbook;
  plan: WeeklyPlan;
  edit: (v: WeeklyPlan) => void;
  disabled: boolean;
  openPlaybook: () => void;
  pickId: string;
  setPick: (id: string) => void;
}) {
  const caller = useRef<HTMLElement>(null);
  const [requestedSituation, setSituation] = useState<Situation>("thirdMedium");
  const call = book.plays.find((p) => p.id === pickId) ?? book.plays[0];
  const situations = unitSituations(call?.unit ?? "offense");
  const situation = situations.includes(requestedSituation) ? requestedSituation : "thirdMedium";
  const ruleCount = plan.rules.filter((rule) => rule.unit === call?.unit).length;
  function shiftScript(index: number, step: number) {
    const next = [...plan.openingScript];
    [next[index], next[index + step]] = [next[index + step], next[index]];
    edit({ ...plan, openingScript: next });
  }
  const removeRule = (index: number) => edit({ ...plan, rules: plan.rules.filter((_, i) => i !== index) });
  function shiftRule(index: number, step: number) {
    const next = [...plan.rules];
    const other = index + step;
    [next[index], next[other]] = [next[other], next[index]];
    edit({ ...plan, rules: next });
  }
  return (
    <div className="cs-weekly-sheet">
      <section ref={caller} className="cs-weekly-calls" aria-label="Weekly play caller">
        <h3>Game calls</h3>
        {call ? (
          <>
            <PlayIndex book={book} play={call} onChoose={setPick} />
            <div className="cs-call-install">
              {call.unit === "offense" && (
                <button
                  type="button"
                  className="cs-primary"
                  disabled={disabled || plan.openingScript.length >= 8}
                  onClick={() => edit({ ...plan, openingScript: [...plan.openingScript, call.id] })}
                >
                  <ClipboardList size={16} aria-hidden="true" />
                  {plan.openingScript.length >= 8 ? "Opening script full" : "Add to opening script"}
                  <span aria-hidden="true" className="cs-call-tally" key={plan.openingScript.length}>
                    {plan.openingScript.length}/8
                  </span>
                </button>
              )}
              <details key={call.unit} open={call.unit === "defense" || undefined}>
                <summary>Situational call</summary>
                <fieldset disabled={disabled}>
                  <Choice
                    label="When"
                    value={situation}
                    options={situations.map((s) => [s, situationNames[s]])}
                    change={(v) => setSituation(v as Situation)}
                  />
                  <button
                    type="button"
                    disabled={ruleCount >= 5}
                    onClick={() =>
                      edit({
                        ...plan,
                        rules: [...plan.rules, { unit: call.unit, situation, playId: call.id }],
                      })
                    }
                  >
                    {ruleCount >= 5
                      ? `${call.unit === "offense" ? "Offense" : "Defense"} rules full`
                      : "Add priority rule"}
                  </button>
                </fieldset>
              </details>
            </div>
          </>
        ) : (
          <div>
            <p>Add your first play to start calling the game.</p>
            <button type="button" onClick={openPlaybook}>
              Open playbook
            </button>
          </div>
        )}
      </section>
      <fieldset disabled={disabled}>
        <div className="cs-editor-grid">
          <div>
            <h3>
              Opening script <small>{plan.openingScript.length}/8</small>
            </h3>
            <ol className="cs-wristband">
              {plan.openingScript.map((id, i) => {
                const call = book.plays.find((v) => v.id === id);
                return (
                  <li key={i}>
                    <span className="cs-call-number">{String(i + 1).padStart(2, "0")}</span>
                    {call ? (
                      <button
                        type="button"
                        className="cs-script-preview"
                        aria-label={`Show call ${i + 1}, ${call.name}`}
                        onClick={() => {
                          setPick(id);
                          caller.current?.querySelector<HTMLButtonElement>(".cs-index-trigger")?.focus({ preventScroll: true });
                          caller.current?.scrollIntoView?.({ block: "nearest" });
                        }}
                      >
                        <CallMark play={call} />
                        <span className="cs-script-identity">
                          <strong>{call.name}</strong>
                          <small>{call.formation}</small>
                        </span>
                      </button>
                    ) : <span className="cs-script-identity">Unavailable call</span>}
                    <div>
                      <button
                        aria-label={"Move script entry " + (i + 1) + " up"}
                        disabled={i === 0}
                        onClick={() => shiftScript(i, -1)}
                      >
                        <ArrowUp size={14} />
                      </button>
                      <button
                        aria-label={"Move script entry " + (i + 1) + " down"}
                        disabled={i === plan.openingScript.length - 1}
                        onClick={() => shiftScript(i, 1)}
                      >
                        <ArrowDown size={14} />
                      </button>
                      <button
                        aria-label={"Remove script entry " + (i + 1)}
                        onClick={() =>
                          edit({ ...plan, openingScript: plan.openingScript.filter((_, k) => k !== i) })
                        }
                      >
                        <X size={14} />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ol>
            {!plan.openingScript.length && <p>Choose a run or pass above to script your first snap.</p>}
            <Fold title={"Priority rules · " + plan.rules.length}>
              <p>First match wins. The opening script resumes on the next eligible snap.</p>
              {plan.rules.map((r, i) => (
                <div className="cs-rule" key={i}>
                  <strong>
                    {i + 1}. {situationNames[r.situation]}
                  </strong>
                  <span>
                    {r.unit} · {book.plays.find((p) => p.id === r.playId)?.name}
                  </span>
                  <div className="cs-actions">
                    <button
                      aria-label={"Move rule " + (i + 1) + " up"}
                      disabled={i === 0}
                      onClick={() => shiftRule(i, -1)}
                    >
                      ↑
                    </button>
                    <button
                      aria-label={"Move rule " + (i + 1) + " down"}
                      disabled={i === plan.rules.length - 1}
                      onClick={() => shiftRule(i, 1)}
                    >
                      ↓
                    </button>
                    <button onClick={() => removeRule(i)}>Remove</button>
                  </div>
                </div>
              ))}
            </Fold>
          </div>
          <div>
            <h3>Base tendencies</h3>
            <Slider
              label="Run on neutral downs"
              value={plan.runRate}
              change={(runRate) => edit({ ...plan, runRate })}
            />
            <Slider
              label="Send extra pressure"
              value={plan.pressureRate}
              change={(pressureRate) => edit({ ...plan, pressureRate })}
            />
            <Slider label="Tempo" value={plan.tempo} change={(tempo) => edit({ ...plan, tempo })} />
            <Slider
              label="Fourth-down aggression"
              value={plan.aggression}
              change={(aggression) => edit({ ...plan, aggression })}
            />
            <Fold title="Special teams">
              <Counter
                label="Longest field goal (yards)"
                value={plan.fieldGoalRange}
                min={30}
                max={65}
                change={(fieldGoalRange) => edit({ ...plan, fieldGoalRange })}
              />
              <Choice
                label="Punt direction"
                value={plan.puntDirection}
                options={dirs}
                change={(v) => edit({ ...plan, puntDirection: v as WeeklyPlan["puntDirection"] })}
              />
              <Slider
                label="Return risk"
                value={plan.returnRisk}
                change={(returnRisk) => edit({ ...plan, returnRisk })}
              />
            </Fold>
          </div>
        </div>
      </fieldset>
    </div>
  );
}
function PlayEditor({
  book,
  selected,
  choose,
  replace,
  add,
  share,
  remove,
  locked,
  openSheet,
}: {
  openSheet?: () => void;
  remove?: (p: Play) => void;
  locked: boolean;
  book: Playbook;
  selected: Play;
  choose: (id: string) => void;
  replace: (p: Play) => void;
  add: (p: Play) => void;
  share?: DeskProps["onShare"];
}) {
  const [pickedSlot, setSlot] = useState<{ playId: string; slot: string } | null>(null),
    [trace, setTrace] = useState<{ play: Play; run: number } | null>(null),
    [confirmRemoval, setConfirmRemoval] = useState(""),
    [phase, setPhase] = useState<string | null>(null);
  const p = selected,
    a =
      (pickedSlot?.playId === p.id && p.assignments.find((v) => v.slot === pickedSlot.slot)) ||
      p.assignments.find((v) =>
        p.kind === "pass" ? v.read === 1 : p.kind === "run" ? v.task === "carry" : v.slot === "M",
      ) ||
      p.assignments[0];
  const routeCount = p.assignments.filter((v) => isRoute(v.task)).length;
  function patchA(part: Partial<Assignment>) {
    const customDuty = p.unit === "defense" && (part.task !== undefined || part.depth !== undefined || part.breakX !== undefined);
    const assignments = p.assignments.map((v) => v.slot === a.slot ? { ...v, ...part, ...(customDuty && { customDuty: true as const }) } : v);
    replace({
      ...p,
      assignments,
      pressure: p.unit === "defense" ? assignments.filter((v) => v.task === "rush").length : p.pressure,
    });
  }
  const editSlot = (s: string) => {
    setSlot({ playId: p.id, slot: s });
    setPhase(null);
  };
  const changes = validatePlay(p);
  return (
    <div className="cs-editor-grid cs-book-editor">
      <div>
        <PlayIndex
          book={book}
          play={p}
          onChoose={(id) => {
            choose(id);
            setTrace(null);
            setConfirmRemoval("");
            setPhase(null);
          }}
        />
        <Chalkboard
          play={p}
          selected={a}
          pick={editSlot}
          move={(depth, breakX) => patchA({ depth, breakX })}
          change={replace}
          trace={() => setTrace((last) => ({ play: p, run: (last?.run ?? 0) + 1 }))}
          preview={trace?.play === p ? trace.run : 0}
          locked={locked}
        />
        {!locked && <p className="cs-board-tip">Pick a player. Drag the gold ring to set their path.</p>}
        <div className="cs-actions cs-board-actions">
          <button disabled={locked} onClick={() => replace(mirrorPlay(p))}>
            <FlipHorizontal2 size={15} aria-hidden="true" />
            Flip field
          </button>
          <button
            disabled={locked}
            aria-pressed={p.favorite}
            onClick={() => replace({ ...p, favorite: !p.favorite })}
          >
            <Star size={15} fill={p.favorite ? "currentColor" : "none"} aria-hidden="true" />
            Favorite
          </button>
          {openSheet && (
            <button type="button" className="cs-primary" disabled={!!changes.length} onClick={openSheet}>
              Open in call sheet <ArrowRight size={14} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
      <div>
        <fieldset disabled={locked}>
          <Choice
            label="Formation"
            value={p.formation}
            options={formations[p.unit]}
            change={(v) => replace(setFormation(p, v as Formation))}
          />
          {p.unit === "defense" && (
            <Choice
              label="Coverage shell"
              value={p.shell}
              options={[
                ["man", "Cover 1 / man"],
                ["cover2", "Cover 2"],
                ["cover3", "Cover 3"],
                ["quarters", "Quarters"],
              ]}
              change={(v) => replace(setCoverageShell(p, v as Shell))}
            />
          )}
        </fieldset>
        <h3>Assignment</h3>
        <Choice
          label="Player"
          value={a.slot}
          options={p.assignments.map((v) => [v.slot, v.slot + " · " + v.task + (hasCustomDuty(p, v) ? " · custom" : "")])}
          change={editSlot}
        />
        <fieldset disabled={locked}>
          {p.kind === "pass" && isRoute(a.task) && (
            <Choice
              label="Route"
              value={a.task}
              options={routes}
              change={(v) => replace(setRoute(p, a.slot, v as Route))}
            />
          )}
          {p.unit === "defense" && (
            <>
              <Choice
                label="Responsibility"
                value={a.task}
                options={[...defenseTasks]}
                change={(task) => patchA({ task })}
              />
              {hasCustomDuty(p, a) && (
                <button type="button" onClick={() => replace(restoreShellDuty(p, a.slot))}>
                  Use shell assignment for {a.slot}
                </button>
              )}
            </>
          )}
          {p.kind === "run" && ["block", "pull", "lead"].includes(a.task) && (
            <Choice
              label="Block"
              value={a.task}
              options={["LT", "LG", "RG", "RT"].includes(a.slot) ? ["block", "pull"] : ["block", "lead"]}
              change={(task) => patchA({ task })}
            />
          )}
          {a.task === "carry" && (
            <Choice
              label="Run lane"
              value={a.x + a.breakX < -2 ? "left" : a.x + a.breakX > 2 ? "right" : "middle"}
              options={[
                ["left", "Left"],
                ["middle", "Middle"],
                ["right", "Right"],
              ]}
              change={(v) => replace(aimRun(p, v))}
            />
          )}
          <Fold title="Advanced settings">
            {p.kind === "pass" && (
              <Choice
                label="Protection"
                value={String(p.protection)}
                options={[
                  ["5", "Five linemen"],
                  ["6", "Six · back scans"],
                  ["7", "Seven · back and tight end stay"],
                ]}
                change={(v) => replace(setProtection(p, Number(v)))}
              />
            )}
            {p.unit === "offense" && (
              <Choice
                label="Pre-snap motion"
                value={p.motion || ""}
                options={[
                  ["", "None"],
                  ...p.assignments
                    .filter((v) => v.y < 0 && ["X", "Z", "S", "Y", "B"].includes(v.slot) && v.task !== "protect")
                    .map((v) => [v.slot, v.task === "lead" ? v.slot + " · diagram only" : v.slot] as [string, string]),
                ]}
                change={(v) => replace(setMotion(p, v || null))}
              />
            )}
            {p.kind === "pass" && isRoute(a.task) && (
              <Choice
                label="Read order"
                value={String(a.read)}
                options={Array.from({ length: routeCount }, (_, i) => String(i + 1))}
                change={(v) => replace(setRead(p, a.slot, Number(v)))}
              />
            )}
            <div className="cs-pair">
              <Counter label="Starting split" min={-26} max={26} value={a.x} change={(x) => patchA({ x })} />
              <Counter
                label="Alignment depth"
                min={p.unit === "offense" ? -10 : 1}
                max={p.unit === "offense" ? 0 : 20}
                value={a.y}
                change={(y) => patchA({ y })}
              />
              <Counter
                label="Assignment depth"
                min={-6}
                max={32}
                value={a.depth}
                change={(depth) => patchA({ depth })}
              />
              <Counter
                label="Lateral break"
                min={-26}
                max={26}
                value={a.breakX}
                change={(breakX) => patchA({ breakX })}
              />
            </div>
          </Fold>
        </fieldset>
        {changes.map((err) => (
          <p key={err} className="cs-error">
            {err}
          </p>
        ))}
      </div>
      <div className="cs-call-management">
        <div className="cs-stamp">
          {publicOffenseConcept(p)} · Revision {p.revision}
        </div>
        <div className="cs-inline">
          <label className="cs-field">
            <span>Play name</span>
            <input
              disabled={locked}
              maxLength={48}
              title="Changing the name has no effect on execution."
              value={p.name}
              onChange={(e) => replace({ ...p, name: e.target.value })}
            />
          </label>
          <button
            disabled={locked || book.plays.length >= 64}
            onClick={() => {
              const id = crypto.randomUUID();
              add({ ...structuredClone(p), id, name: (p.name.slice(0, 41) + " copy").trim(), revision: 1 });
            }}
          >
            Duplicate
          </button>
        </div>
        <Fold title="Manage call">
          {share && p.assignments.some((v) => v.savedRoute) &&
            <p>Shared templates include the routes restored when blockers release.</p>}
          <div className="cs-actions">
            <button
              disabled={locked}
              onClick={() => {
                const t = p.templateId.startsWith("custom-")
                  ? createAuthoredCall(p.kind, p.id, p.name)
                  : starterBook().plays.find((v) => v.id === p.templateId);
                if (t) replace({ ...t, id: p.id, name: p.name, favorite: p.favorite });
              }}
            >
              {p.templateId.startsWith("custom-") ? "Reset assignments" : "Restore template"}
            </button>
            <button
              disabled={locked || !remove}
              onClick={() => {
                if (confirmRemoval === p.id) {
                  remove?.(p);
                  setConfirmRemoval("");
                } else setConfirmRemoval(p.id);
              }}
            >
              {confirmRemoval === p.id ? "Confirm removal" : "Remove call"}
            </button>
            {!remove && <small>Remove this call from the weekly sheet first.</small>}
            {share && (
              <button
                disabled={Boolean(changes.length)}
                onClick={async () => {
                  try {
                    await share(p);
                    setPhase("Shared with your club.");
                  } catch (e) {
                    setPhase(e instanceof Error ? e.message : "Sharing failed. Try again.");
                  }
                }}
              >
                Share template
              </button>
            )}
          </div>
        </Fold>
        {phase && <p role="status">{phase}</p>}
      </div>
    </div>
  );
}
function Training({
  book,
  plan,
  edit,
  locked,
}: {
  book: Playbook;
  plan: WeeklyPlan;
  edit: (p: WeeklyPlan) => void;
  locked: boolean;
}) {
  const [ctx, setContext] = useState<CallContext>({
    down: 3,
    distance: 5,
    spot: 54,
    quarter: 2,
    clock: 360,
    margin: 0,
    scriptIndex: 8,
    scrambles: 0,
    offensiveFormation: "Shotgun",
  });
  const [unit, setUnit] = useState<Unit>("offense"),
    [sample, setSample] = useState(0);
  const selected = book.plays.some((call) => call.unit === unit)
    ? selectCall(book, plan, ctx, unit, ((sample * 37 + 39) % 101) / 101)
    : null;
  const weights = callWeights(book, plan, ctx, unit);
  const p = plan.practice;
  return (
    <div className="cs-editor-grid">
      <div>
        <PracticePeriods value={p} change={(practice) => edit({ ...plan, practice })} locked={locked} />
      </div>
      <div>
        <h3>What would we call?</h3>
        <Choice
          label="Calling unit"
          value={unit}
          options={["offense", "defense"]}
          change={(v) => setUnit(v as Unit)}
        />
        <div className="cs-pair">
          {(
            [
              ["down", "Down", 1, 4],
              ["distance", "To gain", 1, 99],
              ["spot", "Yards from own goal", 1, 99],
              ["quarter", "Quarter", 1, 4],
              ["clock", "Seconds left", 0, 900],
              ["margin", "Score margin", -70, 70],
              ["scriptIndex", "Offensive script index (0–8)", 0, 8],
            ] as const
          ).map(([key, label, min, max]) => (
            <Counter
              key={key}
              label={label}
              value={ctx[key]}
              min={min}
              max={max}
              change={(v) => setContext({ ...ctx, [key]: Math.max(min, Math.min(max, v)) })}
            />
          ))}
        </div>
        {unit === "defense" && (
          <div className="cs-pair">
            <Counter
              label="Prior QB scrambles"
              value={ctx.scrambles ?? 0}
              min={0}
              max={15}
              change={(scrambles) => setContext({ ...ctx, scrambles })}
            />
            <Choice
              label="Offensive look"
              value={ctx.offensiveFormation ?? "Shotgun"}
              options={formations.offense}
              change={(v) => setContext({ ...ctx, offensiveFormation: v as Formation })}
            />
          </div>
        )}
        <output className="cs-practice-result" aria-live="polite">
          <strong>{selected ? selected.play.name : `Add a call for ${unit} in your playbook.`}</strong>
          {selected && (
            <span>
              {selected.source} · {selected.play.formation}
            </span>
          )}
        </output>
        <button disabled={!selected} onClick={() => setSample((n) => n + 1)}>
          Sample another call
        </button>
        <Fold title="Situation weights">
          <p>
            {unitSituations(unit)
              .filter((s) => matchesSituation(s, ctx))
              .map((s) => situationNames[s])
              .join(" · ") || "Neutral field situation"}
          </p>
          <ul className="cs-list">
            {weights
              .filter((w) => w.weight > 0)
              .sort((a, b) => b.weight - a.weight)
              .map(({ play, weight }) => (
                <li key={play.id}>
                  {play.name}
                  <b>{(weight * 100).toFixed(1)}%</b>
                </li>
              ))}
          </ul>
        </Fold>
      </div>
    </div>
  );
}
export function CoachDesk(props: DeskProps) {
  const {
    locked = false,
    revision,
    teamId = props.roster[0]?.id.replace(/-\d+$/, "") || "",
    seasonStarted = false,
  } = props;
  const [localSection, setLocalSection] = useState<CoachSection>(
    props.canPlan === false || !props.book.plays.length ? "Playbook" : "Call sheet",
  );
  const section = props.section ?? localSection;
  function setSection(next: CoachSection) {
    setLocalSection(next);
    props.onSectionChange?.(next);
  }
  const [storedDraft, setDraft] = useState(() => restoreDeskDraft(props.draftKey, props.franchiseDraftKey));
  const [restoredProfiles, setRestoredProfiles] = useState(false);
  const draft = useMemo(
    () => restorePlayedProfiles(storedDraft, props.roster, props.profileLocks),
    [storedDraft, props.roster, props.profileLocks],
  );
  useEffect(() => {
    if (draft === storedDraft) return;
    setDraft((current) => (current === storedDraft ? draft : current));
    setRestoredProfiles(true);
  }, [draft, storedDraft]);
  const acknowledged = useMemo(
    () => acknowledgedFields(draft, { book: props.book, plan: props.plan, roster: props.roster }, revision),
    [draft, props.book, props.plan, props.roster, revision],
  );
  useEffect(() => {
    if (Object.keys(acknowledged).length) setDraft((old) => releaseDeskFields(old, acknowledged));
  }, [acknowledged]);
  const patch = useMemo<CoachPatch>(() => {
    if (locked) return {};
    if (props.canPlan !== false || !draft.patch.plan) return draft.patch;
    const remaining = { ...draft.patch };
    delete remaining.plan;
    return remaining;
  }, [draft.patch, locked, props.canPlan]);
  const [saving, setSaving] = useState(false),
    [saveError, setError] = useState(""),
    [saved, setSaved] = useState(false);
  const [selectedId, setId] = useState("quick-outs");
  const [weeklyId, setWeeklyId] = useState("");
  const desk = useRef<HTMLElement>(null);
  const focusCall = useRef(false);
  useEffect(() => {
    if (!focusCall.current || section !== "Call sheet") return;
    focusCall.current = false;
    desk.current?.querySelector<HTMLButtonElement>(".cs-index-trigger")?.focus({ preventScroll: true });
    desk.current?.scrollIntoView?.({ block: "start" });
  }, [section]);
  const dirty = Object.keys(patch).length > 0;
  const storedBook = patch.book ?? props.book;
  const book = useMemo(() => locked ? storedBook : { ...storedBook, plays: storedBook.plays.map(effectiveCoverage) }, [storedBook, locked]),
    plan = patch.plan ?? props.plan,
    roster = patch.roster ?? props.roster;
  const selected = book.plays.find((p) => p.id === selectedId) || book.plays[0];
  const problems = useMemo(
    () => [
      ...validateBookDraft(book),
      ...(props.canPlan === false ? [] : validatePlan(plan, book)),
      ...validateRosterDraft(roster, teamId),
      ...(patch.roster ? rosterNameConflicts(roster, props.roster) : []),
    ],
    [book, plan, roster, teamId, props.canPlan, patch.roster, props.roster],
  );
  const conflict = dirty && conflicted(patch, draft.bases, revision) && !saving;
  const latest = useRef({ patch, props, dirty, conflict, saving, problems });
  latest.current = { patch, props, dirty, conflict, saving, problems };
  const pending = useRef(false);
  const confirmedSigning = useRef<Player[] | null>(null);
  const { onDirtyChange } = props;
  useEffect(() => {
    onDirtyChange?.(dirty || saving);
  }, [onDirtyChange, dirty, saving]);
  useEffect(() => {
    storeDeskDraft(draft, props.draftKey, props.franchiseDraftKey);
  }, [draft, props.draftKey, props.franchiseDraftKey]);
  async function save() {
    const current = latest.current;
    if (!current.dirty || current.conflict || pending.current || current.props.locked || current.problems.length)
      return;
    pending.current = true;
    setSaving(true);
    setError("");
    try {
      await current.props.onSave(current.patch, current.props.revision);
      setDraft((previous) => releaseDeskFields(previous, current.patch));
      setSaved(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn’t save this draft. Try again.");
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }
  const validDraft = problems.length === 0;
  useEffect(() => {
    if (!dirty || locked || conflict || saving || saveError || !validDraft) return;
    if (patch.roster && patch.roster === confirmedSigning.current) {
      confirmedSigning.current = null;
      void save();
      return;
    }
    const timer = setTimeout(() => {
      void save();
    }, 2200);
    return () => clearTimeout(timer);
  }, [patch, dirty, locked, conflict, saving, saveError, validDraft]);
  function stage(update: CoachPatch) {
    if (locked || pending.current) return;
    setDraft((old) => stageDeskDraft(old, update, revision));
    setError("");
    setSaved(false);
  }
  const updatePlay = (p: Play) => {
    const old = props.book.plays.find((v) => v.id === p.id);
    stage({
      book: {
        ...book,
        plays: book.plays.map((v) => (v.id === p.id ? { ...p, revision: (old?.revision ?? 0) + 1 } : v)),
      },
    });
  };
  function add(p: Play) {
    stage({ book: { ...book, plays: [...book.plays, p] } });
    setId(p.id);
  }
  function discard() {
    const handled = conflict
      ? Object.fromEntries(
          Object.entries(patch).filter(([field, value]) => conflicted({ [field]: value }, draft.bases, revision)),
        )
      : patch;
    setDraft((old) => releaseDeskFields(old, handled));
    setError("");
    setSaved(false);
  }
  const SyncIcon = saving ? LoaderCircle : locked ? LockKeyhole : dirty ? Save : Check;
  return (
    <section ref={desk} className="cs-desk" aria-label="Coach’s desk" data-workspace={section}>
      <div className="cs-desk-head">
        <h2>{section}</h2>
        <span className="cs-stamp cs-sync-state" data-pending={dirty || saving} role="status">
          <SyncIcon size={14} strokeWidth={2} aria-hidden="true" />
          {saving
            ? "Saving…"
            : locked
              ? "Sheet locked"
              : dirty
                ? "Unsaved changes"
                : saved
                  ? "Draft saved"
                  : "Plan saved"}
        </span>
      </div>
      <nav
        className="cs-desk-stations"
        aria-label="Coaching workspaces"
        style={{ "--cs-station-index": workspaces.findIndex(([name]) => name === section) } as CSSProperties}
      >
        {workspaces.map(([s, Icon]) => {
          return (
            <button key={s} aria-pressed={section === s} onClick={() => setSection(s)}>
              <Icon size={15} aria-hidden="true" />
              {s}
            </button>
          );
        })}
      </nav>
      {restoredProfiles && section === "Locker room" && (
        <p role="status">Your draft was updated with the official player profiles from game day.</p>
      )}
      {props.canPlan === false && (section === "Call sheet" || section === "Training") && (
        <p>Weekly planning opens with your next scheduled matchup.</p>
      )}
      {section === "Training" ? (
        <Training
          book={book}
          plan={plan}
          edit={(v) => stage({ plan: v })}
          locked={locked || saving || props.canPlan === false}
        />
      ) : (
        <fieldset key={section} disabled={saving} className="cs-workspace">
          {section === "Playbook" && <PlaybookTools book={book} add={add} locked={locked || saving} />}
          {section === "Playbook" && selected && (
            <PlayEditor
              book={book}
              selected={selected}
              choose={setId}
              openSheet={locked || props.canPlan === false ? undefined : () => {
                setWeeklyId(selected.id);
                focusCall.current = true;
                setSection("Call sheet");
              }}
              remove={
                plan.openingScript.includes(selected.id) || plan.rules.some((r) => r.playId === selected.id)
                  ? undefined
                  : (p) => {
                      stage({ book: { ...book, plays: book.plays.filter((other) => other.id !== p.id) } });
                      setId(p.templateId);
                    }
              }
              replace={updatePlay}
              add={add}
              share={props.onShare}
              locked={locked}
            />
          )}
          {section === "Call sheet" && (
            <WeeklyEditor
              book={book}
              plan={plan}
              edit={(v) => stage({ plan: v })}
              disabled={locked || props.canPlan === false}
              pickId={weeklyId}
              setPick={setWeeklyId}
              openPlaybook={() => setSection("Playbook")}
            />
          )}
          {section === "Locker room" && (
            <LockerRoom
              roster={roster}
              edit={(v) => stage({ roster: v })}
              teamId={teamId}
              seasonStarted={seasonStarted}
              condition={props.condition}
              profileLocks={props.profileLocks}
              franchise={props.franchise}
              locked={locked}
              saving={saving}
            >
              {teamId && <RosterRecruitment
                teamId={teamId}
                roster={roster}
                savedRoster={props.roster}
                locked={locked || saving}
                seasonStarted={seasonStarted}
                onChange={(players) => {
                  confirmedSigning.current = players;
                  stage({ roster: players });
                }}
              />}
            </LockerRoom>
          )}
        </fieldset>
      )}
      {dirty && !locked && (
        <div className="cs-save">
          <div aria-live="polite">
            {conflict ? (
              <p role="alert">
                A newer revision was saved on another device. Review its changes before applying yours.
              </p>
            ) : saveError ? (
              <p role="alert">{saveError}</p>
            ) : (
              problems.slice(0, 3).map((e) => <p key={e}>{e}</p>)
            )}
          </div>
          <div className="cs-actions">
            <button disabled={saving} onClick={discard}>
              {conflict ? "Load latest revision" : "Discard draft"}
            </button>
            {conflict ? (
              <button
                onClick={() => {
                  setDraft((old) => ({
                    ...old,
                    bases: {
                      ...old.bases,
                      ...Object.fromEntries(
                        (Object.keys(patch) as (keyof CoachPatch)[]).map((field) => [
                          field,
                          fieldRevision(field, revision),
                        ]),
                      ),
                    },
                  }));
                  setError("");
                }}
              >
                Keep my draft over latest
              </button>
            ) : (
              <button
                className="cs-primary"
                disabled={saving || Boolean(problems.length)}
                onClick={() => void save()}
              >
                {saving ? "Saving…" : "Save now"}
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
export default CoachDesk;
