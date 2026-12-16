// Offline release evaluation. Uses held-out seeds independent of EP/WP calibration.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, readdir, writeFile } from "node:fs/promises";
import { cpus, platform, arch } from "node:os";
import { teamNetYards } from "../supabase/functions/_shared/call-sheet/scorebook.ts";
import {
  defaultPlan,
  generateRoster,
  isRoute,
  ratingKeys,
  setProtection,
  starterBook,
  validateBook,
  validateRoster,
  type Play,
  type Playbook,
} from "../supabase/functions/_shared/call-sheet/book.ts";
import {
  ENGINE_VERSION,
  initialGame,
  simulateGame,
  simulateSnap,
  type EngineTeam,
  type GameInput,
  type Side,
  type SnapEvent,
} from "../supabase/functions/_shared/call-sheet/engine.ts";

// The release sweep reuses the v1 evaluation slate. Tune against a separate development slate.
const preview = process.argv.includes("--preview");
const prefix = preview ? "csf-outcome-development" : "csf-release-holdout-v1";
const counts = preview
  ? { standard: 300, mirrorSchemes: 80, contrastingSchemes: 80, talentGap: 300 }
  : {
      standard: 4000,
      mirrorSchemes: 2000,
      contrastingSchemes: 2000,
      talentGap: 2000,
    };
const total = Object.values(counts).reduce((a, b) => a + b, 0);
const book = starterBook();
const sides = ["home", "away"] as const;
const start = performance.now();
const root = new URL(
  "../supabase/functions/_shared/call-sheet/",
  import.meta.url,
);
const engineHash = createHash("sha256");
for (const file of (await readdir(root))
  .filter((x) => x.endsWith(".ts"))
  .sort()) {
  engineHash.update(file + "\0");
  engineHash.update(await readFile(new URL(file, root)));
  engineHash.update("\0");
}
const sourceDigest = engineHash.digest("hex");
const artifact = new URL("../docs/CALL_SHEET_BALANCE.json", import.meta.url);
if (process.argv.includes("--check")) {
  const stored = JSON.parse(await readFile(artifact, "utf8"));
  assert.equal(
    stored.sourceDigest,
    sourceDigest,
    "The installed rules have changed. Repeat the held-out balance sweep.",
  );
  assert.equal(stored.rulesVersion, ENGINE_VERSION);
  assert.equal(stored.officialGames, total);
  assert.equal(stored.talentTrials.seeds, 512);
  assert.equal(stored.seedNamespace, prefix);
  assert.equal(stored.paired.length, 9);
  console.log("Verified balance artifact for", sourceDigest);
  process.exit(0);
}
const teams = Object.fromEntries(
  sides.flatMap((side) =>
    [0, 3, 6, 10].map((penalty) => {
      const id = "holdout-" + side;
      const roster = generateRoster(id);
      for (const p of roster)
        for (const rating of ratingKeys)
          p.ratings[rating] = Math.max(45, p.ratings[rating] - penalty);
      assert.deepEqual(validateRoster(roster, id), []);
      return [
        side + penalty,
        { id, name: side, roster, book, plan: defaultPlan() },
      ];
    }),
  ),
) as Record<string, EngineTeam>;
function team(
  side: Side,
  penalty: number,
  runRate: number,
  pressureRate: number,
  tempo: number,
) {
  return {
    ...teams[side + penalty],
    plan: { ...defaultPlan(), runRate, pressureRate, tempo },
  };
}
function gameInput(group: keyof typeof counts, i: number): GameInput {
  const spread = 26 + ((i * 17) % 42),
    rush = 14 + ((i * 7) % 49),
    tempo = 30 + ((i * 11) % 40);
  const isDefault = group === "standard" || group === "talentGap";
  const mirror = group === "mirrorSchemes";
  const weak = group === "talentGap" ? (i % 2 ? "home" : "away") : null;
  return {
    rulesVersion: ENGINE_VERSION,
    gameId: prefix + "-" + group + "-" + i,
    seed: prefix + "-" + i,
    postseason: false,
    wind: isDefault ? 0 : ((i * 7) % 25) - 12,
    home: team(
      "home",
      weak === "home" ? 10 : 0,
      isDefault ? 46 : spread,
      isDefault ? 28 : rush,
      isDefault ? 50 : tempo,
    ),
    away: team(
      "away",
      weak === "away" ? 10 : 0,
      isDefault ? 46 : mirror ? spread : 100 - spread,
      isDefault ? 28 : mirror ? rush : 72 - rush,
      isDefault ? 50 : mirror ? tempo : 100 - tempo,
    ),
  };
}
const ratio = (n: number, d: number) => (d ? n / d : 0);
const rnd = (v: number) => Math.round(v * 10000) / 10000;
function series(a: number[]) {
  const sorted = [...a].sort((x, y) => x - y),
    mean = a.reduce((x, y) => x + y, 0) / a.length;
  const q = (p: number) => sorted[Math.round(p * (sorted.length - 1))];
  return {
    mean: rnd(mean),
    p05: rnd(q(0.05)),
    p50: rnd(q(0.5)),
    p95: rnd(q(0.95)),
    min: rnd(q(0)),
    max: rnd(q(1)),
  };
}
type Stats = Record<string, number>;
const metrics = new Set([
  "plays",
  "passAttempts",
  "completions",
  "receptions",
  "receivingYards",
  "pointsScored",
  "offensiveSnaps",
  "defensiveSnaps",
  "specialTeamsSnaps",
  "rushAttempts",
  "dropbacks",
  "sacksTaken",
  "rushYards",
  "fumbleRecoveryYards",
  "passYards",
  "sackYards",
  "interceptionsThrown",
  "fumblesLost",
  "redZoneTrips",
  "fieldGoalsMade",
  "fieldGoalsAttempted",
  "punts",
  "penalties",
  "thirdDownAttempts",
  "thirdDownConversions",
  "fourthDownAttempts",
  "fourthDownConversions",
]);
const targeted = (e: SnapEvent) => e.credits.some((c) => c.stat === "targets");
function add(t: Stats, k: string, n = 1) {
  t[k] = (t[k] ?? 0) + n;
}
function evaluate(group: keyof typeof counts) {
  const arrays = {
    points: [] as number[],
    snaps: [] as number[],
    possessions: [] as number[],
    yardsPerPlay: [] as number[],
  };
  const all: Stats = {},
    tails: Stats = {
      oneScore: 0,
      blowout: 0,
      zeroTurnoverGames: 0,
      shutoutGames: 0,
      tied: 0,
      overtime: 0,
      underdogWins: 0,
      marginAtLeast28: 0,
    };
  for (let i = 0; i < counts[group]; i++) {
    const input = gameInput(group, i),
      { events, state } = simulateGame(input, false);
    assert.equal(state.phase, "final");
    const signed = {
      home: new Set(input.home.roster.map((p) => p.id)),
      away: new Set(input.away.roster.map((p) => p.id)),
    };
    const stats = { home: {} as Stats, away: {} as Stats };
    const drives = { home: new Set<number>(), away: new Set<number>() };
    const redZone = { home: new Set<number>(), away: new Set<number>() };
    const tds = { home: new Set<number>(), away: new Set<number>() };
    const points = { home: 0, away: 0 };
    for (const e of events) {
      const s = e.before.offense,
        t = stats[s];
      if (e.scoringSide) points[e.scoringSide] += e.points;
      let officialPlay = false,
        rzEntry = false;
      for (const c of e.credits) {
        if (c.player !== null && !signed[c.side].has(c.player)) {
          throw new Error(
            `Unknown ${c.side} player on ${e.id} / ${c.stat}: ${c.player}`,
          );
        }
        if (!Number.isFinite(c.value))
          throw new Error("Invalid stat credit on " + e.id);
        if (c.player !== null) add(all, "playerCredits");
        if (metrics.has(c.stat)) add(stats[c.side], c.stat, c.value);
        if (c.stat === "plays") officialPlay = true;
        if (c.stat === "redZoneTrips") rzEntry = true;
      }
      if (rzEntry) redZone[s].add(e.driveId);
      if (
        e.scoringSide === s &&
        e.points === 6 &&
        e.counted &&
        e.before.phase === "snap" &&
        !e.turnover
      )
        tds[s].add(e.driveId);
      if (officialPlay) {
        drives[s].add(e.driveId);
        if (e.yards >= 20) add(t, "explosivePlays");
        if (e.pressureTime !== null) add(t, "pressured");
        if (targeted(e)) {
          const depth =
            e.airYards < 10
              ? "Short"
              : e.airYards < 20
                ? "Intermediate"
                : "Deep";
          add(t, "targeted" + depth);
          if (e.credits.some((c) => c.stat === "completions"))
            add(t, "complete" + depth);
        }
      }
      if (e.evidence.some((line) => line.endsWith("leaves for evaluation.")))
        add(all, "evaluations");
    }
    assert.deepEqual(points, state.score);
    let losses = 0;
    for (const s of sides) {
      const t = stats[s];
      const opponent = stats[s === "home" ? "away" : "home"];
      assert.equal(
        t.completions ?? 0,
        t.receptions ?? 0,
        input.gameId + " completed catches",
      );
      assert.equal(
        t.passYards ?? 0,
        t.receivingYards ?? 0,
        input.gameId + " receiving yards",
      );
      assert.equal(
        t.pointsScored ?? 0,
        state.score[s],
        input.gameId + " scoreboard points",
      );
      assert.equal(
        t.offensiveSnaps ?? 0,
        opponent.defensiveSnaps ?? 0,
        input.gameId + " player participation",
      );
      assert.equal(
        t.specialTeamsSnaps ?? 0,
        opponent.specialTeamsSnaps ?? 0,
        input.gameId + " special teams participation",
      );
      for (const [k, v] of Object.entries(t)) add(all, k, v);
      add(
        all,
        "redZoneTDDrives",
        [...redZone[s]].filter((d) => tds[s].has(d)).length,
      );
      const net = teamNetYards(t);
      arrays.points.push(state.score[s]);
      arrays.snaps.push(t.plays);
      arrays.possessions.push(drives[s].size);
      arrays.yardsPerPlay.push(net / t.plays);
      if (state.score[s] === 0) add(all, "shutoutTeamGames");
      losses += (t.interceptionsThrown ?? 0) + (t.fumblesLost ?? 0);
    }
    const m = Math.abs(state.score.home - state.score.away);
    if (m <= 8) tails.oneScore++;
    if (m >= 21) tails.blowout++;
    if (m >= 28) tails.marginAtLeast28++;
    if (!losses) tails.zeroTurnoverGames++;
    if (Math.min(state.score.home, state.score.away) === 0)
      tails.shutoutGames++;
    if (!m) tails.tied++;
    if (state.period > 4) tails.overtime++;
    const weak = i % 2 ? "home" : "away";
    if (
      group === "talentGap" &&
      state.score[weak] > state.score[weak === "home" ? "away" : "home"]
    )
      tails.underdogWins++;
  }
  const n = counts[group],
    teamsPlayed = n * 2;
  const metric = (key: string) => all[key] ?? 0;
  const frac = (numerator: string, denominator: string) => ({
    numerator: metric(numerator),
    denominator: metric(denominator),
    rate: rnd(ratio(metric(numerator), metric(denominator))),
  });
  const dist = {
    teamPoints: series(arrays.points),
    offensiveSnaps: series(arrays.snaps),
    meaningfulPossessions: series(arrays.possessions),
    netYardsPerPlay: series(arrays.yardsPerPlay),
  };
  const bands = {
    teamPoints: [18, 29],
    offensiveSnaps: [55, 75],
    meaningfulPossessions: [9, 14],
    netYardsPerPlay: [4.5, 6.8],
  };
  const bandChecks = Object.fromEntries(
    Object.entries(bands).map(([key, [low, high]]) => {
      const m = dist[key as keyof typeof dist].mean;
      return [key, { low, high, mean: m, inBand: m >= low && m <= high }];
    }),
  );
  if (group !== "talentGap") delete tails.underdogWins;
  return {
    games: n,
    teamsPlayed,
    checkedPlayerCredits: all.playerCredits,
    distribution: dist,
    standardBands: group === "standard" ? bandChecks : undefined,
    tails: Object.fromEntries(
      Object.entries(tails).map(([k, v]) => [
        k,
        { games: v, rate: rnd(v / n) },
      ]),
    ),
    compatibleReferenceMetrics: {
      pointsPerTeamGame: dist.teamPoints.mean,
      offensivePlaysPerTeamGame: dist.offensiveSnaps.mean,
      netYardsPerOffensivePlay: rnd(
        ratio(
          teamNetYards(all),
          metric("plays"),
        ),
      ),
      completionPerAttempt: rnd(
        ratio(metric("completions"), metric("passAttempts")),
      ),
      sackPerAttemptOrSack: rnd(
        ratio(
          metric("sacksTaken"),
          metric("passAttempts") + metric("sacksTaken"),
        ),
      ),
      carriesPerOffensivePlay: rnd(
        ratio(metric("rushAttempts"), metric("plays")),
      ),
      shutoutTeamRate: rnd(ratio(metric("shutoutTeamGames"), teamsPlayed)),
      oneScoreGameRate: rnd(tails.oneScore / n),
      marginAtLeast28Rate: rnd(tails.marginAtLeast28 / n),
    },
    tracking: {
      runShare: frac("rushAttempts", "plays"),
      yardsPerCarry: frac("rushYards", "rushAttempts"),
      dropbackShare: frac("dropbacks", "plays"),
      sackRate: frac("sacksTaken", "dropbacks"),
      pressureRate: frac("pressured", "dropbacks"),
      explosives: frac("explosivePlays", "plays"),
      completion: frac("completions", "passAttempts"),
      completionByDepth: Object.fromEntries(
        ["Short", "Intermediate", "Deep"].map((k) => [
          k,
          frac("complete" + k, "targeted" + k),
        ]),
      ),
      redZoneTDRate: frac("redZoneTDDrives", "redZoneTrips"),
      fieldGoalRate: frac("fieldGoalsMade", "fieldGoalsAttempted"),
      thirdDownRate: frac("thirdDownConversions", "thirdDownAttempts"),
      fourthDownRate: frac("fourthDownConversions", "fourthDownAttempts"),
      perTeamGame: {
        penalties: rnd(metric("penalties") / teamsPlayed),
        punts: rnd(metric("punts") / teamsPlayed),
        takeaways: rnd(
          (metric("interceptionsThrown") + metric("fumblesLost")) / teamsPlayed,
        ),
        injuryEvaluations: rnd(metric("evaluations") / teamsPlayed),
      },
    },
  };
}

const p = (id: string) => book.plays.find((call) => call.id === id)!;
function sheets(attack: Play, defense: Play) {
  const install = (base: EngineTeam, call: Play) => {
    const calls: Playbook = {
      version: 1,
      plays: [...book.plays.filter((v) => v.id !== call.id), call],
    };
    assert.deepEqual(validateBook(calls), []);
    return {
      ...base,
      book: calls,
      plan: {
        ...base.plan,
        rules: [
          {
            unit: call.unit,
            situation: "thirdMedium" as const,
            playId: call.id,
          },
        ],
      },
    };
  };
  return {
    home: install(teams.home0, attack),
    away: install(teams.away0, defense),
  };
}
function scenario(variant: "protection" | "quickGame" | "spy", defId: string) {
  const baseAttack = p(variant === "quickGame" ? "verticals" : "quick-outs");
  const baseDefense = p(defId);
  const changedDefense: Play = {
    ...baseDefense,
    assignments: baseDefense.assignments.map((a) => ({ ...a })),
  };
  if (variant === "spy") {
    const defender = changedDefense.assignments.find((a) =>
      ["hook", "man", "flat"].includes(a.task),
    );
    assert.ok(defender);
    defender.task = "spy";
  }
  const changedAttack =
    variant === "protection"
      ? setProtection(baseAttack, 6)
      : variant === "quickGame"
        ? p("quick-outs")
        : baseAttack;
  const before = sheets(baseAttack, baseDefense),
    after = sheets(changedAttack, changedDefense);
  const diffs: Record<string, number[]> = {},
    baseline: Stats = {},
    changed: Stats = {};
  let eligible = 0;
  for (let i = 0; i < 1000; i++) {
    const shared = {
      rulesVersion: ENGINE_VERSION,
      gameId: prefix + "-paired-" + defId + "-" + i,
      seed: prefix + "-paired-" + i,
      postseason: false,
      wind: 0,
    };
    const one = (teams: typeof before) => {
      const input = { ...shared, ...teams };
      const state = {
        ...initialGame(input),
        offense: "home" as const,
        period: 2,
        clock: 420,
        yard: 44,
        lineToGain: 49,
        toGo: 5,
        down: 3,
        drive: 4,
        phase: "snap" as const,
      };
      return simulateSnap(input, state, undefined, false).event;
    };
    const a = one(before),
      b = one(after);
    if (
      !a.counted ||
      !b.counted ||
      !a.privateTrace.home ||
      !b.privateTrace.home
    )
      continue;
    eligible++;
    const observation = (e: SnapEvent) => ({
      pressure: Number(e.pressureTime !== null),
      sack: Number(e.outcome === "sack"),
      scramble: Number(e.outcome === "scramble"),
      shortCompletion: Number(e.outcome === "complete" && e.airYards < 10),
      conversion: Number(e.points === 6 || (!e.turnover && e.yards >= 5)),
      yards: e.yards,
    });
    const x = observation(a),
      y = observation(b);
    for (const key of Object.keys(x) as (keyof typeof x)[]) {
      add(baseline, key, x[key]);
      add(changed, key, y[key]);
      (diffs[key] ??= []).push(y[key] - x[key]);
    }
  }
  const effects = Object.fromEntries(
    Object.entries(diffs).map(([metric, ds]) => {
      const mean = ds.reduce((a, b) => a + b, 0) / eligible;
      const se = Math.sqrt(
        ds.reduce((acc, v) => acc + (v - mean) ** 2, 0) /
          ((eligible - 1) * eligible),
      );
      return [
        metric,
        {
          base: rnd(baseline[metric] / eligible),
          adjusted: rnd(changed[metric] / eligible),
          difference: rnd(mean),
          ci95: [rnd(mean - 1.96 * se), rnd(mean + 1.96 * se)],
        },
      ];
    }),
  );
  return {
    variant,
    opponent: defId,
    offense: [baseAttack.id, changedAttack.id],
    defense: baseDefense.family,
    eligible,
    eligibleRoutes: [baseAttack, changedAttack].map(
      (c) => c.assignments.filter((a) => isRoute(a.task)).length,
    ),
    effects,
  };
}
const groups = Object.fromEntries(
  (Object.keys(counts) as (keyof typeof counts)[]).map((k) => {
    const result = evaluate(k);
    console.log(
      "Finished",
      k,
      JSON.stringify({
        distribution: result.distribution,
        rates: result.compatibleReferenceMetrics,
        underdogs: result.tails.underdogWins,
      }),
    );
    return [k, result];
  }),
);
// Reverse the strength assignment under the same game ID, weather, plans and seed.
// The separate namespace keeps the trial independent of the distribution sweep.
function pairedTalent(seeds: number) {
  const cases = [0, 3, 6, 10].map((gap) => {
    let strongWins = 0,
      upsets = 0,
      ties = 0,
      homeWins = 0,
      homeMargin = 0;
    const pairedMargins: number[] = [];
    for (let index = 0; index < seeds; index++) {
      let margin = 0;
      const gameId =
        (preview ? "csf-development-matchup-" : "csf-franchise-matchup-") +
        index;
      const strongSides: Side[] = gap ? ["home", "away"] : ["home"];
      for (const stronger of strongSides) {
        const input: GameInput = {
          rulesVersion: ENGINE_VERSION,
          gameId,
          seed: gameId,
          home: teams["home" + (stronger === "home" ? 0 : gap)],
          away: teams["away" + (stronger === "away" ? 0 : gap)],
          postseason: false,
          wind: 0,
        };
        const { state } = simulateGame(input, false);
        assert.equal(state.phase, "final");
        const diff = state.score.home - state.score.away;
        const signed = stronger === "home" ? diff : -diff;
        homeWins += Number(diff > 0);
        homeMargin += diff;
        strongWins += Number(signed > 0);
        upsets += Number(signed < 0);
        ties += Number(signed === 0);
        margin += signed;
      }
      pairedMargins.push(margin / strongSides.length);
    }
    const games = seeds * (gap ? 2 : 1);
    return {
      ratingGap: gap,
      games,
      homeWinRate: rnd(homeWins / games),
      homeMeanMargin: rnd(homeMargin / games),
      tieRate: rnd(ties / games),
      ...(gap
        ? {
            strongerWinRate: rnd(strongWins / games),
            upsetRate: rnd(upsets / games),
            meanAdvantage: series(pairedMargins).mean,
          }
        : {}),
    };
  });
  return { seeds, games: cases.reduce((sum, x) => sum + x.games, 0), cases };
}
const talentTrials = pairedTalent(preview ? 48 : 512);
console.log("Reversed strength assignments", JSON.stringify(talentTrials));
const paired = (["protection", "quickGame", "spy"] as const).flatMap((test) =>
  ["bear", "three-sky", "two-cloud"].map((d) => scenario(test, d)),
);
const reference = JSON.parse(
  await readFile(
    new URL("../docs/CALL_SHEET_PRO_REFERENCE.json", import.meta.url),
    "utf8",
  ),
);
const referenceValues = {
  ...reference,
  shutoutTeamRate: reference.shutoutTeamGames / reference.teamGames,
  oneScoreGameRate: reference.oneScoreGames / reference.games,
  marginAtLeast28Rate: reference.gamesWithMarginAtLeast28 / reference.games,
};
const proComparison = Object.fromEntries(
  Object.entries(groups.standard.compatibleReferenceMetrics).map(
    ([key, observed]) => {
      const expected = referenceValues[key];
      assert.equal(typeof expected, "number");
      return [
        key,
        {
          simulation: observed,
          nfl2024: rnd(expected),
          difference: rnd(observed - expected),
        },
      ];
    },
  ),
);
const report = {
  rulesVersion: ENGINE_VERSION,
  sourceDigest,
  seedNamespace: prefix,
  officialGames: total,
  additionalStrengthTrialGames: talentTrials.games,
  pairedContexts: 9000,
  pairedSnapRuns: 18000,
  execution: {
    node: process.version,
    platform: platform() + "-" + arch(),
    processor: cpus()[0]?.model,
    coresUsed: 1,
    wallSeconds: rnd((performance.now() - start) / 1000),
  },
  design: {
    standard:
      "Default plans, equal founding starters, zero wind, regular season",
    mirrorSchemes:
      "Mirrored run/pressure/tempo profiles and equal talent; wind -12..12",
    contrastingSchemes:
      "Opposing tendencies and tempos with equal talent; wind -12..12",
    reversedStrength:
      "512 independent game IDs each use a distinct seed. Equal teams play once. For rating gaps of 3, 6, or 10 points, exchange the stronger team between home and away under the same seed and ID. Both play balanced, zero-wind games.",
    talentGap:
      "Default plans and zero wind; alternate home and away underdog. Every underdog rating is lowered by 10, clamped at 45, within the same roster budget.",
  },
  definitions: {
    possessions: "Unique drives with at least one credited offensive play",
    netYardsPerPlay:
      "Mean team-game (rush yards + passing yards - sack yards) / offensive plays",
    oneScore: "Final margin 0..8",
    blowout: "Final margin >=21",
    zeroTurnoverGames: "Neither team lost a fumble or threw an interception",
    completionByDepth:
      "Targeted throws with recorded air yards <10, 10–19 or >=20; omits spikes and untargeted throwaways",
    redZone:
      "Drives credited with a red-zone trip and ending in a counted offensive touchdown",
    explosives: "Counted offensive plays gaining >=20 yards",
    pairedContext:
      "Third and five at own 44, 7:00 Q2, tie score, home offense. Same seed/gameId for both runs, frozen talent and deterministic conditions. Eligible comparisons count snaps with a recorded call on both sides. Rate differences are fractions, yards use yards per snap. 95% normal intervals from per-seed paired differences.",
    reference:
      "docs/CALL_SHEET_PRO_REFERENCE.json: 272 NFL games, 544 team-games from the 2024 regular season. Compare standard simulated rosters and zero wind with mixed real opponents and weather. Comparable sack denominator excludes scrambles. Rate differences are absolute fractions.",
  },
  limitations: [
    "Studio launch bands describe cohort means. Individual games, especially games with unequal talent, can fall well outside the bands.",
    "The paired intervals cover seed variation in a controlled third-and-five situation across three defensive calls. They do not estimate an all-season win advantage.",
    "Run share counts credited rush attempts, including scrambles and kneels. Dropback share also includes scrambles, so these two diagnostic shares can overlap.",
    "The offline pro reference includes different opponents and conditions. The simulation supplies its own distributions for penalties, red-zone trips and injury evaluations.",
  ],
  groups,
  paired,
  talentTrials,
  proComparison,
};
if (preview)
  console.log(
    "Preview metrics",
    JSON.stringify({
      standard: groups.standard.tracking,
      tails: groups.talentGap.tails,
      proComparison,
    }),
  );
if (!preview) {
  for (const [name, band] of Object.entries(
    groups.standard.standardBands ?? {},
  )) {
    assert.ok(
      band.inBand,
      name + " is outside the release range " + JSON.stringify(band),
    );
  }
  assert.ok(
    talentTrials.cases[0].homeWinRate > 0.4 &&
      talentTrials.cases[0].homeWinRate < 0.6,
    "Equal-roster home outcomes show an excessive side bias.",
  );
  assert.ok(
    talentTrials.cases[3].meanAdvantage! > talentTrials.cases[1].meanAdvantage!,
    "A larger roster advantage must improve the average scoring margin.",
  );
  assert.ok(
    talentTrials.cases[3].upsetRate! > 0 &&
      talentTrials.cases[3].strongerWinRate! > 0.5,
    "The stronger roster must be favored and remain beatable.",
  );
  await writeFile(artifact, JSON.stringify(report, null, 2) + "\n");
}

console.log(
  preview ? "Preview only" : "Wrote Call Sheet balance sweep",
  sourceDigest,
  report.execution.wallSeconds,
);
