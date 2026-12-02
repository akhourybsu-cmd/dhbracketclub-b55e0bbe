import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ContactRound } from "lucide-react";
import { playerRecords, type LeagueState, type PlayerRecord } from "@/lib/callSheet/api";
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
  const primary = ["snaps", ...positionStats[record.position]];
  const remaining = Object.keys(line.stats)
    .filter((key) => !primary.includes(key))
    .sort();
  const showStat = (key: string) => {
    const unavailable = v2PlayerStats.has(key) && !line.detailedGames;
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
            {line.gamesPlayed} played · {line.gamesDressed} dressed · {line.gamesOnRoster} on roster
          </p>
          <dl>{primary.map(showStat)}</dl>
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

export function PlayerRecords({
  club,
  member,
  state,
  hidden,
  reveal,
}: {
  club: string;
  member: string;
  state: LeagueState;
  hidden: boolean;
  reveal: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [teamId, setTeamId] = useState("");
  const [position, setPosition] = useState("QB");
  const [athleteId, setAthleteId] = useState("");
  const [career, setCareer] = useState(false);
  const [postseason, setPostseason] = useState(false);
  const season = state.season;
  const team =
    state.teams.find((t) => t.id === teamId) ??
    state.teams.find((t) => t.id === state.myTeamId) ??
    state.teams[0];
  const query = useQuery({
    queryKey: [
      "call-sheet",
      club,
      member,
      "players",
      season?.id,
      season?.week,
      season?.status,
      team?.id,
      career,
    ],
    queryFn: ({ signal }) => playerRecords(club, season!.id, team!.id, career, signal),
    enabled: open && !hidden && !!season && !!team,
    staleTime: 60_000,
    retry: 1,
  });
  if (!season || !team) return null;
  const roster = query.data ?? [];
  const positions = Object.keys(positionNames).filter((p) => roster.some((a) => a.position === p));
  const selectedPosition = positions.includes(position) ? position : positions[0];
  const room = roster.filter((a) => a.position === selectedPosition);
  const selected = room.find((a) => a.id === athleteId) ?? room[0];
  return (
    <details className="csf-player-records" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        <span>Player statistics</span>
        <ContactRound size={17} aria-hidden="true" />
      </summary>
      {open &&
        (hidden ? (
          <div className="csf-player-ledger">
            <p>Player totals can reveal game results.</p>
            <button onClick={reveal}>Show season results</button>
          </div>
        ) : (
          <div className="csf-player-ledger">
            <div className="csf-ledger-controls">
              <label>
                Franchise
                <select aria-label="Franchise" value={team.id} onChange={(e) => setTeamId(e.target.value)}>
                  {state.teams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.city} {t.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Record
                <select
                  aria-label="Record"
                  value={career ? "career" : "season"}
                  onChange={(e) => setCareer(e.target.value === "career")}
                >
                  <option value="season">{season.name}</option>
                  <option value="career">Franchise career through season {season.number}</option>
                </select>
              </label>
            </div>
            <div className="csf-ledger-stages" role="group" aria-label="Game stage">
              <button aria-pressed={!postseason} onClick={() => setPostseason(false)}>
                Regular season
              </button>
              <button aria-pressed={postseason} onClick={() => setPostseason(true)}>
                Postseason
              </button>
            </div>
            {query.isError ? (
              <p role="alert">
                Player records couldn’t load. <button onClick={() => void query.refetch()}>Retry</button>
              </p>
            ) : !query.data ? (
              <p role="status">Opening player records…</p>
            ) : !selected ? (
              <p>Player records open when the first played week settles.</p>
            ) : (
              <>
                <div className="csf-ledger-controls">
                  <label>
                    Position
                    <select
                      aria-label="Position"
                      value={selectedPosition}
                      onChange={(e) => setPosition(e.target.value)}
                    >
                      {positions.map((p) => (
                        <option value={p} key={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Player
                    <select
                      aria-label="Player"
                      value={selected.id}
                      onChange={(e) => setAthleteId(e.target.value)}
                    >
                      {room.map((a) => (
                        <option key={a.id} value={a.id}>
                          #{a.number} · {a.name}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <PlayerCard record={selected} postseason={postseason} />
              </>
            )}
          </div>
        ))}
    </details>
  );
}
