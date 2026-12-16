import type { Player, Playbook, WeeklyPlan } from "./book.ts";
import type { BoardState, GameState, SnapEvent, PublicSnap, Outcome, Side, Pair } from "./engineTypes.ts";
export interface EngineTeam {
  id: string;
  name: string;
  roster: Player[];
  book: Playbook;
  plan: WeeklyPlan;
}
export type RulesVersion = 1 | 2 | 3 | 4 | 5;
export interface GameInput {
  /** Snapshots without a version predate the matchup model. */
  rulesVersion?: RulesVersion;
  gameId: string;
  seed: string;
  home: EngineTeam;
  away: EngineTeam;
  postseason?: boolean;
  wind?: number;
}
export interface SnapDecision {
  outcome: Outcome;
  yards?: number;
  airYards?: number;
  returnYards?: number;
  seconds?: number;
  outOfBounds?: boolean;
  made?: boolean;
  lost?: boolean;
  recoveryId?: string;
  advance?: number;
  muffed?: boolean;
  /** Controlled rulings can specify exact ball landmarks in yards relative to scrimmage. */
  pass?: Partial<import("./engineTypes.ts").PassFlight>;
  penalty?: SnapEvent["penalty"];
  /** Live v3 foul awaiting the offended team's acceptance or decline. */
  offeredFoul?: Omit<NonNullable<SnapEvent["penalty"]>, "disposition">;
  touchback?: boolean;
  /** Which team requests a timeout, relative to the possessing side. */
  defensiveTimeout?: boolean;
  basis?: "run" | "scramble" | "sack" | "complete";
  defensiveTryReturn?: boolean;
  kneelTry?: boolean;
  fielding?: "fair catch" | "downed" | "returned" | "touchback";
  touchbackSpot?: 20 | 35;
  kicked?: "punt" | "fieldGoal";
}
export const ENGINE_VERSION = 5;
export const supportsRules = (version: number): version is RulesVersion =>
  version === 1 || version === 2 || version === 3 || version === 4 || version === ENGINE_VERSION;
export const other = (side: Side): Side => (side === "home" ? "away" : "home");
export const pair = (n = 0): Pair => ({ home: n, away: n });
export const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
function hash(s: string) {
  let n = 2166136261;
  for (let i = 0; i < s.length; i++) n = Math.imul(n ^ s.charCodeAt(i), 16777619);
  return n >>> 0;
}
export function stream(base: number, seq: number, channel: number) {
  let r = (base ^ Math.imul(seq + 1, 0x9e3779b1) ^ Math.imul(channel, 0x85ebca6b)) >>> 0;
  return () => {
    r = (r + 0x6d2b79f5) >>> 0;
    let t = Math.imul(r ^ (r >>> 15), 1 | r);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function direction(side: Side, period: number): 1 | -1 {
  return (period % 2 !== 0) === (side === "home") ? 1 : -1;
}
export function initialGame(input: GameInput): GameState {
  const seed = hash(input.seed + "|" + input.gameId + "|DH-PRO-" + (input.rulesVersion ?? 1));
  const receiver: Side = stream(seed, 0, 1)() < 0.5 ? "home" : "away";
  return {
    seq: 0,
    period: 1,
    clock: 900,
    offense: other(receiver),
    yard: 35,
    lineToGain: 45,
    down: 1,
    toGo: 10,
    direction: direction(other(receiver), 1),
    score: pair(),
    timeouts: pair(3),
    phase: "kickoff",
    drive: 0,
    ballHash: 0,
    openingReceiver: receiver,
    otPossessions: pair(),
    clockRunning: false,
    warnings: [],
    scriptCursor: pair(),
    dropbacks: pair(),
    scrambles: pair(),
    lastFamilies: { home: [], away: [] },
    injuries: {},
    snaps: pair(),
    untimed: false,
    hash: seed,
  };
}
export function board(s: GameState): BoardState {
  const { period, clock, offense, yard, lineToGain, down, toGo, direction, phase, drive } = s;
  return {
    period,
    clock,
    offense,
    yard,
    lineToGain,
    down,
    toGo,
    direction,
    phase,
    drive,
    ballHash: s.ballHash ?? 0,
    score: { ...s.score },
    timeouts: { ...s.timeouts },
  };
}
export function copy(s: GameState): GameState {
  return {
    ...s,
    score: { ...s.score },
    timeouts: { ...s.timeouts },
    otPossessions: { ...s.otPossessions },
    warnings: [...s.warnings],
    scriptCursor: { ...s.scriptCursor },
    dropbacks: { ...s.dropbacks },
    scrambles: { ...s.scrambles },
    lastFamilies: { home: [...s.lastFamilies.home], away: [...s.lastFamilies.away] },
    injuries: { ...s.injuries },
    snaps: { ...s.snaps },
  };
}
export function setSeries(s: GameState, spot: number) {
  s.yard = clamp(Math.round(spot), 1, 99);
  s.lineToGain = Math.min(100, s.yard + 10);
  s.down = 1;
  s.toGo = s.lineToGain - s.yard;
}
export function possession(s: GameState, side: Side, spot: number) {
  s.offense = side;
  s.direction = direction(side, s.period);
  s.phase = "snap";
  s.drive++;
  s.clockRunning = false;
  setSeries(s, spot);
}
export function kickoff(s: GameState, side: Side, free = false) {
  s.phase = free ? "freeKick" : "kickoff";
  s.offense = side;
  s.direction = direction(side, s.period);
  setSeries(s, free ? 20 : 35);
  s.ballHash = 0;
  s.clockRunning = false;
}
export function completedDrive(s: GameState, side: Side) {
  if (s.period >= 5) s.otPossessions[side]++;
}
export function winCheck(s: GameState) {
  if (s.period >= 5 && s.otPossessions.home && s.otPossessions.away && s.score.home !== s.score.away)
    s.phase = "final";
}
export function publicSnap(e: SnapEvent): PublicSnap {
  // Owner-only calls are saved separately from league-readable film.
  const { privateTrace, ...film } = e;
  void privateTrace;
  return film;
}

export const integer = (r: () => number, a: number, b: number) => a + Math.floor(r() * (b - a + 1));
export type Starter = Player & { slot: string };
export function add(e: SnapEvent, side: Side, player: string | null, stat: string, value = 1) {
  e.credits.push({ side, player, stat, value });
}
export function award(e: SnapEvent, s: GameState, side: Side, points: number) {
  s.score[side] += points;
  e.points = points;
  e.scoringSide = side;
  s.clockRunning = false;
}
