import {
  publicOffenseConcept,
  effectiveCoverage,
  publicDefenseConcept,
  selectCall,
  offSlots,
  defSlots,
  isRoute,
  skill,
} from "./book.ts";
import type { Player, Position, Formation } from "./book.ts";
import type { GameState, SnapEvent } from "./engineTypes.ts";
import type { EngineTeam, GameInput, SnapDecision, Starter } from "./state.ts";
import { initialGame, copy, board, other, stream, clamp, integer } from "./state.ts";
import { flow, adjudicate, electPenalty, shouldKneelOnTry } from "./officiating.ts";
import { creditPlayerWork } from "./playerCredits.ts";
import { nextHash, scrimmageSpot, resolveBoundary, runLandmarks } from "./spatialGeometry.ts";
import { liveFoul, resolveFlight, recoverLooseBall } from "./flight.ts";
import { prepareContacts } from "./filmContacts.ts";
import { canSubstitute, situationalCall, closingPlay, stopForInjury } from "./clock.ts";
import { buildTracking } from "./tracking.ts";
import { chooseKick, headwind, resolveKick } from "./kicking.ts";
import { resolveMatchup, fumbleRisk, tendencyFamily } from "./matchups.ts";
export * from "./engineTypes.ts";
export type { EngineTeam, GameInput, SnapDecision } from "./state.ts";
export { initialGame, ENGINE_VERSION, publicSnap } from "./state.ts";
export { scorebook } from "./scorebook.ts";
const ofPositions: Position[] = ["QB", "OL", "OL", "OL", "OL", "OL", "WR", "WR", "WR", "TE", "RB"];
const dePositions: Position[] = ["DL", "DL", "DL", "DL", "LB", "LB", "LB", "DB", "DB", "DB", "DB"];
const rosterCache = new WeakMap<Player[], Map<Position, Player[]>>();
function chart(team: EngineTeam) {
  let pool = rosterCache.get(team.roster);
  if (!pool) {
    pool = new Map();
    for (const p of team.roster
      .filter((p) => p.active)
      .sort((a, b) => a.depth - b.depth || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))) {
      const arr = pool.get(p.position) ?? [];
      arr.push(p);
      pool.set(p.position, arr);
    }
    rosterCache.set(team.roster, pool);
  }
  return pool;
}

const dressedCache = new WeakMap<Player, Map<string, Starter>>();
function dress(p: Player, slot: string) {
  let options = dressedCache.get(p);
  if (!options) {
    options = new Map();
    dressedCache.set(p, options);
  }
  let starter = options.get(slot);
  if (!starter) {
    starter = { ...p, slot };
    options.set(slot, starter);
  }
  return starter;
}
type Package = Formation | "kick" | "placekick" | "punt" | "return";

const offensiveRoles = [
  "Quarterback",
  "Left tackle",
  "Left guard",
  "Center",
  "Right guard",
  "Right tackle",
  "Split end",
  "Flanker",
  "Slot",
  "Inline end",
  "Feature back",
];
const defensiveRoles = [
  "Left edge",
  "Three-technique",
  "Nose tackle",
  "Right edge",
  "Mike",
  "Will",
  "Sam",
  "Boundary corner",
  "Field corner",
  "Free safety",
  "Strong safety",
];

function packageRoles(offense: boolean, personnel: Package, down: number): (string | undefined)[] {
  if (personnel === "return" || personnel === "kick" || personnel === "punt" || personnel === "placekick") {
    const specialists: string[] = [];
    if (personnel === "return") specialists[8] = "Returner";
    else if (personnel === "placekick") specialists[10] = "Holder";
    else specialists[6] = "Gunner";
    return specialists;
  }
  const roles: (string | undefined)[] = [...(offense ? offensiveRoles : defensiveRoles)];
  if (offense) {
    if (down === 3) roles[10] = "Third-down back";
    if (personnel === "Heavy I") roles[8] = "Fullback";
    if (personnel === "Under center") roles[8] = "Move end";
    if (personnel === "Spread") roles[9] = undefined; // fourth receiver by depth
  } else {
    if (personnel === "Nickel" || personnel === "Dime") roles[6] = "Nickel";
    if (personnel === "Dime") roles[5] = "Dime";
    if (personnel === "Goal line") roles[5] = undefined; // fifth defensive lineman
  }
  return roles;
}
function kickPackage(kind: string, useRoles: boolean): Package {
  if (kind === "punt") return "punt";
  if (useRoles && ["extraPoint", "fieldGoal", "missedFieldGoal"].includes(kind)) return "placekick";
  return "kick";
}

const emergencyPositions: Partial<Record<Position, Position[]>> = {
  K: ["P", "QB"],
  P: ["K", "QB"],
  LS: ["OL", "TE"],
  OL: ["TE", "DL"],
  RB: ["WR", "TE"],
  DL: ["LB", "OL"],
  LB: ["DB", "DL"],
  DB: ["LB", "WR"],
  TE: ["WR", "OL"],
  WR: ["TE", "RB"],
  QB: ["RB", "WR"],
};
function lineup(
  team: EngineTeam,
  offense: boolean,
  s: GameState,
  personnel: Package,
  useRoles: boolean,
): Starter[] {
  const positions = [...(offense ? ofPositions : dePositions)],
    slots: readonly string[] = offense ? offSlots : defSlots;
  if (personnel === "Heavy I") positions[8] = "RB";
  if (personnel === "Under center") positions[8] = "TE";
  if (personnel === "Spread") positions[9] = "WR";
  if (personnel === "Nickel" || personnel === "Dime") positions[6] = "DB";
  if (personnel === "Dime") positions[5] = "DB";
  if (personnel === "Goal line") positions[5] = "DL";
  if (personnel === "kick" || personnel === "placekick" || personnel === "punt") {
    positions[0] = personnel === "punt" ? "P" : "K";
    positions[3] = "LS";
    if (personnel === "placekick") positions[10] = "QB";
  }
  if (personnel === "return") {
    positions[2] = "LB";
    positions[3] = "TE";
    positions[8] = "WR";
  }
  const used = new Set<string>(),
    pool = chart(team);
  const available = (p: Player) => !used.has(p.id) && p.depth <= 53 && !(s.injuries[p.id] > 0);
  const assignments: (Player | undefined)[] = [];
  if (useRoles) {
    // Reserve assigned specialists before filling any vacancies. An emergency
    // substitute or the second back in Heavy I cannot take another slot's starter.
    packageRoles(offense, personnel, s.down).forEach((role, i) => {
      const pos = positions[i];
      const matches = pool.get(pos)?.filter((p) => p.role === role && available(p));
      if (!matches?.length) return;
      const rotate =
        (pos === "DL" && s.snaps[s.offense] % 7 === 6) ||
        (role === "Feature back" && s.snaps[s.offense] % 5 === 4);
      const picked = matches[rotate && matches.length > 1 ? 1 : 0];
      assignments[i] = picked;
      used.add(picked.id);
    });
    // When neither a specialist nor his backup has the assignment, preserve the
    // first healthy back for the carry, or the first healthy receiver for the return.
    const carrierSlot = personnel === "Heavy I" ? 10 : personnel === "return" ? 8 : -1;
    if (carrierSlot >= 0 && !assignments[carrierSlot]) {
      const carrier = pool.get(positions[carrierSlot])?.find(available);
      if (carrier) {
        assignments[carrierSlot] = carrier;
        used.add(carrier.id);
      }
    }
  }
  return positions.map((pos, i) => {
    const assigned = assignments[i];
    if (assigned) return dress(assigned, slots[i]);
    const choices = pool.get(pos) ?? [];
    const healthy = choices.filter(available);
    // The working depth chart rotates a reserve into high-load skill/front slots.
    const rotate =
      healthy.length > 1 &&
      ((pos === "RB" && s.snaps[s.offense] % 5 === 4) || (pos === "DL" && s.snaps[s.offense] % 7 === 6));
    // Keep the starting back available for the I formation's deep back.
    // Extra defensive backs take the inside jobs before outside corners dress.
    const flexBack = personnel === "Heavy I" && i === 8;
    const insideDb = pos === "DB" && i < 7;
    const rank = insideDb && healthy.length > 4 ? 4 : (rotate || flexBack) && healthy.length > 1 ? 1 : 0;
    const p =
      healthy[useRoles ? 0 : rank] ??
      emergencyPositions[pos]?.flatMap((other) => pool.get(other) ?? []).find(available) ??
      team.roster.find((p) => p.active && available(p));
    if (!p) throw Error("Unable to assemble an eleven-player unit");
    used.add(p.id);
    return dress(p, slots[i]);
  });
}
function eventFor(input: GameInput, s: GameState): SnapEvent {
  const b = board(s);
  return {
    version: 1,
    gameId: input.gameId,
    id: input.gameId + ":" + (s.seq + 1),
    seq: s.seq + 1,
    driveId: s.drive,
    before: b,
    after: b,
    outcome: "run",
    yards: 0,
    airYards: 0,
    yac: 0,
    returnYards: 0,
    points: 0,
    scoringSide: null,
    turnover: false,
    penalty: null,
    counted: false,
    offenseConcept: "",
    defenseConcept: "",
    situation: s.toGo === 100 - s.yard ? "Goal to go" : s.down >= 3 ? "Money down" : "Open field",
    rushers: 0,
    protectors: 0,
    pressureTime: null,
    evidence: [],
    commentary: "",
    participants: {},
    credits: [],
    actors: [],
    ball: { path: [], carrier: null },
    privateTrace: { home: null, away: null },
  };
}
const duel = (logit: number) => 1 / (1 + Math.exp(-clamp(logit, -4, 4)));

function liveCall(input: GameInput, s: GameState, e: SnapEvent, forced?: SnapDecision) {
  const side = s.offense,
    opp = other(side),
    team = input[side],
    defTeam = input[opp],
    p = team.plan;
  const c = {
    down: s.down,
    distance: s.toGo,
    spot: s.yard,
    quarter: s.period,
    clock: s.clock,
    margin: s.score[side] - s.score[opp],
    scriptIndex: s.scriptCursor[side],
    scrambles: s.scrambles[side],
  };
  const recordDecisions = (input.rulesVersion ?? 1) >= 4;
  const oc = selectCall(team.book, p, c, "offense", stream(s.hash, s.seq, 3), recordDecisions);
  const dc = selectCall(
    defTeam.book,
    defTeam.plan,
    { ...c, margin: -c.margin, offensiveFormation: oc.play.formation },
    "defense",
    stream(s.hash, s.seq, 4),
    recordDecisions,
  );
  const v5 = (input.rulesVersion ?? 1) >= 5;
  let a = oc.play;
  const d = (input.rulesVersion ?? 1) >= 4 ? effectiveCoverage(dc.play) : dc.play;
  const useRoles = (input.rulesVersion ?? 1) >= 3;
  const off = lineup(team, true, s, a.formation, useRoles),
    def = lineup(defTeam, false, s, d.formation, useRoles);
  const r = stream(s.hash, s.seq, 5),
    flags = stream(s.hash, s.seq, 6),
    foot = stream(s.hash, s.seq, 7);
  const qb = off[0],
    back = off[10];
  const rushLanes = d.assignments.filter((v) => v.task === "rush");
  const rushSlot = rushLanes[Math.floor(r() * rushLanes.length)]?.slot;
  const rusher = def.find((p) => p.slot === rushSlot) ?? def[0];
  const tackler = def[integer(r, 4, 10)];
  const runner = forced?.outcome === "kneel" || forced?.outcome === "scramble" ? qb : back;
  e.participants = { qb: qb.id, runner: runner.id, rusher: rusher.id, tackler: tackler.id };
  e.offenseConcept = v5 ? publicOffenseConcept(a) : a.family;
  e.defenseConcept = (input.rulesVersion ?? 1) >= 4 ? publicDefenseConcept(d) : d.family;
  e.protectors = a.protection;
  e.rushers = d.pressure;
  let call: SnapDecision;
  let target: Starter | undefined;
  let throwTime: number | undefined;
  let contactYards: number | undefined;
  const margin = c.margin,
    late = (s.period % 2 === 0 || (s.period >= 5 && !input.postseason)) && s.clock <= 120;
  const returnRisk = defTeam.plan.returnRisk / 100;
  const directional = p.puntDirection !== "middle";
  const modern = (input.rulesVersion ?? 1) >= 2;
  const wind = headwind(input.wind ?? 0, s.direction);
  const kickDecision =
    modern && s.phase === "snap" && (s.down === 4 || s.clock <= 9)
      ? chooseKick(
          s,
          p,
          lineup(team, true, s, "kick", useRoles)[0],
          wind,
          !!input.postseason,
          foot,
          input.rulesVersion,
        )
      : "play";
  const kickLength = 117 - s.yard,
    range = modern
      ? 0
      : p.fieldGoalRange +
        Math.round((skill(chart(team).get("K")![0], "kickPower") - 75) / 4) -
        (input.wind ?? 0) / 9;
  const go =
    !modern &&
    s.down === 4 &&
    ((late && margin < -3 && s.period >= 4) ||
      (s.yard > 38 && s.toGo <= 1 && foot() < p.aggression / 100) ||
      (late && s.period >= 4 && margin < 0 && -margin <= 3 && kickLength > range));
  const fieldGoal = modern
    ? kickDecision === "fieldGoal"
    : (s.down === 4 && !go && kickLength <= range + 2) ||
      (late && s.clock <= 10 && kickLength <= range + 3 && ((margin <= 0 && margin >= -3) || s.period === 2));
  const punt = modern ? kickDecision === "punt" : s.down === 4 && !go && !fieldGoal;
  const closing = v5 && !forced && s.phase === "snap" ? situationalCall(input, s) : null;
  // An unabated offside is a live down. A defender who causes a false
  // start is whistled for a neutral zone infraction before the snap.
  const preSnap = !forced && s.phase === "snap" && flags() < 0.037;
  const liveOffside = v5 && preSnap && stream(s.hash, s.seq, 95)() < 0.18;
  const specialistCall = (kind: Parameters<typeof resolveKick>[0]) =>
    resolveKick(
      kind,
      s,
      p,
      defTeam.plan.returnRisk,
      wind,
      lineup(team, true, s, kickPackage(kind, useRoles), useRoles),
      kind === "fieldGoal" || kind === "extraPoint" ? def : lineup(defTeam, false, s, "return", useRoles),
      foot,
      input.rulesVersion,
    );
  if (modern && (s.phase === "kickoff" || s.phase === "freeKick")) {
    call = specialistCall(s.phase);
  } else if (s.phase === "kickoff" || s.phase === "freeKick") {
    const onside = s.phase === "kickoff" && s.period === 4 && margin < 0 && s.clock < 130;
    const touchback = foot() < 0.48,
      throughLandingZone = touchback && foot() < 0.09;
    call = onside
      ? { outcome: "onside", made: foot() < 0.115, yards: integer(foot, 10, 15), seconds: 3 }
      : {
          outcome: s.phase === "freeKick" ? "freeKick" : "kickoff",
          touchback,
          touchbackSpot: throughLandingZone ? 20 : 35,
          yards: touchback ? 100 - s.yard : 100 - s.yard - integer(foot, 0, 8),
          returnYards: touchback ? 0 : integer(foot, 16, 34) + Math.round(foot() * returnRisk * 7),
          seconds: touchback ? 0 : 7,
        };
  } else if (s.phase === "try") {
    const two = s.period >= 4 && [-8, -5, -2, 1].includes(margin);
    if (shouldKneelOnTry(input, s)) call = { outcome: "twoPoint", kneelTry: true, seconds: 0 };
    else if (modern && !two) call = specialistCall("extraPoint");
    else {
      const twoChance = modern
        ? clamp(
            0.48 +
              (skill(back, "runAfterCatch") - skill(def[4], "tackle")) * 0.004 +
              (skill(off[3], "runBlock") - skill(def[1], "rush")) * 0.005 +
              (p.practice.special - 1) * 0.009,
            0.24,
            0.75,
          )
        : 0.48;
      const made = foot() < (two ? twoChance : 0.945 + (p.practice.special - 1) * 0.004);
      call = {
        outcome: two ? "twoPoint" : "extraPoint",
        made,
        defensiveTryReturn: !made && foot() < 0.013,
        seconds: 0,
      };
    }
  } else if (preSnap && !liveOffside) {
    const against = flags() < 0.61 ? side : opp;
    call = {
      outcome: "penalty",
      penalty: {
        name:
          against === side
            ? flags() < 0.14
              ? "Delay of game"
              : "False start"
            : !v5 && flags() < 0.5
              ? "Offside"
              : "Neutral zone infraction",
        against,
        disposition: "accepted",
        yards: 5,
      },
      seconds: 0,
    };
  } else if (closing === "kneel") {
    call = { outcome: "kneel", yards: -1, seconds: 2 };
  } else if (closing === "spike") {
    call = { outcome: "spike", seconds: 1 };
  } else if (modern && (fieldGoal || punt) && closing !== "secure" && (!v5 || canSubstitute(s, e))) {
    call = specialistCall(fieldGoal ? "fieldGoal" : "punt");
  } else if (!modern && (fieldGoal || punt)) {
    const block = foot() < 0.012;
    if (block)
      call = {
        outcome: "blockedKick",
        kicked: punt ? "punt" : "fieldGoal",
        yards: -integer(foot, 1, 8),
        returnYards: integer(foot, 0, 12),
        seconds: 5,
        lost: true,
      };
    else if (fieldGoal) {
      const kicker = chart(team).get("K")![0];
      const good =
        foot() <
        clamp(
          0.99 -
            Math.pow(kickLength / 62, 3) * 0.44 -
            Math.abs(s.ballHash ?? 0) * 0.011 +
            (skill(kicker, "kickAccuracy") - 75) * 0.007 -
            (input.wind ?? 0) * 0.002,
          0.37,
          0.995,
        );
      call = { outcome: good ? "fieldGoal" : "missedFieldGoal", seconds: 5 };
    } else {
      const punter = chart(team).get("P")![0];
      const gross = Math.round(
        integer(foot, 33, 56) -
          (directional ? 2 : 0) +
          (skill(punter, "kickPower") - 75) * 0.16 -
          (input.wind ?? 0) * 0.15,
      );
      const touchback = s.yard + gross >= 100;
      const hang = skill(punter, "hangTime") - 75;
      const fielding = touchback
        ? "touchback"
        : foot() < 0.15
          ? "downed"
          : foot() < 0.5 - returnRisk * 0.35 + hang * 0.008 + (directional ? 0.08 : 0)
            ? "fair catch"
            : "returned";
      call = {
        outcome: "punt",
        yards: gross,
        returnYards: fielding === "returned" ? integer(foot, 1, directional ? 12 : 17) : 0,
        touchback,
        fielding,
        seconds: integer(foot, 7, 12),
      };
    }
  } else if (
    !v5 &&
    late &&
    s.period === 4 &&
    margin > 0 &&
    s.clock <= 40 * (4 - s.down - s.timeouts[opp]) + 1
  ) {
    call = { outcome: "kneel", yards: -1, seconds: 2 };
  } else if (
    !v5 &&
    late &&
    margin <= 0 &&
    s.clockRunning &&
    !s.timeouts[side] &&
    s.clock <= 24 &&
    s.down <= 2
  ) {
    call = { outcome: "spike", seconds: 1 };
  } else if (closing === "secure" || closing === "endZone") {
    ({ call, target, throwTime, contactYards, attack: a } = closingPlay(s, e, oc.play, off, def, closing));
  } else {
    const trace = (selection: typeof oc) => ({
      callId: selection.play.id,
      label: selection.play.name,
      reason: selection.source,
      ...(selection.eligibleRules && { decisionClock: c.clock, eligibleRules: selection.eligibleRules }),
    });
    e.privateTrace[side] = trace(oc);
    e.privateTrace[opp] = trace(dc);
    if (oc.scriptUsed) s.scriptCursor[side]++;
    const fatigue = (s.snaps[side] / 70) * (2 - p.practice.recovery + p.tempo / 100);
    const trained = (p.practice.offense - defTeam.plan.practice.defense) * 0.07;
    const predict = s.lastFamilies[side].filter((f) => f === a.family).length * 0.09;
    const lineman = off[a.direction < 0 ? 2 : 4];
    const grade = (skill(lineman, a.kind === "pass" ? "passBlock" : "runBlock") - skill(rusher, "rush")) / 16;
    if ((input.rulesVersion ?? 1) >= 2) {
      ({ call, target, throwTime, contactYards } = resolveMatchup(input, s, e, a, d, off, def));
    } else if (a.kind === "run") {
      const fit = d.assignments.filter((v) => v.task === "fit" || v.task === "contain").length;
      const leverage =
        0.18 * grade +
        trained +
        0.12 * (a.assignments.some((v) => v.task === "pull") ? 1 : 0) -
        0.09 * (fit - 2) -
        predict;
      const hit = r() < duel(-1.3 - leverage + fatigue * 0.05);
      contactYards = hit ? integer(r, -4, 0) : integer(r, 0, 4);
      const explosive =
        !hit && r() < duel(-2.43 + (skill(back, "movement") - skill(tackler, "tackle")) / 23 + leverage);
      const yards = contactYards + (explosive ? integer(r, 7, 21) : integer(r, 0, 3));
      call = { outcome: "run", yards, seconds: integer(r, 4, 8), outOfBounds: r() < 0.095 };
      e.evidence.push(
        lineman.name +
          " " +
          (hit ? "lost the first step to " : "sealed the lane against ") +
          rusher.name +
          ".",
        back.name + " reached first contact at " + (contactYards > 0 ? "+" : "") + contactYards + " yards.",
      );
    } else {
      const spy = d.assignments.some((v) => v.task === "spy");
      const advantage = (e.rushers - 4) * 0.36 - (e.protectors - 5) * 0.4 - 0.19 * grade + predict - trained;
      const rushArrival = clamp(2.85 + (r() + r() - 1) * 1.6 - advantage, 1.1, 5.1);
      const routes = a.assignments.filter((v) => isRoute(v.task)).sort((x, y) => x.read - y.read);
      let best = routes[0],
        bestScore = -Infinity;
      for (const route of routes) {
        const receiver = off.find((v) => v.slot === route.slot)!;
        const defender = def[route.x < 0 ? 7 : 8];
        const depth = Math.max(0, route.depth),
          arrival = 1.22 + depth * 0.077 + Math.abs(route.breakX) * 0.021;
        const runLooks = s.lastFamilies[side].filter((f) =>
          ["inside zone", "outside zone", "duo", "power", "counter", "trap"].includes(f),
        ).length;
        const playFake = a.family === "play action" && runLooks >= 2 ? 0.16 : 0;
        const hole =
          (depth < 8 && spy ? 0.24 : 0) + (d.shell === "quarters" && depth > 15 ? -0.37 : 0) + playFake;
        const separation =
          (skill(receiver, "routeBreak") -
            skill(defender, d.shell === "man" ? "manCoverage" : "zoneCoverage")) /
            22 +
          hole +
          r() * 0.95;
        const readScore = separation - 0.16 * (route.read - 1) - Math.max(0, arrival - rushArrival) * 1.24;
        if (readScore > bestScore) {
          best = route;
          bestScore = readScore;
        }
      }
      const route = best;
      target = off.find((v) => v.slot === route.slot)!;
      e.participants.target = target.id;
      const defender = def[route.x < 0 ? 7 : 8];
      e.participants.cover = defender.id;
      throwTime = clamp(
        1.35 + Math.max(0, route.depth) * 0.075 + (route.read - 1) * 0.105 + (r() - 0.5) * 0.42,
        1.05,
        4.4,
      );
      const pressured = rushArrival < throwTime + 0.16;
      if (pressured) e.pressureTime = Number(rushArrival.toFixed(2));
      const danger = pressured
        ? clamp(0.23 + (throwTime - rushArrival) * 0.33 - (skill(qb, "composure") - 75) * 0.009, 0.1, 0.66)
        : 0.022;
      const choice = r();
      if (choice < danger * 0.48) {
        call = { outcome: "sack", yards: -integer(r, 3, 10), seconds: integer(r, 4, 8) };
      } else if (choice < danger * (spy ? 0.58 : 0.83)) {
        call = {
          outcome: "scramble",
          yards: integer(r, spy ? 0 : 2, spy ? 6 : 16),
          seconds: integer(r, 5, 10),
          outOfBounds: r() < 0.22,
        };
        e.participants.runner = qb.id;
      } else if (choice < danger) {
        call = { outcome: "throwaway", seconds: integer(r, 4, 7) };
      } else {
        const depth = Math.round(clamp(route.depth * 0.84 + integer(r, -3, 3), -4, 100 - s.yard));
        const accuracy = skill(qb, depth > 14 ? "deepAccuracy" : "shortAccuracy");
        const odds =
          0.78 -
          depth * 0.052 +
          (accuracy - 75) * 0.031 +
          (skill(target, "hands") - 75) * 0.017 +
          bestScore * 0.38 -
          (pressured ? 0.66 : 0) -
          (input.wind ?? 0) * 0.012 +
          trained;
        const picked =
          r() <
          clamp(
            0.017 +
              (pressured ? 0.015 : 0) +
              Math.max(0, depth - 9) * 0.0013 +
              (skill(defender, "recognition") - accuracy) * 0.00045,
            0.005,
            0.093,
          );
        if (picked) {
          call = {
            outcome: "interception",
            yards: depth,
            airYards: depth,
            returnYards: integer(r, 0, 21),
            seconds: integer(r, 5, 10),
          };
          e.participants.interceptor = defender.id;
        } else if (r() < duel(odds)) {
          const runout = Math.max(
            0,
            Math.round(
              (r() < 0.076 ? integer(r, 7, 19) : integer(r, 0, 6)) +
                (skill(target, "runAfterCatch") - skill(tackler, "tackle")) * 0.1,
            ),
          );
          call = {
            outcome: "complete",
            yards: depth + runout,
            airYards: depth,
            seconds: integer(r, 4, 9),
            outOfBounds: r() < (route.task === "out" ? 0.64 : 0.12),
          };
        } else call = { outcome: "incomplete", airYards: depth, seconds: integer(r, 3, 7) };
      }
      e.evidence.push(
        pressured
          ? rusher.name + " arrived at " + rushArrival.toFixed(1) + " s."
          : qb.name + " had a clean release.",
        target.name + " ran the " + route.task + " against " + d.shell + " coverage.",
      );
    }
    s.lastFamilies[side] = [
      ...s.lastFamilies[side].slice(v5 ? -7 : -3),
      (input.rulesVersion ?? 1) >= 2 ? tendencyFamily(a, v5) : a.family,
    ];
    if (
      (call.outcome === "run" ||
        call.outcome === "scramble" ||
        call.outcome === "sack" ||
        call.outcome === "complete") &&
      r() < ((input.rulesVersion ?? 1) >= 2 ? fumbleRisk(call, e, off, def) : 0.01) &&
      s.yard + (call.yards ?? 0) < 100
    ) {
      call = {
        ...call,
        basis: call.outcome as "sack" | "scramble" | "run" | "complete",
        outcome: "fumble",
        lost: r() < 0.52,
        returnYards: integer(r, 0, 10),
      };
    }
    if (!v5 && !forced && flags() < 0.041) {
      const defensive = flags() < 0.32;
      const against = defensive ? opp : side;
      const offsetting = flags() < 0.024;
      const interference = defensive && a.kind === "pass" && flags() < 0.36;
      const foul = {
        name: defensive ? (interference ? "Pass interference" : "Defensive holding") : "Offensive holding",
        against,
        yards: interference
          ? Math.max(1, Math.round(call.airYards ?? integer(flags, 4, 17)))
          : defensive
            ? 5
            : 10,
      };
      if ((input.rulesVersion ?? 1) >= 3 && !offsetting) call.offeredFoul = foul;
      else {
        const legacyDecline =
          (defensive && (call.yards ?? 0) > 14) || (!defensive && call.outcome === "interception");
        call.penalty = {
          ...foul,
          disposition: offsetting ? "offsetting" : legacyDecline ? "declined" : "accepted",
        };
      }
    }
  }
  if (forced) call = { ...forced };
  if (
    call.outcome === "complete" ||
    call.outcome === "incomplete" ||
    call.outcome === "interception" ||
    (call.outcome === "fumble" && call.basis === "complete")
  ) {
    target ??= off[6];
    e.participants.target = target.id;
  }
  if ((input.rulesVersion ?? 1) >= 4) {
    // Forced officiating scenarios replace the sampled play as well as its path.
    if (forced) {
      delete e.geometry;
      const carry = a.assignments.find((v) => v.task === "carry");
      if (call.outcome === "run" && carry)
        e.geometry = { run: runLandmarks(carry, Math.min(3, call.yards ?? 0), s) };
    }
    if (v5) {
      if (forced) {
        delete e.participants.deflector;
        delete e.participants.hitter;
        e.pressureTime = null;
        throwTime = undefined;
        e.evidence = [];
      }
      resolveFlight(e, call, a, off, throwTime, stream(s.hash, s.seq, 96));
      if (liveOffside) {
        const offside = { name: "Offside", against: opp, yards: 5, contactAt: 0 };
        if (call.offeredFoul) {
          delete call.offeredFoul;
          call.penalty = { ...offside, disposition: "offsetting" };
        } else call.offeredFoul = offside;
      } else if (!forced && !call.offeredFoul && e.privateTrace[side] && flags() < 0.041) {
        const foul = liveFoul(e, flags, a.kind === "pass");
        if (foul && flags() < 0.024) call.penalty = { ...foul, disposition: "offsetting" };
        else if (foul) call.offeredFoul = foul;
      }
    }
    const rushSlot = def.find((p) => p.id === e.participants.rusher)?.slot;
    const rushLane = d.assignments.find((v) => v.slot === rushSlot);
    const escapeSide = -Math.sign((rushLane?.x ?? 0) + (rushLane?.breakX ?? 0)) || a.direction;
    resolveBoundary(e, call, a, escapeSide, !!forced, v5);
    if (v5 && !forced) recoverLooseBall(e, call, off, s.hash);
  }
  // Secondary contacts use a separate stream and cannot change the play result.
  const contact = stream(s.hash, s.seq, 19);
  if (call.outcome === "incomplete" && e.participants.cover && contact() < 0.32) {
    e.participants.deflector = e.participants.cover;
  }
  if (e.pressureTime !== null && throwTime !== undefined && e.pressureTime <= throwTime && contact() < 0.56) {
    e.participants.hitter = e.participants.rusher;
  }
  if (
    (call.outcome === "run" || call.outcome === "complete" || call.outcome === "scramble") &&
    !call.outOfBounds &&
    contact() < 0.24
  ) {
    const assist = def[a.direction < 0 ? 5 : 6];
    if (assist.id !== e.participants.tackler) e.participants.assist = assist.id;
  }
  return { call, attack: a, coverage: d, throwTime, contactYards, off, def };
}
export function simulateSnap(input: GameInput, previous: GameState, forced?: SnapDecision, tracking = true) {
  if (previous.phase === "final") throw Error("Game is final");
  const v5 = (input.rulesVersion ?? 1) >= 5;
  const s = copy(previous),
    e = eventFor(input, s);
  if (!flow(input, s, e, forced)) {
    const { call, attack, coverage, throwTime, contactYards, off, def } = liveCall(input, s, e, forced);
    let offense = off,
      defense = def;
    const special = [
      "punt",
      "fieldGoal",
      "missedFieldGoal",
      "blockedKick",
      "extraPoint",
      "kickoff",
      "onside",
      "freeKick",
    ].includes(call.outcome);
    if (special) {
      if (
        ["punt", "kickoff", "onside", "freeKick"].includes(call.outcome) ||
        ((input.rulesVersion ?? 1) >= 3 && call.kicked === "punt")
      )
        defense = lineup(input[other(s.offense)], false, s, "return", (input.rulesVersion ?? 1) >= 3);
      offense = lineup(
        input[s.offense],
        true,
        s,
        kickPackage(call.kicked ?? call.outcome, (input.rulesVersion ?? 1) >= 3),
        (input.rulesVersion ?? 1) >= 3,
      );
    }
    if ((input.rulesVersion ?? 1) >= 3 && call.offeredFoul) {
      call.penalty = electPenalty(s, e, call, call.offeredFoul, offense, defense, input);
    }
    adjudicate(s, e, call, offense, defense, input);
    if ((input.rulesVersion ?? 1) >= 2) creditPlayerWork(e, call, offense, defense, attack, coverage);
    if (special && call.outcome === "punt")
      e.evidence.push("Punt aimed " + input[e.before.offense].plan.puntDirection + ".");
    if (e.counted && !special) {
      const medical = stream(s.hash, s.seq, 9);
      for (const id of Object.keys(s.injuries)) {
        s.injuries[id]--;
        if (s.injuries[id] <= 0) delete s.injuries[id];
      }
      if (medical() < 0.009) {
        const hurt = medical() < 0.5 ? offense : defense;
        const p = hurt[Math.floor(medical() * hurt.length)];
        s.injuries[p.id] = integer(medical, 9, 40);
        e.evidence.push(p.name + " leaves for evaluation.");
        if (v5) stopForInjury(s, e, hurt === offense ? e.before.offense : other(e.before.offense), input);
      }
    }
    const aimY =
      call.outcome === "punt"
        ? { left: 8, middle: 26.65, right: 45.3 }[input[e.before.offense].plan.puntDirection]
        : undefined;
    if (v5) {
      const scrimmage = !special && e.before.phase === "snap";
      // Retain the release for reviewing a flag even if the play is erased.
      if (scrimmage) scrimmageSpot(e, call, attack);
      prepareContacts(e, call, throwTime, aimY);
      if (s.phase === "snap") s.ballHash = nextHash(e, call, special);
      else if (s.phase === "try") s.ballHash = 0;
    } else if (e.outcome === "penalty") delete e.geometry;
    if (!v5 && s.phase === "snap" && e.counted && e.geometry?.exit) {
      s.ballHash = e.geometry.exit.side === "near" ? -1 : 1;
    } else if (!v5 && s.phase === "snap" && e.counted) {
      const lateral = call.outOfBounds ? attack.direction : stream(s.hash, s.seq, 17)();
      s.ballHash = call.outOfBounds ? attack.direction : lateral < 0.3 ? -1 : lateral > 0.7 ? 1 : 0;
    }
    e.after = board(s);
    if (tracking) {
      const film = buildTracking({
        rulesVersion: input.rulesVersion,
        geometry: e.geometry,
        before: e.before,
        after: e.after,
        outcome: call.kneelTry ? "kneel" : e.outcome,
        offensePlay: special ? null : attack,
        defensePlay: special ? null : coverage,
        offenseActors: offense,
        defenseActors: defense,
        participants: e.participants,
        yards: e.yards,
        airYards: e.airYards,
        yac: e.yac,
        returnYards: e.returnYards,
        pressureTime: e.pressureTime,
        timeToThrow: throwTime,
        contactYards,
        turnover: e.turnover,
        points: e.points,
        scoringSide: e.scoringSide,
        aimY,
        fielding: v5 ? call.fielding : undefined,
        hash: e.before.ballHash,
        kickYards: special ? call.yards : undefined,
        touchback: call.touchback,
      });
      e.actors = film.actors;
      e.ball = film.ball;
      e.evidence = [...new Set([...e.evidence, ...film.evidence])].slice(0, 4);
    }
  } else e.after = board(s);
  s.seq = e.seq;
  return { state: s, event: e };
}
export function simulateChunk(input: GameInput, state = initialGame(input), maxEvents = 12, tracking = true) {
  const events: SnapEvent[] = [];
  if (!Number.isInteger(maxEvents) || maxEvents < 1) throw Error("A positive event budget is required");
  while (events.length < maxEvents && state.phase !== "final") {
    const step = simulateSnap(input, state, undefined, tracking);
    events.push(step.event);
    state = step.state;
  }
  return { state, events, final: state.phase === "final" };
}
export function simulateGame(input: GameInput, tracking = true) {
  let state = initialGame(input);
  const events: SnapEvent[] = [];
  while (state.phase !== "final") {
    if (state.seq > 10000) throw Error("Game exceeded the officiating safety budget");
    const result = simulateChunk(input, state, 48, tracking);
    state = result.state;
    events.push(...result.events);
  }
  return { state, events };
}
