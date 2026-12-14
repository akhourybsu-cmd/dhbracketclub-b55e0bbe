import { useState } from "react";
import { ChevronDown, Clapperboard, Trophy } from "lucide-react";
import type { PlayerRecord, PlayerStatLine } from "@/lib/callSheet/api";
import {
  aggregateGames,
  gameResult,
  gameRange,
  type PlayerGame,
  gameSplits,
  splitYears,
  statValue,
  type PlayerHistory,
  type PlayerYear,
} from "@/lib/callSheet/playerHistory";
import { playerStatLabel } from "@/lib/callSheet/playerStats";
import { highlights, positionStats, shortStat } from "@/lib/callSheet/profileColumns";
import { profileMetrics } from "@/lib/callSheet/profileMetrics";
import { Coverage, Scorebook } from "./ProfileScorebook";
import type { ProfileScope } from "./playerProfileContext";

type Position = PlayerRecord["position"];
type Row = { label: string; line: PlayerStatLine; year?: PlayerYear; games: PlayerGame[] };

function statOptions(position: Position, games: PlayerGame[]) {
  return [
    ...new Set([
      ...highlights[position],
      ...positionStats[position],
      "snaps",
      ...games.flatMap((g) => (g.credited ? Object.keys(g.stats) : [])),
    ]),
  ];
}

function Comparison({
  position,
  rows,
  games,
  onYear,
}: {
  position: Position;
  rows: Row[];
  games: PlayerGame[];
  onYear?: (id: string) => void;
}) {
  const total = aggregateGames(games);
  const [mode, setMode] = useState("Totals");
  const [field, setField] = useState("");
  const options = statOptions(position, games);
  const stat = options.includes(field) ? field : options[0];
  const breakdown = mode === "By stat";
  const rates = mode === "Efficiency";
  const columns = breakdown
    ? [
        { key: "total", short: "Total", label: "Total" },
        { key: "average", short: "Avg", label: "Average per game" },
        { key: "high", short: "High", label: "Single-game high" },
      ]
    : rates
      ? profileMetrics(position, total).slice(0, 3)
      : highlights[position].map((key) => ({ key, short: shortStat(key), label: playerStatLabel(key) }));
  function cells(line: PlayerStatLine, sample: PlayerGame[]) {
    if (breakdown) {
      const range = gameRange(sample, stat);
      return (
        <>
          <td>{range.count}</td>
          <td>{range.total?.toLocaleString() ?? "—"}</td>
          <td>{range.average?.toFixed(1) ?? "—"}</td>
          <td>{range.high?.toLocaleString() ?? "—"}</td>
        </>
      );
    }
    const metrics = rates ? profileMetrics(position, line) : [];
    const hasBook = !!(line.creditedGames ?? line.gamesOnRoster);
    return (
      <>
        <td>{hasBook ? line.gamesPlayed : "—"}</td>
        {columns.map(({ key }) => (
          <td key={key}>
            {rates
              ? (metrics.find((m) => m.key === key)?.display ?? "—")
              : (statValue(line, key)?.toLocaleString() ?? "—")}
          </td>
        ))}
      </>
    );
  }
  return (
    <>
      <div className="csf-profile-toggle" role="group" aria-label="Compare statistics">
        {["Totals", "Efficiency", "By stat"].map((label) => (
          <button type="button" key={label} aria-pressed={mode === label} onClick={() => setMode(label)}>
            {label}
          </button>
        ))}
      </div>
      {breakdown && (
        <label className="csf-profile-field">
          Compare
          <select value={stat} onChange={(e) => setField(e.target.value)}>
            {options.map((k) => (
              <option value={k} key={k}>
                {playerStatLabel(k)}
              </option>
            ))}
          </select>
        </label>
      )}
      <table className="csf-yearbook" aria-label={onYear ? "Franchise career" : "Situational splits"}>
        <thead>
          <tr>
            <th scope="col">{onYear ? "Season" : "Split"}</th>
            <th scope="col" aria-label="Games played">
              GP
            </th>
            {columns.map((c) => (
              <th key={c.key} scope="col" title={c.label} aria-label={c.label}>
                {c.short}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ label, line, year, games: sample }) => (
            <tr key={year?.id ?? label}>
              <th scope="row">
                {year && onYear ? (
                  <button type="button" onClick={() => onYear(year.id)}>
                    <small>S{year.number} ›</small> {label}
                  </button>
                ) : (
                  label
                )}
              </th>
              {cells(line, sample)}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">{onYear ? "Career" : "All"}</th>
            {cells(total, games)}
          </tr>
        </tfoot>
      </table>
      <small>
        {breakdown
          ? "GP counts games played with this stat tracked. High is the largest single-game total."
          : columns.map((c) => c.short + " · " + c.label).join(" / ")}
      </small>
      <Coverage line={total} />
    </>
  );
}

const stageName = { regular: "Week", semifinal: "Semifinal", final: "Final", decider: "Decider" };

function GameLog({
  year,
  position,
  onOpen,
}: {
  year: PlayerYear;
  position: Position;
  onOpen: ProfileScope["onOpen"];
}) {
  const [chosen, setStat] = useState("");
  const fields = statOptions(position, year.games);
  const stat = fields.includes(chosen) ? chosen : fields[0];
  const games = year.games.map((game) => {
    const line = aggregateGames([game]);
    return { game, line, result: gameResult(game), value: statValue(line, stat) };
  });
  const scale = Math.max(1, ...games.map((g) => Math.abs(g.value ?? 0)));
  const high = Math.max(0, ...games.map((g) => g.value ?? 0));
  return (
    <>
      <label className="csf-profile-field">
        Track stat
        <select value={stat} onChange={(e) => setStat(e.target.value)}>
          {fields.map((key) => (
            <option value={key} key={key}>
              {playerStatLabel(key)}
            </option>
          ))}
        </select>
      </label>
      <div className="csf-gamebook">
        {games.map(({ game, line, result, value }) => {
          const played = line.gamesPlayed > 0;
          const best =
            games.length > 1 &&
            high > 0 &&
            value === high &&
            ![
              "interceptionsThrown",
              "sackYards",
              "sacksTaken",
              "fumbles",
              "fumblesLost",
              "completionsAllowed",
              "puntTouchbacks",
            ].includes(stat);
          return (
            <details key={game.fixtureId} className="csf-stat-game">
              <summary>
                <span>
                  <small>
                    {stageName[game.stage]} {game.week}{" "}
                    {result && (
                      <b data-result={result}>
                        {result} {game.pointsFor}–{game.pointsAgainst}
                      </b>
                    )}
                  </small>
                  <strong>
                    {game.home ? "vs. " : "@ "}
                    {game.opponent}
                  </strong>
                  {played && value !== null && (
                    <span className="csf-stat-track" aria-hidden>
                      <span
                        key={stat}
                        data-negative={value < 0}
                        style={{ width: (Math.abs(value) / scale) * 100 + "%" }}
                      />
                    </span>
                  )}
                </span>
                <span className="csf-game-value">
                  {best && <Trophy size={15} aria-label="Season high" />}
                  {!game.credited
                    ? "No scorebook"
                    : !played
                      ? game.dressed
                        ? "DNP"
                        : "Inactive"
                      : (value?.toLocaleString() ?? "—")}
                </span>
                <ChevronDown size={16} aria-hidden />
              </summary>
              <div className="csf-stat-game-detail">
                {!game.credited ? (
                  <p>Individual credits unavailable for this game.</p>
                ) : !played ? (
                  <p>{game.dressed ? "Dressed but played no snaps." : "On the roster but did not dress."}</p>
                ) : (
                  <>
                    <Scorebook position={position} line={line} />
                    <Coverage line={line} />
                  </>
                )}
                {onOpen && (
                  <button
                    type="button"
                    className="csf-stat-film"
                    onClick={() => onOpen(game.fixtureId, year.id)}
                  >
                    <Clapperboard size={16} aria-hidden /> Open game film
                  </button>
                )}
              </div>
            </details>
          );
        })}
      </div>
    </>
  );
}

export type HistoryTab = "Career" | "Game log" | "Splits";

export function ProfileHistory({
  history,
  tab,
  postseason,
  career,
  position,
  scope,
  yearId,
  openYear,
}: {
  history: PlayerHistory;
  tab: HistoryTab;
  postseason: boolean;
  career: boolean;
  position: Position;
  scope: ProfileScope;
  yearId: string;
  openYear: (year: string) => void;
}) {
  const years = splitYears(history, postseason);
  const current = years.find((y) => y.id === scope.season.id);
  const period = postseason ? "postseason" : "regular season";
  const empty = <p>No published {period} games for this player.</p>;
  if (!years.length) return empty;
  if (tab === "Game log") {
    const year = years.find((y) => y.id === yearId) ?? current ?? years[0];
    return (
      <>
        {years.length > 1 && (
          <label className="csf-profile-field">
            Game log season
            <select value={year.id} onChange={(e) => openYear(e.target.value)}>
              {years.map((y) => (
                <option key={y.id} value={y.id}>
                  S{y.number} · {y.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {year.games.length ? (
          <GameLog key={year.id} year={year} position={position} onOpen={scope.onOpen} />
        ) : (
          empty
        )}
      </>
    );
  }
  const all = years
    .slice()
    .reverse()
    .flatMap((y) => y.games);
  if (tab === "Career") {
    const rows = years.map((year) => ({
      year,
      label: year.name,
      line: aggregateGames(year.games),
      games: year.games,
    }));
    return (
      <>
        <h4>Franchise career · Through S{scope.season.number}</h4>
        <Comparison position={position} rows={rows} games={all} onYear={openYear} />
      </>
    );
  }
  const games = career ? all : (current?.games ?? []);
  return games.length ? (
    <>
      <Comparison position={position} rows={gameSplits(games)} games={games} />
      <small>
        One score includes ties and margins of eight or less.
        {games.length > 3 ? " Last 3 covers the latest three games on the roster." : ""}
      </small>
    </>
  ) : (
    empty
  );
}
