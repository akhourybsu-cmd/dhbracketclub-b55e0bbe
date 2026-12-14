import type { PlayerRecord, PlayerStatLine } from "./api";
import { playerPerformance } from "./playerPerformance";
import { v2PlayerStats } from "./playerStats";

export type ProfileMetric = {
  key: string;
  label: string;
  short: string;
  /** Percentages are fractions. An unmeasured rate is null, even when the numerator is zero. */
  value: number | null;
  display: string;
  explanation: string;
  sample: string;
};

type Format = "percent" | "average" | "precise" | "count";
type Coverage = "basic" | "detailed" | "mixed";

// Reuse formatters across the season table. Decimal half-way values (e.g. 2.55) round up to 2.6.
const formats: Record<Format, Intl.NumberFormat> = {
  percent: new Intl.NumberFormat("en-US", {
    style: "percent",
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }),
  average: new Intl.NumberFormat("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
  precise: new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
  count: new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }),
};

function sampleLabel(count: number, plural: string) {
  if (count !== 1) return `${count} ${plural}`;
  const singular = plural
    .replace("carries", "carry")
    .replace("touches", "touch")
    .replace(/s( in coverage)?$/, "$1");
  return `1 ${singular}`;
}

// NFL passer rating. Each component has its own floor and ceiling before the four are combined.
function passerRating(
  completions: number,
  yards: number,
  touchdowns: number,
  interceptions: number,
  attempts: number,
) {
  if (!attempts) return null;
  const bound = (value: number) => Math.min(2.375, Math.max(0, value));
  return (
    ((bound((completions / attempts - 0.3) * 5) +
      bound((yards / attempts - 3) / 4) +
      bound((touchdowns / attempts) * 20) +
      bound(2.375 - (interceptions / attempts) * 25)) *
      100) /
    6
  );
}

/** Feed this one split's additive credits. Season and career rates must use the same pooled counts. */
export function profileMetrics(position: PlayerRecord["position"], line: PlayerStatLine): ProfileMetric[] {
  const result: ProfileMetric[] = [];
  const credited = line.creditedGames ?? line.gamesOnRoster;
  const detailed = line.detailedGames;
  const played = line.gamesPlayed;
  const stat = (key: string) => line.stats[key] ?? 0;

  function add(
    key: string,
    short: string,
    label: string,
    value: number | null,
    sample: string,
    explanation: string,
    format: Format = "average",
    coverage: Coverage = "basic",
  ) {
    // The old books can't tell us how much of a basic total belongs to detailed games.
    // Suppress mixed-version ratios unless both sides measure exactly the same games.
    const games = coverage === "basic" ? credited : detailed;
    if (!credited || !games || (coverage === "mixed" && detailed !== credited)) {
      value = null;
      sample = !credited ? "No scorebook" : `${detailed}/${credited} detailed games`;
    } else if (games < line.gamesOnRoster) {
      sample += ` · ${games}/${line.gamesOnRoster} games tracked`;
    }
    if (value !== null && !Number.isFinite(value)) value = null;
    const display = value === null ? "—" : formats[format].format(value);
    result.push({ key, label, short, value, display, explanation, sample });
  }

  // Preserve the existing position report's definitions and sample rules.
  const base = playerPerformance(position, line);
  function existing(key: string, short: string, numerator: string, explanation: string) {
    const metric = base.find((m) => m.numerator === numerator);
    if (!metric) return;
    const coverage = metric.coverage === "bothDetailed" ? "detailed" : metric.coverage ? "mixed" : "basic";
    add(
      key,
      short,
      metric.label,
      metric.rate,
      sampleLabel(metric.opportunities ?? 0, metric.sample),
      explanation,
      metric.unit === "percent" ? "percent" : "average",
      coverage,
    );
  }

  function ratio(
    key: string,
    short: string,
    label: string,
    numerator: string,
    denominator: string,
    sample: string,
    explanation: string,
    format: Format = "percent",
  ) {
    const attempts = stat(denominator);
    const detailedStat = v2PlayerStats.has(numerator);
    const detailedSample = v2PlayerStats.has(denominator);
    const coverage = detailedStat !== detailedSample ? "mixed" : detailedStat ? "detailed" : "basic";
    add(
      key,
      short,
      label,
      attempts ? stat(numerator) / attempts : null,
      sampleLabel(attempts, sample),
      explanation,
      format,
      coverage,
    );
  }

  function perGame(key: string, short: string, label: string, total: number, explanation: string) {
    add(key, short, label, played ? total / played : null, sampleLabel(played, "games"), explanation);
  }

  const catchRate = () => existing("catchRate", "Catch%", "receptions", "Receptions divided by targets.");
  const coverageRate = () =>
    existing(
      "completionRateAllowed",
      "CMP% vs",
      "completionsAllowed",
      "Completions allowed divided by targets in coverage.",
    );
  const pressureRate = () =>
    existing("pressureRate", "Press%", "pressures", "Pressures divided by pass-rush snaps.");
  const sackRate = () =>
    ratio(
      "sackRate",
      "Sack%",
      "Sacks per rush snap",
      "sacks",
      "passRushSnaps",
      "pass-rush snaps",
      "Sacks divided by pass-rush snaps.",
    );
  const tackleRate = () =>
    perGame(
      "tacklesPerGame",
      "TKL/G",
      "Tackles per game",
      stat("tackles") + stat("assists"),
      "Solo tackles plus assists per game played.",
    );

  if (position === "QB") {
    const attempts = stat("passAttempts");
    const sacks = stat("sacksTaken");
    const passingPlays = attempts + sacks;
    const adjustedYards =
      stat("passYards") - stat("sackYards") + 20 * stat("passingTD") - 45 * stat("interceptionsThrown");
    add(
      "passerRating",
      "RTG",
      "Passer rating",
      passerRating(
        stat("completions"),
        stat("passYards"),
        stat("passingTD"),
        stat("interceptionsThrown"),
        attempts,
      ),
      sampleLabel(attempts, "pass attempts"),
      "NFL formula using completion rate, yards per attempt, touchdown rate and interception rate. Maximum 158.3.",
    );
    add(
      "adjustedNetYardsPerAttempt",
      "ANY/A",
      "Adjusted net yards per attempt",
      passingPlays ? adjustedYards / passingPlays : null,
      sampleLabel(passingPlays, "passing plays"),
      "Passing yards minus sack yards, plus 20 per passing TD, minus 45 per pick, divided by attempts plus sacks.",
      "precise",
    );
    existing("completionRate", "CMP%", "completions", "Completed passes divided by pass attempts.");
    existing("yardsPerAttempt", "Y/A", "passYards", "Gross passing yards divided by pass attempts.");
    perGame(
      "passYardsPerGame",
      "Pass/G",
      "Pass yards per game",
      stat("passYards"),
      "Gross passing yards per game played.",
    );
    ratio(
      "passingTouchdownRate",
      "TD%",
      "Passing TD rate",
      "passingTD",
      "passAttempts",
      "pass attempts",
      "Touchdown passes divided by attempts.",
    );
    ratio(
      "interceptionRate",
      "INT%",
      "Interception rate",
      "interceptionsThrown",
      "passAttempts",
      "pass attempts",
      "Picks thrown divided by attempts.",
    );
    add(
      "sackTakenRate",
      "Sack%",
      "Sack rate",
      passingPlays ? sacks / passingPlays : null,
      sampleLabel(passingPlays, "passing plays"),
      "Sacks taken divided by attempts plus sacks. Excludes scrambles.",
      "percent",
    );
    ratio(
      "passingFirstDownRate",
      "1D%",
      "Passing first-down rate",
      "passingFirstDowns",
      "passAttempts",
      "pass attempts",
      "Passing first downs divided by pass attempts.",
    );
  }

  if (position === "RB") {
    const touches = stat("rushAttempts") + stat("receptions");
    const yards = stat("rushYards") + stat("receivingYards");
    existing("yardsPerCarry", "Y/C", "rushYards", "Rushing yards divided by carries.");
    perGame(
      "scrimmageYardsPerGame",
      "Scrim/G",
      "Scrimmage yards per game",
      yards,
      "Rushing plus receiving yards per game played.",
    );
    add(
      "yardsPerTouch",
      "Y/Tch",
      "Yards per touch",
      touches ? yards / touches : null,
      sampleLabel(touches, "touches"),
      "Rushing plus receiving yards divided by carries plus catches.",
    );
    catchRate();
  }
  if (position === "RB" || stat("rushAttempts")) {
    if (position !== "RB") {
      ratio(
        "yardsPerCarry",
        "Y/C",
        "Yards per carry",
        "rushYards",
        "rushAttempts",
        "carries",
        "Rushing yards divided by carries.",
        "average",
      );
    }
    perGame(
      "rushYardsPerGame",
      "Rush/G",
      "Rush yards per game",
      stat("rushYards"),
      "Rushing yards per game played.",
    );
    ratio(
      "rushingFirstDownRate",
      "Rush 1D%",
      "Rushing first-down rate",
      "rushingFirstDowns",
      "rushAttempts",
      "carries",
      "Rushing first downs divided by carries.",
    );
    ratio(
      "rushingTouchdownRate",
      "Rush TD%",
      "Rushing TD rate",
      "rushingTD",
      "rushAttempts",
      "carries",
      "Rushing touchdowns divided by carries.",
    );
  }
  if (position === "WR" || position === "TE") {
    ratio(
      "yardsPerRoute",
      "YPRR",
      "Yards per route run",
      "receivingYards",
      "routesRun",
      "routes",
      "Receiving yards divided by routes run, including untargeted routes.",
      "precise",
    );
    catchRate();
    existing("yardsPerTarget", "Y/Tgt", "receivingYards", "Receiving yards divided by all targets.");
    ratio(
      "targetsPerRoute",
      "TPRR",
      "Target rate per route",
      "targets",
      "routesRun",
      "routes",
      "Targets divided by routes run.",
    );
  }
  if (position === "WR" || position === "TE" || (position === "RB" && stat("targets"))) {
    perGame(
      "receivingYardsPerGame",
      "Rec/G",
      "Receiving yards per game",
      stat("receivingYards"),
      "Receiving yards per game played.",
    );
    ratio(
      "yardsPerReception",
      "Y/Rec",
      "Yards per reception",
      "receivingYards",
      "receptions",
      "receptions",
      "Receiving yards divided by catches.",
      "average",
    );
    ratio(
      "yardsAfterCatchPerReception",
      "YAC/Rec",
      "Yards after catch",
      "yac",
      "receptions",
      "receptions",
      "Yards gained after the catch per reception.",
      "average",
    );
    ratio(
      "averageDepthOfTarget",
      "aDOT",
      "Average target depth",
      "airYards",
      "targets",
      "targets",
      "Air yards on all targets divided by targets, including incompletions.",
      "average",
    );
    ratio(
      "receivingFirstDownRate",
      "Rec 1D%",
      "First downs per catch",
      "receivingFirstDowns",
      "receptions",
      "receptions",
      "Receiving first downs divided by catches.",
    );
  }

  if (position === "OL" || stat("passBlockSnaps") || stat("runBlockSnaps")) {
    const passShare = "Pass-blocking assignments divided by offensive snaps.";
    if (position === "OL") {
      existing("passBlockShare", "Pass blk%", "passBlockSnaps", passShare);
    } else {
      ratio(
        "passBlockShare",
        "Pass blk%",
        "Pass-blocking share",
        "passBlockSnaps",
        "offensiveSnaps",
        "offensive snaps",
        passShare,
      );
    }
    ratio(
      "runBlockShare",
      "Run blk%",
      "Run-blocking share",
      "runBlockSnaps",
      "offensiveSnaps",
      "offensive snaps",
      "Run-blocking assignments divided by offensive snaps.",
    );
  }

  if (position === "DL") {
    pressureRate();
    sackRate();
    tackleRate();
  }
  if (position === "LB") {
    tackleRate();
    pressureRate();
    coverageRate();
    sackRate();
  }
  if (position === "DB") {
    coverageRate();
    tackleRate();
  }
  if (position === "DL" || position === "LB" || position === "DB") {
    if (position !== "DL" || stat("interceptions") || stat("passBreakups")) {
      add(
        "passesDefended",
        "PD",
        "Passes defended",
        played ? stat("interceptions") + stat("passBreakups") : null,
        sampleLabel(played, "games"),
        "Total interceptions plus pass breakups.",
        "count",
      );
    }
    perGame(
      "tacklesForLossPerGame",
      "TFL/G",
      "Tackles for loss per game",
      stat("tacklesForLoss"),
      "Tackles for a loss per game played.",
    );
    ratio(
      "passRushShare",
      "Rush%",
      "Pass-rush share",
      "passRushSnaps",
      "defensiveSnaps",
      "defensive snaps",
      "Pass-rush assignments divided by defensive snaps.",
    );
    ratio(
      "coverageShare",
      "Cov%",
      "Coverage share",
      "coverageSnaps",
      "defensiveSnaps",
      "defensive snaps",
      "Coverage assignments divided by defensive snaps.",
    );
  }

  if (position === "K") {
    existing("fieldGoalRate", "FG%", "fieldGoalsMade", "Field goals made divided by attempts.");
    existing("extraPointRate", "XP%", "extraPointsMade", "Extra points made divided by attempts.");
    perGame(
      "kickPointsPerGame",
      "Pts/G",
      "Kicking points per game",
      3 * stat("fieldGoalsMade") + stat("extraPointsMade"),
      "Three points per made field goal plus one per extra point, divided by games played.",
    );
    ratio(
      "kickoffTouchbackRate",
      "TB%",
      "Kickoff touchback rate",
      "kickoffTouchbacks",
      "kickoffs",
      "kickoffs",
      "Kickoffs resulting in touchbacks divided by kickoffs.",
    );
  }
  if (position === "P") {
    existing("puntAverage", "Y/P", "puntYards", "Gross punt yards divided by punts, before returns.");
    ratio(
      "inside20Rate",
      "In 20%",
      "Inside the 20",
      "puntsInside20",
      "punts",
      "punts",
      "Punts pinning the opponent inside its 20 divided by punts.",
    );
    ratio(
      "puntTouchbackRate",
      "TB%",
      "Punt touchback rate",
      "puntTouchbacks",
      "punts",
      "punts",
      "Touchbacks divided by punts.",
    );
  }
  if (position === "LS") {
    existing("longSnapShare", "LS%", "longSnaps", "Long snaps divided by special teams snaps.");
  }
  if (stat("kickoffReturns")) {
    ratio(
      "kickoffReturnAverage",
      "Y/KR",
      "Kickoff return average",
      "kickoffReturnYards",
      "kickoffReturns",
      "kickoff returns",
      "Kickoff return yards divided by kickoff returns.",
      "average",
    );
  }
  if (stat("puntReturns")) {
    ratio(
      "puntReturnAverage",
      "Y/PR",
      "Punt return average",
      "puntReturnYards",
      "puntReturns",
      "punt returns",
      "Punt return yards divided by punt returns.",
      "average",
    );
  }

  perGame("snapsPerGame", "Snaps/G", "Snaps per game", stat("snaps"), "Snaps in all phases per game played.");
  add(
    "gamesPlayedRate",
    "GP%",
    "Participation",
    credited ? played / credited : null,
    sampleLabel(credited, "games"),
    "Games with at least one snap divided by roster games with a scorebook.",
    "percent",
  );
  return result;
}
