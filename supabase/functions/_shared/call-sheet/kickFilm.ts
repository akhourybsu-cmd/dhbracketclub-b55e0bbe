// DH Pro 5. Build the replay around the officiated touch and recovery.
// All alignments below use yards from the kicking team's own goal.
import type { BallTrack, FilmActor, Point, Side } from "./engineTypes.ts";
import { hashY } from "./spatialGeometry.ts";
import { clamp, other } from "./state.ts";
import type { FilmStarter, TrackingInput } from "./tracking.ts";

type Spot = [yard: number, lateral: number];
type Path = [number, Spot][];
const round = (n: number) => Math.round(n * 100) / 100;
const middle: Spot = [0, 0];
const lanes = [-23, -18, -13, -7, -1.5, 1.5, 7, 13, 18, 23];
const approach = (a: Spot, b: Spot, t: number): Spot =>
  [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

export function specialTeamsFilm(input: TrackingInput) {
  const { before: b, participants: p, outcome, geometry } = input;
  const hash = hashY(b);
  const project = (frames: Path): Point[] => frames.map(([time, [x, y]]) => [
    time, round(clamp(b.direction === 1 ? x : 100 - x, 0, 100)), round(clamp(hash + b.direction * y, 0, 53.3)),
  ]);
  const dynamic = outcome === "kickoff" || outcome === "freeKick";
  const onside = geometry?.onside;
  const placement = !!p.holder;
  const punt = outcome === "punt" || (outcome === "blockedKick" && !placement);
  const rush = outcome === "twoPoint";
  const defensiveTry = input.points === 2 && input.scoringSide === other(b.offense);
  const blocked = outcome === "blockedKick" || defensiveTry;
  const line: Spot = [b.yard, 0];
  const foot: Spot = [b.yard - (punt ? 12 : placement ? 7 : 0), 0];
  const catchAt = blocked ? 0.5 : 0.65;
  const muffer = onside?.muffed ? onside.firstToucher : p.muffer;
  const secured = muffer ? 0.75 : catchAt;
  const touchback = input.touchback || (punt && !blocked && b.yard + input.yards >= 100);
  const touch: Spot = [
    onside?.firstTouchYard ?? (defensiveTry ? b.yard - (rush ? 1 : 4) :
      touchback || (placement && !blocked) ? 100 : b.yard + (input.kickYards ?? input.yards)),
    onside ? -12 : ((input.aimY ?? hash) - hash) * b.direction,
  ];
  const recovered: Spot = onside ? [onside.recoveryYard, -12] :
    p.muffer ? [touch[0], touch[1] + 1] : touch;
  const last = geometry?.dead;
  const finish: Spot = last
    ? [b.direction === 1 ? last.x : 100 - last.x, (last.y - hash) * b.direction]
    : defensiveTry ? middle : [recovered[0] - input.returnYards, recovered[1]];
  const carrier = touchback || p.downer || (placement && !blocked)
    ? null : (onside?.recoverer ?? p.recoverer ?? p.returner ?? null);
  const carry: Path = [[secured, recovered], [0.8, approach(recovered, finish, 0.45)], [0.96, finish], [1, finish]];
  const ball: BallTrack = { carrier, path: [] };
  const control: NonNullable<BallTrack["control"]> = [{ t: 0, holder: null, kind: "snap" }];
  const frames: Path = [[0, line], [0.09, line]];
  const quarterback: Spot = [b.yard - 2, 0];
  const exchange: Spot = [b.yard - 3, 0.5];
  const strip: Spot = [b.yard, 0.7];
  if (rush) {
    // Defensive conversion on a two-point carry.
    frames.push([0.12, quarterback], [0.25, exchange], [0.42, strip]);
    control.push({ t: 0.12, holder: p.qb, kind: "held" }, { t: 0.25, holder: p.runner, kind: "held" },
      { t: 0.42, holder: null, kind: "loose" });
  } else {
    if (!dynamic && !onside) {
      frames.push([0.17, foot]);
      control.push({ t: 0.17, holder: p.holder ?? p.kicker, kind: "held" });
    }
    frames.push([0.26, foot]);
    control.push({ t: 0.26, holder: null, kind: "flight" });
    if (blocked) {
      frames.push([0.35, [b.yard, 0]]);
      control.push({ t: 0.35, holder: null, kind: "loose" });
    }
  }
  if (muffer) {
    frames.push([catchAt, touch]);
    control.push({ t: catchAt, holder: null, kind: "loose" });
  }
  if (carrier) {
    frames.push(...carry);
    control.push({ t: secured, holder: carrier, kind: "held" });
  } else {
    frames.push([catchAt, touch], [1, touch]);
    control.push({ t: catchAt, holder: null, kind: "dead" });
  }
  ball.path = project(frames);
  control.push({ t: 1, holder: null, kind: "dead" });
  ball.control = control;

  function actor(player: FilmStarter, index: number, side: Side): FilmActor {
    const off = side === b.offense;
    const { id, number, position } = player;
    const record = (role: string, path: Path): FilmActor => ({ id, number, position, side, role, path: project(path) });
    if (id === p.holder) return record("holder", [[0, foot], [0.26, foot], [1, foot]]);
    if (id === p.kicker) {
      const setup: Spot = [foot[0] - (punt ? 0 : 3), punt ? 0 : -1.5];
      return record(punt ? "punter" : "kicker", [[0, setup], [0.17, punt ? foot : approach(setup, foot, 0.65)],
        [0.26, foot], [1, [foot[0] + 3, 1.4]]]);
    }
    if (rush && id === p.qb) return record("handoff", [[0, quarterback], [0.12, quarterback], [0.25, exchange], [1, quarterback]]);
    if (rush && id === p.runner) return record("carry", [[0, [b.yard - 5, 0]], [0.25, exchange], [0.42, strip], [1, strip]]);
    let start: Spot, release = 0.09;
    let role = off ? "kick coverage" : "return block";
    if (dynamic) {
      // Ten across the receiving 40, seven on the 35 and two in the setup
      // zone. Only the deep pair and kicker can move before the landing.
      if (off) start = [60, lanes[index - 1]];
      else if (index === 8 || index === 10) start = [94, index === 8 ? -6 : 12];
      else start = [index < 7 ? 65 : 68, index < 7 ? (index - 3) * 7 : index === 7 ? -10 : 10];
      release = off || (index !== 8 && index !== 10) ? catchAt : 0.26;
    } else if (onside) {
      start = [b.yard + (off ? -1 : 10 + (index % 2)), off ? lanes[index - 1] : (5 - index) * 4];
      release = 0.26;
    } else {
      start = [b.yard + (off ? 0 : 1), (index - 5) * 1.6];
      if (off && index === 3) start = line;
      if (!off && id === p.returner && punt && !blocked) start = [touch[0] - 2, touch[1] + 3];
      if (placement || blocked || rush) role = off ? "block" : "pressure";
    }
    const path: Path = [[0, start], [release, start]];
    if (id === muffer) path.push([catchAt, touch]);
    if (id === carrier) {
      path.push(...carry);
      role = onside || blocked || muffer ? "recovery" : "returner";
    } else if (id === p.downer) {
      path.push([catchAt, touch], [1, touch]);
      role = "downer";
    } else if (id === muffer) {
      path.push([1, touch]);
      role = "muff";
    } else if (placement && !blocked) {
      path.push([0.29, [b.yard + (off ? 0 : 0.4), start[1] * 0.9]], [1, start]);
    } else if (touchback && dynamic) {
      path.push([1, start]);
    } else {
      const lane: Spot = [finish[0] + (off ? -1 : 1) * (index % 3), finish[1] + (index - 5) * 1.4];
      path.push([0.81, approach(start, lane, 0.54)], [1, lane]);
    }
    return record(role, path);
  }
  const actors = [
    ...input.offenseActors.map((player, i) => actor(player, i, b.offense)),
    ...input.defenseActors.map((player, i) => actor(player, i, other(b.offense))),
  ];
  const evidence = input.returnYards ? [`The return gained ${input.returnYards} yards.`] : [];
  return { actors, ball, evidence };
}
