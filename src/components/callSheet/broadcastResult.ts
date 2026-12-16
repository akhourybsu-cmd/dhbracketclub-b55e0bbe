import { changedOnDowns, isTakeaway, netScrimmageYards, snapCredit } from "../../../supabase/functions/_shared/call-sheet/scorebook";
import type { PublicSnap } from "./filmData";

interface Ruling {
  label: string;
  tone: "points" | "flag" | "change" | "first" | "play";
}

// Only for the whistle. Credited yards exclude returns, wiped-out plays and
// the flight of incomplete passes. Two points can come from a try or a safety.
export function broadcastResult(snap: PublicSnap): Ruling {
  const { before, after, points, outcome, penalty } = snap;
  if (points) {
    const label = points === 6 ? "Touchdown"
      : points === 3 ? "Field goal"
      : points === 1 ? "PAT good"
      : before.phase === "try" ? (snap.scoringSide === before.offense ? "Two points" : "Try return")
      : "Safety";
    return { tone: "points", label };
  }
  if (changedOnDowns(snap)) return { tone: "change", label: "On downs" };
  if (outcome === "penalty" || (penalty && penalty.disposition !== "declined")) {
    if (snapCredit(snap, before.offense, "firstDownsByPenalty") > 0)
      return { tone: "flag", label: "1st by flag" };
    return { tone: "flag", label: penalty?.disposition === "offsetting" ? "Offsetting" : "Penalty" };
  }
  if (outcome === "interception") return { tone: "change", label: "Intercepted" };
  if (outcome === "fumble") return isTakeaway(snap)
    ? { tone: "change", label: "Fumble lost" }
    : { tone: "play", label: "Fumble" };
  if (outcome === "blockedKick") return { tone: "change", label: "Blocked" };
  if (snap.offenseConcept === "Try kneel") return { tone: "play", label: "Kneel" };
  if (outcome === "onside") {
    return { tone: "change", label: before.offense === after.offense ? "Recovered" : "Onside stopped" };
  }
  if (outcome === "punt" && snap.participants.muffer) return isTakeaway(snap)
    ? { tone: "change", label: "Muff lost" }
    : { tone: "play", label: "Muff secured" };
  if (outcome === "kickoff" || outcome === "freeKick" || outcome === "punt") {
    const touchback = outcome === "punt" ? "puntTouchbacks" : "kickoffTouchbacks";
    if (snapCredit(snap, before.offense, touchback) > 0) return { tone: "play", label: "Touchback" };
    if (snap.returnYards) return { tone: "play", label: `${snap.returnYards} yd return` };
    // Older tapes don't always record how the kick was fielded.
    return { tone: "play", label: outcome === "punt" ? "Punt" : outcome === "freeKick" ? "Free kick" : "Kickoff" };
  }
  if (snap.turnover) return { tone: "change", label: "Turnover" };
  if (snapCredit(snap, before.offense, "firstDowns") > 0) return { tone: "first", label: "First down" };
  const yards = netScrimmageYards(snap, before.offense);
  const labels: Partial<Record<PublicSnap["outcome"], string>> = {
    timeout: "Timeout", periodEnd: "Clock 0:00", gameEnd: "Final", twoMinute: "2 min",
    extraPoint: "PAT missed", twoPoint: "Try failed", missedFieldGoal: "No good",
    incomplete: "Incomplete", throwaway: "Throwaway", sack: "Sack", spike: "Spike", kneel: "Kneel",
  };
  const gain = snapCredit(snap, before.offense, "plays") > 0
    ? (yards === 0 ? "No gain" : (yards > 0 ? "+" : "") + yards + (Math.abs(yards) === 1 ? " yd" : " yds"))
    : "Whistle";
  return { tone: "play", label: labels[outcome] ?? gain };
}
