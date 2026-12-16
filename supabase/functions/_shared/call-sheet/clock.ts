// DH Pro 5. The game clock and the time allowed to snap are independent.
// Keep the next play clock in the checkpoint, including after a ten-second runoff.
import { skill, starterBook, type Play } from "./book.ts";
import type { GameState, SnapEvent, Side } from "./engineTypes.ts";
import { runLandmarks } from "./spatialGeometry.ts";
import { clamp, integer, other, stream, type GameInput, type SnapDecision, type Starter } from "./state.ts";

type Clock = NonNullable<SnapEvent["clock"]>;
export const endsHalf = (s: GameState, input: GameInput) =>
  s.period % 2 === 0 || (s.period === 5 && !input.postseason);

export function restart(
  s: GameState,
  e: SnapEvent,
  when: Clock["restart"],
  reason: string,
  playClock: Clock["playClock"] = 25,
  setup = 0,
) {
  s.playClock = playClock;
  s.clockRunning = when === "running" || when === "ready";
  e.clock = { restart: when, reason, playClock, setup };
}

const kneeSeconds = 2;
const normalClock = 40;
// A leading team need not risk snapping at :00. It can let the period
// expire, or get the snap off one tick before a delay flag.
const milk = normalClock - 1;
const hurryMinimum = 6;
const substitution = 12;
export function canSubstitute(s: GameState, e: SnapEvent) {
  return !s.clockRunning || e.before.clock - s.clock >= substitution;
}

function victory(s: GameState) {
  let clock = s.clock;
  let timeouts = s.timeouts[other(s.offense)];
  for (let down = s.down; down <= 4; down++) {
    clock -= kneeSeconds;
    if (clock <= 0) return down - s.down + 1;
    if (down === 4) break; // Turnover on downs stops the clock.
    if (timeouts) timeouts--;
    else if (clock <= normalClock) return down - s.down + 1;
    else clock -= milk;
  }
  return 0;
}

export function situationalCall(input: GameInput, s: GameState) {
  if (s.phase !== "snap" || !endsHalf(s, input) || s.clock > 120) return null;
  const side = s.offense;
  const lead = s.score[side] - s.score[other(side)];
  if (lead > 0 && (s.period === 4 || (s.period === 5 && !input.postseason))) {
    const knees = victory(s);
    return !knees ? null : s.yard > knees ? "kneel" : "secure";
  }
  // With no timeout, get set under center to stop time for another play
  // (including getting the FG unit on). Never spend the final down or second.
  const kickingDistance = lead >= -3 && 117 - s.yard <= input[side].plan.fieldGoalRange + 7;
  if (
    s.clockRunning &&
    s.clock >= 2 &&
    s.clock <= 24 &&
    s.down < 4 &&
    !s.timeouts[side] &&
    (s.clock > 6 || kickingDistance)
  )
    return "spike";
  // The kicker gets first choice when a kick would help. Otherwise send
  // receivers to the goal line instead of calling a short run or checkdown.
  return s.clock <= 6 ? "endZone" : null;
}

// These calls are emergency audibles. Keep the dressed eleven. Never insert
// the audible into a team's playbook or spend a scripted call.
const standard = starterBook().plays;
const safe = standard.find((p) => p.id === "inside-zone")!;
const deep = standard.find((p) => p.id === "verticals")!;
export function closingPlay(
  s: GameState,
  e: SnapEvent,
  original: Play,
  off: Starter[],
  def: Starter[],
  choice: "secure" | "endZone",
): { call: SnapDecision; attack: Play; target?: Starter; throwTime?: number; contactYards?: number } {
  const draw = stream(s.hash, s.seq, 26);
  const secure = choice === "secure";
  const attack = { ...(secure ? safe : deep), formation: original.formation };
  e.offenseConcept = secure ? "Ball security" : "End zone";
  e.protectors = attack.protection;
  if (secure) {
    const block = skill(off[3], "runBlock") - skill(def[2], "rush");
    const yards = clamp(Math.round(1 + block / 15 + (draw() + draw() - 1) * 2), 0, 3);
    const carry = attack.assignments.find((a) => a.task === "carry")!;
    e.geometry = { run: runLandmarks(carry, yards, s) };
    e.evidence.push(
      "Too close to the goal line for victory formation. Two hands on the ball behind the center.",
    );
    return { attack, call: { outcome: "run", yards, seconds: 3 }, contactYards: yards };
  }

  const target = off[draw() < 0.5 ? 6 : 7];
  const route = attack.assignments.find((a) => a.slot === target.slot)!;
  const defender = def[target === off[6] ? 7 : 8];
  e.participants.target = target.id;
  e.participants.cover = defender.id;
  const depth = Math.min(100 - s.yard, Math.round(59 + (skill(off[0], "deepAccuracy") - 75) / 3));
  const throwTime = 1.15 + depth / 14;
  const seconds = Math.ceil(throwTime + depth / 19 + 0.8);
  const accuracy = skill(off[0], depth > 14 ? "deepAccuracy" : "shortAccuracy");
  const coverage = skill(defender, "manCoverage");
  const chance = clamp(
    0.44 - depth * 0.009 + (accuracy + skill(target, "hands") - 2 * coverage) / 160,
    0.025,
    0.62,
  );
  const result = draw();
  const complete = result < chance;
  const picked = !complete && result < chance + 0.04 + depth * 0.002;
  if (picked) e.participants.interceptor = defender.id;
  const yards = complete && depth < 100 - s.yard ? depth + integer(draw, 0, 100 - s.yard - depth) : depth;
  e.geometry = {
    route: [
      [0, route.y, route.x],
      [1, depth, route.x * 0.6],
    ],
  };
  e.evidence.push("Last chance. " + target.name + " goes deep against " + defender.name + ".");
  return {
    attack,
    target,
    throwTime,
    call: {
      outcome: complete ? "complete" : picked ? "interception" : "incomplete",
      yards: complete || picked ? yards : 0,
      airYards: depth,
      seconds,
    },
  };
}

export function manageClock(input: GameInput, s: GameState, e: SnapEvent) {
  if (s.untimed || s.phase === "try") return false;
  const half = endsHalf(s, input);
  const warningDue = half && !s.warnings.includes(s.period);
  const warn = () => {
    s.warnings.push(s.period);
    e.outcome = "twoMinute";
    e.commentary = "Two-minute warning.";
    restart(s, e, "snap", "Two-minute warning", 25, e.before.clock - s.clock);
    return true;
  };
  if (warningDue && s.clock <= 120) return warn();
  if (s.phase !== "snap" || !s.clockRunning) return false;

  const side = s.offense,
    opp = other(side);
  const margin = s.score[side] - s.score[opp];
  const final = s.period === 4 || (s.period === 5 && !input.postseason);
  const defend = final && s.clock <= 120 && margin > 0 && s.timeouts[opp] > 0;
  const hurry = half && (margin <= 0 || !final) && s.clock <= 145;
  if (defend || (hurry && s.clock <= 41 && s.timeouts[side] > 0)) {
    const who = defend ? opp : side;
    s.timeouts[who]--;
    e.outcome = "timeout";
    e.commentary = input[who].name + " calls timeout.";
    restart(s, e, "snap", "Team timeout");
    e.clock!.timeout = who;
    return true;
  }
  const draw = stream(s.hash, s.seq, 8);
  const playClock = s.playClock ?? normalClock;
  const protect = final && margin > 0 && s.clock <= 160;
  // On fourth down we cannot spike. Change units only if the kick team
  // can realistically line up before time runs out.
  const rush = s.down === 4 && s.clock > substitution ? substitution : hurryMinimum;
  const desired = hurry
    ? Math.max(rush, Math.min(integer(draw, 6, 14), s.clock - 2))
    : protect
      ? milk
      : Math.round(38 - input[side].plan.tempo * 0.13 + draw() * 4);
  const setup = Math.min(desired, playClock - 1);
  if (warningDue && s.clock > 120 && s.clock - setup <= 120) {
    s.clock = 120;
    return warn();
  }
  if (s.clock <= setup || (protect && s.clock === playClock)) {
    const elapsed = s.clock;
    s.clock = 0;
    e.outcome = "periodEnd";
    e.commentary = "The remaining seconds run off the clock.";
    restart(s, e, "end", "Period expired before the snap", 25, elapsed);
    return true;
  }
  s.clock -= setup;
  return false;
}

function runoff(s: GameState, e: SnapEvent, reason: string, setup: number) {
  const side = s.offense;
  if (s.score[side] > s.score[other(side)]) {
    restart(s, e, "snap", reason + " · runoff declined", 25, setup);
    e.evidence.push("The defense declines the runoff.");
  } else if (s.timeouts[side]) {
    s.timeouts[side]--;
    restart(s, e, "snap", reason + " · timeout", 25, setup);
    e.clock!.timeout = side;
    e.evidence.push("Timeout avoids a ten-second runoff.");
  } else {
    const time = Math.min(10, s.clock);
    s.clock -= time;
    restart(s, e, s.clock ? "ready" : "end", reason + " · ten-second runoff", 30, setup);
    e.clock!.runoff = time;
    e.evidence.push("Ten-second runoff.");
  }
}

// Apply the same restart to an elected ruling, a projected alternative in
// electPenalty and the committed result. A fumble alone is not a stoppage.
export function finishClock(
  input: GameInput,
  s: GameState,
  e: SnapEvent,
  call: SnapDecision,
  wasRunning: boolean,
  setup: number,
) {
  const late = endsHalf(s, input) && s.clock <= (s.period === 2 ? 120 : 300);
  const pen = e.penalty;
  if (e.points || s.phase === "final") return restart(s, e, "end", e.points ? "Score" : "Final", 25, setup);
  if (s.drive !== e.before.drive || e.before.phase !== "snap" || s.offense !== e.before.offense)
    return restart(s, e, "snap", e.turnover ? "Change of possession" : "Kick", 25, setup);
  if (!s.clock) return restart(s, e, "end", s.untimed ? "Untimed down" : "End of period", 25, setup);
  if (pen) {
    const grounding = pen.name === "Intentional grounding";
    const foulStoppedClock = grounding || (wasRunning && ["False start", "Delay of game"].includes(pen.name));
    if (
      endsHalf(s, input) &&
      s.clock <= 120 &&
      foulStoppedClock &&
      pen.against === s.offense &&
      pen.disposition === "accepted"
    ) {
      runoff(s, e, pen.name, setup);
      return;
    }
    const stopped =
      late ||
      (call.outcome === "penalty"
        ? !wasRunning
        : ["incomplete", "throwaway", "spike"].includes(call.outcome));
    return restart(s, e, stopped ? "snap" : "ready", pen.name + " " + pen.disposition, 25, setup);
  }
  if (["incomplete", "throwaway", "spike"].includes(call.outcome))
    return restart(s, e, "snap", call.outcome === "spike" ? "Spike" : "Incomplete pass", 40, setup);
  if (call.outOfBounds) return restart(s, e, late ? "snap" : "ready", "Out of bounds", 40, setup);
  restart(s, e, "running", call.outcome === "fumble" ? "Inbounds offensive recovery" : "Inbounds", 40, setup);
}

export function stopForInjury(s: GameState, e: SnapEvent, hurt: Side, input: GameInput) {
  if (!s.clockRunning || !e.clock || !s.clock) return;
  const setup = e.clock.setup;
  if (endsHalf(s, input) && s.clock <= 120) {
    if (s.timeouts[hurt]) {
      s.timeouts[hurt]--;
      restart(s, e, "snap", "Injury timeout", 25, setup);
      e.clock!.timeout = hurt;
      return;
    }
    if (hurt === s.offense) return runoff(s, e, "Injury", setup);
    return restart(s, e, "snap", "Defensive injury", 25, setup);
  }
  restart(s, e, "ready", "Injury stoppage", 25, setup);
}
