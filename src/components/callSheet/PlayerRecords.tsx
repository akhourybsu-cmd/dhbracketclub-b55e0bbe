import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown } from "lucide-react";
import { PlayerPerformance } from "./PlayerPerformance";
import { playerRecords, type Season, type PlayerRecord } from "@/lib/callSheet/api";
import { positionNames } from "@/lib/callSheet/recruitment";
import { playerStatLabel, v2PlayerStats } from "@/lib/callSheet/playerStats";
import "./player-records.css";

const positionStats: Record<PlayerRecord["position"], string[]> = {
  QB: ["passAttempts", "completions", "passYards", "passingTD", "interceptionsThrown", "sacksTaken"],
  RB: ["rushAttempts", "rushYards", "rushingTD", "receptions", "receivingYards", "fumblesLost"],
  WR: ["targets", "receptions", "receivingYards", "receivingTD", "routesRun"],
  TE: ["targets", "receptions", "receivingYards", "receivingTD", "runBlockSnaps", "passBlockSnaps"],
  OL: ["offensiveSnaps", "runBlockSnaps", "passBlockSnaps"],
  DL: ["defensiveSnaps", "tackles", "tacklesForLoss", "sacks", "pressures", "passRushSnaps"],
  LB: ["defensiveSnaps", "tackles", "sacks", "interceptions", "forcedFumbles", "coverageSnaps"],
  DB: ["defensiveSnaps", "tackles", "interceptions", "passBreakups", "coverageSnaps"],
  K: ["fieldGoalsMade", "fieldGoalsAttempted", "extraPointsMade", "kickoffs", "kickoffTouchbacks"],
  P: ["punts", "puntYards", "puntsInside20", "puntTouchbacks"],
  LS: ["specialTeamsSnaps", "longSnaps", "tackles"],
};

function PlayerCard({ record, postseason }: { record: PlayerRecord; postseason: boolean }) {
  const line = postseason ? record.postseason : record.regular;
  const credited = line.creditedGames ?? line.gamesOnRoster;
  const primary = ["snaps", ...positionStats[record.position]];
  const remaining = Object.keys(line.stats)
    .filter((key) => !primary.includes(key))
    .sort();
  const showStat = (key: string) => {
    const unavailable = !credited || (v2PlayerStats.has(key) && !line.detailedGames);
    return (
      <div key={key}>
        <dt>{playerStatLabel(key)}</dt>
        <dd>
          {unavailable ? <span aria-label="Untracked">—</span> : (line.stats[key] ?? 0).toLocaleString()}
        </dd>
      </div>
    );
  };
  return (
    <article className="csf-athlete-card" aria-label={record.name + " statistics"}>
      <header>
        <span className="csf-athlete-number">#{record.number}</span>
        <div>
          <h3>{record.name}</h3>
          <small>{positionNames[record.position]}</small>
        </div>
      </header>
      {line.gamesOnRoster ? (
        <>
          <p>
            {credited ? line.gamesPlayed : "—"} played · {line.gamesDressed} dressed · {line.gamesOnRoster} on
            roster
          </p>
          {credited < line.gamesOnRoster && (
            <small>
              Participation and statistics cover {credited} of {line.gamesOnRoster} rostered games with an
              official scorebook.
            </small>
          )}
          <dl>{primary.map(showStat)}</dl>
          <PlayerPerformance record={record} postseason={postseason} />
          {remaining.length > 0 && (
            <details>
              <summary>Other recorded stats</summary>
              <dl>{remaining.map(showStat)}</dl>
            </details>
          )}
          {line.detailedGames < line.gamesOnRoster && (
            <small>
              Role and return splits cover {line.detailedGames} of {line.gamesOnRoster} rostered games. A dash
              marks an untracked stat.
            </small>
          )}
        </>
      ) : (
        <p>No published {postseason ? "postseason" : "regular season"} games for this player.</p>
      )}
    </article>
  );
}

const units: Record<string, PlayerRecord["position"][]> = {
  Offense: ["QB", "RB", "WR", "TE", "OL"],
  Defense: ["DL", "LB", "DB"],
  "Special teams": ["K", "P", "LS"],
};

export function PlayerRecords({
  club,
  member,
  season,
  teamId,
  postseason,
  rosterRevision,
}: {
  club: string;
  member: string;
  season: Season;
  teamId: string;
  postseason: boolean;
  rosterRevision?: number;
}) {
  const [career, setCareer] = useState(false);
  const [position, setPosition] = useState("");
  const [athleteId, setAthleteId] = useState("");
  const query = useQuery({
    queryKey: [
      "call-sheet",
      club,
      member,
      "players",
      season.id,
      season.week,
      season.status,
      teamId,
      career,
      rosterRevision,
    ],
    queryFn: ({ signal }) => playerRecords(club, season.id, teamId, career, signal),
    staleTime: 60_000,
    retry: 1,
  });
  const roster = query.data ?? [];
  const positions = Object.keys(positionNames).filter((p) =>
    roster.some((athlete) => athlete.position === p),
  );
  const selectedPosition = positions.includes(position) ? position : "";
  const visible = roster.filter((p) => !selectedPosition || p.position === selectedPosition);
  return (
    <section className="csf-stat-players" aria-label="Player statistics">
      <div className="csf-ledger-controls">
        <label>
          Record
          <select
            value={career ? "career" : "season"}
            onChange={(e) => setCareer(e.target.value === "career")}
          >
            <option value="season">{season.name}</option>
            <option value="career">Career through season {season.number}</option>
          </select>
        </label>
        <label>
          Position
          <select value={selectedPosition} onChange={(e) => setPosition(e.target.value)}>
            <option value="">All positions</option>
            {positions.map((p) => (
              <option value={p} key={p}>
                {p}
              </option>
            ))}
          </select>
        </label>
      </div>
      {query.isError ? (
        <p role="alert">
          Player records couldn’t load. <button onClick={() => void query.refetch()}>Retry</button>
        </p>
      ) : !query.data ? (
        <p role="status">Opening player records…</p>
      ) : !roster.length ? (
        <p>No players are on file for this franchise yet.</p>
      ) : (
        Object.entries(units).map(([unit, positions]) => {
          const players = visible
            .filter((p) => positions.includes(p.position))
            .sort(
              (a, b) =>
                positions.indexOf(a.position) - positions.indexOf(b.position) ||
                a.number - b.number ||
                a.name.localeCompare(b.name),
            );
          if (!players.length) return null;
          return (
            <section className="csf-stat-unit" key={unit} aria-label={unit}>
              <h3>
                {unit} <small>{players.length}</small>
              </h3>
              <ul>
                {players.map((record) => {
                  const line = postseason ? record.postseason : record.regular;
                  const open = athleteId === record.id;
                  const credited = line.creditedGames ?? line.gamesOnRoster;
                  const snaps = credited
                    ? `${(line.stats.snaps ?? 0).toLocaleString()} ${credited < line.gamesOnRoster ? "known snaps" : "snaps"}`
                    : line.gamesOnRoster
                      ? "No scorebook"
                      : "No games";
                  return (
                    <li key={record.id}>
                      <button
                        className="csf-stat-athlete"
                        aria-expanded={open}
                        onClick={() => setAthleteId(open ? "" : record.id)}
                      >
                        <span className="csf-stat-position">{record.position}</span>
                        <strong>{record.name}</strong>
                        <small>
                          #{record.number} · {snaps}
                        </small>
                        <ChevronDown size={15} aria-hidden="true" />
                      </button>
                      {open && <PlayerCard record={record} postseason={postseason} />}
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })
      )}
    </section>
  );
}
