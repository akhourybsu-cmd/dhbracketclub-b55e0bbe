import { useState } from "react";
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
import type { SnapEvent } from "../../../supabase/functions/_shared/call-sheet/engineTypes";
import { FilmRoom } from "./FilmRoom";
import type { FilmGame } from "./filmData";

const publicBook = starterBook();
const publicRoster = generateRoster("practice:reference");
interface PracticeResult {
  title: string;
  converted: number;
  pressure: number;
  game: FilmGame;
  seed: number;
}
async function runPracticeReps(
  book: Playbook,
  plan: WeeklyPlan,
  roster: Player[],
  off: string,
  def: string,
  seed: number,
): Promise<PracticeResult> {
  const { initialGame, simulateChunk } = await import("../../../supabase/functions/_shared/call-sheet/engine");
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
    const input = {
      gameId: `practice-${seed + i}`,
      seed: `practice:v1:${seed + i}`,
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
  const first = events[0];
  return {
    title:
      (book.plays.find((p) => p.id === off)?.name || off) +
      " vs " +
      (publicBook.plays.find((p) => p.id === def)?.name || def),
    converted: events.filter(
      (e) => e.counted && !e.turnover && (e.yards >= 5 || (e.scoringSide === "home" && e.points === 6)),
    ).length,
    pressure: events.filter((e) => e.pressureTime !== null).length,
    seed,
    game: {
      id: first.gameId,
      week: 0,
      events: [first],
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
      <p>Third and five from midfield. Run twelve reps against a reference defense.</p>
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
          <button aria-expanded={film} onClick={() => setFilm((v) => !v)}>
            {film ? "Close practice film" : "Inspect first rep"}
          </button>
          {film && <FilmRoom game={last.game} />}
        </>
      )}
    </div>
  );
}
