import { Fragment, useState } from "react";
import { ArrowRight, ChevronDown, Eye, Trophy } from "lucide-react";
import type { LeagueState, Standing, Team } from "@/lib/callSheet/api";
import { FranchiseMark } from "./FranchiseMark";
import "./league-office.css";
import "./league-scoreboard.css";

function name(team?: Team) {
  return team ? team.city + " " + team.name : "Unassigned franchise";
}
function signed(points: number) {
  return points > 0 ? "+" + points : String(points);
}

function record(wins: number, losses: number, ties: number) {
  return [wins, losses, ties].join("–");
}

// Season ranks include only settled regular weeks. A coach can see the final
// score of their own game earlier, so don't fold that score into the form line.
function publishedForm(state: LeagueState, row: Standing) {
  const matches = state.fixtures
    .filter(
      (f) =>
        f.stage === "regular" &&
        f.status === "final" &&
        (f.week < (state.season?.week ?? 0) || state.season?.status === "archived") &&
        (f.homeId === row.teamId || f.awayId === row.teamId),
    )
    .sort((a, b) => a.week - b.week);
  const games = matches.flatMap((f) => {
    const home = f.homeId === row.teamId;
    const scored = home ? f.homeScore : f.awayScore;
    const allowed = home ? f.awayScore : f.homeScore;
    if (f.forfeit ? !f.doubleAbsence && !f.winnerId : scored == null || allowed == null) return [];
    const result = f.winnerId
      ? f.winnerId === row.teamId
        ? "W"
        : "L"
      : scored === allowed
        ? "T"
        : Number(scored) > Number(allowed)
          ? "W"
          : "L";
    return [{ home, week: f.week, rival: home ? f.awayId : f.homeId, result }];
  });
  // Older archives may not contain every fixture. Do not infer missing wins,
  // streaks or road records from an incomplete set of opponents.
  if (!games.length || games.length !== row.wins + row.losses + row.ties) return null;
  function split(home: boolean) {
    const subset = games.filter((game) => game.home === home);
    const count = (result: string) => subset.filter((game) => game.result === result).length;
    return subset.length ? record(count("W"), count("L"), count("T")) : "—";
  }
  const last = games[games.length - 1].result;
  let length = 1;
  while (games[games.length - length - 1]?.result === last) length++;
  return { recent: games.slice(-5), home: split(true), road: split(false), streak: last + length };
}

export function LeagueStandings({
  state,
  hideScores,
  onTeam,
}: {
  state: LeagueState;
  hideScores: boolean;
  onTeam?: (id: string) => void;
}) {
  const [revealed, setRevealed] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  if (hideScores && !revealed)
    return (
      <div className="csf-paper csf-masked csf-covered-board">
        <Eye size={22} />
        <h3>Standings are covered</h3>
        <p>See team records and points from settled weeks.</p>
        <button className="csf-secondary" onClick={() => setRevealed(true)}>
          Reveal standings
        </button>
      </div>
    );
  const teams = new Map(state.teams.map((t) => [t.id, t]));
  const played = state.standings.some((row) => row.wins + row.losses + row.ties > 0);
  const cut = teams.size < 3 ? null : teams.size <= 5 ? 2 : 4;
  const complete =
    state.season?.status === "archived" || (state.season?.week ?? 0) > (state.season?.regularWeeks ?? 0);
  return (
    <section className="csf-paper csf-league-board" aria-label="League standings">
      <div className="csf-board-mast">
        <Trophy size={23} aria-hidden />
        <div>
          <small>Season {state.season?.number} · Regular season</small>
          <h3>League table</h3>
        </div>
        <span>
          {!played
            ? "Preseason"
            : complete
              ? "Final"
              : "Through week\u00a0" + ((state.season?.week ?? 1) - 1)}
        </span>
      </div>
      {state.standings.length ? (
        <table className="csf-table csf-ranks" aria-label="Regular season standings">
          <thead>
            <tr>
              <th scope="col" aria-label="Rank">
                #
              </th>
              <th scope="col">Franchise</th>
              <th scope="col" aria-label="Wins, losses, ties">
                W–L–T
              </th>
              <th scope="col" aria-label="Win percentage">
                Pct.
              </th>
              <th className="csf-rank-wide" scope="col" aria-label="Points for">
                PF
              </th>
              <th className="csf-rank-wide" scope="col" aria-label="Points against">
                PA
              </th>
              <th scope="col" aria-label="Point differential">
                Diff
              </th>
              <th className="csf-rank-wide" scope="col">
                Streak
              </th>
            </tr>
          </thead>
          <tbody>
            {state.standings.map((row) => {
              const t = teams.get(row.teamId);
              if (!t) return null;
              const total = row.wins + row.losses + row.ties;
              const pct = total ? (row.wins + row.ties / 2) / total : null;
              const margin = row.pf - row.pa;
              const own = t.id === state.myTeamId;
              const open = expanded === t.id;
              const form = publishedForm(state, row);
              const label = name(t) + " team details";
              const champion = t.id === state.season?.championId;
              return (
                <Fragment key={t.id}>
                  {cut && row.rank === cut + 1 && played && (
                    <tr className="csf-playoff-line">
                      <td colSpan={8}>
                        <span>
                          {complete ? "Playoff cut" : "Playoff line"} · Top {cut}
                        </span>
                      </td>
                    </tr>
                  )}
                  <tr data-own={own} className="csf-rank-row" data-leader={played && row.rank === 1}>
                    <td>
                      <b>{row.rank}</b>
                    </td>
                    <th scope="row">
                      <button
                        type="button"
                        aria-label={label}
                        aria-expanded={open}
                        onClick={() => setExpanded(open ? null : t.id)}
                      >
                        <FranchiseMark team={t} size={33} />
                        <span>
                          <small>
                            {t.city}
                            {own && <b> · You</b>}
                          </small>
                          <strong>{t.name}</strong>
                        </span>
                        <ChevronDown size={14} aria-hidden />
                      </button>
                    </th>
                    <td>{record(row.wins, row.losses, row.ties)}</td>
                    <td>
                      {pct === null ? (
                        "—"
                      ) : (
                        <>
                          {pct.toFixed(3).replace(/^0\./, ".")}
                          <span className="csf-pct-track" aria-hidden>
                            <i style={{ width: pct * 100 + "%" }} />
                          </span>
                        </>
                      )}
                    </td>
                    <td className="csf-rank-wide">{row.pf}</td>
                    <td className="csf-rank-wide">{row.pa}</td>
                    <td data-margin={Math.sign(margin)}>{total ? signed(margin) : "—"}</td>
                    <td className="csf-rank-wide">{form?.streak ?? "—"}</td>
                  </tr>
                  {open && (
                    <tr className="csf-rank-detail">
                      <td colSpan={8}>
                        <section aria-label={label}>
                          <h4>
                            {name(t)}{" "}
                            {champion && (
                              <span>
                                <Trophy size={14} aria-hidden /> Champion
                              </span>
                            )}
                          </h4>
                          <dl>
                            <div>
                              <dt>Points for</dt>
                              <dd>{row.pf}</dd>
                            </div>
                            <div>
                              <dt>Against</dt>
                              <dd>{row.pa}</dd>
                            </div>
                            <div>
                              <dt>Diff</dt>
                              <dd>{total ? signed(margin) : "—"}</dd>
                            </div>
                            {form && (
                              <>
                                <div>
                                  <dt>Home</dt>
                                  <dd>{form.home}</dd>
                                </div>
                                <div>
                                  <dt>Road</dt>
                                  <dd>{form.road}</dd>
                                </div>
                                <div>
                                  <dt>Streak</dt>
                                  <dd>{form.streak}</dd>
                                </div>
                              </>
                            )}
                          </dl>
                          {form && (
                            <ol aria-label="Recent games">
                              {form.recent.map((game) => (
                                <li key={game.week}>
                                  <small>WK {game.week}</small>
                                  <b data-result={game.result}>{game.result}</b>
                                  <span>
                                    {game.home ? "vs" : "@"} {teams.get(game.rival)?.abbr ?? "—"}
                                  </span>
                                </li>
                              ))}
                            </ol>
                          )}
                          {!total && <p>No settled games yet.</p>}
                          {onTeam && (
                            <button className="csf-view-team" type="button" onClick={() => onTeam(t.id)}>
                              View {t.abbr} stats <ArrowRight size={15} aria-hidden />
                            </button>
                          )}
                        </section>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      ) : (
        <p className="csf-empty">Standings will appear when teams enter.</p>
      )}
      <details className="csf-explainer">
        <summary>How teams are ranked</summary>
        <p>
          Ties count as half a win. Matching percentages go to comparable head-to-head records, point
          difference capped at 14 per game, opponents’ win percentage, then the preseason draw. Diff shows the
          full points margin before the cap.
        </p>
        {state.standings.some((row) => row.seedReason) && (
          <ul className="csf-seed-reasons">
            {state.standings
              .filter((row) => row.seedReason)
              .map((row) => (
                <li key={row.teamId}>
                  <b>
                    #{row.rank} {teams.get(row.teamId)?.abbr}
                  </b>{" "}
                  · {row.seedReason}
                </li>
              ))}
          </ul>
        )}
      </details>
    </section>
  );
}
