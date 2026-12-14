import { describe, expect, it } from "vitest";
import {
  aggregateGames,
  gameResult,
  gameRange,
  gameSplits,
  splitYears,
  statValue,
  type PlayerGame,
  type PlayerHistory,
} from "@/lib/callSheet/playerHistory";
import { playerPerformance } from "@/lib/callSheet/playerPerformance";

function game(week: number, options: Partial<PlayerGame> = {}): PlayerGame {
  return {
    week,
    fixtureId: "fixture-" + week,
    stage: "regular",
    home: true,
    opponentId: "away",
    opponent: "Mariners",
    pointsFor: 14,
    pointsAgainst: 7,
    credited: true,
    detailed: true,
    dressed: true,
    stats: {},
    ...options,
  };
}

describe("Call Sheet player history", () => {
  it("keeps roster, dressed, played and coverage counts separate and adds signed credits", () => {
    const line = aggregateGames([
      game(1, { stats: { snaps: 3, rushAttempts: 1, rushYards: 8, rushingFirstDowns: 1 } }),
      game(2, { detailed: false, stats: { snaps: 6, rushAttempts: 2, rushYards: -11 } }),
      game(3, { credited: false, stats: { snaps: 9, rushAttempts: 1, rushYards: 15 } }),
      game(4, { dressed: false }),
      game(5),
    ]);
    expect(line).toEqual({
      gamesOnRoster: 5,
      gamesDressed: 4,
      gamesPlayed: 2,
      creditedGames: 4,
      detailedGames: 3,
      stats: { snaps: 9, rushAttempts: 3, rushYards: -3, rushingFirstDowns: 1 },
    });
    expect(statValue(line, "rushYards")).toBe(-3);
    expect(statValue(line, "rushingFirstDowns")).toBe(1);
    expect(statValue(line, "receivingFirstDowns")).toBe(0);
    expect(playerPerformance("RB", line)[0].rate).toBe(-1);
  });

  it("shows no value for missing evidence and a tracked zero for a verified DNP", () => {
    const missing = aggregateGames([game(1, { credited: false })]);
    expect(statValue(aggregateGames([]), "snaps")).toBeNull();
    expect(statValue(missing, "snaps")).toBeNull();
    expect(statValue(missing, "offensiveSnaps")).toBeNull();
    const inactive = aggregateGames([game(1, { dressed: false })]);
    expect(statValue(inactive, "snaps")).toBe(0);
    expect(statValue(inactive, "offensiveSnaps")).toBe(0);
    expect(inactive.gamesPlayed).toBe(0);
  });

  it("respects legacy rule coverage, including older register responses without creditedGames", () => {
    const legacy = game(1, { detailed: false, stats: { snaps: 9, pressures: 2, passRushSnaps: 6 } });
    const line = aggregateGames([legacy]);
    expect(statValue(line, "passRushSnaps")).toBeNull();
    expect(statValue({ ...line, creditedGames: undefined }, "pressures")).toBe(2);
    const mixed = aggregateGames([legacy, game(2, { stats: { snaps: 8, pressures: 1, passRushSnaps: 7 } })]);
    expect(statValue(mixed, "passRushSnaps")).toBe(7);
    expect(statValue(mixed, "pressures")).toBe(3);
    expect(playerPerformance("DL", mixed)[0].rate).toBeNull();
  });

  it("separates all playoff rounds, retaining empty seasons and leaving the cached history intact", () => {
    const history: PlayerHistory = {
      athleteId: "qb",
      seasons: [
        { id: "one", name: "Year one", number: 1, games: [game(1)] },
        { id: "three", name: "Year three", number: 3, games: [] },
        {
          id: "two",
          name: "Year two",
          number: 2,
          games: [
            game(4, { stage: "final" }),
            game(5, { stage: "decider" }),
            game(2),
            game(1),
            game(3, { stage: "semifinal" }),
          ],
        },
      ],
    };
    const before = structuredClone(history);
    const weeks = (postseason: boolean) =>
      splitYears(history, postseason).map((year) => [year.number, year.games.map((g) => g.week)]);
    expect(weeks(false)).toEqual([
      [3, []],
      [2, [1, 2]],
      [1, [1]],
    ]);
    expect(weeks(true)).toEqual([
      [3, []],
      [2, [3, 4, 5]],
      [1, []],
    ]);
    expect(history).toEqual(before);
    expect(splitYears({ athleteId: null, seasons: [] }, false)).toEqual([]);
  });

  it("uses the athlete's team score at both venues and excludes missing scores from result splits", () => {
    const games = [
      game(1, { pointsFor: 8, pointsAgainst: 0, stats: { snaps: 1 } }),
      game(2, { home: false, pointsFor: 0, pointsAgainst: 9, stats: { snaps: 2 } }),
      game(3, { pointsFor: 0, pointsAgainst: 0, stats: { snaps: 4 } }),
      game(4, { pointsFor: null, stats: { snaps: 8 } }),
      game(5, { home: false, pointsAgainst: null, stats: { snaps: 16 } }),
    ];
    expect(games.map(gameResult)).toEqual(["W", "L", "T", null, null]);
    const snaps = Object.fromEntries(gameSplits(games).map(({ label, line }) => [label, line.stats.snaps]));
    expect(snaps).toEqual({ Home: 13, Road: 18, Wins: 1, Losses: 2, Ties: 4, "One score": 5, "Last 3": 28 });
  });

  it("shows recent form only with a longer history and never backfills a missed week", () => {
    const games = [
      game(1, { stats: { snaps: 15 } }),
      game(2, { stats: { snaps: 4 } }),
      game(3, { credited: false }),
      game(4, { dressed: false }),
    ];
    expect(gameSplits([])).toEqual([]);
    expect(gameSplits(games.slice(0, 3)).map((s) => s.label)).toEqual(["Home", "Wins", "One score"]);
    expect(gameSplits(games).find((s) => s.label === "Last 3")?.line).toMatchObject({
      gamesOnRoster: 3,
      gamesPlayed: 1,
      creditedGames: 2,
      stats: { snaps: 4 },
    });
  });
});

it("uses only covered appearances for highs and averages, including negative and zero yardage", () => {
  const schedule = [
    game(1, { stats: { snaps: 1, rushYards: -4, routesRun: 2 } }),
    game(2, { stats: { snaps: 7, rushYards: -2 }, detailed: false }),
    game(3, { stats: { snaps: 0 } }),
    game(4, { credited: false, stats: { snaps: 8, rushYards: 50 } }),
  ];
  expect(gameRange(schedule, "rushYards")).toEqual({ count: 2, total: -6, average: -3, high: -2 });
  expect(gameRange(schedule, "routesRun")).toEqual({ count: 1, total: 2, average: 2, high: 2 });
  expect(gameRange(schedule, "receptions")).toEqual({ count: 2, total: 0, average: 0, high: 0 });
  expect(gameRange(schedule.slice(1), "routesRun")).toEqual({
    count: 0,
    total: null,
    average: null,
    high: null,
  });
});
