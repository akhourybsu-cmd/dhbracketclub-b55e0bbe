import { describe, expect, it } from "vitest";
import type { PlayerRecord, PlayerStatLine } from "@/lib/callSheet/api";
import { playerPerformance } from "@/lib/callSheet/playerPerformance";
import { profileMetrics } from "@/lib/callSheet/profileMetrics";

type Position = PlayerRecord["position"];

function line(stats: PlayerStatLine["stats"], overrides: Partial<PlayerStatLine> = {}): PlayerStatLine {
  return {
    stats,
    gamesOnRoster: 4,
    gamesDressed: 3,
    gamesPlayed: 2,
    creditedGames: 4,
    detailedGames: 4,
    ...overrides,
  };
}

function metrics(position: Position, stats: PlayerStatLine["stats"], overrides?: Partial<PlayerStatLine>) {
  return Object.fromEntries(profileMetrics(position, line(stats, overrides)).map((m) => [m.key, m]));
}

const roles: Record<Position, string> = {
  QB: "passerRating",
  RB: "yardsPerCarry",
  WR: "yardsPerRoute",
  TE: "yardsPerRoute",
  OL: "passBlockShare",
  DL: "pressureRate",
  LB: "tacklesPerGame",
  DB: "completionRateAllowed",
  K: "fieldGoalRate",
  P: "puntAverage",
  LS: "longSnapShare",
};

describe("profile totals and availability", () => {
  for (const position of Object.keys(roles) as Position[]) {
    it(`${position} preserves the original report and puts its specialty first`, () => {
      const stats: Record<string, number> = { snaps: 71 };
      for (const row of playerPerformance(position, line({}))) {
        stats[row.numerator] = 5;
        stats[row.denominator] = 7;
      }
      const record = line(stats);
      const rows = profileMetrics(position, record);
      expect(rows[0].key).toBe(roles[position]);
      expect(new Set(rows.map((r) => r.key)).size).toBe(rows.length);
      for (const prior of playerPerformance(position, record)) {
        expect(rows.find((m) => m.label === prior.label)?.value).toBe(prior.rate);
      }
      for (const row of rows) {
        expect(row.explanation && row.short && row.sample).toBeTruthy();
        expect(row.display).not.toMatch(/NaN|Infinity/);
      }
      expect(rows.find((m) => m.key === "snapsPerGame")?.value).toBe(35.5);
      expect(rows.find((m) => m.key === "gamesPlayedRate")?.display).toBe("50.0%");
      const absent = profileMetrics(
        position,
        line(stats, { creditedGames: 0, detailedGames: 0, gamesPlayed: 0 }),
      );
      expect(absent.every((r) => r.value === null && r.display === "—")).toBe(true);
    });
  }

  it("uses appearances for per-game rates and only scored roster weeks for participation", () => {
    const m = metrics("RB", { snaps: 20, rushYards: 70 }, { creditedGames: 3, detailedGames: 2 });
    expect(m.gamesPlayedRate).toMatchObject({ value: 2 / 3, sample: "3 games · 3/4 games tracked" });
    expect(m.rushYardsPerGame.value).toBe(35);
    const unused = metrics("DB", {}, { gamesPlayed: 0 });
    expect(unused.gamesPlayedRate.display).toBe("0.0%");
    expect(unused.passesDefended.value).toBeNull();
    expect(unused.snapsPerGame.value).toBeNull();
  });

  it("uses the legacy roster count when creditedGames was not reported", () => {
    const m = metrics("K", { fieldGoalsAttempted: 3 }, { creditedGames: undefined, detailedGames: 0 });
    expect(m.fieldGoalRate.value).toBe(0);
    expect(m.extraPointRate.value).toBeNull();
    expect(m.kickoffTouchbackRate.value).toBeNull();
  });
});

describe("official passing", () => {
  it("uses pooled pass attempts and subtracts positive sack losses without counting scrambles as passing plays", () => {
    const m = metrics("QB", {
      completions: 20,
      passAttempts: 30,
      passYards: 240,
      passingTD: 2,
      interceptionsThrown: 1,
      sacksTaken: 2,
      sackYards: 11,
      dropbacks: 35,
      rushAttempts: 3,
      rushYards: 18,
      passingFirstDowns: 12,
      interceptions: 4,
      sacks: 1,
      rushingTD: 1,
    });
    expect(m.passerRating.display).toBe("99.3");
    expect(m.adjustedNetYardsPerAttempt).toMatchObject({ value: 7, display: "7.00" });
    expect(m.completionRate.display).toBe("66.7%");
    expect(m.yardsPerAttempt.value).toBe(8);
    expect(m.passYardsPerGame.value).toBe(120);
    expect(m.passingTouchdownRate.value).toBe(2 / 30);
    expect(m.interceptionRate.value).toBe(1 / 30);
    expect(m.sackTakenRate.value).toBe(2 / 32);
    expect(m.passingFirstDownRate.display).toBe("40.0%");
    expect(m.rushYardsPerGame.value).toBe(9);
    expect(m.yardsPerCarry.value).toBe(6);
  });

  it("bounds each NFL rating component separately", () => {
    const perfect = { passAttempts: 1, completions: 1, passYards: 90, passingTD: 1 };
    expect(metrics("QB", perfect).passerRating.display).toBe("158.3");
    expect(metrics("QB", { passAttempts: 1, interceptionsThrown: 1 }).passerRating.value).toBe(0);
    expect(metrics("QB", { ...perfect, passYards: 1 }).passerRating.display).toBe("118.8");
  });

  it("scores a sack-only appearance as negative yardage without making up pass attempts", () => {
    const m = metrics("QB", { sacksTaken: 1, sackYards: 9 });
    expect(m.passerRating.value).toBeNull();
    expect(m.completionRate.value).toBeNull();
    expect(m.sackTakenRate.display).toBe("100.0%");
    expect(m.adjustedNetYardsPerAttempt.value).toBe(-9);
  });
});

describe("offense and defense by role", () => {
  it("pools touches and excludes return yards from scrimmage", () => {
    const m = metrics("RB", {
      rushYards: -2,
      rushAttempts: 1,
      receivingYards: 22,
      receptions: 3,
      targets: 5,
      returnYards: 50,
      kickoffReturnYards: 46,
      kickoffReturns: 2,
      puntReturnYards: 4,
      puntReturns: 1,
    });
    expect(m.yardsPerCarry).toMatchObject({ value: -2, sample: "1 carry" });
    expect(m.yardsPerTouch.value).toBe(5);
    expect(m.scrimmageYardsPerGame.value).toBe(10);
    expect(m.catchRate.value).toBe(0.6);
    expect(m.kickoffReturnAverage.value).toBe(23);
    expect(m.puntReturnAverage).toMatchObject({ value: 4, sample: "1 punt return" });
  });

  it("rounds halves for display without rounding the underlying season rates", () => {
    const m = metrics("RB", { rushAttempts: 20, rushYards: 51 });
    expect(m.yardsPerCarry).toMatchObject({ value: 2.55, display: "2.6" });
  });

  it("uses the correct route, target and catch opportunities for receiving", () => {
    const credits = {
      receivingYards: 77,
      targets: 10,
      receptions: 7,
      yac: 28,
      airYards: 120,
      completedAirYards: 49,
      routesRun: 40,
      receivingFirstDowns: 4,
    };
    const m = metrics("WR", credits);
    expect(m.yardsPerRoute.value).toBe(77 / 40);
    expect(m.targetsPerRoute.value).toBe(0.25);
    expect(m.yardsPerTarget.value).toBe(7.7);
    expect(m.yardsPerReception.value).toBe(11);
    expect(m.yardsAfterCatchPerReception.value).toBe(4);
    expect(m.averageDepthOfTarget.value).toBe(12);
    expect(m.receivingFirstDownRate.value).toBe(4 / 7);
    const partial = metrics("TE", credits, { detailedGames: 1 });
    expect(partial.yardsPerRoute).toMatchObject({ value: null, sample: "1/4 detailed games" });
    expect(partial.targetsPerRoute.value).toBeNull();
    expect(partial.receivingFirstDownRate.value).toBeNull();
    expect(partial.yardsPerReception.value).toBe(11);
  });

  it("uses only offensive assignments for blockers and special teams for long snappers", () => {
    const stats = {
      snaps: 90,
      offensiveSnaps: 40,
      passBlockSnaps: 18,
      runBlockSnaps: 20,
      specialTeamsSnaps: 15,
      longSnaps: 12,
    };
    const m = metrics("OL", stats, { detailedGames: 2 });
    expect(m.passBlockShare).toMatchObject({ value: 0.45, sample: "40 offensive snaps · 2/4 games tracked" });
    expect(m.runBlockShare.value).toBe(0.5);
    expect(metrics("TE", stats).runBlockShare.value).toBe(0.5);
    expect(metrics("LS", stats).longSnapShare.value).toBe(0.8);
  });

  it("separates rush rates, coverage assignments, and combined tackles", () => {
    const stats = {
      tackles: 4,
      assists: 3,
      sacks: 2,
      pressures: 3,
      passRushSnaps: 10,
      defensiveSnaps: 40,
      coverageSnaps: 15,
      coverageTargets: 5,
      completionsAllowed: 2,
      interceptions: 1,
      passBreakups: 2,
    };
    const m = metrics("DL", stats);
    expect(m.sackRate.value).toBe(0.2);
    expect(m.pressureRate.value).toBe(0.3);
    expect(m.passRushShare.value).toBe(0.25);
    expect(m.tacklesPerGame.value).toBe(3.5);
    const lb = metrics("LB", stats, { detailedGames: 2 });
    expect(lb.pressureRate.value).toBeNull();
    expect(lb.sackRate.value).toBeNull();
    expect(lb.completionRateAllowed.value).toBe(0.4);
    expect(lb.coverageShare.value).toBe(15 / 40);
    const db = metrics("DB", stats);
    expect(db.passesDefended.display).toBe("3");
    expect(db.completionRateAllowed.value).toBe(0.4);
  });

  it("counts only field goals and extra points in kicking production", () => {
    const m = metrics("K", {
      fieldGoalsMade: 3,
      fieldGoalsAttempted: 4,
      extraPointsMade: 6,
      extraPointsAttempted: 6,
      kickoffs: 12,
      kickoffTouchbacks: 9,
      pointsScored: 21,
    });
    expect(m.kickPointsPerGame.value).toBe(7.5);
    expect(m.fieldGoalRate.value).toBe(0.75);
    expect(m.extraPointRate.value).toBe(1);
    expect(m.kickoffTouchbackRate.value).toBe(0.75);
  });

  it("keeps gross punt average in older books without guessing outcomes", () => {
    const stats = { punts: 5, puntYards: 212, puntsInside20: 2, puntTouchbacks: 1 };
    const m = metrics("P", stats);
    expect(m.puntAverage.value).toBe(42.4);
    expect(m.inside20Rate.value).toBe(0.4);
    expect(m.puntTouchbackRate.value).toBe(0.2);
    const mixed = metrics("P", stats, { detailedGames: 3 });
    expect(mixed.puntAverage.value).toBe(42.4);
    expect(mixed.inside20Rate.value).toBeNull();
    expect(mixed.puntTouchbackRate.value).toBeNull();
  });
});
