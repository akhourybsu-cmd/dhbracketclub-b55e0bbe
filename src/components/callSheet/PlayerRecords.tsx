import { useState, useLayoutEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, Search } from "lucide-react";
import { PlayerProfile } from "./PlayerProfile";
import type { ProfileScope } from "./playerProfileContext";
import { playerRecords, type PlayerRecord } from "@/lib/callSheet/api";
import { positionNames } from "@/lib/callSheet/recruitment";
import { playerStatLabel } from "@/lib/callSheet/playerStats";
import { highlights, shortStat } from "@/lib/callSheet/profileColumns";
import { statValue } from "@/lib/callSheet/playerHistory";
import "./player-records.css";

const units: Record<string, PlayerRecord["position"][]> = {
  Offense: ["QB", "RB", "WR", "TE", "OL"],
  Defense: ["DL", "LB", "DB"],
  "Special teams": ["K", "P", "LS"],
};

// Short display names fit beside search on a phone. Keep the full credit
// name on each option so gross yardage and the three TD categories stay clear.
const leaderFields = {
  passYards: "Pass yards",
  passingTD: "Pass TDs",
  rushYards: "Rush yards",
  rushingTD: "Rush TDs",
  receivingYards: "Rec yards",
  receptions: "Receptions",
  receivingTD: "Rec TDs",
  tackles: "Tackles",
  sacks: "Sacks",
  pressures: "Pressures",
  interceptions: "INTs",
  forcedFumbles: "Forced fum.",
  returnYards: "Return yds",
  fieldGoalsMade: "FG made",
  pointsScored: "Points",
  snaps: "Snaps",
};

export function PlayerRecords({ postseason, ...scope }: ProfileScope & { postseason: boolean }) {
  const { club, member, season, team, rosterRevision } = scope;
  const teamId = team.id;
  const [search, setSearch] = useState("");
  const [rankBy, setRankBy] = useState("");
  const [career, setCareer] = useState(false);
  const [position, setPosition] = useState("");
  const [athleteId, setAthleteId] = useState("");
  const focusRow = useRef<HTMLButtonElement | null>(null);
  useLayoutEffect(() => {
    const row = focusRow.current;
    focusRow.current = null;
    if (!row?.isConnected || !athleteId) return;
    // Collapsing the previous profile can move the new one above the viewport.
    const bounds = row.getBoundingClientRect();
    if (bounds.top < 0 || bounds.bottom > window.innerHeight - 220) row.scrollIntoView?.({ block: "start" });
  }, [athleteId]);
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
  const needle = search.trim().toLowerCase();
  const visible = roster.filter(
    (p) =>
      (!selectedPosition || p.position === selectedPosition) &&
      (p.name.toLowerCase().includes(needle) || ("#" + p.number).includes(needle)),
  );
  const metric = (p: PlayerRecord) =>
    statValue(postseason ? p.postseason : p.regular, rankBy || highlights[p.position][0]);
  const rankValues = new Map<number, number>();
  if (rankBy) {
    const values = roster
      .filter((player) => !selectedPosition || player.position === selectedPosition)
      .map(metric)
      .filter((value): value is number => value !== null)
      .sort((a, b) => b - a);
    values.forEach((value, index) => {
      if (!rankValues.has(value)) rankValues.set(value, index + 1);
    });
  }
  const groups = rankBy ? { Leaders: Object.values(units).flat() } : units;
  return (
    <section className="csf-stat-players" aria-label="Player statistics">
      <div className="csf-ledger-controls">
        <label>
          Record
          <select
            value={career ? "career" : "season"}
            onChange={(e) => setCareer(e.target.value === "career")}
          >
            <option value="season" title={season.name}>
              Season
            </option>
            <option value="career" title={"Through season " + season.number}>
              Career
            </option>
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
      <div className="csf-ledger-controls csf-directory">
        <label>
          Find player
          <span>
            <Search aria-hidden size={16} />
            <input
              type="search"
              autoComplete="off"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Name or #"
            />
          </span>
        </label>
        <label>
          Sort by
          <select value={rankBy} onChange={(e) => setRankBy(e.target.value)}>
            <option value="">Roster order</option>
            {Object.entries(leaderFields).map(([key, label]) => (
              <option key={key} value={key} title={playerStatLabel(key)} aria-label={playerStatLabel(key)}>
                {label}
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
      ) : !visible.length ? (
        <p role="status">No matching players.</p>
      ) : (
        Object.entries(groups).map(([unit, positions]) => {
          const players = visible
            .filter((p) => positions.includes(p.position))
            .sort(
              (a, b) =>
                (rankBy
                  ? (metric(b) ?? -Infinity) - (metric(a) ?? -Infinity)
                  : positions.indexOf(a.position) - positions.indexOf(b.position)) ||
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
                  const key = team.id + ":" + record.id;
                  const open = athleteId === key;
                  const headline = rankBy || highlights[record.position][0];
                  const value = metric(record);
                  const rank = rankBy && value !== null && value > 0 ? rankValues.get(value) : undefined;
                  const secondary = highlights[record.position]
                    .filter((field) => field !== headline)
                    .slice(0, 2);
                  const credited = line.creditedGames ?? line.gamesOnRoster;
                  const snaps = credited
                    ? `${(line.stats.snaps ?? 0).toLocaleString()} ${credited < line.gamesOnRoster ? "known snaps" : "snaps"}`
                    : line.gamesOnRoster
                      ? "No scorebook"
                      : "No games";
                  return (
                    <li key={key}>
                      <button
                        className="csf-stat-athlete"
                        aria-expanded={open}
                        onClick={(event) => {
                          focusRow.current = event.currentTarget;
                          setAthleteId(open ? "" : key);
                        }}
                      >
                        <span className="csf-stat-position" data-top={rank === 1 || undefined}>
                          {rank ? (
                            <>
                              <b>#{rank}</b>
                              <span>{record.position}</span>
                            </>
                          ) : (
                            record.position
                          )}
                        </span>
                        <strong>
                          {record.name}
                          <small>
                            #{record.number} · {snaps}
                          </small>
                        </strong>
                        <span className="csf-secondary-numbers">
                          {!!credited &&
                            secondary.map((field) => (
                              <span key={field} title={playerStatLabel(field)}>
                                <b>{statValue(line, field)?.toLocaleString() ?? "—"}</b>
                                {shortStat(field)}
                              </span>
                            ))}
                        </span>
                        <small className="csf-row-lead" title={playerStatLabel(headline)}>
                          {credited ? (
                            <>
                              <b>{value?.toLocaleString() ?? "—"}</b> {shortStat(headline)}
                            </>
                          ) : null}
                        </small>
                        <ChevronDown size={15} aria-hidden="true" />
                      </button>
                      {open && (
                        <PlayerProfile
                          record={record}
                          scope={scope}
                          career={career}
                          postseason={postseason}
                        />
                      )}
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
