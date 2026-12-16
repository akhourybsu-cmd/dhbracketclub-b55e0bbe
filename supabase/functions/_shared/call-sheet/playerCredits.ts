// Version 2 credit additions share the adjudicated play and dressed assignments.
// No scoring decision, clock, or random stream depends on the box score.
import { isRoute, type Play } from "./book.ts";
import type { SnapEvent } from "./engineTypes.ts";
import { add, other, type SnapDecision, type Starter } from "./state.ts";

const restarts = new Set(["kickoff", "freeKick", "onside"]);
const placekicks = new Set(["extraPoint", "fieldGoal", "missedFieldGoal"]);
const passCoverage = new Set(["hook", "deep half", "deep third", "quarter", "man", "flat"]);
const scoringStats = new Set([
  "receivingTD",
  "rushingTD",
  "returnTD",
  "fumbleRecoveryTD",
  "extraPointsMade",
  "fieldGoalsMade",
  "twoPointMade",
  "defensiveConversions",
  "safeties",
]);

export function creditPlayerWork(
  e: SnapEvent,
  call: SnapDecision,
  offense: Starter[],
  defense: Starter[],
  attack: Play,
  coverage: Play,
) {
  if (!e.counted) return;
  const { outcome, participants: who } = e;
  const side = e.before.offense;
  const opp = other(side);
  const restart = restarts.has(outcome);
  const special = restart || placekicks.has(outcome) || ["punt", "blockedKick", "twoPoint"].includes(outcome);
  for (const player of offense) add(e, side, player.id, special ? "specialTeamsSnaps" : "offensiveSnaps");
  for (const player of defense) add(e, opp, player.id, special ? "specialTeamsSnaps" : "defensiveSnaps");

  if (e.points && e.scoringSide) {
    const scoringPlay = e.credits.find((c) => c.side === e.scoringSide && scoringStats.has(c.stat));
    // Passing touchdowns are a quarterback statistic; the six points belong to
    // the receiver. A voluntary safety can remain a team-only scoring credit.
    let scorer = scoringPlay?.player ?? null;
    if (scoringPlay?.stat === "twoPointMade") scorer = who.runner;
    if (scoringPlay?.stat === "safeties") {
      if (outcome === "sack" || call.basis === "sack") scorer = who.rusher;
      if (outcome === "kneel" || call.outOfBounds) scorer = null;
    }
    add(e, e.scoringSide, scorer, "pointsScored", e.points);
  }

  if (special) {
    if (outcome === "twoPoint") {
      // The two-point play in this ruleset is a carry by the named deep back.
      for (const credit of e.credits)
        if (credit.stat === "twoPointAttempts" || credit.stat === "twoPointMade") credit.player = who.runner;
      return;
    }
    if (restart) {
      add(e, side, who.kicker, "kickoffs");
      if (call.touchback) add(e, side, who.kicker, "kickoffTouchbacks");
    } else {
      // The long snap belongs to the player actually assigned the center slot,
      // including an emergency substitute, on both successful and blocked kicks.
      const snapper = offense.find((player) => player.slot === "C");
      if (snapper) add(e, side, snapper.id, "longSnaps");
    }

    const puntTouchback = outcome === "punt" && (call.touchback || e.before.yard + e.yards >= 100);
    if (puntTouchback) add(e, side, who.kicker, "puntTouchbacks");
    if (
      outcome === "punt" &&
      !puntTouchback &&
      !e.points &&
      100 - e.before.yard - e.yards + e.returnYards < 20
    )
      add(e, side, who.kicker, "puntsInside20");
    const returnType =
      (outcome === "kickoff" || outcome === "freeKick") && !call.touchback
        ? "kickoff"
        : outcome === "punt" && !puntTouchback && !who.muffer && (call.fielding === "returned" || e.returnYards > 0)
          ? "punt"
          : null;
    if (returnType) {
      add(e, opp, who.returner, returnType + "Returns");
      add(e, opp, who.returner, returnType + "ReturnYards", e.returnYards);
      if (e.points === 6) add(e, opp, who.returner, returnType + "ReturnTD");
    }
    return;
  }

  const basis = outcome === "fumble" ? (call.basis ?? "run") : outcome;
  if (outcome === "kneel") {
    // A voluntary kneel has a rushing attempt and yardage, but no defensive tackle.
    e.credits = e.credits.filter((c) => c.stat !== "tackles" && c.stat !== "assists");
    const safety = e.credits.find((credit) => credit.stat === "safeties");
    if (safety) safety.player = null;
    return;
  }
  if (outcome === "spike") return;

  const dropback = basis !== "run";
  // Assignments are editable and may arrive in any legal order. Key by slot,
  // never by the role on the previous snap or the player's nominal position.
  const onOffense = new Map(offense.map((p) => [p.slot, p.id]));
  for (const a of attack.assignments) {
    const player = onOffense.get(a.slot);
    if (!player) continue;
    if (dropback && attack.kind === "pass") {
      if (isRoute(a.task)) add(e, side, player, "routesRun");
      else if (a.task === "protect" || a.task === "snap") add(e, side, player, "passBlockSnaps");
    } else if (!dropback && attack.kind === "run" && ["block", "snap", "pull", "lead"].includes(a.task)) {
      add(e, side, player, "runBlockSnaps");
    }
  }
  if (dropback) {
    const onDefense = new Map(defense.map((p) => [p.slot, p.id]));
    for (const a of coverage.assignments) {
      const player = onDefense.get(a.slot);
      if (!player) continue;
      if (a.task === "rush") add(e, opp, player, "passRushSnaps");
      else if (passCoverage.has(a.task)) add(e, opp, player, "coverageSnaps");
    }
  }
  if (basis === "complete") {
    const attemptedAir = e.credits.find((c) => c.stat === "airYards");
    if (attemptedAir) attemptedAir.value = e.airYards;
    add(e, side, who.target, "completedAirYards", e.airYards);
  }
  if (who.cover && ["complete", "incomplete", "interception"].includes(basis)) {
    add(e, opp, who.cover, "coverageTargets");
    if (basis === "complete") add(e, opp, who.cover, "completionsAllowed");
  }
  if (e.credits.some((credit) => credit.stat === "firstDowns")) {
    const extra = e.credits.find(c => c.stat === "fumbleRecoveryYards")?.value ?? 0;
    if (extra > 0 && e.before.yard + e.yards - extra < e.before.lineToGain) {
      add(e, side, who.recoverer, "fumbleRecoveryFirstDowns");
    } else if (basis === "complete") {
      add(e, side, who.qb, "passingFirstDowns");
      add(e, side, who.target, "receivingFirstDowns");
    } else if (basis === "run" || basis === "scramble") {
      add(e, side, who.runner, "rushingFirstDowns");
    }
  }
  if (outcome === "interception" || (outcome === "fumble" && call.lost)) {
    const type = outcome === "interception" ? "interception" : "fumble";
    add(e, opp, who.returner, type + "ReturnYards", e.returnYards);
    if (e.points === 6) add(e, opp, who.returner, type + "ReturnTD");
  }
  // Successful sacks include a tackle even on a strip-sack or an end-zone stop.
  const safety = e.scoringSide === opp && e.points === 2;
  if (safety || basis === "sack") {
    const tackler = basis === "sack" ? who.rusher : who.tackler;
    const safetyCredit = e.credits.find((credit) => credit.stat === "safeties");
    if (safetyCredit) safetyCredit.player = call.outOfBounds ? null : tackler;
    if (!call.outOfBounds && !e.credits.some((credit) => credit.stat === "tackles")) {
      add(e, opp, tackler, "tackles");
      if (e.yards < 0) add(e, opp, tackler, "tacklesForLoss");
    }
  }
}
