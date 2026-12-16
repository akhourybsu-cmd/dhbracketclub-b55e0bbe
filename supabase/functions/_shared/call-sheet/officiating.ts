import type { GameState, SnapEvent, Outcome, Side } from "./engineTypes.ts";
import type { GameInput, SnapDecision, Starter } from "./state.ts";
import { endsHalf, finishClock, manageClock, restart } from "./clock.ts";
import { onsideRuling } from "./kicking.ts";
import { isRedZoneSnap } from "./scorebook.ts";
import {
  other,
  pair,
  stream,
  integer,
  direction,
  kickoff,
  setSeries,
  completedDrive,
  winCheck,
  award,
  add,
  possession,
  clamp,
  copy,
} from "./state.ts";
export function shouldKneelOnTry(input: GameInput, s: GameState) {
  const margin = s.score[s.offense] - s.score[other(s.offense)];
  const clockIsFinal = s.period === 4 || (s.period === 5 && !input.postseason);
  return (input.rulesVersion ?? 1) >= 4 && clockIsFinal && s.clock === 0 && margin > 0 && margin <= 2;
}

export function flow(input: GameInput, s: GameState, e: SnapEvent, forced?: SnapDecision): boolean {
  if (forced) return false;
  const side = s.offense,
    opp = other(side),
    half = s.period % 2 === 0 || (s.period >= 5 && !input.postseason);
  if (s.phase !== "try" && s.clock === 0 && !s.untimed) {
    e.outcome = "periodEnd";
    s.clockRunning = false;
    if ((s.period === 4 && s.score.home !== s.score.away) || (s.period === 5 && !input.postseason)) {
      s.phase = "final";
      e.outcome = "gameEnd";
      e.commentary = "Final whistle.";
      if ((input.rulesVersion ?? 1) >= 5) restart(s, e, "end", "Final whistle");
      return true;
    }
    if ((input.rulesVersion ?? 1) >= 5) restart(s, e, "snap", "New period");
    s.period++;
    s.clock = s.period >= 5 && !input.postseason ? 600 : 900;
    if (s.period === 3 || (s.period >= 5 && s.period % 2 === 1)) {
      s.timeouts = pair(s.period >= 5 && !input.postseason ? 2 : 3);
      const newToss = s.period >= 5 && (s.period - 5) % 4 === 0;
      if (newToss) s.overtimeReceiver = stream(s.hash, s.seq, 11)() < 0.5 ? "home" : "away";
      const receiver =
        s.period === 3
          ? other(s.openingReceiver)
          : newToss
            ? s.overtimeReceiver!
            : other(s.overtimeReceiver ?? s.openingReceiver);
      kickoff(s, other(receiver));
    }
    s.direction = direction(s.offense, s.period);
    e.commentary =
      s.period === 3
        ? "Halftime. The second-half receiving team takes the field."
        : s.period === 5
          ? "Regulation ends level. Overtime begins."
          : "Teams change ends.";
    return true;
  }
  if ((input.rulesVersion ?? 1) >= 5) return manageClock(input, s, e);
  if (half && !s.untimed && s.clock > 0 && s.clock <= 120 && !s.warnings.includes(s.period)) {
    s.warnings.push(s.period);
    s.clockRunning = false;
    e.outcome = "twoMinute";
    e.commentary = "Two-minute warning.";
    return true;
  }
  if (s.phase === "snap" && s.clockRunning && !s.untimed) {
    const margin = s.score[side] - s.score[opp];
    const defensive = half && s.clock <= 105 && margin > 0 && s.period >= 4 && s.timeouts[opp] > 0;
    const attacking = half && s.clock <= 41 && margin <= 0 && s.timeouts[side] > 0;
    if (defensive || attacking) {
      const who = defensive ? opp : side;
      s.timeouts[who]--;
      s.clockRunning = false;
      e.outcome = "timeout";
      e.commentary = input[who].name + " calls timeout.";
      return true;
    }
    const hurry = half && margin <= 0 && s.clock <= 145;
    const drain = hurry
      ? integer(stream(s.hash, s.seq, 8), 6, 14)
      : Math.round(40 - input[side].plan.tempo * 0.13 + stream(s.hash, s.seq, 8)() * 4);
    if (half && !s.warnings.includes(s.period) && s.clock > 120 && s.clock - drain <= 120) {
      s.clock = 120;
      s.warnings.push(s.period);
      s.clockRunning = false;
      e.outcome = "twoMinute";
      e.commentary = "Two-minute warning.";
      return true;
    }
    if (s.clock <= drain) {
      s.clock = 0;
      s.clockRunning = false;
      e.outcome = "periodEnd";
      e.commentary = "The remaining seconds run off the clock.";
      return true;
    }
    s.clock -= drain;
  }
  return false;
}
const stopped = new Set<Outcome>([
  "incomplete",
  "throwaway",
  "spike",
  "interception",
  "fumble",
  "punt",
  "blockedKick",
  "kickoff",
  "onside",
  "freeKick",
  "fieldGoal",
  "missedFieldGoal",
  "extraPoint",
  "twoPoint",
]);
const passing = new Set<Outcome>(["complete", "incomplete", "throwaway", "interception", "spike"]);
// Compare the actual rulings in football order: a clinched result, the score,
// control of the ball, then the value of the ensuing series and its clock.
function penaltyPosition(s: GameState, side: Side, postseason: boolean): number[] {
  const margin = s.score[side] - s.score[other(side)];
  const expired = s.clock === 0 && !s.untimed && s.phase !== "try";
  const finished = s.phase === "final" || (expired && (s.period === 4 || (s.period === 5 && !postseason)));
  if (finished && margin !== 0) return [Math.sign(margin), margin, 0, 0];
  // After this half there is no field position to carry forward. The next
  // possession at halftime or an overtime toss is the same for either ruling.
  if ((expired && s.period === 2) || finished) return [0, margin, 0, 0];

  const possession = s.offense === side ? 1 : -1;
  // Express the value of preserving a down in yards. Fourth down is costliest:
  // it can force a kick. Longer distance to the sticks reduces either option.
  const downCost = [0, 0, 4, 10, 24][s.down];
  const field = s.yard - downCost - 0.75 * s.toGo;
  let clockValue = 0;
  if (s.clockRunning && (s.period === 2 || s.period >= 4) && s.clock <= 120) {
    // A team protecting a lead values a running clock. In a tie, the side
    // trying to finish the drive values a stoppage. Available timeouts mitigate it.
    const needsTime = margin === 0 ? s.offense : margin < 0 ? side : other(side);
    const lostTime = s.timeouts[needsTime] > 0 ? 3 : Math.min(30, s.clock);
    clockValue = (needsTime === side ? -1 : 1) * lostTime * (1 - s.clock / 180);
  }
  return [0, margin, possession, possession * field + clockValue];
}

export function electPenalty(
  state: GameState,
  event: SnapEvent,
  call: SnapDecision,
  foul: NonNullable<SnapDecision["offeredFoul"]>,
  offense: Starter[],
  defense: Starter[],
  input: GameInput,
): NonNullable<SnapEvent["penalty"]> {
  const benefiting = other(foul.against);
  const project = (disposition: "accepted" | "declined") => {
    const result = copy(state);
    // adjudicate records credits and can change the carrier/recoverer. Neither
    // candidate may leak those changes into the official result or the other trial.
    const trial = { ...event, participants: { ...event.participants }, credits: [], evidence: [] };
    adjudicate(result, trial, { ...call, penalty: { ...foul, disposition } }, offense, defense, input);
    return penaltyPosition(result, benefiting, !!input.postseason);
  };
  const accept = project("accepted");
  const decline = project("declined");
  const decisive = accept.findIndex((value, i) => value !== decline[i]);
  return {
    ...foul,
    disposition: decisive >= 0 && accept[decisive] > decline[decisive] ? "accepted" : "declined",
  };
}

export function adjudicate(
  s: GameState,
  e: SnapEvent,
  call: SnapDecision,
  of: Starter[],
  df: Starter[],
  input: GameInput,
) {
  const wasRunning = s.clockRunning;
  const setup = e.before.clock - s.clock;
  rulePlay(s, e, call, of, df, input);
  if ((input.rulesVersion ?? 1) >= 5) finishClock(input, s, e, call, wasRunning, setup);
}

// Whole-yard enforcement for DH Pro 5. The accepted alternative must make
// exactly the same spot, down and score changes during the election as on film.
function enforce(s: GameState, e: SnapEvent, call: SnapDecision, input: GameInput, pending: boolean, deadBall: boolean) {
  const pen = e.penalty!;
  const side = s.offense;
  const opp = other(side);
  const start = s.yard;
  const againstOffense = pen.against === side;
  const grounding = pen.name === "Intentional grounding";
  e.outcome = "penalty";
  s.untimed =
    (pending && deadBall) ||
    (!s.clock && !deadBall && endsHalf(s, input) && (pen.disposition === "offsetting" || !againstOffense));
  if (pen.disposition === "offsetting") {
    e.commentary = pen.name + ". Offsetting fouls. Replay the down.";
    return;
  }

  const foul = Math.round(pen.spot ?? start);
  const hold = pen.name === "Offensive holding";
  add(e, pen.against, null, "penalties");
  if (againstOffense && foul <= 0 && (hold || grounding)) {
    pen.yards = 0;
    completedDrive(s, side);
    award(e, s, opp, 2);
    add(e, opp, null, "safeties");
    add(e, opp, null, "pointsScored", 2);
    kickoff(s, side, true);
    if (s.period >= 5) s.phase = "final";
    e.commentary = pen.name + " in the end zone. Safety.";
    return;
  }
  const runEnd = ["run", "scramble", "complete"].includes(call.outcome)
    ? start + Math.round(call.yards ?? 0)
    : start;
  const from = hold ? Math.max(start, Math.min(runEnd, foul)) : start;
  const limit = Math.floor((againstOffense ? from : 100 - from) / 2);
  const distance = Math.min(Math.abs(pen.yards), limit);
  const spot = grounding
    ? Math.min(foul, start - Math.min(10, limit))
    : pen.name === "Pass interference"
      ? (pen.spot ?? start + Math.abs(pen.yards))
      : from + (againstOffense ? -distance : distance);
  s.yard = clamp(Math.round(spot), 1, 99);
  pen.yards = Math.abs(from - s.yard);
  add(e, pen.against, null, "penaltyYards", pen.yards);
  e.commentary = pen.name + ". " + pen.yards + " yards against " + input[pen.against].name + ".";
  if (
    s.yard >= s.lineToGain ||
    (!againstOffense && ["Defensive holding", "Pass interference"].includes(pen.name))
  ) {
    add(e, side, null, "firstDowns");
    if (!againstOffense) add(e, side, null, "firstDownsByPenalty");
    setSeries(s, s.yard);
    e.commentary += " First down.";
  } else {
    s.toGo = s.lineToGain - s.yard;
    if (grounding) {
      if (s.down === 4) {
        completedDrive(s, side);
        possession(s, opp, 100 - s.yard);
        e.turnover = true;
        winCheck(s);
        e.commentary += " Turnover on downs.";
      } else {
        s.down++;
        e.commentary += " Loss of down.";
      }
    }
  }
}

function rulePlay(
  s: GameState,
  e: SnapEvent,
  call: SnapDecision,
  of: Starter[],
  df: Starter[],
  input: GameInput,
) {
  const b = e.before,
    side = b.offense,
    opp = other(side),
    x = e.participants;
  const play = call.outcome;
  e.outcome = play;
  e.penalty = call.penalty ? { ...call.penalty } : null;
  const start = s.yard,
    goal = s.lineToGain,
    previouslyRunning = s.clockRunning;
  const onside =
    (input.rulesVersion ?? 1) >= 5 && play === "onside"
      ? onsideRuling(call, start, of[6].id, df[8].id)
      : undefined;
  const presnap =
    (input.rulesVersion ?? 1) >= 5 &&
    play === "penalty" &&
    ["False start", "Neutral zone infraction", "Delay of game", "Offside"].includes(e.penalty?.name ?? "");
  s.clock = Math.max(0, s.clock - (presnap ? 0 : (onside?.liveSeconds ?? call.seconds ?? 6)));
  const pending = s.untimed;
  s.untimed = false;
  const stopOutside =
    call.outOfBounds && ((s.period === 2 && s.clock <= 120) || (s.period >= 4 && s.clock <= 300));
  s.clockRunning = !stopped.has(play) && !stopOutside;
  const idName = (p: string | undefined) => [...of, ...df].find((v) => v.id === p)?.name ?? "The runner";
  const kick = of[0];
  const ret = df[8];
  const kicker = kick.id;
  const returnYards = Math.max(0, Math.round(call.returnYards ?? 0));
  const ground = Math.round(call.yards ?? 0);
  const pen = e.penalty;
  if (pen && pen.disposition !== "declined") {
    if ((input.rulesVersion ?? 1) >= 5) return enforce(s, e, call, input, pending, presnap);
    e.outcome = "penalty";
    if (pen.disposition === "accepted") {
      const attacking = pen.against === side;
      const requested = Math.abs(pen.yards);
      const fromGoal = attacking ? start : 100 - start;
      const enforced =
        pen.name === "Pass interference"
          ? Math.min(requested, 99 - start)
          : requested > fromGoal / 2
            ? Math.max(0, Math.floor(fromGoal / 2))
            : requested;
      s.yard = clamp(start + (attacking ? -enforced : enforced), 1, 99);
      pen.yards = enforced;
      if (
        s.clock <= 60 &&
        s.period % 2 === 0 &&
        e.before.clock > 0 &&
        previouslyRunning &&
        attacking &&
        ["False start", "Delay of game"].includes(pen.name)
      ) {
        if (s.timeouts[side]) {
          s.timeouts[side]--;
          e.evidence.push("Timeout avoids a ten-second runoff.");
        } else {
          s.clock = Math.max(0, s.clock - 10);
          e.evidence.push("Ten-second runoff.");
        }
      }
      add(e, pen.against, null, "penalties");
      add(e, pen.against, null, "penaltyYards", enforced);
      if (
        !attacking &&
        (s.yard >= goal || pen.name === "Defensive holding" || pen.name === "Pass interference")
      )
        setSeries(s, s.yard);
      else s.toGo = goal - s.yard;
    }
    s.untimed = s.clock === 0 && (pen.disposition === "offsetting" || pen.against === opp);
    s.clockRunning = false;
    e.commentary =
      pen.name +
      ". " +
      (pen.disposition === "offsetting"
        ? "Offsetting fouls. Replay the down."
        : pen.yards + " yards against " + input[pen.against].name + ".");
    return;
  }
  function scoreTD(who: Side, kickReturn = false) {
    award(e, s, who, 6);
    s.offense = who;
    s.direction = direction(who, s.period);
    s.phase = "try";
    const margin = s.score[who] - s.score[other(who)];
    const fromTheTwo = shouldKneelOnTry(input, s) || (s.period >= 4 && [-8, -5, -2, 1].includes(margin));
    setSeries(s, fromTheTwo ? 98 : 85);
    // A defensive touchdown before the second overtime opportunity is decisive.
    if (
      s.period >= 5 &&
      ((who !== side && !kickReturn) ||
        (s.otPossessions[other(who)] > 0 && s.score[who] > s.score[other(who)]))
    )
      s.phase = "final";
    if (s.period === 4 && s.clock === 0 && Math.abs(s.score.home - s.score.away) > 2) s.phase = "final";
  }
  function deadReturn(spot: number, who: Side, yards: number, player: string) {
    e.returnYards = Math.min(yards, 100 - spot);
    if (e.returnYards) add(e, who, player, "returnYards", e.returnYards);
    if (spot + e.returnYards >= 100) {
      const kickReturn = play === "kickoff" || play === "freeKick" || play === "onside";
      if (kickReturn) completedDrive(s, who);
      scoreTD(who, kickReturn);
      add(e, who, player, "returnTD");
    } else possession(s, who, spot + e.returnYards);
  }
  function scrimmageChange(dead: number, advance: number, player: string) {
    e.turnover = true;
    completedDrive(s, side);
    e.participants.returner = player;
    if (dead >= 100) {
      possession(s, opp, 20);
    } else deadReturn(100 - dead, opp, advance, player);
    winCheck(s);
  }
  e.counted = true;
  // Count an actual opportunity even when the first snap here is a giveaway
  // or a field goal. The old post-play check below remains for frozen games.
  if ((input.rulesVersion ?? 1) >= 5 && isRedZoneSnap(e) && s.redZoneDrive !== s.drive) {
    add(e, side, null, "redZoneTrips");
    s.redZoneDrive = s.drive;
  }
  for (const player of of) add(e, side, player.id, "snaps");
  for (const player of df) add(e, opp, player.id, "snaps");
  if (play === "kickoff" || play === "freeKick" || play === "onside") {
    e.participants = { kicker, returner: ret.id };
    e.offenseConcept = play === "onside" ? "Declared onside" : "Free kick";
    if (play === "kickoff" && (input.rulesVersion ?? 1) >= 4) e.offenseConcept = "Kickoff";
    e.defenseConcept = "Return team";
    e.yards = ground;
    if (onside) {
      e.geometry = { onside };
      e.participants.firstToucher = onside.firstToucher;
      e.participants.recoverer = onside.recoverer;
      if (call.made) delete e.participants.returner;
      const retained = call.made && !onside.illegalTouch;
      possession(s, retained ? side : opp, retained ? onside.recoveryYard : 100 - onside.recoveryYard);
      e.commentary = onside.illegalTouch
        ? "Touched by the kicking team short of ten yards. " + input[opp].name + " takes over at the spot."
        : (onside.muffed ? idName(onside.firstToucher) + " muffs the kick. " : "") +
          idName(onside.recoverer) +
          " recovers the onside kick for " +
          input[s.offense].name +
          ".";
      e.evidence.push(
        "First touch at the kicking team's " + onside.firstTouchYard + " · " + onside.liveSeconds + "s live.",
      );
    } else if (play === "onside" && call.made) {
      possession(s, side, start + ground);
      e.commentary = "Declared onside kick recovered by " + input[side].name + ".";
    } else if (call.touchback) {
      const spot = call.touchbackSpot ?? 35;
      possession(s, opp, spot);
      e.commentary = "Touchback. " + input[opp].name + " ball at the " + spot + ".";
    } else {
      deadReturn(clamp(100 - start - ground, 0, 99), opp, returnYards, ret.id);
      e.commentary = idName(ret.id) + " returns the kick " + e.returnYards + " yards.";
    }
    if (play === "onside" && call.made && !onside?.illegalTouch && s.period >= 5) {
      completedDrive(s, opp);
      winCheck(s);
    }
    return;
  }
  if (play === "extraPoint" || play === "twoPoint") {
    e.participants = play === "extraPoint" ? { kicker } : { qb: of[0].id, runner: of[10].id };
    if (play === "extraPoint" && (input.rulesVersion ?? 1) >= 5) e.participants.holder = of[10].id;
    if (call.kneelTry) {
      e.participants = { qb: of[0].id, runner: of[0].id };
      e.offenseConcept = "Try kneel";
      e.defenseConcept = "Goal line";
      add(e, side, null, "twoPointAttempts");
      s.phase = "final";
      s.clockRunning = false;
      e.commentary = input[side].name + " takes a knee on the try. Final whistle.";
      return;
    }
    e.offenseConcept = play === "extraPoint" ? "Point after" : "Two-point try";
    e.defenseConcept = "Goal line";
    add(
      e,
      side,
      play === "extraPoint" ? kicker : null,
      play === "extraPoint" ? "extraPointsAttempted" : "twoPointAttempts",
    );
    if (call.made) {
      award(e, s, side, play === "extraPoint" ? 1 : 2);
      add(
        e,
        side,
        play === "extraPoint" ? kicker : null,
        play === "extraPoint" ? "extraPointsMade" : "twoPointMade",
      );
    }
    e.commentary = play === "extraPoint" ? "Extra point " : "Two-point try ";
    e.commentary += call.made ? "is good." : "is unsuccessful.";
    if (call.defensiveTryReturn) {
      award(e, s, opp, 2);
      e.participants.returner = ret.id;
      add(e, opp, ret.id, "defensiveConversions");
      e.commentary += " The defense returns the ball for two points.";
    }
    kickoff(s, side);
    winCheck(s);
    return;
  }
  if (play === "punt" || play === "fieldGoal" || play === "missedFieldGoal" || play === "blockedKick") {
    completedDrive(s, side);
    e.participants = { kicker, returner: ret.id };
    const punt = play === "punt" || ((input.rulesVersion ?? 1) >= 4 && call.kicked === "punt");
    if ((input.rulesVersion ?? 1) >= 5) {
      if (!punt) e.participants.holder = of[10].id;
      if (play !== "blockedKick" && (!punt || call.touchback || call.fielding === "downed"))
        delete e.participants.returner;
      if (play === "punt" && call.fielding === "downed") e.participants.downer = of[6].id;
    }
    e.offenseConcept = punt ? "Punt" : "Field goal";
    e.defenseConcept = "Kick pressure";
    if (play === "fieldGoal" || play === "missedFieldGoal") {
      const length = 117 - start;
      add(e, side, kicker, "fieldGoalsAttempted");
      if (play === "fieldGoal") {
        award(e, s, side, 3);
        add(e, side, kicker, "fieldGoalsMade");
        kickoff(s, side);
      } else possession(s, opp, Math.max(20, 107 - start));
      e.commentary =
        idName(kicker) +
        " from " +
        length +
        " yards. " +
        (play === "fieldGoal" ? "The kick is good." : "The kick misses.");
    } else if (play === "punt") {
      e.yards = Math.min(ground, 100 - start);
      add(e, side, kicker, "punts");
      add(e, side, kicker, "puntYards", e.yards);
      if (
        (input.rulesVersion ?? 1) >= 5 &&
        call.muffed &&
        !call.touchback &&
        call.fielding !== "downed" &&
        call.fielding !== "touchback" &&
        ground > 0 &&
        start + ground < 100
      ) {
        // The receiving player touched but never controlled the kick. Model
        // a recovery on the spot with no return or offensive scrimmage play.
        const recoveredBy = call.lost ? side : opp;
        const player = call.lost ? of[6].id : ret.id;
        e.participants.muffer = ret.id;
        e.participants.recoverer = player;
        e.turnover = !!call.lost;
        add(e, opp, ret.id, "fumbles");
        if (call.lost) {
          add(e, opp, ret.id, "fumblesLost");
          // A receiving-team touch on a punt beyond the line gives them
          // their overtime opportunity even without securing the ball.
          completedDrive(s, opp);
        }
        add(e, recoveredBy, player, "fumbleRecoveries");
        possession(s, recoveredBy, call.lost ? start + ground : 100 - start - ground);
        e.commentary =
          idName(ret.id) +
          " muffs the punt. " +
          (call.lost
            ? idName(player) + " recovers for " + input[side].name + "."
            : "The returner falls on it.");
        winCheck(s);
        return;
      }
      if (call.touchback || start + ground >= 100) possession(s, opp, 20);
      else deadReturn(100 - start - ground, opp, returnYards, ret.id);
      e.commentary =
        idName(kicker) +
        " punts " +
        e.yards +
        " yards. " +
        (call.touchback
          ? "Touchback."
          : call.fielding === "fair catch"
            ? "Fair catch."
            : call.fielding === "downed"
              ? "Downed by the coverage unit."
              : e.returnYards + " on the return.");
    } else {
      e.yards = ground;
      add(e, side, kicker, call.kicked === "punt" ? "punts" : "fieldGoalsAttempted");
      add(e, opp, df[2].id, "blockedKicks");
      e.participants.recoverer = ret.id;
      deadReturn(clamp(100 - start - ground, 0, 100), opp, returnYards, ret.id);
      e.commentary = "Kick blocked. " + idName(ret.id) + " recovers.";
    }
    winCheck(s);
    return;
  }
  if ((input.rulesVersion ?? 1) >= 4 && (play === "kneel" || play === "spike")) {
    e.offenseConcept = play === "kneel" ? "Kneel" : "Spike";
    e.defenseConcept = play === "kneel" ? "Victory defense" : "Clock defense";
  }
  s.snaps[side]++;
  add(e, side, null, "plays");
  const net = clamp(ground, -start, 100 - start);
  let dead = start + net;
  e.yards = net;
  e.airYards = call.airYards ?? 0;
  const basis = play === "fumble" ? (call.basis ?? "run") : play;
  const completed = basis === "complete",
    groundPlay = basis === "run" || basis === "scramble" || basis === "kneel";
  if (play === "fumble" && (basis === "sack" || basis === "scramble")) x.runner = x.qb;
  if (play === "fumble" && completed) x.runner = x.target;
  if (passing.has(basis) || basis === "sack" || basis === "scramble") {
    s.dropbacks[side]++;
    add(e, side, x.qb, "dropbacks");
  }
  if (e.pressureTime !== null) add(e, opp, x.rusher, "pressures");
  if (basis === "sack" || x.hitter) add(e, opp, x.hitter ?? x.rusher, "qbHits");
  if (play === "incomplete" && x.deflector) add(e, opp, x.deflector, "passBreakups");
  const loosePitch = e.geometry?.pass?.direction === "backward" && x.runner === x.qb;
  if (play === "fumble" && !loosePitch)
    add(e, opp, basis === "sack" ? x.rusher : x.tackler, "forcedFumbles");
  if (passing.has(basis)) {
    add(e, side, x.qb, "passAttempts");
    if (completed || basis === "incomplete" || basis === "interception") {
      add(e, side, x.target, "targets");
      add(e, side, x.target, "airYards", e.airYards);
    }
    if (completed) {
      e.airYards = Math.min(net, e.airYards);
      e.yac = net - e.airYards;
      add(e, side, x.qb, "completions");
      add(e, side, x.qb, "passYards", net);
      add(e, side, x.target, "receptions");
      add(e, side, x.target, "receivingYards", net);
      add(e, side, x.target, "yac", e.yac);
    }
  } else if (basis === "sack") {
    add(e, side, x.qb, "sacksTaken");
    add(e, side, x.qb, "sackYards", -net);
    add(e, opp, x.rusher, "sacks");
  } else if (groundPlay) {
    if (play === "kneel" || play === "scramble") x.runner = x.qb;
    add(e, side, x.runner, "rushAttempts");
    add(e, side, x.runner, "rushYards", net);
    if (basis === "scramble") s.scrambles[side]++;
  }
  if (b.down >= 3) add(e, side, null, b.down === 3 ? "thirdDownAttempts" : "fourthDownAttempts");
  if (play === "interception" || (play === "fumble" && call.lost)) {
    // The defender at the strip can secure the loose ball. Keep the historical
    // recovery assignment when replaying games frozen under the first ruleset.
    const player =
      play === "fumble" && (input.rulesVersion ?? 1) >= 2
        ? basis === "sack"
          ? x.rusher
          : x.tackler
        : (x.interceptor ?? df[7].id);
    if (play === "interception") {
      x.interceptor = player;
      add(e, side, x.qb, "interceptionsThrown");
      add(e, opp, player, "interceptions");
    } else {
      x.recoverer = player;
      add(e, opp, player, "fumbleRecoveries");
      add(e, side, x.runner, "fumbles");
      add(e, side, x.runner, "fumblesLost");
    }
    scrimmageChange(dead, returnYards, player);
    e.commentary =
      idName(player) +
      (play === "interception" ? " intercepts" : " recovers the fumble") +
      " and returns it " +
      e.returnYards +
      " yards.";
    return;
  }
  if (play === "fumble") {
    add(e, side, x.runner, "fumbles");
    x.recoverer = x.runner;
    if ((input.rulesVersion ?? 1) >= 5) {
      if (call.recoveryId && of.some((p) => p.id === call.recoveryId)) x.recoverer = call.recoveryId;
      // A teammate's recovery is dead at the fumble spot on fourth down
      // or after the two-minute warning. A backward recovery still costs yards.
      const restricted =
        x.recoverer !== x.runner &&
        (b.down === 4 || (endsHalf(s, input) && (s.warnings.includes(s.period) || b.clock <= 120)));
      const gain = Math.round(call.advance ?? 0);
      const extra = clamp(restricted || call.outOfBounds ? Math.min(0, gain) : gain, -dead, 100 - dead);
      if (extra) {
        add(e, side, x.recoverer, "fumbleRecoveryYards", extra);
        e.yards += extra;
        dead += extra;
      }
      if (restricted && gain > 0)
        e.evidence.push("Only the fumbling player could advance. Back to the spot.");
    }
    add(e, side, x.recoverer, "fumbleRecoveries");
  }
  if ((groundPlay || completed || basis === "sack") && dead > 0 && dead < 100 && !call.outOfBounds) {
    const tackler = basis === "sack" ? x.rusher : x.tackler;
    add(e, opp, tackler, "tackles");
    if (net < 0 && basis !== "kneel") add(e, opp, tackler, "tacklesForLoss");
    if (x.assist) add(e, opp, x.assist, "assists");
  }
  if (dead >= goal) {
    add(e, side, null, "firstDowns");
    if (b.down >= 3) add(e, side, null, b.down === 3 ? "thirdDownConversions" : "fourthDownConversions");
  }
  if ((input.rulesVersion ?? 1) < 5 && Math.max(start, dead) >= 80 && s.redZoneDrive !== s.drive) {
    add(e, side, null, "redZoneTrips");
    s.redZoneDrive = s.drive;
  }
  if (dead >= 100) {
    completedDrive(s, side);
    scoreTD(side);
    if (play === "fumble" && e.yards !== net) {
      add(e, side, x.recoverer, "fumbleRecoveryTD");
    } else if (completed) {
      add(e, side, x.qb, "passingTD");
      add(e, side, x.target, "receivingTD");
    } else add(e, side, x.runner, "rushingTD");
  } else if (dead <= 0) {
    completedDrive(s, side);
    award(e, s, opp, 2);
    add(e, opp, x.tackler, "safeties");
    kickoff(s, side, true);
    if (s.period >= 5) s.phase = "final";
  } else if (dead >= goal) setSeries(s, dead);
  else if (s.down === 4) {
    completedDrive(s, side);
    possession(s, opp, 100 - dead);
    e.turnover = true;
    winCheck(s);
  } else {
    s.down++;
    s.yard = dead;
    s.toGo = goal - dead;
  }
  if (completed) e.commentary = idName(x.qb) + " finds " + idName(x.target) + " for " + net + " yards.";
  else if (passing.has(play))
    e.commentary =
      play === "throwaway"
        ? "The quarterback throws it away."
        : play === "spike"
          ? "The quarterback spikes the ball."
          : "The pass falls incomplete.";
  else if (play === "sack")
    e.commentary = idName(x.rusher) + " sacks " + idName(x.qb) + " for a loss of " + -net + ".";
  else
    e.commentary =
      idName(x.runner) +
      (play === "kneel" ? " kneels" : play === "scramble" ? " scrambles" : " carries") +
      " for " +
      net +
      " yards.";
  if (play === "fumble" && (input.rulesVersion ?? 1) >= 5) {
    e.commentary +=
      " " +
      idName(x.recoverer) +
      " recovers the fumble" +
      (e.yards > net ? " and adds " + (e.yards - net) + " yards." : ".");
  }
  if (e.points) e.commentary += e.points === 6 ? " Touchdown, " + input[side].name + "!" : " Safety.";
  else if (e.turnover) e.commentary += " Turnover on downs.";
  if (call.outOfBounds) e.commentary += " Out of bounds.";
  if (pen?.disposition === "declined") e.commentary += " " + pen.name + " declined.";
}
