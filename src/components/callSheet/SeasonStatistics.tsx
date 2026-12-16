import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChartNoAxesColumn, ChevronDown, Film, EyeOff, Users, Shield, Trophy } from "lucide-react";
import { leagueState, type Fixture, type LeagueState, type Season, type Team } from "@/lib/callSheet/api";
import { playerStatLabel } from "@/lib/callSheet/playerStats";
import { teamStatistics, type TeamBox, type TeamGameLine } from "@/lib/callSheet/teamStatistics";
import { teamNetYards as net } from "../../../supabase/functions/_shared/call-sheet/scorebook";
import { PlayerRecords } from "./PlayerRecords";
import { LeagueStandings } from "./LeagueStandings";
import { SeasonRecords } from "./SeasonRecords";
import { FranchiseHelmet, FranchiseMark } from "./FranchiseMark";
import "./season-statistics.css";
import "./stats-desk.css";

interface PanelProps {
  clubId: string;
  memberId: string;
  state: LeagueState;
  fullPage?: boolean;
  hidden?: boolean;
  reveal?: () => void;
  onOpen?: (fixtureId: string, seasonId: string, sequence?: number) => void;
}

const stageNames: Record<Fixture["stage"], string> = {
  regular: "Regular season",
  semifinal: "Semifinal",
  final: "Championship",
  decider: "Decider",
};
const format = (value: number) => value.toLocaleString();
const oneDecimal = (value: number) =>
  value.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
type Stats = Record<string, number>;

function Compare({ box, label, games }: { box: TeamBox; label: string; games: number }) {
  const sides = [box.stats, box.opponentStats];
  const rows: [string, (s: Stats) => number | null, ((n: number, s: Stats) => string)?][] = [
    ["Net yards", net],
    ["Net yards per game", (s) => net(s) / games, oneDecimal],
    ["Yards per play", (s) => (s.plays > 0 ? net(s) / s.plays : null), oneDecimal],
    ["Gross passing yards", (s) => s.passYards ?? 0],
    ["Rushing yards", (s) => s.rushYards ?? 0],
    ["First downs", (s) => s.firstDowns ?? 0],
    [
      "Third downs",
      (s) => (s.thirdDownAttempts > 0 ? (s.thirdDownConversions ?? 0) / s.thirdDownAttempts : null),
      (_, s) => (s.thirdDownConversions ?? 0) + " / " + s.thirdDownAttempts,
    ],
    ["Giveaways", (s) => (s.interceptionsThrown ?? 0) + (s.fumblesLost ?? 0)],
  ];
  const keys = [...new Set(sides.flatMap((s) => Object.keys(s)))].sort((a, b) =>
    playerStatLabel(a).localeCompare(playerStatLabel(b)),
  );
  const header = (
    <thead>
      <tr>
        <th scope="col">Stat</th>
        <th scope="col">Team</th>
        <th scope="col">Opponent</th>
      </tr>
    </thead>
  );
  return (
    <>
      <table className="csf-stat-table" aria-label={label}>
        {header}
        <tbody>
          {rows
            .filter(([name]) => games > 1 || name !== "Net yards per game")
            .map(([name, measure, display = format]) => {
              const values = sides.map(measure);
              // Scale each pair independently. A missing or signed value has no proportional bar.
              const max = values.every((n) => n !== null && n >= 0)
                ? Math.max(...values.map((v) => v ?? 0))
                : 0;
              return (
                <tr key={name}>
                  <th scope="row">{name}</th>
                  {values.map((value, i) => (
                    <td key={i}>
                      {value === null ? "—" : display(value, sides[i])}
                      {max > 0 && value !== null && (
                        <span className="csf-pair-track" aria-hidden>
                          <i style={{ width: (value / max) * 100 + "%" }} />
                        </span>
                      )}
                    </td>
                  ))}
                </tr>
              );
            })}
        </tbody>
      </table>
      {keys.length > 0 && (
        <details className="csf-stat-extra">
          <summary>All official credits</summary>
          <table className="csf-stat-table" aria-label={label + " official credits"}>
            {header}
            <tbody>
              {keys.map((key) => (
                <tr key={key}>
                  <th scope="row">{playerStatLabel(key)}</th>
                  {sides.map((side, i) => (
                    <td key={i}>{format(side[key] ?? 0)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </>
  );
}

function GameLine({ game, opponent, onFilm }: { game: TeamGameLine; opponent?: Team; onFilm?: () => void }) {
  const [open, setOpen] = useState(false);
  const result = game.doubleAbsence ? "Double absence" : game.forfeit ? "Forfeit" : null;
  return (
    <details className="csf-stat-game" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        <span className="csf-opponent">
          {opponent ? <FranchiseMark team={opponent} size={33} /> : <Shield size={24} aria-hidden />}
        </span>
        <span>
          <small>
            Week {game.week}
            {game.stage !== "regular" && ` · ${stageNames[game.stage]}`}
          </small>
          <strong>
            {game.home ? "vs." : "at"} {opponent ? opponent.city + " " + opponent.name : "Archived franchise"}
          </strong>
        </span>
        <span className="csf-stat-score" data-result={game.result}>
          <b>{game.result}</b> {result ?? `${game.pointsFor}–${game.pointsAgainst}`}
        </span>
        <ChevronDown size={16} aria-hidden="true" />
      </summary>
      {open &&
        (game.forfeit ? (
          <p>
            {game.doubleAbsence
              ? "Administrative result after both teams were absent."
              : "Decided by forfeit."}{" "}
            No on-field statistics.
          </p>
        ) : (
          <div className="csf-stat-game-detail">
            {game.hasBoxScore ? (
              <Compare box={game} label={`Week ${game.week} comparison`} games={1} />
            ) : (
              <p>Only the final score is on file.</p>
            )}
            {onFilm && game.hasBoxScore && (
              <button className="csf-stat-film" onClick={onFilm}>
                <Film size={16} aria-hidden="true" /> Open game film
              </button>
            )}
          </div>
        ))}
    </details>
  );
}

function TeamSummary({
  clubId,
  memberId,
  season,
  team,
  teams,
  postseason,
  onOpen,
}: {
  clubId: string;
  memberId: string;
  season: Season;
  team: Team;
  teams: Team[];
  postseason: boolean;
  onOpen: PanelProps["onOpen"];
}) {
  const query = useQuery({
    queryKey: [
      "call-sheet",
      clubId,
      memberId,
      "team-statistics",
      season.id,
      season.week,
      season.status,
      team.id,
    ],
    queryFn: ({ signal }) => teamStatistics(clubId, season.id, team.id, signal),
    staleTime: 60_000,
    retry: 1,
  });
  if (query.isError)
    return (
      <p role="alert">
        Team statistics couldn’t load. <button onClick={() => void query.refetch()}>Retry</button>
      </p>
    );
  if (!query.data) return <p role="status">Opening team statistics…</p>;
  const data = query.data,
    split = postseason ? data.postseason : data.regular;
  const games = data.games.filter((game) => (game.stage !== "regular") === postseason);
  const byes = postseason ? [] : data.byeWeeks;
  const weeks = [...new Set([...games.map((game) => game.week), ...byes])].sort((a, b) => b - a);
  const margin = split.pointsFor - split.pointsAgainst;
  return (
    <section className="csf-stat-team" aria-label="Team statistics">
      <dl className="csf-stat-scoreline">
        <div>
          <dt>
            Record <small>W–L–T</small>
          </dt>
          <dd>
            {split.wins}–{split.losses}–{split.ties}
          </dd>
        </div>
        <div>
          <dt>Points for</dt>
          <dd>{format(split.pointsFor)}</dd>
        </div>
        <div>
          <dt>Points against</dt>
          <dd>{format(split.pointsAgainst)}</dd>
        </div>
        <div>
          <dt>Diff</dt>
          <dd>{split.played ? (margin > 0 ? "+" : "") + format(margin) : "—"}</dd>
        </div>
      </dl>
      {split.forfeits > 0 && (
        <p>
          {split.forfeits} administrative {split.forfeits === 1 ? "result" : "results"} in the record. Points
          and credits count played games only.
        </p>
      )}
      <div className="csf-box-spread">
        {split.played > 0 && (
          <section className="csf-team-output" aria-label="Production">
            {split.boxScoreGames > 0 && (
              <>
                <h3>Team comparison</h3>
                <Compare box={split} games={split.boxScoreGames} label="Team comparison" />
              </>
            )}
            {split.boxScoreGames < split.played && (
              <p>
                Official credits cover {split.boxScoreGames} of {split.played} played games. All final scores
                are included above.
              </p>
            )}
          </section>
        )}
        {weeks.length ? (
          <section className="csf-stat-game-log" aria-label="Game log">
            <h3>Game log</h3>
            {weeks.map((week) => (
              <div key={week}>
                {byes.includes(week) && <p className="csf-stat-bye">Week {week} · Bye</p>}
                {games
                  .filter((game) => game.week === week)
                  .map((game) => {
                    const rival = teams.find((t) => t.id === game.opponentId);
                    return (
                      <GameLine
                        key={game.fixtureId}
                        game={game}
                        opponent={rival}
                        onFilm={onOpen ? () => onOpen(game.fixtureId, season.id) : undefined}
                      />
                    );
                  })}
              </div>
            ))}
          </section>
        ) : (
          <p>No published {postseason ? "postseason" : "regular season"} results yet.</p>
        )}
      </div>
    </section>
  );
}

function SeasonPanel({ state, clubId, memberId, onOpen, fullPage }: PanelProps) {
  const [seasonId, setSeasonId] = useState(state.season!.id);
  const [teamId, setTeamId] = useState(state.myTeamId ?? state.returningTeam?.id ?? "");
  const [view, setView] = useState<"Team" | "Players" | "League">(fullPage ? "Players" : "Team");
  const teamTab = useRef<HTMLButtonElement>(null);
  const [postseason, setPostseason] = useState(false);
  const archive = useQuery({
    queryKey: ["call-sheet", clubId, memberId, "statistics-season", seasonId],
    queryFn: ({ signal }) => leagueState(clubId, seasonId, signal),
    enabled: state.season?.id !== seasonId,
    staleTime: 60_000,
    retry: 1,
  });
  const selected = seasonId === state.season?.id ? state : archive.data;
  const preferred = selected?.teams.find((t) => t.id === teamId);
  const team = preferred ?? selected?.teams.find((t) => t.id === selected.myTeamId) ?? selected?.teams[0];
  const seasons = state.seasons.length ? state.seasons : [state.season!];
  return (
    <div className="csf-stat-body">
      {fullPage && (
        <header className="csf-stats-mast">
          <div>
            <h1 id="csf-statistics-title">Franchise statistics</h1>
            <strong>
              {view === "League"
                ? (selected?.season?.name ?? "League")
                : team
                  ? team.city + " " + team.name
                  : "Call Sheet"}
            </strong>
          </div>
          {team && view !== "League" ? (
            <FranchiseHelmet team={team} faceLeft />
          ) : (
            <Trophy aria-hidden size={40} />
          )}
        </header>
      )}
      <div className="csf-stat-filters">
        <div role="group" aria-label="Statistics view">
          {(
            [
              ["Players", Users],
              ["Team", Shield],
              ["League", Trophy],
            ] as const
          ).map(([v, Icon]) => (
            <button
              key={v}
              ref={v === "Team" ? teamTab : null}
              aria-pressed={v === view}
              onClick={() => setView(v)}
            >
              <Icon size={16} aria-hidden />
              {v}
            </button>
          ))}
        </div>
      </div>
      <div className="csf-ledger-controls csf-season-pickers" data-league={view === "League"}>
        <label>
          Season
          <select
            aria-label="Statistics season"
            value={seasonId}
            onChange={(e) => setSeasonId(e.target.value)}
          >
            {seasons.map((s) => (
              <option key={s.id} value={s.id} title={s.name}>
                Season {s.number}
                {s.id !== seasonId && " · " + s.name}
              </option>
            ))}
          </select>
        </label>
        {view !== "League" && (
          <label>
            Franchise
            <select
              aria-label="Statistics franchise"
              value={team?.id ?? ""}
              disabled={!team}
              onChange={(e) => setTeamId(e.target.value)}
            >
              {team ? (
                selected!.teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.city} {t.name}
                  </option>
                ))
              ) : (
                <option value="">—</option>
              )}
            </select>
          </label>
        )}
      </div>
      {archive.isError && !selected ? (
        <p role="alert">
          This season couldn’t load. <button onClick={() => void archive.refetch()}>Retry</button>
        </p>
      ) : !selected ? (
        <p role="status">Opening season…</p>
      ) : view === "League" && selected.season ? (
        <div className="csf-league-office csf-stats-league" key={seasonId}>
          <LeagueStandings
            state={selected}
            hideScores={false}
            onTeam={(id) => {
              setTeamId(id);
              setPostseason(false);
              setView("Team");
              teamTab.current?.focus();
              teamTab.current?.scrollIntoView?.({ block: "nearest" });
            }}
          />
          <SeasonRecords
            expanded
            club={clubId}
            member={memberId}
            state={selected}
            onOpen={onOpen ? (fixture, snap) => onOpen(fixture, seasonId, snap) : undefined}
          />
        </div>
      ) : !team || !selected.season ? (
        <p>Statistics open when a franchise joins this season.</p>
      ) : (
        <>
          {teamId && !preferred && (
            <p>
              Your selected franchise did not enter this season. Showing {team.city} {team.name}.
            </p>
          )}
          <div className="csf-stat-filters csf-stage-picker">
            <div role="group" aria-label="Game stage">
              <button aria-pressed={!postseason} onClick={() => setPostseason(false)}>
                Regular season
              </button>
              <button aria-pressed={postseason} onClick={() => setPostseason(true)}>
                Postseason
              </button>
            </div>
          </div>
          {view === "Team" ? (
            <TeamSummary
              {...{ clubId, memberId, team, postseason, onOpen }}
              season={selected.season}
              teams={selected.teams}
            />
          ) : (
            <PlayerRecords
              club={clubId}
              member={memberId}
              season={selected.season}
              team={team}
              onOpen={onOpen}
              postseason={postseason}
              rosterRevision={team.id === selected.myTeamId ? selected.roster?.revision : undefined}
            />
          )}
        </>
      )}
    </div>
  );
}

export function SeasonStatistics(props: PanelProps) {
  const [open, setOpen] = useState(false);
  if (!props.state.season) return null;
  const body = props.hidden ? (
    <div className="csf-stat-body csf-covered-stats">
      <EyeOff aria-hidden size={28} />
      {props.fullPage && <h1 id="csf-statistics-title">Franchise statistics</h1>}
      <p>Season statistics can reveal game results.</p>
      {props.reveal && <button onClick={props.reveal}>Show season results</button>}
    </div>
  ) : (
    <SeasonPanel key={props.state.season.id} {...props} />
  );
  if (props.fullPage)
    return (
      <section className="csf-player-records csf-season-statistics" aria-labelledby="csf-statistics-title">
        {body}
      </section>
    );
  return (
    <details
      className="csf-player-records csf-season-statistics"
      open={open}
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary>
        <span>Franchise statistics</span>
        <ChartNoAxesColumn size={18} aria-hidden="true" />
      </summary>
      {open && body}
    </details>
  );
}
