import type { PublicSnap, Side } from "./filmData";
import { dropbacks, isScrimmage, successful } from "./filmData";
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
  return offensive(s, side) && dropbacks.has(s.outcome);
}
function credit(s: PublicSnap, side: Side, stat: string) {
  return s.credits.reduce(
    (total, c) => total + (c.side === side && c.stat === stat ? c.value : 0),
    0,
  );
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
    value: (s) =>
      Number(
        (s.outcome === "run" && s.yards >= 10) ||
          (s.outcome === "complete" && s.yards >= 20),
      ),
  },
  {
    key: "yardsPerPlay",
    title: "Yards per snap",
    unit: "yards",
    precision: 1,
    definition:
      "Net yards gained before any return per counted scrimmage play. Excludes kicks, tries, kneels, spikes and nullified downs.",
    eligible: offensive,
    value: (s) => s.yards,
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
      credit(s, t, "passYards") - Math.abs(credit(s, t, "sackYards")),
  },
  {
    key: "pressure",
    title: "Pressured dropbacks",
    unit: "%",
    precision: 0,
    definition:
      "Count each recorded pressured dropback once regardless of the number of rushers. Includes sacks, scrambles and throwaways.",
    eligible: dropback,
    value: (s) => Number(s.pressureTime !== null),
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
    eligible: (s, t) =>
      s.before.offense === t &&
      s.counted &&
      !!s.participants.target &&
      ["complete", "incomplete", "interception"].includes(s.outcome),
    value: (s) => s.airYards,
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
  const drives = [...groups.values()];
  const red = drives.filter((list) =>
    list.some((s) => s.before.yard >= 80 && s.before.phase === "snap"),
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
    turnovers: team.filter((s) => s.turnover && s.counted).length,
  };
}
