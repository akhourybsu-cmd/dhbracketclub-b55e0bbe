// Playfield coordinates are millimetres from the upper left. Angles in radians,
// positive clockwise. All deadlines are exclusive integer simulation ticks.
export const HZ = 240;
export type Side = "left" | "right";
export type Drill = Side | "plunge" | "multi";
export type Mode = "standard" | "attract" | Drill;
export interface Point {
  x: number;
  y: number;
}
export interface Circle extends Point {
  r: number;
}
export type Surface = "rail" | "rubber" | "sling" | "pop" | "target" | "gate" | "post";
export interface Rail {
  id: string;
  a: Point;
  b: Point;
  r: number;
  kind: Surface;
}
export interface Post extends Circle {
  id: string;
  kind: Surface;
}
export interface Sensor {
  id: string;
  a: Point;
  b: Point;
}
export interface BatSpec extends Point {
  side: Side;
  length: number;
  heel: number;
  tip: number;
  rest: number;
  raised: number;
}
export interface Bat extends BatSpec {
  angle: number;
  omega: number;
  held: boolean;
}
export interface Track {
  id: string;
  brake: number;
  points: (Point & { z: number; s: number })[];
  length: number;
}
export interface Physics {
  hz: number;
  radius: number;
  mass: number;
  gravity: number;
  pitch: number;
  rollingLoss: number;
  inertia: number;
  drive: number;
  spring: number;
  damping: number;
}
export interface Table {
  width: number;
  height: number;
  rails: Rail[];
  posts: Post[];
  sensors: Sensor[];
  bats: BatSpec[];
  physics: Physics;
}
export interface Cabinet extends Table {
  id: string;
  title: string;
  version: number;
  tracks: Record<"ramp" | "left" | "right" | "orbit", Track>;
  station: Point;
  shooter: Point;
  orbitExit: number;
  spring: [number, number];
  lanes: Point[];
  drainY: number;
}
export type Location =
  | "trough"
  | "shooter"
  | "field"
  | "ramp"
  | "fork"
  | "left"
  | "right"
  | "orbit"
  | "station"
  | "pending";
export interface Ball extends Point {
  id: number;
  vx: number;
  vy: number;
  spin: number;
  z: number;
  where: Location;
  queued: number;
  lastSensor: string;
  entryX: number;
  entryY: number;
  distance: number;
  speed: number;
  until: number;
  since: number;
  lastMove: number;
  lastX: number;
  lastY: number;
  auto: boolean;
  launched: boolean;
  archPassed: boolean;
  combo: number;
  comboUntil: number;
  cooldown: number;
  armed: Set<string>;
  search: number;
}
export interface Contact extends Point {
  id: string;
  nx: number;
  ny: number;
  speed: number;
  offset: number;
  tick: number;
  ball: number;
}
export interface World {
  table: Table;
  tick: number;
  balls: Ball[];
  bats: Bat[];
  contacts: Contact[];
  diagnostics: boolean;
  ax: number;
  ay: number;
}
export type Cue =
  | "flip"
  | "release"
  | "hit"
  | "plunge"
  | "gate"
  | "skill"
  | "sling"
  | "pop"
  | "target"
  | "spinner"
  | "ramp"
  | "orbit"
  | "fork"
  | "switch"
  | "return"
  | "station"
  | "kick"
  | "plate"
  | "lit"
  | "multiball"
  | "jackpot"
  | "super"
  | "drain"
  | "save"
  | "tilt"
  | "nudge"
  | "bonus"
  | "search"
  | "combo"
  | "results";
export interface GameEvent extends Point {
  tick: number;
  seq: number;
  type: Cue;
  value: number;
  id: string;
  ball: number;
}
export interface Controls {
  left: boolean;
  right: boolean;
  launch: number;
  nudge: -1 | 0 | 1;
  charge: number;
}
export interface Game extends World {
  table: Cabinet;
  mode: Mode;
  phase: "attract" | "ready" | "play" | "bonus" | "results";
  score: number;
  turn: number;
  tilted: boolean;
  tilt: number;
  multiball: boolean;
  saveUntil: number;
  digits: number;
  jackpots: number;
  bonus: number;
  multiplier: number;
  combos: number;
  highestJackpot: number;
  ramps: number;
  orbits: number;
  recovered: boolean;
  skill: number;
  events: GameEvent[];
  seq: number;
  targets: number;
  spinner: number;
  spinnerSpeed: number;
  forkSide: Side;
  forkUntil: number;
  forkBall: number;
  nextAt: number;
  charge: number;
  serveReason: "new" | "short" | "saved" | "recovery";
  firstExit: boolean;
  skillOpen: boolean;
  routes: number;
  starting: boolean;
  nudgeAt: number;
  nudgeSign: number;
  spinnerCredit: number;
  endBonus: number;
}
