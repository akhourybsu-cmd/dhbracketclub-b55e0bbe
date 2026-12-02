import type { RulesVersion } from "../../../supabase/functions/_shared/call-sheet/state";
// The reference population is completed games from this version of the DH engine.
// Weight each game once within each cell to keep repeated snaps on one drive
// from making a small sample look well established.
import type { BoardState, PublicSnap } from "./filmData";
export interface Cell {
  n: number;
  mean: number;
  variance: number;
}
export type CalibrationSnap = Pick<PublicSnap, "before" | "after"> & {
  actors: readonly unknown[];
};
type ModelKind = "ep" | "wp";
export interface Calibration {
  version: 1;
  rulesVersion?: RulesVersion;
  trainingGames: number;
  minGames: number;
  ep: Record<string, Cell>;
  wp: Record<string, Cell>;
}
const half = (b: BoardState) =>
  b.period <= 2 ? 1 : b.period <= 4 ? 2 : b.period - 2;
const clockBand = (b: BoardState) => {
  const seconds = b.clock + (b.period === 1 || b.period === 3 ? 900 : 0);
  return seconds <= 120
    ? "2m"
    : seconds <= 450
      ? "late"
      : seconds <= 900
        ? "mid"
        : "early";
};
const scoreBand = (b: BoardState) => {
  const diff =
    b.score[b.offense] - b.score[b.offense === "home" ? "away" : "home"];
  return diff <= -9
    ? "down9"
    : diff < 0
      ? "down1"
      : diff === 0
        ? "tie"
        : diff <= 8
          ? "up1"
          : "up9";
};
const yardBand = (b: BoardState) =>
  Math.min(4, Math.floor(Math.max(0, b.yard) / 20));
const stage = (b: BoardState) =>
  b.period <= 2 ? "H1" : b.period <= 4 ? "H2" : "OT";
function keys(b: BoardState, kind: ModelKind) {
  const y = yardBand(b),
    t = clockBand(b),
    d = b.phase === "snap" ? b.down : "-",
    gap = b.toGo <= 3 ? "short" : b.toGo <= 7 ? "mid" : "long";
  return kind === "ep"
    ? [`${b.phase}/${t}/${y}/${d}/${gap}`, `${b.phase}/${t}/${y}/${d}`]
    : [
        `${stage(b)}/${t}/${scoreBand(b)}/${b.phase}/${y}/${d}`,
        `${stage(b)}/${t}/${scoreBand(b)}/${b.phase}/${y}`,
      ];
}
function observations(events: CalibrationSnap[]) {
  const last = events[events.length - 1]?.after;
  if (!last || last.phase !== "final") return [];
  const ends = new Map<number, BoardState>();
  for (const s of events) ends.set(half(s.before), s.after);
  return events
    .filter((s) => s.before.phase !== "final" && s.actors.length > 0)
    .map((s) => {
      const b = s.before,
        side = b.offense,
        opp = side === "home" ? "away" : "home",
        end = ends.get(half(b))!;
      return {
        b,
        ep: end.score[side] - b.score[side] - (end.score[opp] - b.score[opp]),
        wp:
          last.score[side] === last.score[opp]
            ? 0.5
            : last.score[side] > last.score[opp]
              ? 1
              : 0,
      };
    });
}
export function fitCalibration(
  games: CalibrationSnap[][],
  minGames = 24,
): Calibration {
  const sums = {
    ep: new Map<string, number[]>(),
    wp: new Map<string, number[]>(),
  };
  for (const game of games) {
    const cells = {
      ep: new Map<string, [number, number]>(),
      wp: new Map<string, [number, number]>(),
    };
    for (const obs of observations(game))
      for (const kind of ["ep", "wp"] as const)
        for (const key of keys(obs.b, kind)) {
          const [sum, n] = cells[kind].get(key) ?? [0, 0];
          cells[kind].set(key, [sum + obs[kind], n + 1]);
        }
    for (const kind of ["ep", "wp"] as const)
      for (const [key, [sum, n]] of cells[kind]) {
        const list = sums[kind].get(key) ?? [];
        list.push(sum / n);
        sums[kind].set(key, list);
      }
  }
  function reduce(source: Map<string, number[]>) {
    const out: Record<string, Cell> = {};
    for (const [key, a] of source)
      if (a.length >= minGames) {
        const mean = a.reduce((n, x) => n + x, 0) / a.length;
        out[key] = {
          n: a.length,
          mean: Number(mean.toFixed(4)),
          variance: Number(
            (
              a.reduce((n, x) => n + (x - mean) ** 2, 0) / (a.length - 1 || 1)
            ).toFixed(4),
          ),
        };
      }
    return out;
  }
  return {
    version: 1,
    trainingGames: games.length,
    minGames,
    ep: reduce(sums.ep),
    wp: reduce(sums.wp),
  };
}
export function estimate(
  b: BoardState,
  model: Calibration,
  kind: ModelKind,
): Cell | null {
  if (b.phase === "final") {
    const d =
      b.score[b.offense] - b.score[b.offense === "home" ? "away" : "home"];
    return {
      n: model.trainingGames,
      mean: kind === "ep" ? 0 : d === 0 ? 0.5 : d > 0 ? 1 : 0,
      variance: 0,
    };
  }
  for (const key of keys(b, kind))
    if (model[kind][key]?.n >= model.minGames) return model[kind][key];
  return null;
}
export function playValue(s: PublicSnap, model: Calibration) {
  const wp0 = estimate(s.before, model, "wp"),
    wp1 = estimate(s.after, model, "wp");
  const ep0 = estimate(s.before, model, "ep"),
    ep1 = estimate(s.after, model, "ep");
  const same = s.before.offense === s.after.offense,
    points = s.points * (s.scoringSide === s.before.offense ? 1 : -1);
  const crossed = half(s.after) !== half(s.before);
  return {
    wp: wp0,
    wpa: wp0 && wp1 ? (same ? wp1.mean : 1 - wp1.mean) - wp0.mean : null,
    epa:
      ep0 && (crossed || ep1)
        ? points + (crossed ? 0 : ep1!.mean * (same ? 1 : -1)) - ep0.mean
        : null,
  };
}
export function evaluateHoldout(
  games: CalibrationSnap[][],
  model: Calibration,
) {
  const cuts: Record<
    string,
    {
      n: number;
      covered: number;
      wp: number;
      wpActual: number;
      brier: number;
      epN: number;
      epError: number;
    }
  > = {};
  for (const game of games)
    for (const obs of observations(game)) {
      const w = estimate(obs.b, model, "wp"),
        ep = estimate(obs.b, model, "ep");
      for (const key of [
        "all",
        "clock/" + clockBand(obs.b),
        "field/" + yardBand(obs.b),
        "score/" + scoreBand(obs.b),
      ]) {
        const c = (cuts[key] ??= {
          n: 0,
          covered: 0,
          wp: 0,
          wpActual: 0,
          brier: 0,
          epN: 0,
          epError: 0,
        });
        c.n++;
        if (w) {
          c.covered++;
          c.wp += w.mean;
          c.wpActual += obs.wp;
          c.brier += (w.mean - obs.wp) ** 2;
        }
        if (ep) {
          c.epN++;
          c.epError += (ep.mean - obs.ep) ** 2;
        }
      }
    }
  return Object.fromEntries(
    Object.entries(cuts).map(([key, c]) => [
      key,
      {
        snaps: c.n,
        wpCoverage: +(c.covered / c.n).toFixed(3),
        wpMean: c.covered ? +(c.wp / c.covered).toFixed(3) : null,
        winRate: c.covered ? +(c.wpActual / c.covered).toFixed(3) : null,
        brier: c.covered ? +(c.brier / c.covered).toFixed(3) : null,
        epCoverage: +(c.epN / c.n).toFixed(3),
        epRmse: c.epN ? +Math.sqrt(c.epError / c.epN).toFixed(2) : null,
      },
    ]),
  );
}
