import type { PublicSnap, Side } from "./filmData";
import { isScrimmage, otherSide, successful } from "./filmData";
import { giveawaySide, netScrimmageYards, snapCredit as credit } from "../../../supabase/functions/_shared/call-sheet/scorebook";
export interface Measure {
  key: string;
  title: string;
  definition: string;
  precision: number;
  unit: "%" | "yards" | "count";
  eligible: (s: PublicSnap, side: Side) => boolean;
  value: (s: PublicSnap, side: Side) => number;
}
function offensive(s: PublicSnap, side: Side) {
  return s.before.offense === side && isScrimmage(s);
}
function dropback(s: PublicSnap, side: Side) {
  return s.before.offense === side && s.counted && credit(s, side, "dropbacks") > 0;
}
export const measures: Measure[] = [
  {
    key: "success",
    title: "Success rate",
    unit: "%",
    precision: 0,
    definition:
      "Successful scrimmage plays per eligible play. Gain 40% of the distance on first, 60% on second, or convert on third/fourth. Offensive TDs succeed and turnovers fail. Kneels, spikes, tries and nullified plays are excluded.",
    eligible: offensive,
    value: (s) => Number(successful(s)),
  },
  {
    key: "explosives",
    title: "Explosive plays",
    unit: "count",
    precision: 0,
    definition:
      "Counted designed runs gaining at least 10 yards or completed passes gaining at least 20.",
    eligible: offensive,
    value: (s, side) =>
      Number(
        (credit(s, side, "dropbacks") === 0 && credit(s, side, "rushYards") >= 10) ||
          credit(s, side, "passYards") >= 20,
      ),
  },
  {
    key: "yardsPerPlay",
    title: "Yards per snap",
    unit: "yards",
    precision: 1,
    definition:
      "Rushing, passing and offensive fumble advances, less sack losses, per credited offensive play. Includes kneels and spikes.",
    eligible: (s, side) => s.counted && s.before.offense === side && credit(s, side, "plays") > 0,
    value: netScrimmageYards,
  },
  {
    key: "netPass",
    title: "Net passing yards",
    unit: "count",
    precision: 0,
    definition:
      "Gross passing yards minus recorded sack losses. Sacks do not count as official pass attempts.",
    eligible: (s, t) => s.before.offense === t && s.counted,
    value: (s, t) =>
      credit(s, t, "passYards") - credit(s, t, "sackYards"),
  },
  {
    key: "pressure",
    title: "Pressured dropbacks",
    unit: "%",
    precision: 0,
    definition:
      "Count each recorded pressured dropback once regardless of the number of rushers. Includes sacks, scrambles and throwaways.",
    eligible: dropback,
    value: (s, side) => Number(credit(s, otherSide(side), "pressures") > 0),
  },
  {
    key: "help",
    title: "Extra protection",
    unit: "%",
    precision: 0,
    definition:
      "At least six protectors on an eligible dropback. Based on the protection recorded on that snap.",
    eligible: dropback,
    value: (s) => Number(s.protectors >= 6),
  },
  {
    key: "third",
    title: "Third-down conversion",
    unit: "%",
    precision: 0,
    definition:
      "Converted counted third-down opportunities divided by all counted opportunities. Accepted replays and nullified downs do not enter the denominator.",
    eligible: (s, t) => credit(s, t, "thirdDownAttempts") > 0,
    value: (s, t) => Number(credit(s, t, "thirdDownConversions") > 0),
  },
  {
    key: "fourth",
    title: "Fourth-down conversion",
    unit: "%",
    precision: 0,
    definition:
      "Converted fourth-down attempts per counted fourth-down attempt. Punts and field goals are excluded.",
    eligible: (s, t) => credit(s, t, "fourthDownAttempts") > 0,
    value: (s, t) => Number(credit(s, t, "fourthDownConversions") > 0),
  },
  {
    key: "puntAverage",
    title: "Gross punt average",
    unit: "yards",
    precision: 1,
    definition: "Credited gross punt yards per official punt, before returns.",
    eligible: (s, t) => credit(s, t, "punts") > 0,
    value: (s, t) => credit(s, t, "puntYards"),
  },
  {
    key: "targetDepth",
    title: "Average target depth",
    unit: "yards",
    precision: 1,
    definition:
      "Recorded air yards per targeted attempt, excluding untargeted throwaways and sacks.",
    eligible: (s, t) => s.counted && s.before.offense === t && credit(s, t, "targets") > 0,
    value: (s, t) => credit(s, t, "airYards"),
  },
  {
    key: "fg",
    title: "Field-goal accuracy",
    unit: "%",
    precision: 0,
    definition:
      "Successful field goals per official field-goal attempt, including blocked field goals when an attempt is credited.",
    eligible: (s, t) => credit(s, t, "fieldGoalsAttempted") > 0,
    value: (s, t) => Number(credit(s, t, "fieldGoalsMade") > 0),
  },
];
export function projectMeasure(
  events: PublicSnap[],
  side: Side,
  stat: Measure,
) {
  const eligible = events.filter((s) => stat.eligible(s, side));
  const sum = eligible.reduce((n, s) => n + stat.value(s, side), 0),
    n = eligible.length;
  const value =
    stat.unit === "count"
      ? sum
      : n
        ? (sum / n) * (stat.unit === "%" ? 100 : 1)
        : null;
  const formatted =
    value === null
      ? "—"
      : value.toFixed(stat.precision) + (stat.unit === "%" ? "%" : "");
  return { n, sum, value, formatted, clips: eligible };
}
export function driveMetrics(events: PublicSnap[], side: Side) {
  const team = events.filter((s) => s.before.offense === side);
  const groups = new Map<number, PublicSnap[]>();
  for (const s of team)
    if (s.before.phase === "snap") {
      const list = groups.get(s.driveId) ?? [];
      list.push(s);
      groups.set(s.driveId, list);
    }
  const drives = [...groups.values()].filter((list) => list.some((s) => s.counted || s.turnover));
  // Use official trip credits even on archive film. Recalculating the trip
  // from field position would silently rewrite pre-v5 totals.
  const red = drives.filter((list) =>
    list.some((s) => credit(s, side, "redZoneTrips") > 0),
  );
  const touchdown = (list: PublicSnap[]) =>
    list.some((s) => s.scoringSide === side && s.points === 6);
  return {
    total: drives.length,
    redTrips: red.length,
    redTDs: red.filter(touchdown).length,
    threeAndOut: drives.filter(
      (list) =>
        list.filter(isScrimmage).length === 3 &&
        list.some((s) => s.outcome === "punt") &&
        !list.some((s) =>
          s.credits.some(
            (c) => c.side === side && c.stat === "firstDowns" && c.value > 0,
          ),
        ),
    ).length,
    turnovers: events.filter((s) => giveawaySide(s) === side).length,
  };
}
