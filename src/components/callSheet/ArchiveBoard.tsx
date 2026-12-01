import { useMemo, useState } from "react";
import { Play } from "lucide-react";
import type { FilmGame } from "./filmData";
import { clockLabel, periodName } from "./filmData";
const awards = {
  passing: {
    title: "Passing",
    metric: "passYards",
    opportunity: "passAttempts",
    min: 10,
    unit: "yd/att",
  },
  rushing: {
    title: "Rushing",
    metric: "rushYards",
    opportunity: "rushAttempts",
    min: 5,
    unit: "yd/carry",
  },
  receiving: {
    title: "Receiving",
    metric: "receivingYards",
    opportunity: "targets",
    min: 4,
    unit: "yd/target",
  },
  kicking: {
    title: "Field goals",
    metric: "fieldGoalsMade",
    opportunity: "fieldGoalsAttempted",
    min: 2,
    unit: "made/att",
  },
};
type Award = keyof typeof awards;
interface Line {
  id: string;
  name: string;
  team: string;
  metric: number;
  attempts: number;
  film?: { gameId: string; seq: number; time: string };
}
function leaderTable(games: FilmGame[], award: Award) {
  const definition = awards[award],
    players = new Map<string, Line>();
  let metric = 0,
    attempts = 0;
  for (const g of games)
    for (const s of g.events)
      for (const c of s.credits) {
        if (
          !c.player ||
          (c.stat !== definition.metric && c.stat !== definition.opportunity)
        )
          continue;
        const key = g[c.side].id + "/" + c.player,
          actor = s.actors?.find((a) => a.id === c.player);
        const player = players.get(key) ?? {
          id: c.player,
          name:
            g[c.side].players?.[c.player] ??
            (actor
              ? `#${actor.number} ${actor.position}`
              : "Player " + c.player.split("-").pop()),
          team: g[c.side].abbreviation,
          metric: 0,
          attempts: 0,
        };
        if (c.stat === definition.metric) {
          player.metric += c.value;
          metric += c.value;
          if (c.value > 0)
            player.film = {
              gameId: g.id,
              seq: s.seq,
              time:
                periodName(s.before.period) + " " + clockLabel(s.before.clock),
            };
        } else {
          player.attempts += c.value;
          attempts += c.value;
        }
        players.set(key, player);
      }
  const baseline = attempts ? metric / attempts : 0;
  return [...players.values()]
    .filter((p) => p.attempts >= definition.min)
    .map((p) => ({
      ...p,
      rate: p.metric / p.attempts,
      adjusted:
        (p.metric + definition.min * baseline) / (p.attempts + definition.min),
    }))
    .sort(
      (a, b) =>
        b.adjusted - a.adjusted ||
        b.attempts - a.attempts ||
        a.id.localeCompare(b.id),
    );
}
export function ArchiveBoard({
  games,
  onOpen,
}: {
  games: FilmGame[];
  onOpen: (id: string, seq: number) => void;
}) {
  const [award, setAward] = useState<Award>("passing"),
    [span, setSpan] = useState("all");
  const window = useMemo(
    () => games.filter((g) => span === "all" || g.week === Number(span)),
    [games, span],
  );
  const table = useMemo(() => leaderTable(window, award), [window, award]);
  const definition = awards[award];
  return (
    <details className="csf-film-details">
      <summary>League leaders</summary>
      <div className="csf-feed-filters">
        <label>
          Unit
          <select
            value={award}
            onChange={(e) => setAward(e.target.value as Award)}
          >
            {Object.entries(awards).map(([k, v]) => (
              <option key={k} value={k}>
                {v.title}
              </option>
            ))}
          </select>
        </label>
        <label>
          Weeks
          <select value={span} onChange={(e) => setSpan(e.target.value)}>
            <option value="all">All displayed weeks</option>
            {[...new Set(games.map((g) => g.week))]
              .sort((a, b) => b - a)
              .map((w) => (
                <option value={w} key={w}>
                  Week {w}
                </option>
              ))}
          </select>
        </label>
      </div>
      <p>
        Minimum {definition.min} attempts. Ranking adds {definition.min}{" "}
        league-average attempts to each player’s rate. The table shows the
        observed rate.
      </p>
      {table.length ? (
        <table className="csf-film-table">
          <thead>
            <tr>
              <th>Player</th>
              <th>{definition.unit}</th>
              <th>Attempts</th>
              <th>Film</th>
            </tr>
          </thead>
          <tbody>
            {table.slice(0, 20).map((p) => (
              <tr key={p.team + p.id}>
                <th scope="row">
                  {p.name} <small>{p.team}</small>
                </th>
                <td>{p.rate.toFixed(2)}</td>
                <td>{p.attempts}</td>
                <td>
                  {p.film && (
                    <button
                      className="csf-time-link"
                      aria-label={`Watch ${p.name} · ${p.film.time}`}
                      onClick={() => onOpen(p.film!.gameId, p.film!.seq)}
                    >
                      <Play />
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p>Insufficient attempts in this window.</p>
      )}
    </details>
  );
}
