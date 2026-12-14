import type { Fixture, PlayerStatLine } from "./api";
import { v2PlayerStats } from "./playerStats";

/** One roster appearance. A missing scorebook is distinct from a game with zero snaps. */
export type PlayerGame = {
  fixtureId: string;
  week: number;
  stage: Fixture["stage"];
  home: boolean;
  opponentId: string;
  opponent: string;
  pointsFor: number | null;
  pointsAgainst: number | null;
  dressed: boolean;
  credited: boolean;
  detailed: boolean;
  stats: Record<string, number>;
};

export type PlayerYear = { id: string; name: string; number: number; games: PlayerGame[] };
export type PlayerHistory = { athleteId: string | null; seasons: PlayerYear[] };

/** Match the official register's participation and coverage counters for any subset of the log. */
export function aggregateGames(games: readonly PlayerGame[]): PlayerStatLine {
  const stats: Record<string, number> = {};
  let gamesDressed = 0;
  let gamesPlayed = 0;
  let creditedGames = 0;
  let detailedGames = 0;
  for (const game of games) {
    if (game.dressed) gamesDressed++;
    if (!game.credited) continue;
    creditedGames++;
    if (game.detailed) detailedGames++;
    if (game.stats.snaps > 0) gamesPlayed++;
    for (const [key, value] of Object.entries(game.stats)) {
      if (!Number.isFinite(value) || (!game.detailed && v2PlayerStats.has(key))) continue;
      stats[key] = (stats[key] ?? 0) + value;
    }
  }
  return { gamesOnRoster: games.length, gamesDressed, gamesPlayed, creditedGames, detailedGames, stats };
}

/** Sparse official credits imply zero only within the games covered by this counter. */
export function statValue(line: PlayerStatLine, key: string): number | null {
  const credited = line.creditedGames ?? line.gamesOnRoster;
  if (!credited || (v2PlayerStats.has(key) && !line.detailedGames)) return null;
  return line.stats[key] ?? 0;
}

export function splitYears(history: PlayerHistory, postseason: boolean): PlayerYear[] {
  return history.seasons
    .map((season) => ({
      ...season,
      games: season.games
        .filter((game) => (game.stage !== "regular") === postseason)
        .sort((a, b) => a.week - b.week),
    }))
    .sort((a, b) => b.number - a.number);
}

export function gameResult(game: PlayerGame): "W" | "L" | "T" | null {
  const { pointsFor, pointsAgainst } = game;
  if (pointsFor == null || pointsAgainst == null) return null;
  if (pointsFor === pointsAgainst) return "T";
  return pointsFor > pointsAgainst ? "W" : "L";
}

/** Pass games in chronological order. A recent sample includes inactive weeks on the roster. */
export function gameSplits(
  games: readonly PlayerGame[],
): Array<{ label: string; line: PlayerStatLine; games: PlayerGame[] }> {
  const rows: Array<{ label: string; line: PlayerStatLine; games: PlayerGame[] }> = [];
  function add(label: string, subset: PlayerGame[]) {
    if (subset.length) rows.push({ label, line: aggregateGames(subset), games: subset });
  }
  add(
    "Home",
    games.filter((game) => game.home),
  );
  add(
    "Road",
    games.filter((game) => !game.home),
  );
  add(
    "Wins",
    games.filter((game) => gameResult(game) === "W"),
  );
  add(
    "Losses",
    games.filter((game) => gameResult(game) === "L"),
  );
  add(
    "Ties",
    games.filter((game) => gameResult(game) === "T"),
  );
  add(
    "One score",
    games.filter(
      ({ pointsFor, pointsAgainst }) =>
        pointsFor != null && pointsAgainst != null && Math.abs(pointsFor - pointsAgainst) <= 8,
    ),
  );
  if (games.length > 3) add("Last 3", games.slice(-3));
  return rows;
}

// Per-game measures share one denominator. A reserve, a missing book, or a
// week from before this stat existed cannot dilute the average or set a high.
export function gameRange(games: readonly PlayerGame[], key: string) {
  let count = 0,
    sum = 0,
    high: number | null = null;
  for (const game of games) {
    if (!game.credited || !(game.stats.snaps > 0) || (v2PlayerStats.has(key) && !game.detailed)) continue;
    const value = game.stats[key] ?? 0;
    if (!Number.isFinite(value)) continue;
    count++;
    sum += value;
    high = high === null ? value : Math.max(high, value);
  }
  return { count, total: count ? sum : null, average: count ? sum / count : null, high };
}
