import type { RulesVersion } from "../../../supabase/functions/_shared/call-sheet/state";
import { matchesScoutSituation, scoutSituations, situationNames, type Play } from "../../../supabase/functions/_shared/call-sheet/book";
import { netScrimmageYards, snapCredit } from "../../../supabase/functions/_shared/call-sheet/scorebook";
import { broadcastResult } from "./broadcastResult";
import type {
  BoardState,
  Point,
  PublicSnap,
  SnapEvent,
  Side,
} from "../../../supabase/functions/_shared/call-sheet/engineTypes";

export type { PublicSnap, Side, BoardState };
export interface PublicDepthRow {
  position: string;
  name: string;
  number: number;
  role: string;
  depth: number;
  available: boolean;
  strength: string;
}
export interface FilmTeam {
  id: string;
  name: string;
  abbreviation: string;
  color: string;
  venue?: string;
  awayColor?: string;
  fieldMark?: string;
  numberStyle?: string;
  helmetStripe?: string;
  crest?: string;
  crestFrame?: string;
  crestPattern?: string;
  crestPath?: string | null;
  players?: Record<string, string>;
}
export type CallDesign = Play | Pick<Play, "assignments" | "direction" | "unit">;
export interface FilmGame {
  rulesVersion?: RulesVersion;
  designs?: Record<string, CallDesign>;
  starterVersion?: number;
  id: string;
  week: number;
  home: FilmTeam;
  away: FilmTeam;
  events: PublicSnap[];
  postseason?: boolean;
}
export interface ScoutAdjustment {
  kind: "protection" | "coverage" | "fourthDown";
  label: string;
}
export interface Clip {
  game: FilmGame;
  snap: PublicSnap;
}
export type FilmOverlay = {
  seq: number;
  trace: SnapEvent["privateTrace"][Side];
};
export const otherSide = (side: Side): Side =>
  side === "home" ? "away" : "home";
export const periodName = (period: number) =>
  period <= 4 ? `Q${period}` : period === 5 ? "OT" : `OT${period - 4}`;
export const clockLabel = (clock: number) =>
  `${Math.floor(Math.max(0, clock) / 60)}:${String(Math.floor(Math.max(0, clock) % 60)).padStart(2, "0")}`;
export const downLabel = (b: BoardState) =>
  b.phase !== "snap"
    ? { kickoff: "Kickoff", freeKick: "Free kick", try: "Try", final: "Final" }[
        b.phase
      ]
    : `${["", "1st", "2nd", "3rd", "4th"][b.down] ?? b.down} & ${b.lineToGain >= 100 ? "goal" : b.toGo}`;
export const stadiumX = (board: BoardState, relativeYard: number) =>
  board.direction === 1 ? relativeYard : 100 - relativeYard;
export const fieldPosition = (board: BoardState) =>
  board.yard === 50
    ? "Midfield"
    : `${board.yard < 50 ? "Own" : "Opp"} ${Math.min(board.yard, 100 - board.yard)}`;
export const readable = (key: string) =>
  key
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .replace(/^./, (c) => c.toUpperCase());
export const opponentName = (g: FilmGame, team: string) =>
  g[g.home.id === team ? "away" : "home"].name;
export const isScrimmage = (s: PublicSnap) =>
  s.before.phase === "snap" && s.counted && s.outcome !== "kneel" &&
  s.outcome !== "spike" && snapCredit(s, s.before.offense, "plays") > 0;

/** Match players involved in the result, rather than the default back and
 * rusher each play carries on the call sheet. A sack has no targeted pass. */
export function keyMatchup(s: PublicSnap) {
  if (s.before.phase !== "snap" || !s.counted) return null;
  const { target, cover, rusher, qb, runner, tackler } = s.participants;
  const side = s.before.offense;
  const targeted = ["complete", "incomplete", "interception"].includes(s.outcome) ||
    (s.outcome === "fumble" && snapCredit(s, side, "targets") > 0);
  if (targeted && target && cover) return { attack: target, defense: cover, kind: "coverage" } as const;
  if (s.outcome === "throwaway" || s.outcome === "sack" || snapCredit(s, side, "sacksTaken") > 0) {
    return qb && rusher ? { attack: qb, defense: rusher, kind: "rush" } as const : null;
  }
  if (runner && tackler && ["run", "scramble", "fumble"].includes(s.outcome)) {
    return { attack: runner, defense: tackler, kind: "pursuit" } as const;
  }
  return null;
}

function matchesScoutSample(s: PublicSnap, kind: keyof typeof scoutSituations) {
  return matchesScoutSituation(scoutSituations[kind], {
    down: s.before.down,
    distance: s.before.toGo,
    margin: s.before.score.home - s.before.score.away,
  });
}
export function trackAt(path: Point[], time: number): [number, number] | null {
  if (!path.length) return null;
  if (time <= path[0][0]) return [path[0][1], path[0][2]];
  for (let i = 1; i < path.length; i++) {
    const [t, x, y] = path[i];
    if (time <= t) {
      const [last, a, b] = path[i - 1],
        ratio = t > last ? (time - last) / (t - last) : 1;
      return [a + (x - a) * ratio, b + (y - b) * ratio];
    }
  }
  const [, x, y] = path[path.length - 1];
  return [x, y];
}
export function successful(s: PublicSnap): boolean | null {
  if (!isScrimmage(s)) return null;
  if (s.turnover) return false;
  if (s.points === 6 && s.scoringSide === s.before.offense) return true;
  return (
    netScrimmageYards(s, s.before.offense) >=
    s.before.toGo * (s.before.down === 1 ? 0.4 : s.before.down === 2 ? 0.6 : 1)
  );
}
export function highlightWeight(s: PublicSnap) {
  if (
    !s.counted ||
    ["gameEnd", "twoMinute", "periodEnd", "timeout"].includes(s.outcome)
  )
    return 0;
  const late =
    s.before.period >= 4 &&
    s.before.clock <= 120 &&
    Math.abs(s.before.score.home - s.before.score.away) <= 8;
  const leadChanged =
    Math.sign(s.before.score.home - s.before.score.away) !==
    Math.sign(s.after.score.home - s.after.score.away);
  return (
    (s.points >= 2 ? 6 : 0) +
    (s.turnover ? 7 : 0) +
    (s.before.down === 4 ? 2 : 0) +
    (s.yards >= 20 || s.returnYards >= 25 ? 4 : 0) +
    (s.before.down >= 3 && s.before.phase === "snap" && successful(s) !== null
      ? 2
      : 0) +
    (s.before.yard >= 80 && s.before.down >= 3 ? 2 : 0) +
    (late ? 2 : 0) +
    (s.points > 0 && leadChanged ? 4 : 0)
  );
}
export function highlights(events: PublicSnap[], limit = 16) {
  const ranked = events
    .map((s) => ({ s, weight: highlightWeight(s) }))
    .filter((c) => c.weight > 0)
    .sort((a, b) => b.weight - a.weight || a.s.seq - b.s.seq);
  const counts = new Map<number, number>(),
    chosen: PublicSnap[] = [];
  for (const { s } of ranked) {
    if ((counts.get(s.driveId) ?? 0) >= 3) continue;
    chosen.push(s);
    counts.set(s.driveId, (counts.get(s.driveId) ?? 0) + 1);
    if (chosen.length >= limit) break;
  }
  return chosen.sort((a, b) => a.seq - b.seq);
}
export function drives(events: PublicSnap[]) {
  const groups = new Map<number, PublicSnap[]>();
  for (const s of events) {
    if (
      ["gameEnd", "periodEnd", "twoMinute", "timeout"].includes(s.outcome) ||
      s.before.phase === "kickoff" ||
      s.before.phase === "freeKick"
    )
      continue;
    const list = groups.get(s.driveId) ?? [];
    list.push(s);
    groups.set(s.driveId, list);
  }
  return [...groups.values()].map((list) => {
    const first = list[0];
    const last = list[list.length - 1];
    const score = list.find((s) => s.points >= 2);
    const terminal =
      score ??
      [...list].reverse().find((s) => s.before.phase === "snap") ??
      last;
    const official = list.filter(
      (s) =>
        s.counted &&
        s.credits.some(
          (c) =>
            c.side === first.before.offense &&
            c.stat === "plays" &&
            c.value > 0,
        ),
    );
    const endYard =
      terminal.points === 6 && terminal.scoringSide === first.before.offense
        ? 100
        : Math.max(
            0,
            Math.min(
              100,
              terminal.before.yard +
                (isScrimmage(terminal) ? terminal.yards : 0),
            ),
          );
    const result =
      score?.points === 6
        ? "Touchdown"
        : score?.points === 2
          ? "Safety"
          : score?.outcome === "fieldGoal"
            ? "Field goal"
            : terminal.turnover || (terminal.outcome === "punt" && terminal.participants.muffer)
              ? broadcastResult(terminal).label
              : readable(terminal.outcome);
    const seconds = list.reduce(
      (n, s) =>
        n +
        (s.before.period === s.after.period
          ? Math.max(0, s.before.clock - s.after.clock)
          : s.before.clock),
      0,
    );
    return {
      first,
      last,
      seconds,
      endYard,
      result,
      plays: official.length,
      yards: official.reduce((n, s) => n + netScrimmageYards(s, first.before.offense), 0),
    };
  });
}
export interface ScoutCut {
  title: string;
  label: string;
  test: (s: PublicSnap) => boolean;
  hit: (s: PublicSnap) => boolean;
  unit: "offense" | "defense";
  adjustment: ScoutAdjustment;
  tradeoff: string;
}
export const scoutCuts: ScoutCut[] = [
  {
    title: "Will they send a fifth rusher?",
    label: situationNames[scoutSituations.protection],
    unit: "defense",
    test: (s) =>
      isScrimmage(s) && matchesScoutSample(s, "protection") &&
      snapCredit(s, s.before.offense, "dropbacks") > 0,
    hit: (s) => s.rushers >= 5,
    adjustment: { kind: "protection", label: "Add protection help" },
    tradeoff: "Keeping a back in leaves one fewer receiver downfield.",
  },
  {
    title: "Do they run on first down?",
    label: situationNames[scoutSituations.coverage],
    unit: "offense",
    test: (s) => isScrimmage(s) && matchesScoutSample(s, "coverage"),
    hit: (s) => snapCredit(s, s.before.offense, "rushAttempts") > 0 &&
      snapCredit(s, s.before.offense, "dropbacks") === 0,
    adjustment: { kind: "coverage", label: "Prepare a run front" },
    tradeoff: "Another defender near the line gives the secondary less help.",
  },
  {
    title: "Will they go on fourth-and-short?",
    label: "Fourth & 1–2 · midfield · one score",
    unit: "offense",
    test: (s) =>
      s.counted &&
      s.before.phase === "snap" &&
      s.before.down === 4 &&
      s.before.toGo <= 2 &&
      Math.abs(s.before.score.home - s.before.score.away) <= 8 &&
      s.before.yard >= 40 &&
      s.before.yard <= 65 &&
      (isScrimmage(s) ||
        ["punt", "fieldGoal", "missedFieldGoal", "blockedKick"].includes(
          s.outcome,
        )),
    hit: isScrimmage,
    adjustment: { kind: "fourthDown", label: "Review fourth-down calls" },
    tradeoff: "A failed conversion gives the other team a short field.",
  },
];
export function scoutTeam(
  games: FilmGame[],
  teamId: string,
  throughWeek: number,
  cut: ScoutCut,
  split: "all" | "home" | "away" = "all",
) {
  const published = games
    .filter(
      (g) =>
        g.week <= throughWeek &&
        g.events.some((s) => s.after.phase === "final"),
    )
    .sort((a, b) => b.week - a.week || a.id.localeCompare(b.id));
  const sample = published
    .filter((g) =>
      split === "all"
        ? g.home.id === teamId || g.away.id === teamId
        : g[split].id === teamId,
    )
    .slice(0, 3);
  const sampleIds = new Set(sample.map((g) => g.id));
  const from = Math.min(...sample.map((g) => g.week));
  const observed: Clip[] = [],
    baseline: Clip[] = [];
  for (const game of published.filter((g) => g.week >= from))
    for (const snap of game.events) {
      const side =
        cut.unit === "offense"
          ? snap.before.offense
          : otherSide(snap.before.offense);
      if ((split !== "all" && side !== split) || !cut.test(snap)) continue;
      if (game[side].id === teamId) {
        if (sampleIds.has(game.id)) observed.push({ game, snap });
      } else baseline.push({ game, snap });
    }
  const hits = observed.filter((c) => cut.hit(c.snap)),
    misses = observed.filter((c) => !cut.hit(c.snap)),
    baseHits = baseline.filter((c) => cut.hit(c.snap)).length;
  return {
    sample,
    observed,
    hits,
    misses,
    baseHits,
    baseN: baseline.length,
    delta:
      observed.length >= 8 && baseline.length >= 8
        ? Math.round(
            100 * (hits.length / observed.length - baseHits / baseline.length),
          )
        : null,
  };
}
