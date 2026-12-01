import {
  acknowledgedFields,
  conflicted,
  fieldRevision,
  releaseDeskFields,
  restoreDeskDraft,
  stageDeskDraft,
  storeDeskDraft,
} from "./deskDraft";
import {
  ArrowUp,
  ArrowDown,
  BookOpen,
  ClipboardList,
  FlipHorizontal2,
  Play as TraceIcon,
  Shirt,
  Star,
  Timer,
  X,
} from "lucide-react";
import { CallMark, PlayIndex } from "./PlayIndex";
import { PlaybookTools } from "./PlaybookTools";
import { RosterRecruitment } from "./RosterRecruitment";
import { PracticePeriods } from "./PracticePeriods";
import { useEffect, useMemo, useRef, useState, type ReactNode, type CSSProperties } from "react";
import {
  playerBio,
  skinColors,
  type PlayerBio,
  archetypes,
  archetypeRatings,
  type Archetype,
  callWeights,
  createAuthoredCall,
  defenseTasks,
  formations,
  generateRoster,
  isRoute,
  matchesSituation,
  mirrorPlay,
  positionCounts,
  ratingCost,
  ratingKeys,
  rolesFor,
  routes,
  selectCall,
  setFormation,
  setProtection,
  setRead,
  setRoute,
  situationNames,
  unitSituations,
  skill,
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
  type Position,
  type Route,
  type Shell,
  type Situation,
  type SkillName,
  type Unit,
  type WeeklyPlan,
} from "../../../supabase/functions/_shared/call-sheet/book";
import { PrivatePractice } from "./PrivatePractice";
import { PlayDiagram } from "./PlayDiagram";
import "./coach-desk.css";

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
export type CoachSection = "Call sheet" | "Playbook" | "Locker room" | "Practice";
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
function WeeklyEditor({ book, plan, edit }: { book: Playbook; plan: WeeklyPlan; edit: (v: WeeklyPlan) => void }) {
  const [unit, setUnit] = useState<Unit>("offense"),
    [requestedPick, setPick] = useState("");
  const [situation, setSituation] = useState<Situation>("thirdMedium"),
    [rulePick, setRulePick] = useState("");
  const choices = (u: Unit): [string, string][] =>
    book.plays.filter((p) => p.unit === u).map((p) => [p.id, p.name]);
  const legal = choices(unit);
  const offense = choices("offense");
  const pick = offense.some(([id]) => id === requestedPick) ? requestedPick : offense[0]?.[0] || "";
  const target = legal.some(([id]) => id === rulePick) ? rulePick : legal[0]?.[0] || "";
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
    <div className="cs-editor-grid">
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
                {call && <CallMark play={call} />}
                <span className="cs-script-identity">
                  <strong>{call?.name || "Unavailable call"}</strong>
                  <small>{call?.formation}</small>
                </span>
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
                    onClick={() => edit({ ...plan, openingScript: plan.openingScript.filter((_, k) => k !== i) })}
                  >
                    <X size={14} />
                  </button>
                </div>
              </li>
            );
          })}
        </ol>
        {!plan.openingScript.length && <p>Choose the first call for your opening drive.</p>}
        <div className="cs-inline">
          <Choice label="Next scripted call" value={pick} options={offense} change={setPick} />
          <button
            disabled={plan.openingScript.length >= 8 || !pick}
            onClick={() => edit({ ...plan, openingScript: [...plan.openingScript, pick] })}
          >
            Add
          </button>
        </div>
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
          <Choice
            label="Unit"
            value={unit}
            options={["offense", "defense"]}
            change={(v) => {
              setUnit(v as Unit);
              if (!unitSituations(v as Unit).includes(situation)) setSituation("thirdMedium");
            }}
          />
          <Choice
            label="When"
            value={situation}
            options={unitSituations(unit).map((s) => [s, situationNames[s]])}
            change={(v) => setSituation(v as Situation)}
          />
          <Choice label="Call" value={target} options={legal} change={setRulePick} />
          <button
            disabled={!target || plan.rules.filter((r) => r.unit === unit).length >= 5}
            onClick={() => edit({ ...plan, rules: [...plan.rules, { unit, situation, playId: target }] })}
          >
            Add priority rule
          </button>
        </Fold>
      </div>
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
}: {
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
    const assignments = p.assignments.map((v) => (v.slot === a.slot ? { ...v, ...part } : v));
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
    <div className="cs-editor-grid">
      <div>
        <PlayIndex
          book={book}
          play={p}
          onChoose={(id) => {
            choose(id);
            setTrace(null);
            setConfirmRemoval("");
          }}
        />
        <div className="cs-play-board">
          <PlayDiagram
            key={p.id}
            play={p}
            selected={a.slot}
            onSelect={editSlot}
            onMove={locked ? undefined : (depth, breakX) => patchA({ depth, breakX })}
            preview={trace?.play === p ? trace.run : 0}
          />
          <div className="cs-board-caption" aria-live="polite">
            <strong>{a.slot}</strong>
            <span>
              {a.task}
              {a.read > 0 ? " · read " + a.read : ""}
            </span>
            <span>
              {a.depth !== 0
                ? (a.depth > 0 ? "+" : "") + a.depth + " yd"
                : p.kind === "pass"
                  ? p.protection + " protect"
                  : p.unit === "defense"
                    ? p.pressure + " rush"
                    : p.family}
            </span>
          </div>
        </div>
        {!locked && <p className="cs-board-tip">Tap a player, then drag the gold handle to draw their path.</p>}
        <div className="cs-actions">
          <button className="cs-trace-action" onClick={() => setTrace((last) => ({ play: p, run: (last?.run ?? 0) + 1 }))}>
            <TraceIcon size={15} aria-hidden="true" />
            Trace call
          </button>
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
              change={(v) => replace({ ...p, shell: v as Shell })}
            />
          )}
        </fieldset>
        <h3>Assignment</h3>
        <Choice
          label="Player"
          value={a.slot}
          options={p.assignments.map((v) => [v.slot, v.slot + " · " + v.task])}
          change={editSlot}
        />
        <fieldset disabled={locked}>
          {isRoute(a.task) && (
            <Choice
              label="Route"
              value={a.task}
              options={routes}
              change={(v) => replace(setRoute(p, a.slot, v as Route))}
            />
          )}
          {p.unit === "defense" && (
            <Choice
              label="Responsibility"
              value={a.task}
              options={[...defenseTasks]}
              change={(task) => patchA({ task })}
            />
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
              change={(v) =>
                patchA({ breakX: Math.max(-26, Math.min(26, (v === "left" ? -6 : v === "right" ? 6 : 0) - a.x)) })
              }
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
                    .map((v) => [v.slot, v.slot] as [string, string]),
                ]}
                change={(v) => replace({ ...p, motion: v || null })}
              />
            )}
            {isRoute(a.task) && (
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
          {p.family} · Revision {p.revision}
        </div>
        <div className="cs-inline">
          <label className="cs-field">
            <span>Play name</span>
            <input
              disabled={locked}
              maxLength={48}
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
const featuredSkills: Record<Position, SkillName[]> = {
  QB: ["shortAccuracy", "deepAccuracy", "composure", "release", "movement"],
  RB: ["movement", "runAfterCatch", "passBlock", "recognition"],
  WR: ["release", "routeBreak", "hands", "contestedCatch", "runAfterCatch"],
  TE: ["hands", "runBlock", "passBlock", "release"],
  OL: ["passBlock", "runBlock", "recognition"],
  DL: ["rush", "tackle", "movement"],
  LB: ["recognition", "zoneCoverage", "tackle", "rush"],
  DB: ["manCoverage", "zoneCoverage", "recognition", "tackle"],
  K: ["kickPower", "kickAccuracy"],
  P: ["hangTime", "placement"],
  LS: ["placement", "recognition"],
};
const words = (s: string) => s.replace(/([a-z])([A-Z])/g, "$1 $2");
function LockerRoom({
  roster,
  edit,
  teamId,
  seasonStarted,
  condition,
  locked,
}: {
  condition?: DeskProps["condition"];
  locked: boolean;
  roster: Player[];
  edit: (r: Player[]) => void;
  teamId: string;
  seasonStarted: boolean;
}) {
  const [position, setPosition] = useState<Position>("QB"),
    [playerId, setPlayerId] = useState(""),
    [query, setQuery] = useState("");
  const filtered = roster
    .filter((v) => v.position === position && v.name.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => a.depth - b.depth);
  const p = filtered.find((v) => v.id === playerId) || filtered[0];
  const foundation = useMemo(() => generateRoster(teamId), [teamId]);
  const health = p && condition?.[p.id];
  const bio = p && playerBio(p);
  const budget = foundation.find((v) => v.id === p?.id);
  const next =
    p &&
    roster
      .filter((v) => v.position === position && v.active && v.depth > p.depth)
      .sort((a, b) => a.depth - b.depth)[0];
  const update = (patch: Partial<Player>) => edit(roster.map((v) => (v.id === p.id ? { ...v, ...patch } : v)));
  function promote(depth: number) {
    const other = roster.find((v) => v.position === position && v.depth === depth);
    if (!other || other === p) return;
    edit(roster.map((v) => (v.id === p.id ? { ...p, depth } : v.id === other.id ? { ...v, depth: p.depth } : v)));
  }
  return (
    <div className="cs-editor-grid">
      <div>
        <div className="cs-inline">
          <Choice
            label="Position room"
            value={position}
            options={Object.keys(positionCounts)}
            change={(v) => setPosition(v as Position)}
          />
          <label className="cs-field">
            <span>Search players</span>
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
        </div>
        <div className="cs-stamp">
          {roster.filter((v) => v.active).length} / 48 dressed · {roster.length} on roster
        </div>
        <div className="cs-roster" aria-label={position + " depth chart"}>
          {filtered.map((v) => (
            <button key={v.id} aria-pressed={v.id === p?.id} onClick={() => setPlayerId(v.id)}>
              <b className="cs-jersey-number">
                <span aria-hidden="true">#</span>
                {v.number}
              </b>
              <span>
                {v.name}
                <small>
                  {v.role} · Depth {v.depth}
                </small>
              </span>
              <em data-active={v.active}>{v.active ? "Active" : "Reserve"}</em>
            </button>
          ))}
        </div>
        {!p && <p>No players match this search.</p>}
      </div>
      {p && (
        <div className="cs-player">
          <div className="cs-card-top">
            <svg viewBox="0 0 86 100" width="72" height="84" aria-hidden="true">
              <path
                d="M13 62 8 89l15 4 10-30m40-2 5 28-16 4-9-30"
                fill={bio.gear === "sleeves" ? "#263c38" : skinColors[bio.skin]}
                stroke="#243b33"
                strokeWidth="1.5"
              />
              <path
                d="M21 43 34 39Q42 46 52 39L65 43 78 58 67 67 60 59 62 96H23L25 59 19 66 7 57Z"
                fill="#2c5348"
                stroke="#b2c3aa"
                strokeWidth="2"
              />
              <path d="m11 55 9 6m47 1 8-7M32 42q11 14 22-1" stroke="#ebc987" strokeWidth="3" fill="none" />
              <path
                d="M29 19q13-14 28 1l-2 15-9 8h-7l-9-8Z"
                fill={skinColors[bio.skin]}
                stroke="#27332d"
                strokeWidth="1.5"
              />
              <path
                d="M26 24C23 0 59-2 61 22l-3 6-5-5-21-1-3 6Z"
                fill="#335c49"
                stroke="#c4bd95"
                strokeWidth="2"
              />
              <path d="M38 6q7-2 12 0l1 13-11-1Z" fill="#ebc987" />
              {bio.gear === "visor" && <path d="m31 22 25 1-4 7-18-1Z" fill="#263e4c" stroke="#a6bec1" />}
              <path d="M29 24 34 37l17 2 6-13m-26 6 23 2" stroke="#d5d3ba" strokeWidth="2" fill="none" />
              <text
                x="43"
                y="82"
                textAnchor="middle"
                fill="#f4f0de"
                fontSize="24"
                fontFamily="system-ui"
                fontWeight="800"
              >
                {p.number}
              </text>
            </svg>
            <div>
              <small>
                {p.position} · DEPTH {p.depth}
              </small>
              <h3>{p.name}</h3>
            </div>
          </div>
          {health && (
            <div className="cs-metrics" aria-label="Season condition">
              <span>
                {health.unavailable ? "Unavailable" : "Available"} <b>{health.stamina}% stamina</b>
              </span>
              <progress max={100} value={health.stamina} aria-label="Stamina" />
              <span>
                Week {health.week} workload <b>{health.workload} snaps</b>
              </span>
              <span>
                Development <b>{health.development}/3</b>
              </span>
            </div>
          )}
          <p>
            {p.archetype}
            {next && " · Next up: " + next.name}
          </p>
          <fieldset disabled={locked}>
            <label className="cs-field">
              <span>Player name</span>
              <input value={p.name} maxLength={48} onChange={(e) => update({ name: e.target.value })} />
            </label>
            <div className="cs-pair">
              <Counter label="Jersey" min={0} max={99} value={p.number} change={(number) => update({ number })} />
              <Choice
                label="Depth rank"
                value={String(p.depth)}
                options={roster
                  .filter((v) => v.position === position)
                  .map((v) => v.depth)
                  .sort((a, b) => a - b)
                  .map(String)}
                change={(v) => promote(Number(v))}
              />
            </div>
            <Choice
              label="Assignment"
              value={p.role}
              options={[...new Set([...rolesFor(position), p.role])]}
              change={(role) => update({ role })}
            />
            <label className="cs-check">
              <input type="checkbox" checked={p.active} onChange={(e) => update({ active: e.target.checked })} />
              Dress for game day
            </label>
          </fieldset>
          <Fold title="Player profile">
            <fieldset disabled={locked}>
              <div className="cs-pair">
                <Counter
                  label="Height (inches)"
                  value={bio.heightIn}
                  min={62}
                  max={84}
                  change={(heightIn) => update({ bio: { ...bio, heightIn } })}
                />
                <Counter
                  label="Weight (lb)"
                  value={bio.weightLb}
                  min={145}
                  max={390}
                  change={(weightLb) => update({ bio: { ...bio, weightLb } })}
                />
                <Choice
                  label="Portrait skin tone"
                  value={bio.skin}
                  options={Object.keys(skinColors)}
                  change={(v) => update({ bio: { ...bio, skin: v as PlayerBio["skin"] } })}
                />
                <Choice
                  label="Uniform detail"
                  value={bio.gear}
                  options={["standard", "visor", "sleeves"]}
                  change={(v) => update({ bio: { ...bio, gear: v as PlayerBio["gear"] } })}
                />
              </div>
            </fieldset>
          </Fold>
          <Fold title="Player attributes">
            <div className="cs-metrics">
              {featuredSkills[p.position].map((s) => (
                <span key={s}>
                  {words(s)} <b>{skill(p, s)}</b>
                </span>
              ))}
            </div>
            {!locked && !seasonStarted && budget && (
              <>
                <Choice
                  label="Founding archetype"
                  value={p.archetype}
                  options={[...new Set([...archetypes, p.archetype])]}
                  change={(v) => {
                    if (archetypes.includes(v as Archetype))
                      update({ ratings: archetypeRatings(budget, v as Archetype), archetype: v });
                  }}
                />
                <p>{ratingCost(budget.ratings) - ratingCost(p.ratings)} founding points available</p>
                <div className="cs-pair">
                  {ratingKeys.map((k) => (
                    <Counter
                      key={k}
                      label={k}
                      min={45}
                      max={95}
                      value={p.ratings[k]}
                      change={(v) => update({ archetype: "Custom", ratings: { ...p.ratings, [k]: v } })}
                    />
                  ))}
                </div>
              </>
            )}
          </Fold>
        </div>
      )}
    </div>
  );
}
function Practice({
  book,
  plan,
  roster,
  edit,
  locked,
}: {
  book: Playbook;
  plan: WeeklyPlan;
  roster: Player[];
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
        <PrivatePractice book={book} plan={plan} roster={roster} />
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
  const [draft, setDraft] = useState(() => restoreDeskDraft(props.draftKey, props.franchiseDraftKey));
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
  const dirty = Object.keys(patch).length > 0;
  const book = patch.book ?? props.book,
    plan = patch.plan ?? props.plan,
    roster = patch.roster ?? props.roster;
  const selected = book.plays.find((p) => p.id === selectedId) || book.plays[0];
  const problems = useMemo(
    () => [
      ...validateBookDraft(book),
      ...(props.canPlan === false ? [] : validatePlan(plan, book)),
      ...validateRosterDraft(roster, teamId),
    ],
    [book, plan, roster, teamId, props.canPlan],
  );
  const conflict = dirty && conflicted(patch, draft.bases, revision) && !saving;
  const latest = useRef({ patch, props, dirty, conflict, saving, problems });
  latest.current = { patch, props, dirty, conflict, saving, problems };
  const pending = useRef(false);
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
  useEffect(() => {
    if (!dirty || locked || conflict || saving || saveError || problems.length) return;
    const timer = setTimeout(() => {
      void save();
    }, 2200);
    return () => clearTimeout(timer);
  }, [patch, dirty, locked, conflict, saving, saveError, problems]);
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
  const sectionIcons = { "Call sheet": ClipboardList, Playbook: BookOpen, "Locker room": Shirt, Practice: Timer };
  return (
    <section className="cs-desk" aria-label="Coach’s desk" data-workspace={section}>
      <div className="cs-desk-head">
        <h2>{section}</h2>
        <span className="cs-stamp cs-sync-state" data-pending={dirty || saving} role="status">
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
      <nav aria-label="Coaching workspaces">
        {(["Call sheet", "Playbook", "Locker room", "Practice"] as CoachSection[]).map((s) => {
          const Icon = sectionIcons[s];
          return (
            <button key={s} aria-pressed={section === s} onClick={() => setSection(s)}>
              <Icon size={15} aria-hidden="true" />
              {s}
            </button>
          );
        })}
      </nav>
      {props.canPlan === false && (section === "Call sheet" || section === "Practice") && (
        <p>Weekly planning opens with your next scheduled matchup.</p>
      )}
      {section === "Practice" ? (
        <Practice
          book={book}
          plan={plan}
          roster={roster}
          edit={(v) => stage({ plan: v })}
          locked={locked || saving || props.canPlan === false}
        />
      ) : (
        <fieldset disabled={saving} className="cs-workspace">
          {section === "Playbook" && <PlaybookTools book={book} add={add} locked={locked || saving} />}
          {section === "Playbook" && selected && (
            <PlayEditor
              book={book}
              selected={selected}
              choose={setId}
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
            <fieldset disabled={locked || props.canPlan === false}>
              <WeeklyEditor book={book} plan={plan} edit={(v) => stage({ plan: v })} />
            </fieldset>
          )}
          {section === "Locker room" && teamId && (
            <RosterRecruitment
              teamId={teamId}
              roster={roster}
              savedRoster={props.roster}
              locked={locked || saving}
              seasonStarted={seasonStarted}
              onChange={(v) => stage({ roster: v })}
            />
          )}
          {section === "Locker room" && roster.length > 0 && (
            <LockerRoom
              roster={roster}
              edit={(v) => stage({ roster: v })}
              teamId={teamId}
              seasonStarted={seasonStarted}
              condition={props.condition}
              locked={locked}
            />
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
