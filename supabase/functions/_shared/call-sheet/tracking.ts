// Coordinates are recorded as normalized snap time, fixed stadium x and y.
// This projection reads the resolver's adjudicated distances and participants.
// No presentation frame, viewer or random stream can alter a play outcome.
import { passSet, protectionContest, rushLandmarks } from "./rushLane.ts";
import { assignmentPath, defSlots, offSlots } from "./book.ts";
import { passTiming } from "./filmContacts.ts";
import { specialTeamsFilm } from "./kickFilm.ts";
import type { Assignment, Play, Player } from "./book.ts";
import type { BallTrack, BoardState, FilmActor, Outcome, Point, Side, SnapGeometry } from "./engineTypes.ts";

export type FilmStarter = Pick<Player, "id" | "number" | "position"> & { slot?: string };
export interface TrackingInput {
  rulesVersion?: number;
  geometry?: SnapGeometry;
  before: BoardState;
  after?: BoardState;
  outcome: Outcome;
  offensePlay?: Play | null;
  defensePlay?: Play | null;
  offenseActors: FilmStarter[];
  defenseActors: FilmStarter[];
  participants: Record<string, string>;
  yards: number;
  airYards: number;
  yac: number;
  returnYards: number;
  pressureTime?: number | null;
  hash?: number;
  turnover?: boolean;
  deadSpot?: number;
  kickYards?: number;
  aimY?: number;
  points?: number;
  scoringSide?: Side | null;
  timeToThrow?: number;
  contactYards?: number;
  touchback?: boolean;
  fielding?: "fair catch" | "downed" | "returned" | "touchback";
}
const cap = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
const round = (v: number) => Math.round(v * 100) / 100;
type Spot = [x: number, y: number]; // x relative to offense's line, y relative to ball hash
const mix = (a: Spot, b: Spot, t: number): Spot => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const kicks = new Set<Outcome>([
  "punt",
  "fieldGoal",
  "missedFieldGoal",
  "blockedKick",
  "extraPoint",
  "kickoff",
  "onside",
  "freeKick",
]);
const targets = new Set<Outcome>(["complete", "incomplete", "interception", "throwaway", "spike"]);
const breaks = new Set<Outcome>(["timeout", "periodEnd", "gameEnd", "twoMinute"]);
const fallbackO = [0, -4, -2, 0, 2, 4, -18, 18, -10, 7, 3],
  fallbackD = [-4, -2, 2, 4, -5, 1, 6, -18, 18, -7, 7];
const deepD = [1, 1, 1, 1, 5, 5, 5, 6, 6, 13, 13];
function rawStart(a: Assignment | undefined, i: number, offense: boolean): Spot {
  if (a) return [a.y, a.x];
  if (offense) return [i === 0 ? -5 : i === 10 ? -4 : 0, fallbackO[i] ?? 0];
  return [deepD[i] ?? 5, fallbackD[i] ?? 0];
}
export function buildTracking(input: TrackingInput): {
  actors: FilmActor[];
  ball: BallTrack;
  evidence: string[];
} {
  const { before: b, outcome: o, participants: p } = input;
  if (breaks.has(o)) return { actors: [], ball: { path: [], carrier: null }, evidence: [] };
  const other: Side = b.offense === "home" ? "away" : "home";
  const v5 = (input.rulesVersion ?? 1) >= 5;
  if (v5 && (kicks.has(o) || (o === "twoPoint" && input.scoringSide === other)))
    return specialTeamsFilm(input);
  const pass = input.geometry?.pass;
  const backward = pass?.direction === "backward";
  const dropped = backward && o === "fumble" && p.runner === p.qb;
  const spike = v5 && o === "spike";
  const origin = b.direction === 1 ? b.yard : 100 - b.yard;
  const hash =
    input.hash == null
      ? 26.65
      : Math.abs(input.hash) <= 1
        ? 26.65 + input.hash * 3.08
        : cap(input.hash, 23.57, 29.73);
  // A drop behind the goal line is visible in the stadium end zone. Preserve
  // that distance so a forward pass to the goal line still travels forward.
  const left = v5 && pass && b.direction === 1 ? -10 : 0;
  const right = v5 && pass && b.direction === -1 ? 110 : 100;
  const point = (t: number, spot: Spot): Point => [
    round(t),
    round(cap(origin + b.direction * spot[0], left, right)),
    round(input.geometry?.exit ? cap(hash + b.direction * spot[1], 0, 53.3) : cap(hash + b.direction * spot[1], 0.45, 52.85)),
  ];
  const normalize = (pairs: [number, Spot][]) => pairs.map(([t, q]) => point(t, q));
  const kick = kicks.has(o),
    kickoff = ["kickoff", "onside", "freeKick"].includes(o),
    shot = ["fieldGoal", "missedFieldGoal", "extraPoint"].includes(o);
  const qbFumble = o === "fumble" && !!p.qb && p.runner === p.qb && !pass;
  const rushRun =
    !pass && (o === "run" ||
    o === "kneel" ||
    (o === "fumble" && input.offensePlay?.kind === "run") ||
    (o === "twoPoint" && (input.offensePlay?.kind === "run" || !p.target)));
  const throws =
    !!pass || targets.has(o) ||
    (o === "fumble" && !qbFumble && input.offensePlay?.kind === "pass") ||
    (o === "twoPoint" && !rushRun);
  const record = (players: FilmStarter[], offense: boolean) =>
    players.map((player, i) => {
      const slot = player.slot ?? (offense ? offSlots[i] : defSlots[i]),
        play = offense ? input.offensePlay : input.defensePlay;
      const assignment = play?.assignments.find((a) => a.slot === slot);
      return {
        player,
        slot,
        assignment,
        index: i,
        side: offense ? b.offense : other,
        start: rawStart(assignment, i, offense),
      };
    });
  const offense = record(input.offenseActors, true),
    defense = record(input.defenseActors, false),
    players = [...offense, ...defense];
  if (!players.length) return { actors: [], ball: { path: [], carrier: null }, evidence: [] };
  const qb = p.qb ?? offense.find((a) => a.player.position === "QB")?.player.id ?? offense[0]?.player.id;
  const runner = p.runner ?? (o === "scramble" ? qb : offense.find((a) => a.slot === "B")?.player.id);
  const tactor = offense.find((a) => a.player.id === p.target),
    receiver = tactor?.player.id;
  const ret =
    o === "fumble"
      ? (p.recoverer ?? p.returner ?? p.runner)
      : (p.returner ?? p.interceptor ?? p.recoverer ?? p.recovery);
  const kicker = p.kicker ?? offense.find((a) => a.player.position === (o === "punt" ? "P" : "K"))?.player.id;
  const quarterback: Spot = spike ? [-0.5, 0] : offense.find((a) => a.player.id === qb)?.start ?? [-4, 0];
  const drop: Spot = spike ? quarterback : pass?.release ?? [Math.min(-3, quarterback[0] - 2.1), quarterback[1] + 0.65];
  const downfield = cap(
    o === "twoPoint" && input.points === 2
      ? 100 - b.yard
      : input.deadSpot != null
        ? input.deadSpot - b.yard
        : input.yards,
    -b.yard,
    100 - b.yard,
  );
  const targetSide = cap(
    input.aimY != null
      ? (input.aimY - hash) * b.direction
      : tactor
        ? tactor.start[1] + (tactor.assignment?.breakX ?? 0)
        : 0,
    -24,
    24,
  );
  const route = input.geometry?.route;
  const run = input.geometry?.run;
  const window = route?.[route.length - 1];
  const catchAt: Spot = pass?.touch ?? [window?.[1] ?? cap(input.airYards, -b.yard, 100 - b.yard), window?.[2] ?? targetSide];
  const gap = cap(input.offensePlay?.assignments.find((a) => a.slot === "B")?.breakX ?? 1, -12, 12);
  const dead = input.geometry?.dead;
  const deadAt: Spot | undefined = dead && [(dead.x - origin) * b.direction, (dead.y - hash) * b.direction];
  const handoff: Spot = run?.exchange ?? [-2.4, gap * 0.2],
    end: Spot = input.geometry?.loose ?? deadAt ?? [
      input.geometry?.exit ? (input.geometry.exit.x - origin) * b.direction : downfield,
      input.geometry?.exit ? (input.geometry.exit.y - hash) * b.direction :
        rushRun || o === "scramble"
          ? (run?.lane ?? gap) + ((run?.lane ?? gap) < 0 ? -1 : 1) * Math.min(2, Math.abs(input.yards) / 5)
          : catchAt[1],
    ];
  const contact: Spot = run?.contact ?? [
    cap(
      input.contactYards ?? (downfield > 0 ? Math.min(4, downfield * 0.55) : downfield),
      Math.min(downfield, 0),
      Math.max(downfield, 0),
    ),
    gap * 0.7,
  ];
  const flight = cap(
    input.touchback
      ? 100 - b.yard
      : (input.kickYards ??
          (input.after?.phase === "snap" && input.after.offense !== b.offense
            ? 100 - input.after.yard - b.yard + input.returnYards
            : 100 - b.yard)),
    -b.yard,
    100 - b.yard,
  );
  const landing: Spot = [shot ? 100 - b.yard : flight, targetSide],
    back: Spot = [landing[0] - input.returnYards, landing[1] + cap(input.returnYards / 5, -4, 4)];
  const { released, caught } = spike ? { released: 0.15, caught: 0.21 }
    : passTiming(pass, input.timeToThrow, input.airYards);
  const rushAt = cap(0.22 + (input.pressureTime ?? 3.2) * 0.1, 0.34, 0.8);
  const looseAt = dropped ? caught : throws && o === "fumble" ? Math.min(0.87, Math.max(0.74, caught + 0.09)) : 0.68;
  const recoverAt = looseAt + 0.035;
  const loose: Spot = o === "interception" ? catchAt : end;
  const turnoverEnd: Spot = deadAt ?? [loose[0] - input.returnYards, loose[1] + cap(input.returnYards / 6, 0, 3)];
  const immobile = o === "penalty";
  const held = (at: Spot): Point[] =>
    normalize([
      [0, at],
      [1, at],
    ]);
  function motionStart(i: (typeof players)[number]): [number, Spot][] {
    return input.offensePlay?.motion === i.slot && i.side === b.offense
      ? [
          [0, [i.start[0] - 1, i.start[1] - 4 * ((input.rulesVersion ?? 1) >= 4 ? input.offensePlay.direction : 1)]],
          [0.09, i.start],
        ]
      : [
          [0, i.start],
          [0.09, i.start],
        ];
  }
  const drawnRush = (input.rulesVersion ?? 1) >= 4 && input.offensePlay?.kind === "pass" && !kick && !rushRun;
  const rushAssignment = drawnRush ? defense.find((a) => a.player.id === p.rusher)?.assignment : undefined;
  const protectors = drawnRush ? input.offensePlay!.assignments.filter((a) => a.task === "snap" || a.task === "protect") : [];
  const rushContest = rushAssignment?.task === "rush" && protectors.length
    ? protectionContest(rushAssignment, protectors) : undefined;
  const actors: FilmActor[] = players.map((i) => {
    const { player: idPlayer, assignment: a, index, side } = i,
      id = idPlayer.id,
      off = side === b.offense,
      start = i.start;
    let path: [number, Spot][] = [[0, start]],
      role = a?.task ?? (off ? "block" : "coverage");
    if (immobile) path.push([1, start]);
    else if (kick) {
      const stagger: Spot = off
        ? [kickoff ? -1 : index === 0 ? -4 : 0, (index - 5) * 4.2]
        : [kickoff ? 16 + Math.abs(index - 5) * 2 : 7 + (index % 4) * 3, (index - 5) * 4.1];
      if (id === kicker) {
        role = o === "punt" ? "punter" : "kicker";
        const spot: Spot = [kickoff ? 0 : o === "punt" ? -12 : -7, 0];
        path = [
          [0, [spot[0] - 2, -1.5]],
          [0.18, spot],
          [0.29, [spot[0] + 0.5, 0.5]],
          [1, [spot[0] + 2, 1.4]],
        ];
      } else if (id === ret && !shot) {
        role = "returner";
        const waiting: Spot = [landing[0] - 2, landing[1] + 3];
        path = [
          [0, waiting],
          [0.32, waiting],
          [0.65, landing],
          [0.8, mix(landing, back, 0.3)],
          [0.96, back],
          [1, back],
        ];
      } else {
        role = off ? "kick coverage" : "return block";
        const to: Spot = shot
          ? [stagger[0] + (off ? 2 : -1), stagger[1] * 0.9]
          : [landing[0] - (off ? 5 + (index % 3) : -2 - (index % 4)), landing[1] + (index - 5) * 1.8];
        path = [
          [0, stagger],
          [0.17, stagger],
          [0.43, mix(stagger, to, 0.28)],
          [0.7, to],
          [1, mix(to, back, shot ? 0.06 : 0.42)],
        ];
      }
    } else if (id === qb) {
      if (spike) {
        role = "spike";
        path = [[0, quarterback], [released, quarterback], [1, [-0.9, 0]]];
      } else if (o === "sack" || o === "scramble" || o === "kneel" || qbFumble) {
        role = o;
        path = [
          [0, quarterback],
          [0.12, quarterback],
          [0.34, drop],
          [0.55, o === "sack" ? mix(drop, end, 0.53) : [drop[0] + 0.8, drop[1] + (input.geometry?.exit ? Math.sign(end[1]) * 3 : 1.5)]],
          [qbFumble ? looseAt - 0.02 : v5 ? 0.96 : 0.94, end],
          [1, end],
        ];
      } else if (input.offensePlay?.family === "play action") {
        role = "play fake";
        path = [
          [0, quarterback],
          [0.12, quarterback],
          [0.25, handoff],
          [released, drop],
          [1, [drop[0] - 0.4, drop[1] + 0.7]],
        ];
      } else {
        role = rushRun ? "handoff" : "pass set";
        path = [
          [0, quarterback],
          [0.12, quarterback],
          [rushRun ? 0.25 : released, rushRun ? handoff : drop],
          [0.7, [drop[0] - 0.5, drop[1] + 1.1]],
          [1, [drop[0], drop[1] + 1.6]],
        ];
      }
    } else if (off && id === runner && rushRun) {
      role = "carry";
      path =
        o === "fumble"
          ? [
              ...motionStart(i),
              [0.25, handoff],
              [0.49, contact],
              [0.66, loose],
              [1, mix(loose, turnoverEnd, 0.25)],
            ]
          : [
              ...motionStart(i),
              [0.25, handoff],
              [0.49, contact],
              [0.73, mix(contact, end, 0.48)],
              [0.96, end],
              [1, end],
            ];
    } else if (off && id === receiver && throws) {
      role = "target " + (a?.task ?? "route");
      const stem: Spot =
        a?.task === "screen"
          ? [start[0] - 1.4, start[1] + a.breakX * 0.3]
          : [a ? start[0] + a.depth * 0.5 : catchAt[0] * 0.48, start[1]];
      path = [
        ...motionStart(i),
        ...(route ? route.slice(1, -1).map(([fraction, depth, lateral]): [number, Spot] => {
          // A truncated curl can break at 99% of its route. On hundredth-
          // second film ticks the control frame must belong to the catch.
          const time = 0.09 + (caught - 0.09) * fraction;
          return [v5 ? Math.min(time, round(caught) - 0.01) : time, [depth, lateral]];
        }) : [[0.32, stem] as [number, Spot]]),
        [caught, catchAt],
        [
          o === "fumble" && !dropped ? looseAt - 0.02 : 0.96,
          o === "complete" || o === "fumble" || backward ? end : mix(catchAt, end, 0.1),
        ],
        [1, o === "complete" || o === "fumble" || backward ? end : mix(catchAt, end, 0.1)],
      ];
    } else if (!off && id === ret && input.turnover) {
      role = "return";
      path = [
        [0, start],
        [0.28, mix(start, loose, 0.25)],
        [o === "interception" ? caught : recoverAt, loose],
        [o === "interception" ? 0.82 : (recoverAt + 0.96) / 2, mix(loose, turnoverEnd, 0.35)],
        [0.96, turnoverEnd],
        [1, turnoverEnd],
      ];
    } else if (drawnRush && !off && a?.task === "rush") {
      const { bend, end: gap } = rushLandmarks(a);
      const primary = id === p.rusher && rushContest;
      const pressured = primary && (o === "sack" || input.pressureTime != null);
      const arrival: Spot = o === "sack" ? end : [drop[0] + 0.55, drop[1] - 0.75];
      role = pressured ? "pressure" : "rush";
      path = [[0, start], [0.1, start], [0.21, bend]];
      if (primary) path.push([0.3, primary.engagement]);
      path.push([0.41, gap], [Math.max(0.48, rushAt), pressured ? arrival : gap],
        [1, pressured ? (o === "sack" ? end : mix(arrival, end, 0.21)) : gap]);
    } else if (drawnRush && off && a && (a.task === "protect" || a.task === "snap")) {
      const set = passSet(a);
      const engages = a.slot === rushContest?.blocker.slot && rushContest.engaged;
      const meets: Spot = engages ? rushContest.engagement : set;
      path = [...motionStart(i), [0.21, mix(start, meets, 0.6)], [0.3, meets], [0.63, set], [1, set]];
    } else if (!off && id === p.rusher && (o === "sack" || input.pressureTime != null)) {
      role = "pressure";
      const engagement: Spot = [0.55, start[1] * 0.68];
      path = [
        [0, start],
        [0.12, start],
        [0.28, engagement],
        [rushAt, o === "sack" ? mix(drop, end, 0.55) : [drop[0] + 0.55, drop[1] - 0.75]],
        [0.96, o === "sack" ? end : mix(drop, end, 0.21)],
        [1, o === "sack" ? end : mix(drop, end, 0.21)],
      ];
    } else if (!off && id === p.tackler) {
      role = "tackle";
      const target = rushRun ? contact : catchAt;
      path = [
        [0, start],
        [0.2, start],
        ...(run ? [[0.49, contact] as [number, Spot]] : [[0.44, mix(start, target, 0.44)] as [number, Spot]]),
        [0.73, mix(target, end, 0.5)],
        [0.96, [end[0] + 0.34, end[1] + 0.4]],
        [1, [end[0] + 0.34, end[1] + 0.4]],
      ];
    } else if (a && off && (a.read > 0 || a.task === "pull" || a.task === "lead")) {
      const routes = assignmentPath(a).map(
        ([t, lateral, depth]) => [0.1 + 0.69 * t, [depth, lateral]] as [number, Spot],
      );
      const dest = routes[routes.length - 1][1];
      path = [...motionStart(i), ...routes, [1, mix(dest, end, 0.11)]];
    } else if (off || a?.task === "rush" || a?.task === "contain") {
      const block: Spot = [off ? (rushRun ? 2 : -1.5) : rushRun ? 2.6 : -1, start[1] * (off ? 0.91 : 0.8)];
      path = [
        ...motionStart(i),
        [0.25, mix(start, block, 0.53)],
        [0.48, block],
        [0.86, [block[0] + (rushRun ? 0.9 : -0.6), block[1] + (index % 2 ? 0.3 : -0.3)]],
        [1, block],
      ];
    } else {
      const zone: Spot = [start[0] + (a?.depth ?? 3), start[1] + (a?.breakX ?? 0)];
      const rally: Spot = [end[0] + 1.4 + (index % 3), end[1] + (index % 5) - 2];
      path = [
        [0, start],
        [0.1, start],
        [0.38, mix(start, zone, 0.64)],
        [0.6, zone],
        [0.97, mix(zone, rally, rushRun ? 0.8 : 0.65)],
        [1, mix(zone, rally, rushRun ? 0.8 : 0.65)],
      ];
    }
    return { id, number: idPlayer.number, position: idPlayer.position, side, role, path: normalize(path) };
  });
  // A defender can be the nearest rusher, the tackler and the recovering
  // player. Insert contact before the subsequent return instead of letting
  // the first animation branch that saw that player decide his final spot.
  for (const { player, kind, at } of input.geometry?.contacts ?? []) {
    const actor = actors.find((a) => a.id === player);
    if (!actor) continue;
    actor.role = kind;
    actor.path = [...actor.path.filter(([t]) => t < at[0] - 0.16), at, [1, at[1], at[2]]];
  }
  if (v5 && o === "fumble" && p.recoverer) {
    const actor = actors.find((a) => a.id === p.recoverer);
    if (actor) {
      const from = p.recoverer === p.runner && !dropped ? looseAt : recoverAt;
      actor.path = [
        ...actor.path.filter(([t]) => t < round(from)),
        point(from, loose),
        point(0.96, turnoverEnd),
        point(1, turnoverEnd),
      ];
    }
  }
  let path: Point[],
    carrier: string | null = null;
  if (immobile) {
    path = held([0, 0]);
  } else if (kick) {
    const spot: Spot = [kickoff ? 0 : o === "punt" ? -12 : -7, 0];
    const arrives: Spot = landing;
    const finishes: Spot =
      o === "blockedKick"
        ? [arrives[0] - input.returnYards, arrives[1]]
        : shot || input.touchback
          ? arrives
          : back;
    path = normalize([
      [0, [0, 0]],
      [0.09, [0, 0]],
      [0.17, spot],
      [0.26, spot],
      [0.48, mix(spot, arrives, 0.58)],
      [0.65, arrives],
      [0.8, mix(arrives, finishes, 0.3)],
      [0.96, finishes],
      [1, finishes],
    ]);
    carrier = !shot && input.returnYards ? (ret ?? null) : null;
  } else if (o === "sack" || o === "scramble" || o === "kneel" || qbFumble) {
    const qbPath = actors.find((a) => a.id === qb)?.path;
    path = [point(0, [0, 0]), point(0.09, [0, 0]), ...(qbPath ?? []).filter((a) => a[0] > 0.09)];
    carrier = qb ?? null;
  } else if (rushRun) {
    path = normalize([
      [0, [0, 0]],
      [0.09, [0, 0]],
      [0.12, quarterback],
      [0.25, handoff],
      [0.49, contact],
      [0.73, mix(contact, end, 0.48)],
      [0.96, end],
      [1, end],
    ]);
    carrier = runner ?? null;
  } else {
    const catchSpot =
      o === "throwaway" && !pass
        ? ([catchAt[0], targetSide >= 0 ? 27 : -27] as Spot)
        : o === "spike"
          ? ([0, 0] as Spot)
          : catchAt;
    const terminal =
      o === "interception"
        ? turnoverEnd
        : o === "complete" || o === "twoPoint" || o === "fumble" || backward
          ? end
          : catchSpot;
    path = normalize([
      [0, [0, 0]],
      [0.09, [0, 0]],
      [0.12, quarterback],
      [released, drop],
      [caught, catchSpot],
      [0.96, terminal],
      [1, terminal],
    ]);
    carrier = o === "interception" ? (ret ?? null) : o === "complete" || backward ? (receiver ?? null) : null;
  }
  if (o === "fumble") {
    path = [
      ...path.filter((t) => t[0] < looseAt),
      point(looseAt, loose),
      point(recoverAt, [loose[0] + 0.36, loose[1] - 0.5]),
      point((recoverAt + 0.96) / 2, mix(loose, turnoverEnd, 0.35)),
      point(0.96, turnoverEnd),
      point(1, turnoverEnd),
    ];
    carrier = v5 ? p.recoverer ?? null : ret ?? null;
  }
  const evidence: string[] = [];
  if (input.pressureTime != null && p.rusher)
    evidence.push(`Pressure arrived in ${input.pressureTime.toFixed(1)} seconds.`);
  if (throws && tactor && o !== "spike" && !backward)
    evidence.push(`The throw to #${tactor.player.number} traveled ${input.airYards} air yards.`);
  if (rushRun && input.contactYards != null)
    evidence.push(
      `First contact came ${Math.abs(input.contactYards)} yards ${input.contactYards < 0 ? "behind" : "beyond"} the line.`,
    );
  if (input.returnYards > 0) evidence.push(`The return gained ${input.returnYards} yards.`);
  type Control = { t: number; holder: string | null; kind: "snap" | "held" | "flight" | "loose" | "dead" };
  const control: Control[] = [{ t: 0, holder: null, kind: "snap" }];
  if (!immobile) {
    if (kick) {
      if (!kickoff)
        control.push({ t: 0.17, holder: shot ? (p.holder ?? null) : (kicker ?? null), kind: "held" });
      control.push(
        { t: 0.26, holder: null, kind: "flight" },
        { t: 0.65, holder: carrier, kind: carrier ? "held" : "dead" },
      );
    } else {
      control.push({ t: 0.12, holder: qb ?? null, kind: "held" });
      if (rushRun && o !== "kneel") control.push({ t: 0.25, holder: runner ?? null, kind: "held" });
      if (throws) {
        control.push({ t: released, holder: null, kind: "flight" });
        if (!dropped) {
          const secured = backward || o === "complete" || o === "fumble" || o === "twoPoint";
          control.push({
            t: caught,
            holder: o === "interception" ? ret ?? null : secured ? receiver ?? null : null,
            kind: secured || o === "interception" ? "held" : "dead",
          });
        }
      }
      if (o === "fumble") {
        control.push({ t: round(looseAt), holder: null, kind: "loose" });
        if (!v5 || carrier) control.push({ t: round(recoverAt), holder: carrier, kind: "held" });
      }
    }
  }
  control.push({ t: 1, holder: null, kind: "dead" });
  for (const transition of control) transition.t = round(transition.t);
  control.sort((a, b) => a.t - b.t);
  // During possession the ball follows the recorded carrier through cuts.
  // Flight and loose-ball anchors remain those of the adjudicated ball track.
  const at = (route: Point[], t: number): Point => {
    const next = route.findIndex((a) => a[0] >= t);
    if (next === 0) return [t, route[0][1], route[0][2]];
    if (next < 0) {
      const v = route[route.length - 1];
      return [t, v[1], v[2]];
    }
    const [t0, x0, y0] = route[next - 1],
      [t1, x1, y1] = route[next];
    const ratio = t1 > t0 ? (t - t0) / (t1 - t0) : 1;
    return [t, round(x0 + (x1 - x0) * ratio), round(y0 + (y1 - y0) * ratio)];
  };
  for (let n = 0; n < control.length - 1; n++) {
    const c = control[n],
      next = control[n + 1],
      actor = c.kind === "held" && c.holder ? actors.find((a) => a.id === c.holder) : null;
    if (!actor || next.t <= c.t) continue;
    const start = round(c.t),
      finish = round(next.t);
    path = [
      ...path.filter((q) => q[0] < start || q[0] > finish),
      at(actor.path, start),
      ...actor.path.filter((q) => q[0] > start && q[0] < finish),
      at(actor.path, finish),
    ].sort((a, b) => a[0] - b[0]);
  }
  const ball = { path, carrier, control };
  return { actors, ball, evidence };
}
