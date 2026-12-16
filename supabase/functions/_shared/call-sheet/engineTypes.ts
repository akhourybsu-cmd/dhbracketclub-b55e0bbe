// Coordinates use a 100 × 53.3 yard field. Yard/lineToGain in a board state
// are relative to its offense; film points use fixed stadium coordinates.
export type Side = "home" | "away";
export type Pair = Record<Side, number>;
export type Phase = "kickoff" | "snap" | "try" | "freeKick" | "final";
export interface BoardState {
  period: number;
  clock: number;
  offense: Side;
  yard: number;
  lineToGain: number;
  down: number;
  toGo: number;
  direction: 1 | -1;
  score: Pair;
  timeouts: Pair;
  phase: Phase;
  drive: number;
  /** Lateral hash mark, projected into fixed world coordinates by film. */
  ballHash?: number; // continuous in [-1, 1] for DH Pro 5, left to right in stadium coordinates
}
export interface GameState extends BoardState {
  seq: number;
  overtimeReceiver?: Side;
  redZoneDrive?: number;
  openingReceiver: Side;
  otPossessions: Pair;
  clockRunning: boolean;
  playClock?: 25 | 30 | 40;
  warnings: number[];
  scriptCursor: Pair;
  dropbacks: Pair;
  scrambles: Pair;
  lastFamilies: Record<Side, string[]>;
  injuries: Record<string, number>;
  snaps: Pair;
  untimed: boolean;
  hash: number;
}
export type Outcome =
  | "run"
  | "scramble"
  | "complete"
  | "incomplete"
  | "throwaway"
  | "sack"
  | "interception"
  | "fumble"
  | "punt"
  | "fieldGoal"
  | "missedFieldGoal"
  | "blockedKick"
  | "kickoff"
  | "onside"
  | "freeKick"
  | "extraPoint"
  | "twoPoint"
  | "penalty"
  | "kneel"
  | "spike"
  | "timeout"
  | "twoMinute"
  | "periodEnd"
  | "gameEnd";
export type Point = [time: number, x: number, y: number];
export interface PassFlight {
  /** Depth from scrimmage, lateral yards from hash, in the possessing team's frame. */
  release: [number, number];
  touch: [number, number];
  direction: "forward" | "backward";
  passerContact: boolean;
  catchable: boolean;
  eligible: boolean;
  /** Seconds since snap. A defender must interfere after release and before first touch. */
  releasedAt: number;
  touchedAt: number;
}
export interface SnapGeometry {
  pass?: PassFlight;
  loose?: [number, number];
  dead?: { x: number; y: number };
  onside?: {
    firstToucher: string;
    firstTouchYard: number;
    recoverer: string;
    recoveryYard: number;
    liveSeconds: number;
    illegalTouch: boolean;
    muffed: boolean;
  };
  contacts?: { player: string; kind: "tackle" | "deflection" | "assist"; at: Point }[];
  /** Only the observed target path up to the catch window, relative to the scrimmage line and hash. */
  route?: Point[];
  run?: {
    lane: number;
    exchange: [depth: number, lateral: number];
    contact: [depth: number, lateral: number];
  };
  /** Fixed stadium coordinates of the official out-of-bounds whistle. */
  exit?: { x: number; y: number; side: "near" | "far" };
}
export interface FilmActor {
  id: string;
  side: Side;
  number: number;
  position: string;
  /** Assignment visible on the recorded snap, including the actual rush or coverage. */
  role: string;
  path: Point[];
}
export interface BallTrack {
  path: Point[];
  carrier: string | null;
  control?: { t: number; holder: string | null; kind: "snap" | "held" | "flight" | "loose" | "dead" }[];
}
export interface Credit {
  side: Side;
  player: string | null;
  stat: string;
  value: number;
}
export interface SnapEvent {
  version: 1;
  gameId: string;
  id: string;
  seq: number;
  driveId: number;
  before: BoardState;
  after: BoardState;
  outcome: Outcome;
  yards: number;
  airYards: number;
  yac: number;
  returnYards: number;
  points: number;
  scoringSide: Side | null;
  turnover: boolean;
  clock?: {
    restart: "ready" | "snap" | "running" | "end";
    reason: string;
    playClock: 25 | 30 | 40;
    setup: number;
    runoff?: number;
    timeout?: Side;
  };
  penalty: {
    name: string;
    /** Foul location measured from the offense's own goal. */
    spot?: number;
    contactAt?: number;
    against: Side;
    disposition: "accepted" | "declined" | "offsetting";
    yards: number;
  } | null;
  counted: boolean;
  offenseConcept: string;
  defenseConcept: string;
  situation: string;
  rushers: number;
  protectors: number;
  pressureTime: number | null;
  evidence: string[];
  commentary: string;
  participants: Record<string, string>;
  credits: Credit[];
  geometry?: SnapGeometry;
  actors: FilmActor[];
  ball: BallTrack;
  /** Resolve in the worker into two owner-only records before storing public film. */
  privateTrace: Record<
    Side,
    {
      callId: string;
      label: string;
      reason: string;
      /** Period clock after huddle runoff, at the instant the call was chosen. */
      decisionClock?: number;
      /** Ordered indexes into this coach's frozen plan. The first eligible rule fires. */
      eligibleRules?: number[];
    } | null
  >;
}
export type PublicSnap = Omit<SnapEvent, "privateTrace">;
export interface StatBook {
  teams: Record<Side, Record<string, number>>;
  players: Record<string, Record<string, number>>;
  quarters: Pair[];
  score: Pair;
}
