import { useState } from "react";
import { Play, RefreshCw } from "lucide-react";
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
    [look, setLook] = useState("balanced"),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function play() {
    if (busy || readinessIssue) return;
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
        pressureRate: look === "pressure" ? 65 : look === "umbrella" ? 12 : 28,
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
        <label>
          Reference defense
          <select value={look} onChange={(e) => setLook(e.target.value)}>
            <option value="balanced">Balanced</option>
            <option value="pressure">Pressure</option>
            <option value="umbrella">Coverage first</option>
          </select>
        </label>
        <label>
          Replay seed
          <input maxLength={48} value={seed} onChange={(e) => setSeed(e.target.value)} />
        </label>
        <button disabled={busy || !!readinessIssue || !seed.trim()} onClick={() => void play()}>
          {busy ? <RefreshCw size={15} /> : <Play size={15} />} Run exhibition
        </button>
        {error && <p role="alert">{error}</p>}
      </div>
    </details>
  );
}
