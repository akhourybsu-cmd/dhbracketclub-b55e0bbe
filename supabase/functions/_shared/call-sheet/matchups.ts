// Ruleset 2. Resolve football contests on the two installed diagrams. Ratings
// shift a distribution; the score, team identity and chosen winner never enter it.
import { protectionContest } from "./rushLane.ts";
import { defSlots, isRoute, offSlots, skill } from "./book.ts";
import type { Assignment, Play, SkillName } from "./book.ts";
import type { GameState, Point, SnapEvent } from "./engineTypes.ts";
import { clamp, integer, other, stream } from "./state.ts";
import type { GameInput, SnapDecision, Starter } from "./state.ts";

import { assignCoverage, carryLeverage, carrySeconds, extraProtection, manDistance, openField, pocketTravel, setupTime } from "./leverage.ts";
import { catchWindow, releaseSpot, routeShape, runLandmarks } from "./spatialGeometry.ts";

const slotIndex: Record<string, number> = Object.fromEntries([
  ...offSlots.map((s, i) => [s, i]),
  ...defSlots.map((s, i) => [s, i]),
]);
const logistic = (logOdds: number) => 1 / (1 + Math.exp(-clamp(logOdds, -5, 5)));
const ratingEdge = (a: number, b: number) => clamp(a - b, -24, 24);
const athlete = (unit: Starter[], a: Assignment) => unit[slotIndex[a.slot]];
const endpoint = (a: Assignment) => a.x + a.breakX;
const aligned = (x: number, lane: number) => 1 / (1 + Math.abs(x - lane) * 0.18);

function average(
  unit: Starter[],
  assignments: Assignment[],
  key: SkillName,
  weight: (a: Assignment) => number,
) {
  let total = 0,
    weights = 0;
  for (const a of assignments) {
    const w = weight(a);
    total += w * skill(athlete(unit, a), key);
    weights += w;
  }
  return total / weights;
}

function bestAssignment(assignments: Assignment[], grade: (a: Assignment) => number) {
  let best = assignments[0],
    highest = -Infinity;
  for (const a of assignments) {
    const value = grade(a);
    if (value > highest || (value === highest && slotIndex[a.slot] < slotIndex[best.slot])) {
      highest = value;
      best = a;
    }
  }
  return best;
}

interface Context {
  input: GameInput;
  s: GameState;
  e: SnapEvent;
  attack: Play;
  coverage: Play;
  off: Starter[];
  def: Starter[];
  preparation: number;
  anticipation: number;
}

interface Resolution {
  call: SnapDecision;
  target?: Starter;
  throwTime?: number;
  contactYards?: number;
}

function run(c: Context): Resolution {
  const { s, e, attack, coverage, off, def } = c;
  const rolls = stream(s.hash, s.seq, 51);
  const carry = attack.assignments.find((a) => a.task === "carry")!;
  const back = athlete(off, carry);
  const gap = endpoint(carry);
  const v5 = (c.input.rulesVersion ?? 1) >= 5;
  const blockers = attack.assignments.filter((a) => ["snap", "block", "pull", "lead"].includes(a.task));
  const front = coverage.assignments.filter(
    (a) => a.task === "rush" || a.task === "fit" || a.task === "contain",
  );
  const runSupport = coverage.assignments.filter((a) => a.task !== "rush");
  const blockWeight = (a: Assignment) =>
    aligned(endpoint(a), gap) * (a.y < -2 && a.task !== "lead" ? 0.5 : 1);
  const frontWeight = (a: Assignment) => aligned(endpoint(a), gap) * (a.task === "fit" ? 1.3 : 1);
  const blocker = athlete(off, bestAssignment(blockers, blockWeight));
  const penetrator = athlete(def, bestAssignment(front, frontWeight));
  // Inside fits, outside contain and a puller crossing into the chosen gap
  // affect the line of scrimmage before open-field speed is considered.
  const support = front.reduce(
    (n, a) =>
      n + (a.task === "fit" || (a.task === "contain" && Math.abs(gap) >= 5) ? aligned(endpoint(a), gap) : 0),
    0,
  );
  const lead = blockers.reduce(
    (n, a) => n + (a.task === "pull" || a.task === "lead" ? aligned(endpoint(a), gap) : 0),
    0,
  );
  const packed = coverage.assignments.filter((a) => a.y <= 5 && Math.abs(a.x - gap) <= 8).length;
  const line = ratingEdge(
    average(off, blockers, "runBlock", blockWeight),
    average(def, front, "tackle", frontWeight),
  );
  const spatial = (c.input.rulesVersion ?? 1) >= 4;
  const motionBlock = spatial ? attack.assignments.find((a) => a.slot === attack.motion && a.task === "block") : undefined;
  // A moving perimeter blocker can reach a near-side fit, but gives up backside leverage.
  const motionLead = motionBlock
    ? (aligned(motionBlock.x, gap) - aligned(motionBlock.x - 4 * attack.direction, gap)) * 0.65
    : 0;
  const leverage = clamp(
    line * 0.017 +
      c.preparation + motionLead + (v5 ? carryLeverage(attack, carry, lead) : 0) +
      Math.min(lead, 2) * 0.16 -
      Math.min(support, 3) * 0.25 -
      (packed - 5) * 0.082,
    -1.45,
    1.45,
  );
  const stuff = rolls() < logistic(-1.25 - leverage);
  const contactYards = stuff ? integer(rolls, -4, 0) : integer(rolls, 0, 5);
  if (spatial) e.geometry = { run: runLandmarks(carry, contactYards, s) };
  const pursuer = athlete(
    def,
    bestAssignment(
      runSupport.length ? runSupport : front,
      (a) => aligned(a.x, gap) + rolls() * 0.72 + (a.task === "fit" ? 0.2 : 0),
    ),
  );
  const tackler = stuff ? penetrator : pursuer;
  const speedEdge = ratingEdge(skill(back, "movement"), skill(tackler, "tackle"));
  const breaksFree = !stuff && rolls() < logistic(-2.53 + leverage * 0.5 + speedEdge * 0.021);
  const extra = !breaksFree
    ? integer(rolls, 0, 3)
    : v5
      ? openField(s, gap, speedEdge, runSupport, rolls)
      : rolls() < 0.15
        ? integer(rolls, 23, 64)
        : integer(rolls, 7, 18);
  Object.assign(e.participants, {
    runner: back.id,
    rusher: penetrator.id,
    blocker: blocker.id,
    tackler: tackler.id,
  });
  e.evidence.push(
    blocker.name + (stuff ? " lost the gap to " : " opened a lane against ") + penetrator.name + ".",
    back.name + " reached first contact at " + (contactYards > 0 ? "+" : "") + contactYards + " yards.",
  );
  return {
    call: {
      outcome: "run",
      yards: contactYards + extra,
      seconds: v5
        ? carrySeconds(s, [carry.y, carry.x], gap, contactYards + extra, skill(back, "movement"), 3.1 + rolls() * 2)
        : integer(rolls, 4, 8),
      outOfBounds: rolls() < (Math.abs(gap) > 6 ? 0.16 : 0.065),
    },
    contactYards,
  };
}

// Distance to the catch window, in field yards. Man coverage follows the
// release. A zone defender works from the depth and width the coach assigned.
function coverageDistance(a: Assignment, route: Assignment, depth: number) {
  if (a.task === "man") return Math.abs(a.x - route.x) * 0.64 + Math.max(0, a.y - 7) * 0.3;
  const dx = Math.abs(endpoint(a) - endpoint(route));
  const dy = Math.abs(a.y + a.depth - depth);
  return dx * 0.59 + dy * 0.77 + (a.task === "spy" || a.task === "fit" || a.task === "contain" ? 6 : 0);
}

function pass(c: Context): Resolution {
  const { input, s, e, attack, coverage, off, def } = c;
  const pocket = stream(s.hash, s.seq, 52),
    reads = stream(s.hash, s.seq, 53);
  const finish = stream(s.hash, s.seq, 54),
    advance = stream(s.hash, s.seq, 55);
  const qb = off[0];
  const v5 = (input.rulesVersion ?? 1) >= 5;
  const drop = attack.assignments.find((a) => a.slot === "QB")!;
  const launch = v5 && releaseSpot(drop, s);
  const rush = coverage.assignments.filter((a) => a.task === "rush");
  const blockers = attack.assignments.filter((a) => a.task === "protect" || a.task === "snap");
  const defenders = coverage.assignments.filter((a) => a.task !== "rush");
  const spy = defenders.find((a) => a.task === "spy");
  const rushGrades = new Map<Assignment, ReturnType<typeof protectionContest>>();
  if ((input.rulesVersion ?? 1) >= 4) {
    for (const a of rush) rushGrades.set(a, protectionContest(a, blockers));
  }
  const pickups = launch && extraProtection(rush, blockers, launch);
  const rushLane = bestAssignment(
    rush,
    (a) => pocket() + (skill(athlete(def, a), "rush") - 75) * 0.012 - Math.max(0, a.y - 2) * 0.035
      - ((rushGrades.get(a)?.delay ?? 0) + (launch ? pocketTravel(a, launch) : 0)) * 0.55,
  );
  const matchup = rushGrades.get(rushLane);
  const blocker = matchup?.blocker ?? bestAssignment(blockers, (a) => aligned(a.x, rushLane.x));
  const rusher = athlete(def, rushLane);
  e.participants.rusher = rusher.id;
  const engaged = !matchup || matchup.engaged;
  if (engaged) e.participants.blocker = athlete(off, blocker).id;
  const line = v5 ? blockers.filter((a) => a.slot !== "Y" && a.slot !== "B") : blockers;
  const blockGrade = average(off, line, "passBlock", (a) =>
    a.slot === "Y" || a.slot === "B" ? 0.55 : 1,
  );
  const rushGrade = average(def, rush, "rush", () => 1);
  const protection =
    0.66 * ratingEdge(blockGrade, rushGrade) +
    (engaged ? 0.34 * ratingEdge(skill(athlete(off, blocker), "passBlock"), skill(rusher, "rush")) : 0);
  // A chip buys a little space. Picking up an overload also neutralizes
  // that extra rush lane. Do not reward a seventh blocker split out wide.
  let helpTime = 0;
  if (pickups) {
    for (const [lane, helper] of pickups) {
      const overload = rush.length > 4 && !["LE", "RE", "T", "N"].includes(lane.slot);
      const grade = ratingEdge(skill(athlete(off, helper), "passBlock"), skill(athlete(def, lane), "rush"));
      helpTime += (overload ? 0.345 : 0.085) * (1 + grade * 0.01);
    }
  }
  const arrival = clamp(
    2.79 +
      (pocket() + pocket() - 1) * 1.68 +
      protection * 0.012 +
      (launch ? 0.053 + helpTime + pocketTravel(rushLane, launch) : (attack.protection - 5) * 0.39) -
      (rush.length - 4) * 0.27 +
      c.preparation * 0.28 + (matchup?.delay ?? 0),
    1.05,
    5,
  );
  const routes = attack.assignments.filter((a) => isRoute(a.task)).sort((a, b) => a.read - b.read);
  let best = routes[0],
    cover = defenders[0],
    bestScore = -Infinity,
    selectedWindow = 0;
  const fieldLeft = 100 - s.yard;
  const fake =
    attack.family === "play action" &&
    s.lastFamilies[s.offense].filter((family) => RUN_FAMILIES.has(family) || family.startsWith("custom run:"))
      .length >= 2
      ? 0.18
      : 0;
  const spatial = (input.rulesVersion ?? 1) >= 4;
  const variation = spatial ? integer(finish, -3, 3) : 0;
  let targetPath: Point[] | undefined;
  let targetReady = 0, bracket = 0;
  let helper: Assignment | undefined;
  // For v5 compare all route windows before assigning each coverage player.
  const windows = routes.map((route) => {
    const shape = spatial ? routeShape(route, s) : undefined;
    const path = shape && catchWindow(shape, arrival, variation);
    const catchAt = path?.[path.length - 1];
    const depth = catchAt ? catchAt[1] : clamp(route.y + route.depth, -4, fieldLeft + 8);
    // Zones guard the throw window, which can be on the stem before the drawn break.
    // A trailing man defender has to plant and redirect with the receiver.
    const windowRoute = catchAt ? { ...route, breakX: catchAt[2] - route.x } : route;
    const changeOfDirection = shape && path && path.length > 2 ? shape.turn * 2.5 : 0;
    const windowDistance = (a: Assignment) => v5 && a.task === "man"
      ? manDistance(a, windowRoute, depth, changeOfDirection)
      : coverageDistance(a, windowRoute, depth) + (a.task === "man" ? changeOfDirection : 0);
    return { route: windowRoute, shape, path, catchAt, depth, windowDistance,
      distance: v5 ? defenders.map(windowDistance) : [] };
  });
  const matches = v5 ? assignCoverage(windows, defenders) : undefined;
  for (let i = 0; i < routes.length; i++) {
    const route = routes[i];
    const { shape, path, catchAt, depth, windowDistance } = windows[i];
    const mark = matches?.[i];
    const defender = mark?.defender ?? bestAssignment(defenders, (a) => -windowDistance(a));
    const db = athlete(def, defender),
      receiver = athlete(off, route);
    const window = clamp((windowDistance(defender) - 5) / 7, -0.8, 1.25);
    const coverSkill = defender.task === "man" ? "manCoverage" : "zoneCoverage";
    const breakEdge = ratingEdge(skill(receiver, "routeBreak"), skill(db, coverSkill));
    const release = shape?.ready ?? (1.25 + Math.max(0, depth) * 0.068 + Math.abs(route.breakX) * 0.025);
    const sticks = s.down >= 3 ? Math.min(depth - s.toGo, 0) * 0.043 : 0;
    const jam =
      defender.task === "man" && defender.y <= 2
        ? (depth < 9 ? -0.2 : 0.05) + ratingEdge(skill(receiver, "release"), skill(db, "manCoverage")) * 0.011
        : 0;
    const underneath = spy && depth < 10 ? 0.46 * aligned(catchAt?.[2] ?? endpoint(route), spy.x) : 0;
    const credit =
      window - (mark?.help ?? 0) * 0.85 +
      breakEdge * 0.016 +
      jam +
      underneath +
      (attack.motion === route.slot ? 0.15 : 0) +
      fake +
      (coverage.shell === "quarters" && depth >= 15 ? -0.18 : 0);
    const score =
      credit +
      (reads() - 0.5) * 1.55 -
      (route.read - 1) * 0.15 -
      Math.max(0, release - arrival) * 1.2 +
      sticks +
      clamp(depth, -4, 10) * 0.06 +
      clamp(depth - 10, 0, 8) * 0.017;
    if (score > bestScore) {
      best = route;
      cover = defender;
      bestScore = score;
      selectedWindow = credit;
      targetPath = path;
      targetReady = release;
      bracket = mark?.help ?? 0;
      helper = mark?.helper;
    }
  }
  const target = athlete(off, best),
    defender = athlete(def, cover);
  Object.assign(e.participants, { target: target.id, cover: defender.id, tackler: defender.id });
  const catchAt = targetPath?.[targetPath.length - 1];
  const depth = catchAt
    ? Math.round(catchAt[1])
    : Math.round(clamp((best.y + best.depth) * 0.88 + integer(finish, -3, 3), -4, fieldLeft));
  if (helper) e.participants.bracket = athlete(def, helper).id;
  const anticipation = c.anticipation * clamp((skill(defender, "recognition") - 35) / 45, 0.65, 1.3);
  const throwTime = clamp(
    (spatial ? targetReady + 0.12 : 1.36 + Math.max(0, depth) * 0.082) +
      (v5 ? setupTime(drop, releaseSpot(drop, s, Math.floor(catchAt?.[1] ?? depth))) : 0) +
      (best.read - 1) * 0.115 +
      (spatial ? 0 : Math.abs(best.breakX) * 0.019) +
      (pocket() - 0.5) * 0.44 -
      (skill(qb, "composure") - 75) * 0.009,
    1.05,
    4.7,
  );
  const pressured = arrival < throwTime + 0.16;
  if (pressured) e.pressureTime = Number(arrival.toFixed(2));
  const rushRisk = pressured
    ? clamp(0.24 + (throwTime - arrival) * 0.2 - (skill(qb, "composure") - 75) * 0.003, 0.15, 0.58)
    : 0.023;
  const roll = finish();
  let call: SnapDecision;
  if (roll < rushRisk * 0.5) {
    call = { outcome: "sack", yards: -integer(advance, 3, 11), seconds: integer(advance, 4, 8) };
    e.participants.tackler = rusher.id;
  } else if (roll < rushRisk * (spy ? 0.61 : 0.84)) {
    const speed = skill(qb, "movement");
    const edge = ratingEdge(speed, skill(spy ? athlete(def, spy) : rusher, "tackle"));
    const away = -Math.sign(endpoint(rushLane)) || attack.direction;
    const exit = away * 6;
    const escape = v5 && advance() < logistic(-2.3 + edge * 0.023 - (spy ? 0.85 : 0));
    const yards = escape ? 4 + openField(s, exit, edge, defenders, advance)
      : integer(advance, spy ? 0 : 2, spy ? 7 : 15);
    call = {
      outcome: "scramble", yards,
      seconds: launch
        ? carrySeconds(s, launch, exit, yards, speed, throwTime + 1 + advance() * 1.5)
        : integer(advance, 5, 10),
      outOfBounds: advance() < 0.21,
    };
    e.participants.runner = qb.id;
    e.participants.tackler = spy ? athlete(def, spy).id : rusher.id;
  } else if (roll < rushRisk) {
    call = { outcome: "throwaway", seconds: integer(advance, 4, 7) };
  } else {
    const accuracy = skill(qb, depth > 14 ? "deepAccuracy" : "shortAccuracy");
    const shortField = fieldLeft < 15 ? (15 - fieldLeft) * 0.016 : 0;
    // A receiver slipping behind the line has space where the rush has
    // vacated, but a short throw against a light rush can be trapped.
    const screen = v5 && best.task === "screen" && depth < 0;
    const cushion = screen ? clamp(rush.length - 3, 0, 3) : 0;
    const wind = Math.max(0, Math.abs(input.wind ?? 0) - 3);
    const catchLogOdds =
      1.31 -
      Math.max(0, depth) * 0.049 +
      selectedWindow * 0.39 + (screen ? 0.29 : 0) - anticipation * (0.23 + bracket * 0.13 + clamp(depth - 6, 0, 8) * 0.012) +
      (accuracy - 75) * 0.014 +
      (skill(target, "hands") - 75) * 0.009 +
      c.preparation * 0.52 -
      (pressured ? 0.63 : 0) -
      shortField -
      wind * Math.max(0, depth) * 0.0014;
    const pickChance = clamp(
      0.015 +
        Math.max(0, depth - 6) * 0.0011 +
        (pressured ? 0.012 : 0) -
        selectedWindow * 0.004 + anticipation * 0.009 +
        ratingEdge(skill(defender, "recognition"), accuracy) * 0.00035,
      0.004,
      0.085,
    );
    if (finish() < pickChance) {
      call = {
        outcome: "interception",
        yards: depth,
        airYards: depth,
        returnYards: integer(advance, 0, 21),
        seconds: integer(advance, 5, 10),
      };
      e.participants.interceptor = defender.id;
    } else if (finish() < logistic(catchLogOdds)) {
      const burst = ratingEdge(skill(target, "runAfterCatch"), skill(defender, "tackle"));
      const breaksFree = advance() < logistic(-2.78 + selectedWindow * 0.32 + burst * 0.024 - bracket * 0.75 - anticipation * 0.42);
      const lateral = catchAt?.[2] ?? endpoint(best);
      const gain = !breaksFree
        ? integer(advance, 0, 6)
        : v5
          ? openField(s, lateral, burst, defenders, advance)
          : advance() < 0.18
            ? integer(advance, 22, 61)
            : integer(advance, 7, 18);
      const yac = Math.max(
        0,
        Math.round(
          gain +
            Math.max(0, selectedWindow) * 0.85 +
            (screen ? Math.min(10, -depth * 0.83) + cushion * 1.25 : depth < 0 ? 2 : 0) +
            burst * 0.06 - (bracket * 0.8 + anticipation * 0.6),
        ),
      );
      call = {
        outcome: "complete",
        yards: depth + yac,
        airYards: depth,
        seconds: v5
          ? carrySeconds(s, [depth, lateral], lateral, depth + yac, skill(target, "movement"),
            throwTime + 2 + Math.max(0, depth) * 0.045 + advance() * 2)
          : integer(advance, 4, 9),
        outOfBounds: advance() < (Math.abs(catchAt?.[2] ?? endpoint(best)) >= 22 ? 0.59 : 0.1),
      };
    } else {
      call = { outcome: "incomplete", airYards: depth, seconds: integer(advance, 3, 7) };
    }
  }
  if (targetPath && ["complete", "incomplete", "interception"].includes(call.outcome)) {
    e.geometry = { route: targetPath };
  }
  e.evidence.push(
    pressured ? rusher.name + " arrived at " + arrival.toFixed(1) + " s." : qb.name + " had a clean release.",
    target.name + " ran the " + best.task + " against " + defender.name + ".",
  );
  if (v5 && e.geometry?.route) {
    if (helper) e.evidence.push(athlete(def, helper).name + " helped bracket " + target.name + ".");
    if (c.anticipation > 0.4) e.evidence.push("The defense anticipated the repeated pattern.");
  }
  return { call, target, throwTime };
}

const RUN_FAMILIES = new Set([
  "inside zone",
  "outside zone",
  "duo",
  "power",
  "counter",
  "trap",
  "draw",
  "pin pull",
  "custom run",
]);

// Custom calls share a catalogue family. Scout their installed geometry so
// renaming one call cannot erase the tendency or penalize an unrelated call.
export function tendencyFamily(attack: Play, installed = false) {
  if (installed && attack.kind === "pass") {
    // Scout the core pattern independently of labels, mirroring, protection
    // and checkdown edits. The three wide receivers always run their routes.
    const patterns = attack.assignments.filter((a) => ["X", "S", "Z"].includes(a.slot))
      .map((a) => a.task + (a.depth < 8 ? "S" : a.depth < 16 ? "M" : "L"));
    return "pass:" + patterns.sort().join("/");
  }
  if (attack.family === "custom run") {
    const gap = endpoint(attack.assignments.find((a) => a.task === "carry")!);
    return "custom run:" + (gap < -3 ? "left" : gap > 3 ? "right" : "inside");
  }
  if (attack.family === "custom pass") {
    const primary = attack.assignments.find((a) => a.read === 1)!;
    const band = primary.depth < 8 ? "short" : primary.depth < 16 ? "intermediate" : "deep";
    return "custom pass:" + primary.task + ":" + band;
  }
  return attack.family;
}

export function resolveMatchup(
  input: GameInput,
  s: GameState,
  e: SnapEvent,
  attack: Play,
  coverage: Play,
  off: Starter[],
  def: Starter[],
): Resolution {
  const plan = input[s.offense].plan,
    opposing = input[other(s.offense)].plan;
  const fatigue = clamp(s.snaps[s.offense] / 70, 0, 1.5) * (2 - plan.practice.recovery + plan.tempo / 100);
  const v5 = (input.rulesVersion ?? 1) >= 5;
  const look = tendencyFamily(attack, v5);
  const history = s.lastFamilies[s.offense];
  const repeats = history.filter((family) => family === look).length;
  const passLooks = v5 && attack.kind === "pass" ? history.filter((f) => f.startsWith("pass:")).length : 0;
  // A pass-only series lets the rush pin its ears back, even if reads rotate.
  const obviousPass = Math.max(0, passLooks - 6) / 2;
  const preparation =
    (plan.practice.offense - opposing.practice.defense) * 0.065 -
    repeats * (v5 ? 0.05 : 0.07) - fatigue * 0.035 - obviousPass * 0.22;
  // One repeat is a tendency. By the sixth look in eight calls the defense
  // can sit on the break, with recognition affecting the jump on the throw.
  const anticipation = v5 ? clamp((repeats - 1) / 4, 0, 1) : 0;
  const context = { input, s, e, attack, coverage, off, def, preparation, anticipation };
  return attack.kind === "run" ? run(context) : pass(context);
}

/** Only the ball carrier and relevant defender affect ball security after contact. */
export function fumbleRisk(call: SnapDecision, e: SnapEvent, off: Starter[], def: Starter[]) {
  const carrierId =
    call.outcome === "complete"
      ? e.participants.target
      : call.outcome === "sack" || call.outcome === "scramble"
        ? e.participants.qb
        : e.participants.runner;
  const carrier = off.find((p) => p.id === carrierId)!;
  const contact = def.find((p) => p.id === e.participants.tackler)!;
  const base =
    call.outcome === "sack"
      ? 0.08
      : call.outcome === "scramble"
        ? 0.023
        : call.outcome === "complete"
          ? 0.011
          : 0.009;
  return base * clamp(1 + ratingEdge(skill(contact, "tackle"), skill(carrier, "hands")) * 0.015, 0.7, 1.35);
}
