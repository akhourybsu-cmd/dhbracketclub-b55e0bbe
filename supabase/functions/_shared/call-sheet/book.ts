// Version 1. Keep this module independent of the browser, storage, and competition RNG.
export type Position = "QB" | "RB" | "WR" | "TE" | "OL" | "DL" | "LB" | "DB" | "K" | "P" | "LS";
export type Ratings = { power: number; speed: number; technique: number; vision: number };
export const skinColors = {
  umber: "#744732",
  bronze: "#a7704d",
  sand: "#e6bc99",
  clay: "#bf8d70",
  olive: "#ba9971",
} as const;
export interface PlayerBio {
  heightIn: number;
  weightLb: number;
  skin: keyof typeof skinColors;
  gear: "standard" | "visor" | "sleeves";
}
export interface Player {
  id: string;
  name: string;
  number: number;
  position: Position;
  ratings: Ratings;
  active: boolean;
  depth: number;
  role: string;
  archetype: string;
  bio?: PlayerBio;
  athleteId?: string;
}
export const positionCounts: Record<Position, number> = {
  QB: 3,
  RB: 4,
  WR: 6,
  TE: 3,
  OL: 9,
  DL: 9,
  LB: 6,
  DB: 10,
  K: 1,
  P: 1,
  LS: 1,
};
export const positionMinimums: Record<Position, number> = {
  QB: 2,
  RB: 2,
  WR: 4,
  TE: 2,
  OL: 6,
  DL: 5,
  LB: 3,
  DB: 6,
  K: 1,
  P: 1,
  LS: 1,
};
const profiles: Record<Position, readonly [number, number, number, number]> = {
  QB: [70, 64, 83, 82],
  RB: [77, 85, 71, 76],
  WR: [63, 86, 84, 69],
  TE: [81, 69, 77, 72],
  OL: [86, 57, 83, 74],
  DL: [85, 69, 78, 69],
  LB: [78, 77, 70, 82],
  DB: [61, 86, 77, 80],
  K: [83, 59, 86, 72],
  P: [85, 59, 82, 72],
  LS: [73, 61, 85, 76],
};
const roleNames: Record<Position, string[]> = {
  QB: ["Quarterback", "Holder"],
  RB: ["Feature back", "Third-down back", "Fullback"],
  WR: ["Split end", "Flanker", "Slot", "Returner", "Gunner"],
  TE: ["Inline end", "Move end"],
  OL: ["Left tackle", "Left guard", "Center", "Right guard", "Right tackle"],
  DL: ["Left edge", "Nose tackle", "Three-technique", "Right edge"],
  LB: ["Mike", "Will", "Sam"],
  DB: ["Boundary corner", "Field corner", "Free safety", "Strong safety", "Nickel", "Dime"],
  K: ["Placekicker"],
  P: ["Punter"],
  LS: ["Long snapper"],
};
const firstNames = [
  "Jules",
  "Caleb",
  "Arlo",
  "Miles",
  "Tariq",
  "Eli",
  "Nico",
  "Isaiah",
  "Rhys",
  "Theo",
  "Drew",
  "Micah",
  "Cyrus",
  "Owen",
  "Kian",
  "Jalen",
  "Andre",
  "Emil",
  "Reid",
  "Jonah",
  "Cole",
  "Quinn",
  "Levi",
];
const lastNames = [
  "Mercer",
  "Dorsey",
  "Nolan",
  "Parker",
  "Banks",
  "Okafor",
  "Bell",
  "Hollis",
  "Cruz",
  "Lawson",
  "Ellis",
  "Rivers",
  "Grant",
  "Vega",
  "Ward",
  "Hale",
  "Miller",
  "Rowan",
  "Pierce",
  "Avery",
  "Hayes",
  "Stone",
  "Brooks",
  "Wells",
  "Turner",
  "West",
  "Sato",
  "Kim",
  "Lane",
];
function seedHash(seed: string) {
  let n = 2166136261;
  for (let i = 0; i < seed.length; i++) n = Math.imul(n ^ seed.charCodeAt(i), 16777619);
  return n >>> 0;
}
const frames: Record<Position, [number, number]> = {
  QB: [75, 220],
  RB: [70, 212],
  WR: [73, 203],
  TE: [77, 248],
  OL: [77, 311],
  DL: [76, 281],
  LB: [74, 236],
  DB: [72, 198],
  K: [72, 193],
  P: [74, 204],
  LS: [75, 240],
};
export function playerBio(p: Player): PlayerBio {
  if (p.bio) return p.bio;
  const n = seedHash(p.athleteId ?? p.id);
  const [h, w] = frames[p.position];
  return {
    heightIn: h + (n % 5) - 2,
    weightLb: w + ((n >>> 8) % 25) - 12,
    skin: (Object.keys(skinColors) as PlayerBio["skin"][])[(n >>> 16) % 5],
    gear: (["standard", "visor", "sleeves"] as const)[(n >>> 10) % 3],
  };
}
export function generateRoster(teamId: string): Player[] {
  const seed = seedHash(teamId);
  const roster: Player[] = [];
  for (const position of Object.keys(positionCounts) as Position[]) {
    for (let j = 0; j < positionCounts[position]; j++) {
      const i = roster.length,
        p = profiles[position],
        drop = Math.min(8, Math.floor(j / 2) * 2);
      roster.push({
        id: `${teamId}-${i}`,
        position,
        name: `${firstNames[(seed + i * 7) % firstNames.length]} ${lastNames[((seed >>> 12) + i * 11) % lastNames.length]}`,
        number: i + 1,
        depth: j + 1,
        active: ![2, 12, 24, 33, 49].includes(i),
        role: roleNames[position][j % roleNames[position].length],
        archetype: "Balanced",
        ratings: { power: p[0] - drop, speed: p[1] - drop, technique: p[2] - drop, vision: p[3] - drop },
      });
    }
  }
  return roster;
}

export const ratingKeys: (keyof Ratings)[] = ["power", "speed", "technique", "vision"];
export function ratingCost(r: Ratings) {
  // High ratings get progressively more expensive, even within one position.
  return ratingKeys.reduce(
    (sum, key) => sum + r[key] + Math.max(0, r[key] - 70) + 2 * Math.max(0, r[key] - 80),
    0,
  );
}
/** Reallocate the same founding budget. The extra points in one skill come from the other three. */
export const archetypes = ["Balanced", "Power", "Quick", "Technician", "Field reader"] as const;
export type Archetype = (typeof archetypes)[number];
export function archetypeRatings(founder: Player, archetype: Archetype): Ratings {
  if (archetype === "Balanced") return { ...founder.ratings };
  const focus: keyof Ratings = {
    Power: "power",
    Quick: "speed",
    Technician: "technique",
    "Field reader": "vision",
  }[archetype] as keyof Ratings;
  const allocation = { ...founder.ratings },
    budget = ratingCost(founder.ratings);
  const donors = ratingKeys.filter((k) => k !== focus).sort((a, b) => allocation[b] - allocation[a]);
  allocation[focus] = Math.min(95, allocation[focus] + 5);
  for (let i = 0; ratingCost(allocation) > budget; i++) allocation[donors[i % donors.length]]--;
  return allocation;
}
function rosterErrors(roster: Player[], teamId: string, matchday: boolean): string[] {
  if (!Array.isArray(roster) || roster.length > 53 || (matchday && roster.length !== 53))
    return [matchday ? "Dress a full 53-player roster." : "A franchise has 53 roster places."];
  const base = new Map(generateRoster(teamId).map((p) => [p.id, p]));
  const ids = new Set<string>(),
    numbers = new Set<number>(),
    depths = new Set<string>();
  const errors: string[] = [];
  const count: Partial<Record<Position, number>> = {};
  let active = 0;
  for (const p of roster) {
    const founder = p && base.get(p.id);
    if (!founder || ids.has(p.id) || founder.position !== p.position)
      return ["A founding player or position has changed."];
    ids.add(p.id);
    if (typeof p.name !== "string" || !p.name.trim() || p.name.trim().length > 48)
      errors.push("Each player needs a name of 1–48 characters.");
    if (!Number.isInteger(p.number) || p.number < 0 || p.number > 99 || numbers.has(p.number))
      errors.push("Give every player a different jersey number from 0 to 99.");
    numbers.add(p.number);
    if (
      !Number.isInteger(p.depth) ||
      p.depth < 1 ||
      p.depth > positionCounts[p.position] ||
      depths.has(p.position + p.depth)
    )
      errors.push("Each position needs distinct depth-chart ranks.");
    depths.add(p.position + p.depth);
    if (
      typeof p.active !== "boolean" ||
      typeof p.role !== "string" ||
      p.role.length > 40 ||
      typeof p.archetype !== "string" ||
      p.archetype.length > 40
    )
      errors.push("Check the player's active status and role.");
    if (
      p.bio !== undefined &&
      (!p.bio ||
        typeof p.bio !== "object" ||
        !range(p.bio.heightIn, 62, 84) ||
        !range(p.bio.weightLb, 145, 390) ||
        !Object.prototype.hasOwnProperty.call(skinColors, p.bio.skin) ||
        !["standard", "visor", "sleeves"].includes(p.bio.gear))
    )
      errors.push("Choose a valid physical profile and uniform.");
    if (
      !p.ratings ||
      ratingKeys.some((k) => !Number.isInteger(p.ratings[k]) || p.ratings[k] < 45 || p.ratings[k] > 95) ||
      ratingCost(p.ratings) > ratingCost(founder.ratings)
    )
      errors.push(`${p.name}: skill allocation exceeds the founding budget or range.`);
    if (p.active) {
      active++;
      count[p.position] = (count[p.position] || 0) + 1;
    }
  }
  if (matchday) {
    if (active !== 48) errors.push("Dress exactly 48 players.");
    for (const pos of Object.keys(positionMinimums) as Position[])
      if ((count[pos] || 0) < positionMinimums[pos])
        errors.push(`Dress at least ${positionMinimums[pos]} at ${pos}.`);
  }
  return [...new Set(errors)];
}

/** Roster building can span sessions. Every signed player must still meet their slot's rules. */
export function validateRosterDraft(roster: Player[], teamId: string): string[] {
  return rosterErrors(roster, teamId, false);
}

export function validateRoster(roster: Player[], teamId: string): string[] {
  return rosterErrors(roster, teamId, true);
}

const skillWeights = {
  shortAccuracy: [0, 0, 7, 3],
  deepAccuracy: [3, 0, 5, 2],
  composure: [1, 0, 2, 7],
  release: [1, 4, 5, 0],
  movement: [0, 8, 1, 1],
  routeBreak: [0, 5, 4, 1],
  hands: [1, 1, 6, 2],
  contestedCatch: [5, 0, 4, 1],
  runAfterCatch: [2, 6, 0, 2],
  passBlock: [4, 0, 4, 2],
  runBlock: [6, 1, 2, 1],
  recognition: [0, 1, 2, 7],
  manCoverage: [0, 5, 4, 1],
  zoneCoverage: [0, 2, 3, 5],
  rush: [4, 3, 3, 0],
  tackle: [5, 2, 2, 1],
  kickPower: [8, 0, 2, 0],
  kickAccuracy: [0, 0, 8, 2],
  hangTime: [6, 0, 4, 0],
  placement: [1, 0, 6, 3],
} as const;
export type SkillName = keyof typeof skillWeights;
export function skill(p: Player, key: SkillName): number {
  return Math.round(ratingKeys.reduce((n, k, i) => n + p.ratings[k] * skillWeights[key][i], 0) / 10);
}

export type Unit = "offense" | "defense";
export type Shell = "man" | "cover2" | "cover3" | "quarters";
export type Formation =
  | "Shotgun"
  | "Under center"
  | "Pistol"
  | "Heavy I"
  | "Spread"
  | "Base 4-3"
  | "Nickel"
  | "Dime"
  | "Goal line";
export type Route = "flat" | "out" | "slant" | "cross" | "seam" | "go" | "curl" | "corner" | "screen";
export const routes: Route[] = ["flat", "out", "slant", "cross", "seam", "go", "curl", "corner", "screen"];
/** Only B and Y can trade a route for protection. Rank includes all five eligible receivers. */
interface SavedRoute {
  task: Route;
  depth: number;
  breakX: number;
  read: number;
  motion: boolean;
}
export interface Assignment {
  slot: string;
  task: string;
  x: number;
  y: number;
  depth: number;
  breakX: number;
  read: number;
  /** Keep a coach-drawn responsibility when changing the coverage shell. */
  customDuty?: true;
  savedRoute?: SavedRoute;
}
/** Local field landmarks used by both the chalkboard and the guarded football engine. */
export function assignmentPath(a: Assignment): Array<[progress: number, x: number, y: number]> {
  const points: Array<[number, number, number]> = [[0, a.x, a.y]];
  const endX = a.x + a.breakX,
    endY = a.y + a.depth;
  switch (a.task) {
    case "out":
    case "flat":
    case "cross":
      points.push([0.52, a.x, endY]);
      break;
    case "curl":
      points.push([0.72, a.x, Math.min(35, endY + 2.5)]);
      break;
    case "corner":
      points.push([0.57, a.x, a.y + a.depth * 0.72]);
      break;
    case "slant":
      points.push([0.24, a.x, a.y + a.depth * 0.4]);
      break;
    case "screen":
      points.push([0.34, a.x, a.y - 1.4], [0.72, a.x + a.breakX * 0.6, a.y - 1.1]);
      break;
    case "pull":
      points.push([0.24, a.x, a.y - 1.3], [0.63, endX, a.y - 0.9]);
      break;
    case "carry":
    case "lead":
      points.push([0.35, a.x + a.breakX * 0.5, a.y + a.depth * 0.2]);
      break;
    case "rush":
    case "contain":
      points.push([0.4, a.x + a.breakX * 0.25, a.y + a.depth * 0.45]);
      break;
  }
  points.push([1, endX, endY]);
  return points;
}
export interface Play {
  id: string;
  name: string;
  revision: number;
  unit: Unit;
  kind: "run" | "pass" | "coverage";
  family: string;
  formation: Formation;
  protection: number;
  pressure: number;
  shell: Shell;
  assignments: Assignment[];
  direction: -1 | 1;
  templateId: string;
  favorite: boolean;
  motion: string | null;
}
export interface Playbook {
  version: 1;
  plays: Play[];
}
export interface CallContext {
  down: number;
  distance: number;
  spot: number;
  quarter: number;
  clock: number;
  margin: number;
  scriptIndex: number;
  scrambles?: number;
  offensiveFormation?: Formation;
}
export const situations = [
  "short",
  "thirdMedium",
  "thirdLong",
  "firstDownClose",
  "thirdMediumClose",
  "redZone",
  "goalLine",
  "backedUp",
  "fourMinute",
  "twoMinute",
  "trailingHalf",
  "goalToGo",
  "scrambleAdjustment",
  "spreadLook",
] as const;
export type Situation = (typeof situations)[number];
export const situationNames: Record<Situation, string> = {
  short: "Two yards or less",
  thirdMedium: "Third and 4–6",
  thirdLong: "Third and 7+",
  firstDownClose: "First down · any distance · within 8 points",
  thirdMediumClose: "Third and 4–7 · within 8 points",
  redZone: "Inside their 20",
  goalLine: "Inside their 3",
  backedUp: "Inside our 10",
  fourMinute: "Protect a late lead",
  twoMinute: "Two-minute offense",
  trailingHalf: "Behind after halftime",
  goalToGo: "Goal to go",
  scrambleAdjustment: "After halftime · two QB scrambles",
  spreadLook: "Against a spread formation",
};
export const unitSituations = (unit: Unit) =>
  situations.filter((s) => unit === "defense" || (s !== "scrambleAdjustment" && s !== "spreadLook"));
export interface CallRule {
  unit: Unit;
  situation: Situation;
  playId: string;
}
export interface WeeklyPlan {
  version: 1;
  openingScript: string[];
  runRate: number;
  pressureRate: number;
  tempo: number;
  aggression: number;
  practice: { offense: number; defense: number; special: number; recovery: number };
  rules: CallRule[];
  fieldGoalRange: number;
  puntDirection: "left" | "middle" | "right";
  returnRisk: number;
}
export function defaultPlan(): WeeklyPlan {
  return {
    version: 1,
    openingScript: ["inside-zone", "quick-outs"],
    runRate: 46,
    pressureRate: 28,
    tempo: 50,
    aggression: 50,
    practice: { offense: 2, defense: 2, special: 1, recovery: 1 },
    rules: [],
    fieldGoalRange: 51,
    puntDirection: "middle",
    returnRisk: 32,
  };
}
export const offSlots = ["QB", "LT", "LG", "C", "RG", "RT", "X", "Z", "S", "Y", "B"] as const;
export const defSlots = ["LE", "T", "N", "RE", "M", "W", "A", "CB1", "CB2", "FS", "SS"] as const;
const routeShape: Record<Route, [number, number]> = {
  flat: [2, 7],
  out: [6, 7],
  slant: [4, -6],
  cross: [9, -12],
  seam: [15, -2],
  go: [25, 0],
  curl: [10, -2],
  corner: [13, 6],
  screen: [-1, 5],
};
type Concept = [string, string, Formation, string, ...Route[]];
const runs: Concept[] = [
  ["inside-zone", "Inside zone", "Shotgun", "inside zone"],
  ["outside-zone", "Wide zone", "Under center", "outside zone"],
  ["pull-power", "Lead power", "Heavy I", "power"],
  ["counter", "Counter trey", "Pistol", "counter"],
  ["duo", "Duo double", "Under center", "duo"],
  ["draw", "Delayed draw", "Spread", "draw"],
  ["stretch", "Pin and pull", "Pistol", "pin pull"],
  ["trap", "Wham trap", "Heavy I", "trap"],
];
const passes: Concept[] = [
  ["quick-outs", "Quick outs", "Shotgun", "quick", "out", "slant", "out", "seam", "flat"],
  ["stick", "Stick spacing", "Spread", "quick", "go", "out", "curl", "flat", "flat"],
  ["mesh", "Mesh cross", "Shotgun", "crossing", "curl", "corner", "cross", "cross", "flat"],
  ["flood", "Boot flood", "Under center", "boot", "go", "cross", "out", "corner", "flat"],
  ["verticals", "Four verticals", "Spread", "vertical", "go", "go", "seam", "seam", "curl"],
  ["screen", "Slip screen", "Shotgun", "screen", "go", "seam", "cross", "out", "screen"],
  ["levels", "Dig levels", "Pistol", "intermediate", "cross", "go", "slant", "curl", "flat"],
  ["post-wheel", "Play-action wheel", "Heavy I", "play action", "corner", "go", "cross", "seam", "go"],
];
const defenses: [string, string, Formation, Shell, number, string][] = [
  ["one-robber", "One robber", "Base 4-3", "man", 4, "robber"],
  ["press-one", "Press one", "Nickel", "man", 5, "press"],
  ["spy-one", "Rat spy", "Nickel", "man", 4, "spy"],
  ["two-cloud", "Cloud two", "Base 4-3", "cover2", 4, "cloud"],
  ["tampa", "Tampa carry", "Base 4-3", "cover2", 4, "tampa"],
  ["two-trap", "Boundary trap", "Nickel", "cover2", 5, "trap"],
  ["three-sky", "Three sky", "Base 4-3", "cover3", 4, "sky"],
  ["three-buzz", "Three buzz", "Nickel", "cover3", 4, "buzz"],
  ["sim-pressure", "Exchange pressure", "Nickel", "cover3", 4, "simulated pressure"],
  ["quarters", "Split quarters", "Dime", "quarters", 4, "quarters"],
  ["palms", "Palms read", "Nickel", "quarters", 3, "palms"],
  ["bear", "Bear front", "Goal line", "man", 6, "bear"],
];
// Coach-authored calls start with a legal eleven-player alignment. These
// structures are separate from the drawn concepts in the reference library.
const customRun: Concept = ["custom-run", "Run", "Shotgun", "custom run"];
const customPass: Concept = ["custom-pass", "Pass", "Shotgun", "custom pass", "go", "go", "go", "go", "go"];
const customDefense: (typeof defenses)[number] = ["custom-defense", "Defense", "Base 4-3", "cover3", 4, "custom coverage"];
const runStructures = [...runs, customRun];
const passStructures = [...passes, customPass];
const defenseStructures = [...defenses, customDefense];
export const defenseTasks = [
  "rush",
  "contain",
  "spy",
  "hook",
  "deep half",
  "deep third",
  "quarter",
  "man",
  "flat",
  "fit",
] as const;
function offensivePlay(c: Concept, kind: "run" | "pass", i: number): Play {
  const [id, name, formation, family, ...patterns] = c;
  const x = [0, -4, -2, 0, 2, 4, -20, 20, -10, 6, formation === "Shotgun" ? 3 : 0];
  const y = [
    formation === "Under center" || formation === "Heavy I" ? -1 : formation === "Pistol" ? -4 : -5,
    0,
    0,
    0,
    0,
    0,
    0,
    -1,
    -1,
    0,
    -7,
  ];
  if (formation === "Heavy I") {
    x[8] = 0;
    y[8] = -4;
  }
  if (formation === "Spread") {
    x[9] = 12;
  }
  const readOrder = id === "screen" ? [3, 4, 2, 5, 1] : id === "quick-outs" ? [2, 3, 1, 4, 5] : [1, 2, 3, 4, 5];
  const assignments = offSlots.map((slot, n): Assignment => {
    const eligible = n >= 6,
      k = n - 6;
    let task =
      slot === "QB"
        ? kind === "pass"
          ? "drop"
          : "handoff"
        : slot === "C"
          ? "snap"
          : kind === "pass"
            ? "protect"
            : "block";
    let depth = 0,
      breakX = 0,
      read = 0;
    if (kind === "pass" && eligible) {
      task = patterns[k];
      [depth, breakX] = routeShape[patterns[k]];
      breakX *= x[n] < 0 ? -1 : 1;
      read = readOrder[k];
    }
    if (kind === "run") {
      if (slot === "B") {
        task = "carry";
        depth = family === "outside zone" || family === "pin pull" ? 5 : 3;
        breakX = [2, 8, 3, 5, 1, 0, 9, 2][i] ?? 0;
      } else if (slot === "LG" && ["power", "counter", "pin pull", "trap"].includes(family)) {
        task = "pull";
        depth = 2;
        breakX = 5;
      } else if (slot === "S" && formation === "Heavy I") {
        task = "lead";
        depth = 3;
        breakX = 2;
      }
    }
    return {
      slot,
      task,
      x: x[n],
      y: y[n],
      depth,
      breakX: Math.max(-26 - x[n], Math.min(26 - x[n], breakX)),
      read,
    };
  });
  return {
    id,
    templateId: id,
    name,
    revision: 1,
    unit: "offense",
    kind,
    family,
    formation,
    protection: 5,
    pressure: 4,
    shell: "cover3",
    assignments,
    direction: 1,
    favorite: false,
    motion: null,
  };
}
function defensivePlay([id, name, formation, shell, pressure, family]: (typeof defenses)[number]): Play {
  const xs = [-5, -2, 2, 5, 0, -5, 6, -19, 19, -9, 10],
    ys = [1, 1, 1, 1, 4, 4, 4, 5, 5, 12, 12];
  const tasks: string[] = defSlots.map((_, i) =>
    i < pressure
      ? "rush"
      : i < 7
        ? "hook"
        : shell === "man"
          ? "man"
          : shell === "quarters"
            ? "quarter"
            : shell === "cover2"
              ? i > 8
                ? "deep half"
                : "flat"
              : i === 10
                ? "hook"
                : "deep third",
  );
  if (family === "spy") tasks[4] = "spy";
  if (family === "simulated pressure") {
    tasks[0] = "flat";
    tasks[5] = "rush";
  }
  if (family === "tampa") tasks[4] = "deep third";
  if (family === "buzz") tasks[9] = "hook";
  if (family === "robber") tasks[10] = "hook";
  if (family === "press") {
    ys[7] = 1;
    ys[8] = 1;
  }
  if (formation === "Nickel") {
    xs[6] = 11;
    ys[6] = 5;
  }
  if (formation === "Dime") {
    xs[5] = -10;
    xs[6] = 11;
    ys[5] = 7;
    ys[6] = 7;
  }
  if (family === "bear") {
    ys[4] = 1;
    ys[5] = 1;
    xs[5] = -8;
  }
  return {
    id,
    templateId: id,
    name,
    revision: 1,
    unit: "defense",
    kind: "coverage",
    family,
    formation,
    shell,
    pressure,
    protection: 5,
    direction: 1,
    favorite: false,
    motion: null,
    assignments: defSlots.map((slot, i) => ({
      slot,
      x: xs[i],
      y: ys[i],
      task: tasks[i],
      depth:
        tasks[i] === "rush"
          ? -4
          : tasks[i].startsWith("deep")
            ? 13
            : tasks[i] === "quarter"
              ? 14
              : tasks[i] === "spy"
                ? 1
                : 4,
      breakX: tasks[i] === "rush" ? -Math.sign(xs[i]) * 2 : 0,
      read: 0,
    })),
  };
}
// Shells move coverage responsibilities; the pressure package and pre-snap splits stay installed.
const defensiveTemplates = new Map(defenseStructures.map((concept) => [concept[0], defensivePlay(concept)]));
const sameDuty = (a: Assignment, b: Assignment) =>
  a.task === b.task && a.depth === b.depth && a.breakX === b.breakX;

function shellDuty(play: Play, player: Assignment, shell: Shell): Assignment {
  const template = defensiveTemplates.get(play.templateId);
  const base = template?.assignments.find((a) => a.slot === player.slot);
  if (!base || !template) return player;
  const { slot, x, y } = player;
  const set = (task: string, depth: number, bend: number) => ({
    ...player, task, depth, breakX: Math.max(-26, -26 - x, Math.min(26, 26 - x, bend)),
  });
  if (shell === template.shell || ["rush", "contain", "fit", "spy"].includes(base.task))
    return set(base.task, base.depth, base.breakX * play.direction);
  const corner = slot === "CB1" || slot === "CB2";
  const safety = slot === "FS" || slot === "SS";
  const side = (slot === "CB1" || slot === "FS" || slot === "W" ? -1 : 1) * play.direction;
  // Target landmarks are measured from the line and ball, so moving the defender
  // in the formation does not accidentally move their deep half or middle third.
  const landmark = (task: string, lateral: number, depth: number) =>
    set(task, Math.max(-6, Math.min(32, depth - y)), lateral - x);
  if (shell === "man") return slot === "FS" ? landmark("deep third", 0, 22) : set("man", 4, 0);
  if (shell === "cover2") {
    if (safety) return landmark("deep half", side * 12, 23);
    if (corner) return landmark("flat", side * 22, 6);
  }
  if (shell === "cover3") {
    if (corner) return landmark("deep third", side * 18, 21);
    if (slot === "FS") return landmark("deep third", 0, 23);
    if (slot === "SS") return landmark("flat", side * 17, 7);
  }
  if (shell === "quarters" && (corner || safety))
    return landmark("quarter", side * (corner ? 21 : 7), corner ? 20 : 22);
  return landmark("hook", slot === "M" ? 0 : side * 8, 9);
}

export function hasCustomDuty(play: Play, a: Assignment): boolean {
  if (play.unit !== "defense") return false;
  if (a.customDuty === true) return true;
  // Before shell editing moved zones, the stored responsibilities were those
  // of the template plus individual overrides. Infer that older format too.
  const source = defensiveTemplates.get(play.templateId);
  return !!source && !sameDuty(a, shellDuty(play, a, play.shell)) && !sameDuty(a, shellDuty(play, a, source.shell));
}

export function restoreShellDuty(play: Play, slot: string): Play {
  const assignments = play.assignments.map((a) => {
    if (a.slot !== slot) return a;
    const duty = shellDuty(play, a, play.shell);
    const restored = { ...duty };
    delete restored.customDuty;
    return restored;
  });
  return { ...play, assignments, pressure: assignments.filter((a) => a.task === "rush").length };
}

export function setCoverageShell(play: Play, shell: Shell): Play {
  if (play.unit !== "defense") return play;
  return {
    ...play, shell,
    assignments: play.assignments.map((a) => hasCustomDuty(play, a) ? { ...a, customDuty: true } : shellDuty(play, a, shell)),
  };
}

const shellNames: Record<Shell, string> = { man: "Cover 1", cover2: "Cover 2", cover3: "Cover 3", quarters: "Quarters" };

export function publicDefenseConcept(play: Play): string {
  return play.shell === defensiveTemplates.get(play.templateId)?.shell ? play.family : shellNames[play.shell];
}

/** Interpret legacy shell-only edits for v4. Archived fixtures still use their literal frozen assignments. */
export function effectiveCoverage(play: Play): Play {
  if (play.unit !== "defense" || play.shell === defensiveTemplates.get(play.templateId)?.shell) return play;
  return setCoverageShell(play, play.shell);
}

export function starterBook(): Playbook {
  return {
    version: 1,
    plays: [
      ...runs.map((p, i) => offensivePlay(p, "run", i)),
      ...passes.map((p, i) => offensivePlay(p, "pass", i)),
      ...defenses.map(defensivePlay),
    ],
  };
}
export function createAuthoredCall(kind: Play["kind"], id: string, name: string): Play {
  const base = kind === "coverage" ? defensivePlay(customDefense)
    : kind === "pass" ? offensivePlay(customPass, "pass", -1) : offensivePlay(customRun, "run", -1);
  return { ...base, id, name };
}
export function mirrorPlay(p: Play): Play {
  return {
    ...p,
    direction: p.direction === 1 ? -1 : 1,
    assignments: p.assignments.map((a) => ({
      ...a, x: -a.x, breakX: -a.breakX,
      ...(a.savedRoute && { savedRoute: { ...a.savedRoute, breakX: -a.savedRoute.breakX } }),
    })),
  };
}

const offensiveForms: Formation[] = ["Shotgun", "Under center", "Pistol", "Heavy I", "Spread"];
const defensiveForms: Formation[] = ["Base 4-3", "Nickel", "Dime", "Goal line"];
export const formations = { offense: offensiveForms, defense: defensiveForms };
export const rolesFor = (p: Position) => roleNames[p];
const range = (value: number, min: number, max: number) => Number.isInteger(value) && value >= min && value <= max;
export const isRoute = (task: string): task is Route => routes.includes(task as Route);
export function setRoute(play: Play, slot: string, route: Route): Play {
  const a = play.assignments.find((a) => a.slot === slot);
  if (play.kind !== "pass" || !a || !isRoute(a.task)) return play;
  const [depth, bend] = routeShape[route];
  return {
    ...play,
    assignments: play.assignments.map((v) =>
      v.slot !== slot
        ? v
        : { ...v, task: route, depth, breakX: Math.max(-26 - v.x, Math.min(26 - v.x, bend * (v.x < 0 ? -1 : 1))) },
    ),
  };
}
const passTemplates = new Map(passStructures.map((c, i) => [c[0], offensivePlay(c, "pass", i)]));

export function progression(play: Play) {
  return play.kind === "pass"
    ? play.assignments.filter((a) => isRoute(a.task)).sort((a, b) => a.read - b.read)
    : [];
}

/** Describe the routes visible on film. Never expose names, reads or a blocked receiver’s saved route. */
export function publicOffenseConcept(play: Play): string {
  if (play.kind !== "pass") return play.family;
  const template = passTemplates.get(play.templateId);
  if (play.protection === 5 && template && play.templateId !== "custom-pass" &&
    template.assignments.every((a, i) => a.slot === play.assignments[i]?.slot && a.task === play.assignments[i]?.task))
    return play.family;
  const counts = new Map<string, number>();
  for (const a of play.assignments) {
    if (isRoute(a.task)) counts.set(a.task, (counts.get(a.task) ?? 0) + 1);
  }
  if ([...counts.keys()].every((task) => task === "go" || task === "seam"))
    return ((counts.get("go") ?? 0) + (counts.get("seam") ?? 0)) + " verticals";
  return routes.filter((task) => counts.has(task))
    .map((task) => (counts.get(task)! > 1 ? counts.get(task) + "× " : "") + task).join(" · ");
}

export function setMotion(play: Play, motion: string | null): Play {
  if (play.unit !== "offense") return play;
  // A deliberate new motion replaces any earlier motion parked with a blocker.
  return {
    ...play, motion,
    assignments: play.assignments.map((a) =>
      a.savedRoute?.motion ? { ...a, savedRoute: { ...a.savedRoute, motion: false } } : a),
  };
}

export function setProtection(play: Play, count: number): Play {
  if (play.kind !== "pass" || !range(count, 5, 7) || count === play.protection) return play;
  const base = passTemplates.get(play.templateId);
  if (!base) return play;
  const saved = new Map<string, SavedRoute>();
  for (const a of play.assignments) {
    if ((a.slot !== "B" && a.slot !== "Y") || a.task !== "protect") continue;
    // Older books did not retain the original drawing. Restore that template's read rather than appending it.
    const original = base.assignments.find((v) => v.slot === a.slot)!;
    saved.set(a.slot, a.savedRoute ?? {
      task: original.task as Route, depth: original.depth, breakX: original.breakX * play.direction,
      read: original.read, motion: false,
    });
  }

  // Expand the live reads into a full order before removing either receiver.
  // This preserves active reorders through 5 → 6 → 7 → 6 → 5 and direct jumps.
  const order = progression(play).map((a) => a.slot);
  for (const [slot, route] of [...saved].sort((a, b) => a[1].read - b[1].read))
    order.splice(route.read - 1, 0, slot);
  const blocks = (slot: string) => (slot === "B" && count >= 6) || (slot === "Y" && count >= 7);
  const live = order.filter((slot) => !blocks(slot));
  const motion = play.motion ?? [...saved].find(([, route]) => route.motion)?.[0] ?? null;
  const assignments = play.assignments.map((a): Assignment => {
    const route = saved.get(a.slot);
    if (blocks(a.slot)) {
      if (route) return { ...a, savedRoute: route };
      if (!isRoute(a.task)) return a;
      const savedRoute = { task: a.task, depth: a.depth, breakX: a.breakX, read: order.indexOf(a.slot) + 1, motion: motion === a.slot };
      return { ...a, task: "protect", read: 0, depth: 0, breakX: 0, savedRoute };
    }
    const read = live.indexOf(a.slot) + 1;
    if (!route) return read ? { ...a, read } : a;
    const restored = { ...a, task: route.task, read, depth: route.depth,
      breakX: Math.max(-26 - a.x, Math.min(26 - a.x, route.breakX)) };
    delete restored.savedRoute;
    return restored;
  });
  return {
    ...play, protection: count, assignments,
    motion: assignments.some((a) => a.slot === motion && a.y < 0 && isRoute(a.task)) ? motion : null,
  };
}
export function setRead(play: Play, slot: string, rank: number): Play {
  const reads = progression(play);
  const match = reads.findIndex((a) => a.slot === slot);
  if (match < 0 || !range(rank, 1, reads.length)) return play;
  const [moved] = reads.splice(match, 1);
  reads.splice(rank - 1, 0, moved);
  return {
    ...play,
    assignments: play.assignments.map((a) =>
      isRoute(a.task) ? { ...a, read: reads.findIndex((v) => v.slot === a.slot) + 1 } : a,
    ),
  };
}
export function validatePlay(p: Play): string[] {
  if (
    !p ||
    !Array.isArray(p.assignments) ||
    p.assignments.length !== 11 ||
    !["offense", "defense"].includes(p.unit)
  )
    return ["Assign all eleven players to the unit."];
  const errors: string[] = [];
  const template = (p.unit === "defense" ? defenseStructures : p.kind === "run" ? runStructures : passStructures)
    .find((c) => c[0] === p.templateId);
  const slots: readonly string[] = p.unit === "offense" ? offSlots : defSlots;
  if (
    typeof p.id !== "string" ||
    !/^[a-zA-Z0-9_-]{1,72}$/.test(p.id) ||
    !template ||
    typeof p.name !== "string" ||
    !p.name.trim() ||
    p.name.length > 48 ||
    typeof p.favorite !== "boolean" ||
    !range(p.revision, 1, 1000000)
  )
    errors.push("Give the call a valid template, revision and name (1–48 characters).");
  if (
    template &&
    (p.unit === "defense"
      ? !defenseStructures.some((c) => c[0] === p.templateId && p.kind === "coverage" && c[5] === p.family)
      : !(p.kind === "run" ? runStructures : p.kind === "pass" ? passStructures : []).some(
          (c) => c[0] === p.templateId && c[3] === p.family,
        ))
  )
    errors.push("Use the template's unit and concept family.");
  if (
    !formations[p.unit].includes(p.formation) ||
    ![-1, 1].includes(p.direction) ||
    !["man", "cover2", "cover3", "quarters"].includes(p.shell)
  )
    errors.push("Choose a formation and shell for this unit.");
  const seen = new Set<string>(),
    origins = new Set<string>(),
    reads: number[] = [];
  const savedReads = new Set<number>();
  let hasMotion = p.motion !== null;
  let rush = 0,
    block = 0;
  for (const a of p.assignments) {
    if (!a || !slots.includes(a.slot) || seen.has(a.slot)) return ["Every position must appear exactly once."];
    seen.add(a.slot);
    if (a.savedRoute !== undefined) {
      const r = a.savedRoute;
      if (p.kind !== "pass" || !["B", "Y"].includes(a.slot) || a.task !== "protect" ||
        !r || typeof r !== "object" || Object.keys(r).length !== 5 || !isRoute(r.task) ||
        !range(r.depth, -6, 32) || !range(r.breakX, -26, 26) || !range(r.read, 1, 5) ||
        typeof r.motion !== "boolean" || savedReads.has(r.read) || (r.motion && hasMotion))
        return ["Restore the receiving route before changing protection."];
      savedReads.add(r.read);
      if (r.motion) hasMotion = true;
    }
    if (
      !range(a.x, -26, 26) ||
      !range(a.y, p.unit === "offense" ? -10 : 1, p.unit === "offense" ? 0 : 20) ||
      !range(a.breakX, -26, 26) ||
      Math.abs(a.x + a.breakX) > 26 ||
      !range(a.depth, -6, 32)
    )
      errors.push(a.slot + " must stay inside the field and legal depth.");
    const key = a.x + "," + a.y;
    if (origins.has(key)) errors.push(a.slot + " overlaps another alignment.");
    origins.add(key);
    if (!range(a.read, 0, 5)) errors.push(a.slot + " has an invalid progression rank.");
    if (p.unit === "defense") {
      if (!(defenseTasks as readonly string[]).includes(a.task) || a.read !== 0)
        errors.push("Choose one defensive assignment for " + a.slot + ".");
      if (a.task === "rush") rush++;
    } else {
      const lineman = ["LT", "LG", "C", "RG", "RT"].includes(a.slot);
      const allowed =
        a.slot === "C"
          ? ["snap"]
          : a.slot === "QB"
            ? [p.kind === "pass" ? "drop" : "handoff"]
            : lineman
              ? p.kind === "pass"
                ? ["protect"]
                : ["block", "pull"]
              : p.kind === "pass"
                ? [...routes, ...(["Y", "B"].includes(a.slot) ? ["protect"] : [])]
                : a.slot === "B"
                  ? ["carry"]
                  : ["block", "lead"];
      if (!allowed.includes(a.task)) errors.push(a.slot + " needs a legal assignment for its position.");
      if (lineman && a.y !== 0) errors.push(a.slot + " must align on the line.");
      if (a.task === "protect" || a.task === "snap") block++;
      if (isRoute(a.task)) reads.push(a.read);
      else if (a.read !== 0) errors.push(a.slot + " cannot block and be a receiving option.");
    }
  }
  if (p.kind === "pass" && (!range(p.protection, 5, 7) || p.protection !== block))
    errors.push("The protection count must match the five linemen and any extra blockers.");
  if (reads.sort((a, b) => a - b).some((r, i) => r !== i + 1))
    errors.push("Assign each receiver a different read in order.");
  if (p.unit === "offense") {
    const assignments = new Map(p.assignments.map((a) => [a.slot, a]));
    for (const slot of ["QB", "B"])
      if (assignments.get(slot)!.y >= 0) errors.push(slot + " must align behind the line.");
    const linemen = ["LT", "LG", "C", "RG", "RT"].map((slot) => assignments.get(slot)!.x * p.direction);
    if (linemen.some((x, i) => i > 0 && x <= linemen[i - 1]))
      errors.push("Keep the tackles and guards in order on either side of center.");
    const ends = p.assignments.filter((a) => a.y === 0).map((a) => a.x);
    for (const a of p.assignments) {
      if (isRoute(a.task) && a.y === 0 && a.x !== Math.min(...ends) && a.x !== Math.max(...ends))
        errors.push(a.slot + " is covered on the line. Move the receiver off the line or outside the other end.");
    }
  }
  if (p.unit === "offense" && p.assignments.filter((a) => a.y === 0).length < 7)
    errors.push("Align at least seven players on the line.");
  if (p.unit === "defense" && (!range(p.pressure, 3, 7) || rush !== p.pressure))
    errors.push("Assign three to seven rushers and match the pressure count.");
  if (
    p.motion !== null &&
    (!["X", "Z", "S", "Y", "B"].includes(p.motion) ||
      p.unit !== "offense" ||
      p.assignments.some((a) => a.slot === p.motion && (a.y === 0 || a.task === "protect")))
  )
    errors.push("Choose a backfield player who is free to motion.");
  return [...new Set(errors)];
}
export function validateBookDraft(book: Playbook): string[] {
  if (!book || book.version !== 1 || !Array.isArray(book.plays) || book.plays.length > 64)
    return ["Use a version 1 playbook with up to 64 calls."];
  if (new Set(book.plays.map((p) => p?.id)).size !== book.plays.length) return ["Every play needs a unique ID."];
  return book.plays.flatMap((p) => validatePlay(p).map((e) => (p?.name || "Unnamed call") + " · " + e));
}
export function validateBook(book: Playbook): string[] {
  const errors = validateBookDraft(book);
  if (!errors.length && !["run", "pass", "coverage"].every((k) => book.plays.some((p) => p?.kind === k)))
    errors.push("Keep at least one run, pass and defensive call.");
  return errors;
}
export function validatePlan(p: WeeklyPlan, book: Playbook = starterBook()): string[] {
  if (!p || p.version !== 1 || !Array.isArray(p.rules) || !Array.isArray(p.openingScript) || !p.practice)
    return ["Use a version 1 weekly sheet."];
  const errors: string[] = [];
  if ([p.runRate, p.pressureRate, p.tempo, p.aggression, p.returnRisk].some((v) => !range(v, 0, 100)))
    errors.push("Set tendencies between 0 and 100 percent.");
  if (!range(p.fieldGoalRange, 30, 65) || !["left", "middle", "right"].includes(p.puntDirection))
    errors.push("Choose a field goal limit from 30–65 yards and a legal punt direction.");
  const periods = ["offense", "defense", "special", "recovery"] as const;
  if (periods.some((s) => !range(p.practice[s], 0, 6)) || periods.reduce((n, k) => n + p.practice[k], 0) !== 6)
    errors.push("Allocate exactly six practice periods.");
  if (
    p.openingScript.length > 8 ||
    p.openingScript.some((id) => !book.plays.some((v) => v.unit === "offense" && v.id === id))
  )
    errors.push("Script up to eight available offensive calls.");
  if (p.rules.length > 10 || ["offense", "defense"].some((u) => p.rules.filter((r) => r?.unit === u).length > 5))
    errors.push("Use at most five priority rules per unit.");
  if (
    p.rules.some(
      (r) =>
        !r ||
        !unitSituations(r.unit).includes(r.situation) ||
        !book.plays.some((v) => v.unit === r.unit && v.id === r.playId),
    )
  )
    errors.push("Each rule needs a valid situation and available call for that unit.");
  return errors;
}
export const scoutSituations = { coverage: "firstDownClose", protection: "thirdMediumClose" } as const;
type ScoutSituation = (typeof scoutSituations)[keyof typeof scoutSituations];

export function matchesScoutSituation(s: ScoutSituation, c: Pick<CallContext, "down" | "distance" | "margin">) {
  if (Math.abs(c.margin) > 8) return false;
  return s === "firstDownClose" ? c.down === 1 : c.down === 3 && c.distance >= 4 && c.distance <= 7;
}

export function matchesSituation(s: Situation, c: CallContext): boolean {
  switch (s) {
    case "firstDownClose":
    case "thirdMediumClose":
      return matchesScoutSituation(s, c);
    case "short":
      return c.distance <= 2;
    case "thirdMedium":
      return c.down === 3 && c.distance >= 4 && c.distance <= 6;
    case "thirdLong":
      return c.down === 3 && c.distance >= 7;
    case "redZone":
      return c.spot >= 80;
    case "goalLine":
      return c.spot >= 97;
    case "backedUp":
      return c.spot <= 10;
    case "fourMinute":
      return c.quarter === 4 && c.clock <= 240 && c.margin > 0;
    case "twoMinute":
      return (c.quarter === 2 || c.quarter === 4) && c.clock <= 120 && c.margin <= 0;
    case "goalToGo":
      return c.spot + c.distance >= 100;
    case "scrambleAdjustment":
      return c.quarter >= 3 && (c.scrambles ?? 0) >= 2;
    case "spreadLook":
      return c.offensiveFormation === "Spread";
    case "trailingHalf":
      return c.quarter >= 3 && c.margin < 0;
  }
}
export function callWeights(book: Playbook, p: WeeklyPlan, c: CallContext, unit: Unit) {
  let tendency = (unit === "offense" ? p.runRate : p.pressureRate) / 100;
  if (unit === "offense") {
    if (c.distance <= 2) tendency += 0.2;
    if (c.down >= 3 && c.distance >= 6) tendency -= 0.27;
    if (matchesSituation("twoMinute", c)) tendency -= 0.26;
    if (matchesSituation("fourMinute", c)) tendency += 0.25;
  } else if (c.down >= 3 && c.distance >= 6) tendency += 0.12;
  tendency = Math.max(0, Math.min(1, tendency));
  const plays = book.plays.filter((v) => v.unit === unit);
  const weighted = (v: Play) => (v.favorite ? 1.6 : 1);
  const preferred = (v: Play) => (unit === "offense" ? v.kind === "run" : v.pressure >= 5);
  const yes = plays.filter(preferred).reduce((n, v) => n + weighted(v), 0),
    no = plays.filter((v) => !preferred(v)).reduce((n, v) => n + weighted(v), 0);
  return plays.map((play) => ({
    play,
    weight: weighted(play) * (preferred(play) ? (no ? tendency : 1) / yes : (yes ? 1 - tendency : 1) / no),
  }));
}
export function selectCall(
  book: Playbook,
  p: WeeklyPlan,
  c: CallContext,
  unit: Unit,
  draw: number | (() => number),
  recordOpportunities = false,
) {
  const eligible = (rule: CallRule) =>
    rule.unit === unit &&
    matchesSituation(rule.situation, c) &&
    book.plays.some((play) => play.id === rule.playId && play.unit === unit);
  // Frozen plan order is the tie-breaker. The same list powers the selection
  // and the owner's report, even when several rules request the same play.
  const eligibleRules = recordOpportunities
    ? p.rules.flatMap((rule, index) => eligible(rule) ? [index] : [])
    : undefined;
  const rule = eligibleRules ? p.rules[eligibleRules[0]] : p.rules.find(eligible);
  if (rule)
    return {
      play: book.plays.find((v) => v.id === rule.playId)!,
      source: "rule: " + situationNames[rule.situation],
      scriptUsed: false,
      eligibleRules,
    };
  const scripted =
    unit === "offense" && book.plays.find((v) => v.id === p.openingScript[c.scriptIndex] && v.unit === unit);
  if (scripted) return { play: scripted, source: "opening script", scriptUsed: true, eligibleRules };
  const choices = callWeights(book, p, c, unit);
  if (!choices.length) throw new Error("The book has no legal calls for " + unit);
  let t = Math.max(0, Math.min(1 - Number.EPSILON, typeof draw === "number" ? draw : draw()));
  for (const { play, weight } of choices) {
    t -= weight;
    if (t < 0) return { play, source: "situation weights", scriptUsed: false, eligibleRules };
  }
  return { play: choices[choices.length - 1].play, source: "situation weights", scriptUsed: false, eligibleRules };
}

export function setFormation(play: Play, formation: Formation): Play {
  if (!formations[play.unit].includes(formation)) return play;
  let designed: Play;
  if (play.kind === "coverage") {
    const c = defenseStructures.find((v) => v[0] === play.templateId);
    if (!c) return play;
    designed = defensivePlay([c[0], c[1], formation, c[3], c[4], c[5]]);
  } else {
    const templates = play.kind === "run" ? runStructures : passStructures;
    const i = templates.findIndex((v) => v[0] === play.templateId);
    if (i < 0) return play;
    const c: Concept = [...templates[i]];
    c[2] = formation;
    designed = offensivePlay(c, play.kind, i);
  }
  return {
    ...play,
    formation,
    motion: null,
    assignments: setMotion(play, null).assignments.map((a) => {
      const alignment = designed.assignments.find((v) => v.slot === a.slot)!;
      const x = alignment.x * play.direction;
      return { ...a, x, y: alignment.y, breakX: Math.max(-26 - x, Math.min(26 - x, a.breakX)) };
    }),
  };
}
