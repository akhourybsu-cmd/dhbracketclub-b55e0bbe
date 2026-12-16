// DH Pro 2. The same personnel and field orientation used for the recorded snap
// determine its kick. Yard lines and distances are relative to the offense.
import { skill, type Player, type WeeklyPlan } from "./book.ts";
import { clamp, integer, other, type SnapDecision } from "./state.ts";
import type { GameState, SnapGeometry } from "./engineTypes.ts";

type KickDecision = "play" | "fieldGoal" | "punt";
type Kick = Exclude<KickDecision, "play"> | "extraPoint" | "kickoff" | "freeKick";
const sigmoid = (logOdds: number) => 1 / (1 + Math.exp(-logOdds));

// Positive stadium wind blows toward the home end zone at x = 0.
export function headwind(wind: number, direction: 1 | -1) {
  return clamp(wind, -20, 20) * direction;
}
function emergencyPenalty(player: Player, position: "K" | "P") {
  if (player.position === position) return 0;
  return player.position === "K" || player.position === "P" ? 4 : 12;
}
export function fieldGoalProbability(
  kicker: Player,
  distance: number,
  wind: number,
  hash: number,
  practice: number,
) {
  const power = skill(kicker, "kickPower") - 84;
  const accuracy = skill(kicker, "kickAccuracy") - 83 - emergencyPenalty(kicker, "K");
  const effectiveDistance = distance + wind * 0.28 - power * clamp((distance - 28) / 75, 0, 0.55);
  const logOdds =
    0.66 +
    (54 - effectiveDistance) * 0.115 +
    accuracy * 0.052 -
    Math.abs(hash) * 0.065 +
    (practice - 1) * 0.045;
  return clamp(sigmoid(logOdds), 0.015, 0.996);
}
export function chooseKick(
  s: GameState,
  plan: WeeklyPlan,
  kicker: Player,
  wind: number,
  postseason: boolean,
  draw: () => number,
  rulesVersion = 2,
): KickDecision {
  const distance = 117 - s.yard;
  const side = s.offense;
  const margin = s.score[side] - s.score[other(side)];
  const range =
    plan.fieldGoalRange +
    (skill(kicker, "kickPower") - 84) * 0.28 -
    wind * 0.22 -
    emergencyPenalty(kicker, "K");
  const regulationEnd = s.period === 4;
  const timedEnd = regulationEnd || (s.period === 5 && !postseason);
  const lastShot = s.clock <= 9 && (s.period === 2 || timedEnd);
  const needsTouchdown = margin < -3 && timedEnd && s.clock <= 120;
  // With only seconds left, three points are valuable at halftime and when
  // they tie or win the game. Down four, the offense needs the end zone.
  if (lastShot && (s.period === 2 || (margin <= 0 && margin >= -3))) {
    return distance <= range + 7 ? "fieldGoal" : "play";
  }
  if (s.down < 4) return "play";
  if (needsTouchdown || (s.period >= 5 && s.otPossessions[other(side)] > 0 && margin < -3)) return "play";
  const inRange = distance <= range;
  // Surrendering the reply possession completes both overtime opportunities.
  // The clock and the coach's usual fourth-down aggression cannot save a punt.
  if (rulesVersion >= 4 && s.period >= 5 && margin < 0 && s.otPossessions[other(side)] > 0)
    return inRange && margin >= -3 ? "fieldGoal" : "play";
  if (timedEnd && margin >= -3 && margin < 0 && s.clock <= 120) {
    return inRange ? "fieldGoal" : "play";
  }
  if (s.period >= 5 && inRange && s.otPossessions[other(side)] > 0 && margin <= 0) return "fieldGoal";
  if (s.toGo <= 4 && s.yard >= 38) {
    // A shorter conversion and the opponent's goal line both increase the
    // value of retaining possession. Coaches control how much risk to take.
    const chance = sigmoid(
      -0.65 +
        (plan.aggression - 50) * 0.047 +
        (2 - s.toGo) * 0.88 +
        (s.yard > 93 ? 0.8 : 0) -
        (inRange ? 0.65 : 0),
    );
    if (draw() < chance) return "play";
  }
  return inRange ? "fieldGoal" : "punt";
}
function returnDistance(
  kind: "kickoff" | "punt",
  returner: Player,
  coverage: Player[],
  risk: number,
  directional: boolean,
  draw: () => number,
) {
  const pursuit = coverage.reduce((total, p) => total + skill(p, "tackle"), 0) / coverage.length;
  const edge = skill(returner, "runAfterCatch") - pursuit;
  const base = kind === "punt" ? integer(draw, 1, 15) : integer(draw, 14, 32);
  const lane = clamp(0.036 + edge * 0.0011 + risk * 0.026 - (directional ? 0.019 : 0), 0.012, 0.14);
  // Breaking the first wave opens a long return; a second missed tackle
  // can clear the field. Both remain uncommon even for an elite returner.
  const burst = draw() < lane ? (draw() < 0.105 ? 100 : integer(draw, 11, 39)) : 0;
  return Math.max(0, Math.round(base + 0.12 * edge + 3 * risk - (directional ? 2 : 0) + burst));
}
// Free-kick timing begins at a legal touch, not the foot of the kicker.
// The kicking team cannot advance its own onside recovery. First touching
// inside ten awards the receiving team that spot unless it touched first.
export function onsideRuling(
  call: SnapDecision,
  start: number,
  cover: string,
  receiver: string,
): NonNullable<SnapGeometry["onside"]> {
  const distance = Math.round(call.yards ?? 0);
  const recoveryYard = clamp(start + distance, 1, 99);
  const muffed = !!call.muffed;
  const recoverer = call.made ? cover : receiver;
  return {
    firstToucher: muffed ? receiver : recoverer,
    firstTouchYard: muffed ? Math.max(start, recoveryYard - 1) : recoveryYard,
    recoverer,
    recoveryYard,
    muffed,
    illegalTouch: !!call.made && distance < 10 && !muffed,
    liveSeconds: call.made && !muffed ? 0 : Math.max(1, Math.round(call.seconds ?? (muffed ? 2 : 1))),
  };
}

export function resolveKick(
  kind: Kick,
  s: GameState,
  plan: WeeklyPlan,
  returnRisk: number,
  wind: number,
  kickingUnit: Player[],
  receivingUnit: Player[],
  draw: () => number,
  rulesVersion = 2,
): SnapDecision {
  const kicker = kickingUnit[0],
    snapper = kickingUnit[3],
    returner = receivingUnit[8];
  const risk = returnRisk / 100;
  const side = s.offense,
    margin = s.score[side] - s.score[other(side)];
  if (kind === "kickoff" || kind === "freeKick") {
    if (kind === "kickoff" && s.period === 4 && margin < 0 && s.clock < 130) {
      if (rulesVersion >= 5) {
        const muffed = draw() < clamp(0.18 - (skill(returner, "hands") - 80) * 0.004, 0.06, 0.28);
        const placement = skill(kicker, "placement") - 80;
        const short = draw() < clamp(0.06 - placement * 0.002, 0.02, 0.12);
        const made = draw() < clamp((muffed ? 0.25 : 0.056) + placement * 0.003, 0.02, 0.38);
        return {
          outcome: "onside",
          made,
          muffed,
          yards: short ? integer(draw, 7, 9) : integer(draw, 10, 15),
          seconds: muffed ? integer(draw, 1, 3) : made ? 0 : 1,
        };
      }
      return {
        outcome: "onside",
        made: draw() < clamp(0.087 + (skill(kicker, "placement") - 80) * 0.003, 0.035, 0.19),
        yards: integer(draw, 10, 15),
        seconds: 3,
      };
    }
    const touchback =
      draw() <
      clamp(
        0.48 + (skill(kicker, "kickPower") - 84) * 0.018 - wind * 0.014 - (kind === "freeKick" ? 0.28 : 0),
        0.08,
        0.83,
      );
    if (touchback)
      return {
        outcome: kind,
        yards: 100 - s.yard,
        touchback: true,
        touchbackSpot: draw() < 0.09 ? 20 : 35,
        seconds: 0,
      };
    const yardsBack = returnDistance("kickoff", returner, kickingUnit, risk, false, draw);
    return {
      outcome: kind,
      touchback: false,
      yards: 100 - s.yard - integer(draw, 0, kind === "freeKick" ? 17 : 9),
      returnYards: yardsBack,
      seconds: yardsBack >= 45 ? 12 : 7,
    };
  }
  if (kind === "extraPoint") {
    const made = draw() < fieldGoalProbability(kicker, 33, wind, s.ballHash ?? 0, plan.practice.special);
    return { outcome: kind, made, defensiveTryReturn: !made && draw() < 0.013, seconds: 0 };
  }
  const rush = receivingUnit.slice(0, 4).reduce((sum, p) => sum + skill(p, "rush"), 0) / 4;
  const blockChance = clamp(
    0.011 + (rush - skill(snapper, "recognition")) * 0.00065 - (plan.practice.special - 1) * 0.0015,
    0.003,
    0.035,
  );
  if (draw() < blockChance)
    return {
      outcome: "blockedKick",
      kicked: kind,
      yards: -integer(draw, 1, 8),
      returnYards: integer(draw, 0, 12),
      lost: true,
      seconds: 5,
    };
  if (kind === "fieldGoal") {
    const good =
      draw() < fieldGoalProbability(kicker, 117 - s.yard, wind, s.ballHash ?? 0, plan.practice.special);
    return { outcome: good ? "fieldGoal" : "missedFieldGoal", seconds: 5 };
  }
  const directional = plan.puntDirection !== "middle";
  const power = skill(kicker, "kickPower") - 84 - emergencyPenalty(kicker, "P");
  const placement = skill(kicker, "placement") - 80;
  const gross = integer(draw, 35, 56) + power * 0.23 - wind * 0.22 - (directional ? 2 : 0);
  // Near the goal line the punter takes distance off the kick to pin the returner.
  const pin = s.yard >= 48 ? 100 - s.yard - 6 + integer(draw, -6, 7) - placement * 0.13 : Infinity;
  const yards = Math.max(1, Math.round(Math.min(gross, pin)));
  const touchback = s.yard + yards >= 100;
  const hang = skill(kicker, "hangTime") - 82;
  const fielding = touchback
    ? "touchback"
    : draw() < (s.yard + yards >= 90 ? 0.46 : 0.12) + (directional ? 0.07 : 0)
      ? "downed"
      : draw() < clamp(0.52 - risk * 0.37 + hang * 0.008 + (directional ? 0.09 : 0), 0.12, 0.84)
        ? "fair catch"
        : "returned";
  if (rulesVersion >= 5 && (fielding === "fair catch" || fielding === "returned")) {
    // A bobble before possession is a muff. A downed kick or touchback
    // never reaches this roll. Better hang time brings the gunner closer.
    const handling = skill(returner, "hands") - 80;
    const bobble = clamp(0.015 - handling * 0.0006 + Math.abs(wind) * 0.0003, 0.004, 0.04);
    if (draw() < bobble) return {
      outcome: "punt", yards, muffed: true,
      lost: draw() < clamp(0.39 + hang * 0.009 + (directional ? 0.06 : 0), 0.18, 0.7),
      seconds: integer(draw, 6, 9),
    };
  }
  return {
    outcome: "punt",
    yards,
    touchback,
    fielding,
    returnYards:
      fielding === "returned" ? returnDistance("punt", returner, kickingUnit, risk, directional, draw) : 0,
    seconds: integer(draw, 7, 12),
  };
}
