import { useState, type CSSProperties } from "react";
import { Check, ChevronDown, Film, Flag, Minus, Play as PlayIcon, Search } from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import {
  defaultPlan,
  generateRoster,
  starterBook,
  validateBook,
  validatePlan,
  validateRoster,
  type Play,
  type Playbook,
  type Player,
  type Unit,
  type WeeklyPlan,
} from "../../../supabase/functions/_shared/call-sheet/book";
import { direction, type GameInput } from "../../../supabase/functions/_shared/call-sheet/state";
import { netScrimmageYards, snapCredit } from "../../../supabase/functions/_shared/call-sheet/scorebook";
import type { PublicSnap, SnapEvent } from "../../../supabase/functions/_shared/call-sheet/engineTypes";
import { CallMark } from "./PlayIndex";
import { FilmRoom } from "./FilmRoom";
import { projectLocalFilm, type LocalFilm } from "./localFilm";
import "./practice.css";

const publicBook = starterBook();
const publicRoster = generateRoster("practice:reference");
const repCount = 12;
const drills = [
  { label: "3rd & 5", spot: "Midfield", yard: 50, toGo: 5, situation: "thirdMedium" },
  { label: "3rd & 10", spot: "Own 25", yard: 25, toGo: 10, situation: "thirdLong" },
  { label: "3rd & goal", spot: "From the 2", yard: 98, toGo: 2, situation: "goalLine" },
] as const;
type Drill = typeof drills[number];

interface PracticeResult {
  title: string;
  tally: string;
  pressure: number;
  reps: LocalFilm[];
  seed: number;
  unit: Unit;
}

// Use the same credits as the film's scorebook. A flag that erases a play
// cannot earn a defensive stop, and interception depth isn't a passing gain.
function grade(snap: PublicSnap, unit: Unit) {
  const side = snap.before.offense;
  const attempt = snapCredit(snap, side, "thirdDownAttempts") > 0;
  const converted = snapCredit(snap, side, "thirdDownConversions") > 0;
  const won = attempt && (unit === "offense" ? converted : !converted);
  const yards = netScrimmageYards(snap, side);
  const display = !attempt ? "Flag" : snap.outcome === "interception" ? "INT" :
    snap.turnover ? "Lost" : snap.points === 6 ? "TD" : (yards > 0 ? "+" : "") + yards;
  return { attempt, won, yards, display };
}

async function runPracticeReps(
  book: Playbook,
  plan: WeeklyPlan,
  roster: Player[],
  own: Play,
  opponent: Play,
  seed: number,
  drill: Drill,
): Promise<PracticeResult> {
  const { ENGINE_VERSION, initialGame, simulateChunk } = await import(
    "../../../supabase/functions/_shared/call-sheet/engine"
  );
  const events: SnapEvent[] = [];
  const home = {
    id: "practice:coach",
    name: "Our " + own.unit,
    book,
    roster,
    plan: {
      ...plan,
      openingScript: [],
      rules: [{ unit: own.unit, situation: drill.situation, playId: own.id }],
    },
  };
  const away = {
    id: "practice:reference",
    name: "Reference " + opponent.unit,
    book: publicBook,
    roster: publicRoster,
    plan: {
      ...defaultPlan(),
      openingScript: [],
      rules: [{ unit: opponent.unit, situation: drill.situation, playId: opponent.id }],
    },
  };
  const offense = own.unit === "offense" ? "home" : "away";
  for (let i = 0; i < repCount; i++) {
    const input: GameInput = {
      rulesVersion: ENGINE_VERSION,
      gameId: `practice-${seed + i}`,
      seed: `practice:v${ENGINE_VERSION}:${seed + i}`,
      postseason: false,
      home,
      away,
    };
    const state = initialGame(input);
    Object.assign(state, {
      phase: "snap",
      period: 2,
      clock: 390,
      offense,
      yard: drill.yard,
      lineToGain: drill.yard + drill.toGo,
      toGo: drill.toGo,
      down: 3,
      direction: direction(offense, 2),
      drive: 1,
      clockRunning: false,
    });
    const snap = simulateChunk(input, state, 1).events[0];
    if (!snap) throw new Error("The practice rep did not complete.");
    events.push(snap);
  }
  const header: Omit<LocalFilm["game"], "id" | "events"> = {
    rulesVersion: ENGINE_VERSION,
    week: 0,
    home: {
      id: home.id,
      name: home.name,
      abbreviation: "OUR",
      color: "#326951",
      players: Object.fromEntries(roster.map((p) => [p.id, p.name])),
    },
    away: {
      id: away.id,
      name: away.name,
      abbreviation: "REF",
      color: "#455a72",
      players: Object.fromEntries(publicRoster.map((p) => [p.id, p.name])),
    },
  };
  const grades = events.map((event) => grade(event, own.unit));
  const wins = grades.filter((g) => g.won).length;
  const counted = grades.filter((g) => g.attempt).length;
  return {
    title: drill.label + " · " + own.name + " vs " + opponent.name,
    tally: wins + "/" + counted + (own.unit === "offense" ? " conversions" : " stops"),
    pressure: events.filter((e) => snapCredit(e, offense === "home" ? "away" : "home", "pressures") > 0).length,
    unit: own.unit,
    seed,
    reps: events.map((event) => projectLocalFilm({ ...header, id: event.gameId }, [event], book)),
  };
}

function DrillCard({ label, calls, selected, choose, busy }: {
  label: string;
  calls: Play[];
  selected: Play;
  choose: (id: string) => void;
  busy: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState("");
  const matches = calls.filter((call) =>
    [call.name, call.formation, call.kind].join(" ").toLowerCase().includes(term.toLowerCase().trim()),
  );
  return (
    <Dialog open={open} onOpenChange={(next) => { setOpen(next); setTerm(""); }}>
      <DialogTrigger asChild>
        <button className="cs-drill-card" type="button" disabled={busy}>
          <span>{label} <ChevronDown size={13} aria-hidden /></span>
          <CallMark play={selected} key={selected.id} />
          <strong>{selected.name}</strong>
        </button>
      </DialogTrigger>
      <DialogContent className="cs-desk cs-library-dialog" aria-describedby={undefined}
        onOpenAutoFocus={(event) => {
          // Don't raise a phone keyboard until the coach chooses search.
          const active = event.currentTarget instanceof HTMLElement &&
            event.currentTarget.querySelector<HTMLButtonElement>('[aria-pressed="true"]');
          if (active) {
            event.preventDefault();
            active.focus();
          }
        }}>
        <DialogTitle>{label}</DialogTitle>
        <label className="cs-index-search">
          <Search size={16} aria-hidden />
          <input type="search" aria-label="Search practice plays" placeholder="Play or formation"
            value={term} onChange={(e) => setTerm(e.target.value)} />
        </label>
        <div className="cs-library-results">
          {matches.map((call) => (
            <button type="button" key={call.id} className="cs-library-card" aria-pressed={call.id === selected.id}
              onClick={() => { choose(call.id); setOpen(false); }}>
              <CallMark play={call} />
              <span><strong>{call.name}</strong><small>{call.formation}</small></span>
              {call.id === selected.id && <Check size={14} className="cs-index-check" aria-hidden />}
            </button>
          ))}
        </div>
        {!matches.length && <p role="status">No matching calls.</p>}
      </DialogContent>
    </Dialog>
  );
}

export function PrivatePractice({ book, plan, roster }: { book: Playbook; plan: WeeklyPlan; roster: Player[] }) {
  const [unit, setUnit] = useState<Unit>("offense");
  const [drill, setDrill] = useState<Drill>(drills[0]);
  const [choices, setChoices] = useState({
    offense: { own: "quick-outs", ref: "press-one" },
    defense: { own: "press-one", ref: "quick-outs" },
  });
  const ownCalls = book.plays.filter((play) => play.unit === unit);
  const referenceCalls = publicBook.plays.filter((play) => play.unit !== unit);
  const own = ownCalls.find((p) => p.id === choices[unit].own) ?? ownCalls[0];
  const opponent = referenceCalls.find((p) => p.id === choices[unit].ref) ?? referenceCalls[0];
  const [seed, setSeed] = useState("1");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [last, setLast] = useState<PracticeResult | null>(null);
  const [prior, setPrior] = useState<PracticeResult | null>(null);
  const [film, setFilm] = useState(false);
  const [selectedRep, setSelectedRep] = useState(0);
  const validSeed = Number.isInteger(Number(seed)) && Number(seed) >= 1 && Number(seed) <= 100000;
  const invalid = validateBook(book)[0] || validatePlan(plan, book)[0] ||
    validateRoster(roster, roster[0]?.id.replace(/-\d+$/, "") || "")[0];

  async function rehearse() {
    if (busy || invalid || !own || !validSeed) return;
    setBusy(true);
    setError("");
    try {
      const result = await runPracticeReps(book, plan, roster, own, opponent, Number(seed), drill);
      setPrior(last);
      setLast(result);
      setSelectedRep(0);
      setFilm(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Practice couldn’t load. Try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="cs-drill">
      <div className="cs-unit-head">
        <h3>Private practice</h3>
        <span>{repCount} reps</span>
      </div>
      <div role="group" className="cs-drill-switch" aria-label="Practice unit">
        {(["offense", "defense"] as const).map((side) => (
          <button key={side} type="button" disabled={busy} aria-pressed={side === unit} onClick={() => setUnit(side)}>
            {side === "offense" ? "Offense" : "Defense"}
          </button>
        ))}
      </div>
      <div role="group" className="cs-drill-presets" aria-label="Field position">
        {drills.map((choice) => (
          <button type="button" key={choice.label} disabled={busy} aria-pressed={choice === drill}
            onClick={() => setDrill(choice)}>
            {choice.label}
            <small>{choice.spot}</small>
          </button>
        ))}
      </div>
      {own && (
        <div className="cs-drill-matchup">
          <DrillCard label={"Your " + unit} calls={ownCalls} selected={own} busy={busy}
            choose={(id) => setChoices({ ...choices, [unit]: { ...choices[unit], own: id } })} />
          <DrillCard label={"Scout " + opponent.unit} calls={referenceCalls} selected={opponent} busy={busy}
            choose={(id) => setChoices({ ...choices, [unit]: { ...choices[unit], ref: id } })} />
        </div>
      )}
      {invalid ? <p>{invalid}</p> : (
        <div className="cs-drill-launch">
          <label>Seed
            <input type="number" aria-label="Practice seed" inputMode="numeric" min={1} max={100000}
              disabled={busy} value={seed} aria-invalid={!validSeed} onChange={(e) => setSeed(e.target.value)} />
          </label>
          <button type="button" className="cs-primary" disabled={busy || !validSeed} onClick={() => void rehearse()}>
            <PlayIcon size={15} aria-hidden fill="currentColor" />
            {busy ? "Running reps…" : "Run install"}
          </button>
        </div>
      )}
      {!validSeed && <p role="alert">Choose a seed from 1 to 100,000.</p>}
      {error && <p role="alert">{error}</p>}
      {last && (
        <>
          <output className="cs-practice-result" aria-live="polite">
            <strong>{last.title}</strong>
            <span>{last.tally} · {last.pressure} pressured · seed {last.seed}</span>
            {prior && (
              <span>Previous · {prior.title} · {prior.tally} · {prior.pressure} pressured · seed {prior.seed}</span>
            )}
          </output>
          <div className="cs-rep-grid" role="group" aria-label="Practice rep film">
            {last.reps.map((rep, i) => {
              const snap = rep.game.events[0];
              const { attempt, won, display, yards } = grade(snap, last.unit);
              return (
                <button
                  type="button"
                  key={rep.game.id}
                  aria-label={`Watch rep ${i + 1} · ${snap.outcome} · ${yards} yards`}
                  aria-pressed={film && selectedRep === i}
                  data-converted={won}
                  style={{ "--rep-order": i } as CSSProperties}
                  onClick={() => {
                    setSelectedRep(i);
                    setFilm(true);
                  }}
                >
                  <span>
                    {!attempt ? <Flag size={12} aria-hidden /> : won ? <Check size={12} aria-hidden /> : <Minus size={12} aria-hidden />}
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <b>{display}</b>
                </button>
              );
            })}
          </div>
          <button type="button" className="cs-watch-rep" aria-expanded={film} onClick={() => setFilm((v) => !v)}>
            <Film size={15} aria-hidden />
            {film
              ? "Close practice film"
              : selectedRep === 0
                ? "Inspect first rep"
                : "Inspect rep " + (selectedRep + 1)}
          </button>
          {film && <FilmRoom {...last.reps[selectedRep]} />}
        </>
      )}
    </div>
  );
}
