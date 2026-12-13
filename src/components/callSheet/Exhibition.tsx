import { useState } from "react";
import { Dices, Play, RefreshCw } from "lucide-react";
import { filmTeam, type Team } from "@/lib/callSheet/api";
import {
  defaultPlan,
  generateRoster,
  starterBook,
  type Player,
  type Playbook,
  type WeeklyPlan,
} from "../../../supabase/functions/_shared/call-sheet/book";
import { projectLocalFilm, type LocalFilm } from "./localFilm";

const defenses = [
  { name: "Balanced", pressure: 28, deep: 2 },
  { name: "Pressure", pressure: 65, deep: 1 },
  { name: "Coverage first", pressure: 12, deep: 3 },
] as const;

export function Exhibition({
  book,
  plan,
  roster,
  team,
  readinessIssue,
  onWatch,
}: {
  book: Playbook;
  plan: WeeklyPlan;
  roster: Player[];
  team?: Team;
  readinessIssue?: string;
  onWatch: (film: LocalFilm) => void;
}) {
  const [seed, setSeed] = useState("sunday-install"),
    [look, setLook] = useState<(typeof defenses)[number]>(defenses[0]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function play() {
    if (busy || readinessIssue || !seed.trim()) return;
    setBusy(true);
    setError("");
    try {
      const { ENGINE_VERSION, simulateGame } = await import("../../../supabase/functions/_shared/call-sheet/engine");
      const home = team
        ? filmTeam(team)
        : { id: "practice-home", name: "Scout Team", abbreviation: "SCT", color: "#285649" };
      const away = {
        id: "practice-reference",
        name: "Reference defense",
        abbreviation: "REF",
        color: "#885638",
      };
      const ownRoster = team ? roster : generateRoster(home.id),
        theirRoster = generateRoster(away.id);
      const opponent = {
        ...defaultPlan(),
        pressureRate: look.pressure,
      };
      const id = "practice-" + seed;
      const { events } = simulateGame({
        rulesVersion: ENGINE_VERSION,
        gameId: id,
        seed,
        home: {
          ...home,
          roster: ownRoster,
          book: team ? book : starterBook(),
          plan: team ? plan : defaultPlan(),
        },
        away: { ...away, roster: theirRoster, book: starterBook(), plan: opponent },
      });
      onWatch(projectLocalFilm({
        rulesVersion: ENGINE_VERSION,
        id,
        week: 0,
        home: { ...home, players: Object.fromEntries(ownRoster.map((p) => [p.id, p.name])) },
        away: { ...away, players: Object.fromEntries(theirRoster.map((p) => [p.id, p.name])) },
      }, events, team ? book : undefined));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not start the scrimmage.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="csf-exhibition">
      <summary>
        <span>Private exhibition</span>
        <Play size={15} />
      </summary>
      <div>
        <p>
          {readinessIssue ??
            (team
              ? "Try your saved calls against the scout team."
              : "Try an exhibition with two scout teams.")}
        </p>
        <div className="csf-scout-looks" role="group" aria-label="Reference defense">
          {defenses.map((d) => (
            <button type="button" key={d.name} aria-pressed={look === d} disabled={busy} onClick={() => setLook(d)}>
              <svg viewBox="0 0 108 44" aria-hidden="true">
                <path d="M0 34h108" stroke="#93a99c" strokeDasharray="4 4" />
                {Array.from({ length: d.deep }, (_, i) => (
                  <path key={i} d={`M${(i + .5) * (108 / d.deep)} 8v9`}
                    stroke="#92cfcc" strokeWidth={46 / d.deep} strokeLinecap="round" opacity=".24" />
                ))}
                {[11, 28, 45, 63, 80, 97].map((x, i) => {
                  const blitz = i >= d.deep - 1 && i <= 6 - d.deep;
                  const y = blitz ? 23 : 12;
                  return (
                    <g key={x}>
                      <circle cx={x} cy={y} r="3.6" fill={blitz ? "#ffd68e" : "#ade7de"} />
                      {blitz && <path d={`M${x} 27v13m-3-4 3 4 3-4`} stroke="#ffd68e" strokeWidth="1.5" fill="none" />}
                    </g>
                  );
                })}
              </svg>
              <b>{d.name}</b>
              <small>{d.pressure}% pressure setting</small>
            </button>
          ))}
        </div>
        <div className="csf-exhibition-seed">
          <label>
            Replay seed
            <input maxLength={48} disabled={busy} value={seed} onChange={(e) => setSeed(e.target.value)} />
          </label>
          <button aria-label="New replay seed" title="New replay seed" disabled={busy}
            onClick={() => setSeed(crypto.randomUUID().slice(0, 8))}><Dices size={19} /></button>
          <button disabled={busy || !!readinessIssue || !seed.trim()} onClick={() => void play()}>
            {busy ? <RefreshCw size={15} className="motion-safe:animate-spin" /> : <Play size={15} />} Run exhibition
          </button>
        </div>
        {error && <p role="alert">{error}</p>}
      </div>
    </details>
  );
}
