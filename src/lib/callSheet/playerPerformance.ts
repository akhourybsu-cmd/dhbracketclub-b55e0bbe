// Rates use additive credits from one athlete, franchise and competition split.
// Keep both counts so consumers can combine samples without averaging averages.
import type { Position } from "../../../supabase/functions/_shared/call-sheet/book";

type Metric = {
  label: string;
  numerator: string;
  denominator: string;
  sample: string;
  unit: "percent" | "yards";
  // A basic credit paired with a newer opportunity counter requires full coverage.
  coverage?: "bothDetailed" | "mixedVersions";
};

const receiving: Metric[] = [
  { label: "Catch rate", numerator: "receptions", denominator: "targets", sample: "targets", unit: "percent" },
  { label: "Yards per target", numerator: "receivingYards", denominator: "targets", sample: "targets", unit: "yards" },
];
const coverage: Metric = {
  label: "Completion rate allowed", numerator: "completionsAllowed", denominator: "coverageTargets",
  sample: "targets in coverage", unit: "percent", coverage: "bothDetailed",
};
const rushing: Metric = {
  label: "Yards per carry", numerator: "rushYards", denominator: "rushAttempts", sample: "carries", unit: "yards",
};
const passRush: Metric = {
  label: "Pressures per rush snap", numerator: "pressures", denominator: "passRushSnaps",
  sample: "pass-rush snaps", unit: "percent", coverage: "mixedVersions",
};
const roleMetrics: Record<Position, readonly Metric[]> = {
  QB: [
    { label: "Completion rate", numerator: "completions", denominator: "passAttempts", sample: "pass attempts", unit: "percent" },
    { label: "Yards per attempt", numerator: "passYards", denominator: "passAttempts", sample: "pass attempts", unit: "yards" },
  ],
  RB: [rushing, receiving[0]],
  WR: receiving,
  TE: receiving,
  OL: [
    { label: "Pass-blocking share", numerator: "passBlockSnaps", denominator: "offensiveSnaps",
      sample: "offensive snaps", unit: "percent", coverage: "bothDetailed" },
  ],
  DL: [passRush],
  LB: [passRush, coverage],
  DB: [coverage],
  K: [
    { label: "Field goal accuracy", numerator: "fieldGoalsMade", denominator: "fieldGoalsAttempted", sample: "field goal attempts", unit: "percent" },
    { label: "Extra point accuracy", numerator: "extraPointsMade", denominator: "extraPointsAttempted", sample: "extra point attempts", unit: "percent" },
  ],
  P: [{ label: "Gross punt average", numerator: "puntYards", denominator: "punts", sample: "punts", unit: "yards" }],
  LS: [
    { label: "Long-snap share", numerator: "longSnaps", denominator: "specialTeamsSnaps",
      sample: "special teams snaps", unit: "percent", coverage: "bothDetailed" },
  ],
};

type SeasonLine = {
  stats: Readonly<Record<string, number>>;
  gamesOnRoster: number;
  creditedGames?: number;
  detailedGames: number;
};

export function playerPerformance(position: Position, line: SeasonLine) {
  return roleMetrics[position].map((metric) => {
    const creditedGames = line.creditedGames ?? line.gamesOnRoster;
    const coveredGames = metric.coverage ? line.detailedGames : creditedGames;
    const comparable = coveredGames > 0 &&
      (metric.coverage !== "mixedVersions" || coveredGames === creditedGames);
    const opportunities = comparable ? line.stats[metric.denominator] ?? 0 : null;
    const production = comparable ? line.stats[metric.numerator] ?? 0 : null;
    const rate = production !== null && opportunities !== null && opportunities > 0
      ? production / opportunities
      : null;
    return { ...metric, coveredGames, opportunities, production, rate };
  });
}
