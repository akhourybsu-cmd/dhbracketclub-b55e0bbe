import { describe, expect, it } from "vitest";
import { playerPerformance } from "@/lib/callSheet/playerPerformance";

function line(stats: Record<string, number>, gamesOnRoster = 2, detailedGames = gamesOnRoster) {
  return { stats, gamesOnRoster, detailedGames };
}

describe("position performance from official opportunities", () => {
  it("keeps exact volume and weights the season by attempts", () => {
    // Opening game: 1/1. Second game: 1/9.
    const [accuracy, yards] = playerPerformance("QB", line({ completions: 2, passAttempts: 10, passYards: 14 }));
    expect(accuracy).toMatchObject({ production: 2, opportunities: 10, rate: 0.2 });
    expect(yards.rate).toBe(1.4);
  });

  it("distinguishes a missed opportunity, no attempts and a negative result", () => {
    expect(playerPerformance("K", line({ fieldGoalsAttempted: 2 }))[0].rate).toBe(0);
    expect(playerPerformance("K", line({}))[0]).toMatchObject({ opportunities: 0, rate: null });
    expect(playerPerformance("RB", line({ rushYards: -4, rushAttempts: 2 }))[0].rate).toBe(-2);
    expect(playerPerformance("OL", line({}, 0, 0))[0].rate).toBeNull();
  });

  it("never divides legacy pressures by only the newer games' rush opportunities", () => {
    const credits = { pressures: 7, passRushSnaps: 20 };
    expect(playerPerformance("DL", line(credits, 3, 2))[0]).toMatchObject({ opportunities: null, rate: null });
    expect(playerPerformance("DL", line(credits, 2, 2))[0].rate).toBe(0.35);
  });

  it("labels a historical game without credit evidence as unavailable and retains a partial known sample", () => {
    const legacy = { ...line({}, 2, 0), creditedGames: 0 };
    expect(playerPerformance("QB", legacy)[0]).toMatchObject({ coveredGames: 0, opportunities: null, rate: null });
    const partial = { ...line({ pressures: 1, passRushSnaps: 10 }, 2, 1), creditedGames: 1 };
    expect(playerPerformance("DL", partial)[0]).toMatchObject({ coveredGames: 1, opportunities: 10, rate: 0.1 });
  });

  it("retains the size of the tracked sample when both measures first appeared together", () => {
    const credits = { coverageTargets: 10, completionsAllowed: 3 };
    expect(playerPerformance("DB", line(credits, 4, 2))[0]).toMatchObject({ opportunities: 10, coveredGames: 2, rate: 0.3 });
    expect(playerPerformance("DB", line({}, 3, 0))[0]).toMatchObject({ opportunities: null, rate: null });
    expect(playerPerformance("P", line({ punts: 3, puntYards: 117 }, 2, 0))[0].rate).toBe(39);
  });
});
