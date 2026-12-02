import { useState } from "react";
import { ArrowUpRight, Minus } from "lucide-react";
import {
  defaultPlan,
  generateRoster,
  starterBook,
  validateBook,
  validatePlan,
  validateRoster,
  type Playbook,
  type Player,
  type WeeklyPlan,
} from "../../../supabase/functions/_shared/call-sheet/book";
import type { GameInput } from "../../../supabase/functions/_shared/call-sheet/state";
import type { SnapEvent } from "../../../supabase/functions/_shared/call-sheet/engineTypes";
import { FilmRoom } from "./FilmRoom";
import type { FilmGame } from "./filmData";

const publicBook = starterBook();
const publicRoster = generateRoster("practice:reference");
interface PracticeResult {
  title: string;
  converted: number;
  pressure: number;
  game: Pick<FilmGame, "rulesVersion" | "week" | "home" | "away">;
  reps: SnapEvent[];
  seed: number;
}
const convertedRep = (e: SnapEvent) =>
  e.counted && !e.turnover && (e.yards >= e.before.toGo || (e.scoringSide === "home" && e.points === 6));
async function runPracticeReps(
  book: Playbook,
  plan: WeeklyPlan,
  roster: Player[],
  off: string,
  def: string,
  seed: number,
): Promise<PracticeResult> {
  const { ENGINE_VERSION, initialGame, simulateChunk } = await import(
    "../../../supabase/functions/_shared/call-sheet/engine"
  );
  const events: SnapEvent[] = [];
  const home = {
    id: "practice:coach",
    name: "Scout offense",
    book,
    roster,
    plan: {
      ...plan,
      openingScript: [],
      rules: [{ unit: "offense" as const, situation: "thirdMedium" as const, playId: off }],
    },
  };
  const away = {
    id: "practice:reference",
    name: "Reference defense",
    book: publicBook,
    roster: publicRoster,
    plan: {
      ...defaultPlan(),
      rules: [{ unit: "defense" as const, situation: "thirdMedium" as const, playId: def }],
    },
  };
  for (let i = 0; i < 12; i++) {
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
      offense: "home",
      yard: 50,
      lineToGain: 55,
      toGo: 5,
      down: 3,
      direction: 1,
      drive: 1,
      clockRunning: false,
    });
    const snap = simulateChunk(input, state, 1).events[0];
    if (!snap) throw new Error("The practice rep did not complete.");
    events.push(snap);
  }
  return {
    title:
      (book.plays.find((p) => p.id === off)?.name || off) +
      " vs " +
      (publicBook.plays.find((p) => p.id === def)?.name || def),
    converted: events.filter(convertedRep).length,
    pressure: events.filter((e) => e.pressureTime !== null).length,
    seed,
    reps: events,
    game: {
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
    },
  };
}
export function PrivatePractice({ book, plan, roster }: { book: Playbook; plan: WeeklyPlan; roster: Player[] }) {
  const [off, setOff] = useState(
    book.plays.find((p) => p.id === "quick-outs")?.id || book.plays.find((p) => p.unit === "offense")?.id || "",
  );
  const [def, setDef] = useState("press-one"),
    [seed, setSeed] = useState(1),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [last, setLast] = useState<PracticeResult | null>(null),
    [prior, setPrior] = useState<PracticeResult | null>(null),
    [film, setFilm] = useState(false);
  const [selectedRep, setSelectedRep] = useState(0);
  async function rehearse() {
    if (busy) return;
    const [invalid] = [
      ...validateBook(book),
      ...validatePlan(plan, book),
      ...validateRoster(roster, roster[0]?.id.replace(/-\d+$/, "") || ""),
    ];
    if (invalid) {
      setError(invalid);
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = await runPracticeReps(book, plan, roster, off, def, seed);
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
      <h3>Private install reps</h3>
      <div className="cs-drill-scorebug" aria-label="Third and five from midfield, twelve reps">
        <strong>3rd &amp; 5</strong>
        <span>Midfield</span>
        <b>12 reps</b>
      </div>
      <label className="cs-field">
        <span>Offensive install</span>
        <select value={off} onChange={(e) => setOff(e.target.value)}>
          {book.plays
            .filter((p) => p.unit === "offense")
            .map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
        </select>
      </label>
      <label className="cs-field">
        <span>Reference defense</span>
        <select value={def} onChange={(e) => setDef(e.target.value)}>
          {publicBook.plays
            .filter((p) => p.unit === "defense")
            .map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
        </select>
      </label>
      <label className="cs-field">
        <span>Practice seed</span>
        <input
          type="number"
          min={1}
          max={100000}
          value={seed}
          onChange={(e) => setSeed(Math.max(1, Math.min(100000, Math.trunc(Number(e.target.value)) || 1)))}
        />
      </label>
      <button disabled={busy} onClick={() => void rehearse()}>
        {busy ? "Running reps…" : "Run install"}
      </button>
      {error && <p role="alert">{error}</p>}
      {last && (
        <>
          <output className="cs-practice-result" aria-live="polite">
            <strong>{last.title}</strong>
            <span>
              {last.converted}/12 conversions · {last.pressure}/12 pressured reps · seed {last.seed}
            </span>
            {prior && (
              <span>
                Previous · {prior.title} · {prior.converted}/12 conversions · {prior.pressure}/12 pressured · seed{" "}
                {prior.seed}
              </span>
            )}
          </output>
          <div className="cs-rep-grid" role="group" aria-label="Practice rep film">
            {last.reps.map((rep, i) => {
              const converted = convertedRep(rep);
              return (
                <button
                  type="button"
                  key={rep.gameId}
                  aria-label={"Watch rep " + (i + 1) + " · " + rep.outcome + " · " + rep.yards + " yards"}
                  aria-pressed={film && selectedRep === i}
                  data-converted={converted}
                  onClick={() => {
                    setSelectedRep(i);
                    setFilm(true);
                  }}
                >
                  {converted ? (
                    <ArrowUpRight size={12} aria-hidden="true" />
                  ) : (
                    <Minus size={12} aria-hidden="true" />
                  )}
                  {String(i + 1).padStart(2, "0")}
                </button>
              );
            })}
          </div>
          <button aria-expanded={film} onClick={() => setFilm((v) => !v)}>
            {film
              ? "Close practice film"
              : selectedRep === 0
                ? "Inspect first rep"
                : "Inspect rep " + (selectedRep + 1)}
          </button>
          {film && (
            <FilmRoom
              game={{ ...last.game, id: last.reps[selectedRep].gameId, events: [last.reps[selectedRep]] }}
            />
          )}
        </>
      )}
    </div>
  );
}
