import {
  defaultPlan,
  generateRoster,
  matchesSituation,
  situationNames,
  starterBook,
} from "../_shared/call-sheet/book.ts";
import type {
  Player,
  Playbook,
  WeeklyPlan,
} from "../_shared/call-sheet/book.ts";
import { initialGame, simulateChunk } from "../_shared/call-sheet/engine.ts";
import {
  supportsRules,
  type RulesVersion,
} from "../_shared/call-sheet/state.ts";
import { netScrimmageYards, scorebook, snapCredit } from "../_shared/call-sheet/scorebook.ts";
import type {
  GameState,
  Side,
  SnapEvent,
} from "../_shared/call-sheet/engineTypes.ts";

interface FrozenTeam {
  id: string;
  name: string;
  rosterSeed?: string;
  roster?: (Player & { athleteId?: string })[];
  condition?: Record<
    string,
    {
      stamina: number;
      development: number;
      unavailable: boolean;
      workload: number;
    }
  >;
  book?: Partial<Playbook>;
  plan?: Partial<WeeklyPlan>;
}
export interface Lease {
  fixtureId: string;
  token: string;
  seed: string;
  chunk: number;
  state: GameState | null;
  input: {
    rulesVersion: number;
    home: FrozenTeam;
    away: FrozenTeam;
    postseason: boolean;
    wind?: number;
  };
}
export type ReportSnap = Omit<SnapEvent, "actors" | "ball">;
export type Rpc = <T>(
  name: string,
  args: Record<string, unknown>,
) => Promise<T>;

function teamSnapshot(team: FrozenTeam) {
  const slots = team.roster?.length
    ? team.roster
    : generateRoster(team.rosterSeed || team.id);
  // The franchise stores slot IDs for depth-chart edits. Waiver careers use
  // the athlete identity assigned on the server, independent of that slot.
  const roster = slots.map((p: Player & { athleteId?: string }) => {
    const id = p.athleteId || p.id;
    const health = team.condition?.[p.id];
    if (!health) return id === p.id ? p : { ...p, id };
    const fatigue = Math.min(
      3,
      Math.max(0, Math.floor((100 - health.stamina) / 15)),
    );
    const developed = Math.max(0, Math.min(3, health.development));
    const limit = (rating: number) => Math.max(45, Math.min(95, rating));
    return {
      ...p,
      id,
      depth: p.depth + (health.unavailable ? 53 : 0),
      ratings: {
        ...p.ratings,
        speed: limit(p.ratings.speed - fatigue),
        technique: limit(p.ratings.technique + developed - fatigue),
      },
    };
  });
  const book =
    team.book?.version === 1 && team.book.plays
      ? (team.book as Playbook)
      : starterBook();
  const plan =
    team.plan?.version === 1 ? (team.plan as WeeklyPlan) : defaultPlan();
  if (!team.plan?.version)
    plan.openingScript = plan.openingScript.filter((id) =>
      book.plays.some((p) => p.id === id),
    );
  return { id: team.id, name: team.name, roster, book, plan };
}

/** Advance through one drive (or quarter), with a hard packet-size limit. */
export function runDrive(job: Lease) {
  if (!supportsRules(job.input.rulesVersion))
    throw new Error("Unsupported football rules version");
  const input = {
    rulesVersion: job.input.rulesVersion,
    gameId: job.fixtureId,
    seed: job.seed,
    home: teamSnapshot(job.input.home),
    away: teamSnapshot(job.input.away),
    postseason: job.input.postseason,
    wind: job.input.wind,
  };
  let state = job.state ?? initialGame(input);
  const { drive, period } = state;
  const events: SnapEvent[] = [];
  do {
    const result = simulateChunk(input, state, 1);
    if (result.events.length !== 1)
      throw new Error("Official simulation did not advance");
    events.push(result.events[0]);
    state = result.state;
  } while (
    state.phase !== "final" &&
    state.drive === drive &&
    state.period === period &&
    events.length < 24
  );
  return {
    events,
    state,
    rulesVersion: input.rulesVersion,
    home: input.home,
    away: input.away,
  };
}

function callPacket(
  team: ReturnType<typeof teamSnapshot>,
  opponent: ReturnType<typeof teamSnapshot>,
  side: Side,
  plays: readonly ReportSnap[],
  rulesVersion: RulesVersion = 1,
) {
  const calls = new Map<
    string,
    { callId: string; label: string; count: number; clips: number[] }
  >();
  const rules = team.plan.rules.map((rule) => ({
    ...rule,
    opportunities: 0,
    fired: 0,
    clips: [] as number[],
  }));
  const positive: number[] = [],
    negative: number[] = [];
  let pressureChances = 0,
    fiveManProtections = 0,
    pressureSacks = 0;
  let defensiveDropbacks = 0,
    scrambleYards = 0,
    opposingScrambles = 0;
  const passOutcomes = new Set([
    "complete",
    "incomplete",
    "throwaway",
    "interception",
    "sack",
    "scramble",
  ]);
  const teamPlays = new Map(team.book.plays.map((p) => [p.id, p]));
  const opponentPlays = new Map(opponent.book.plays.map((p) => [p.id, p]));
  const scrambles = { home: 0, away: 0 };
  for (const play of plays) {
    const offenseSide = play.before.offense;
    const scramblesBefore = scrambles[offenseSide];
    const credited = rulesVersion >= 3;
    const dropback = credited ? snapCredit(play, offenseSide, "dropbacks") > 0 : passOutcomes.has(play.outcome);
    const scramble = credited ? dropback && snapCredit(play, offenseSide, "rushAttempts") > 0 : play.outcome === "scramble";
    if (play.counted && scramble) scrambles[offenseSide]++;
    const offenseId = play.privateTrace[offenseSide]?.callId;
    const formation = (offenseSide === side ? teamPlays : opponentPlays).get(
      offenseId ?? "",
    )?.formation;
    const trace = play.privateTrace[side];
    if (!trace) continue;
    const call = calls.get(trace.callId) ?? {
      callId: trace.callId,
      label: trace.label,
      count: 0,
      clips: [],
    };
    call.count += 1;
    if (call.clips.length < 3) call.clips.push(play.seq);
    calls.set(call.callId, call);
    const offense = play.before.offense === side;
    if (play.counted && dropback) {
      if (offense && play.rushers >= 5) {
        pressureChances++;
        if (play.protectors <= 5) fiveManProtections++;
        if (credited ? snapCredit(play, offenseSide, "sacksTaken") > 0 : play.outcome === "sack") pressureSacks++;
      } else if (!offense) {
        defensiveDropbacks++;
        if (scramble) {
          opposingScrambles++;
          scrambleYards += credited ? snapCredit(play, offenseSide, "rushYards") : play.yards;
        }
      }
    }
    const b = play.before;
    const context = {
      down: b.down,
      distance: b.toGo,
      spot: b.yard,
      quarter: b.period,
      clock: trace.decisionClock ?? b.clock,
      margin: b.score[side] - b.score[side === "home" ? "away" : "home"],
      scriptIndex: 0,
      scrambles: scramblesBefore,
      offensiveFormation: formation,
    };
    const unit = offense ? "offense" : "defense";
    let fired = false;
    for (const [index, rule] of rules.entries()) {
      const eligible = trace.eligibleRules
        ? trace.eligibleRules.includes(index)
        : rule.unit === unit && matchesSituation(rule.situation, context);
      if (!eligible)
        continue;
      rule.opportunities += 1;
      const selected = trace.eligibleRules
        ? trace.eligibleRules[0] === index
        : !fired && rule.playId === trace.callId && trace.reason === "rule: " + situationNames[rule.situation];
      if (selected) {
        fired = true;
        rule.fired += 1;
        if (rule.clips.length < 3) rule.clips.push(play.seq);
      }
    }
    if (play.counted && play.before.phase === "snap") {
      const offenseSucceeded =
        !play.turnover &&
        ((credited ? netScrimmageYards(play, offenseSide) : play.yards) >= play.before.toGo ||
          (play.scoringSide === play.before.offense && play.points === 6));
      const clips = offense === offenseSucceeded ? positive : negative;
      if (
        clips.length < 3 &&
        (offenseSucceeded || play.turnover || play.before.down >= 3)
      )
        clips.push(play.seq);
    }
  }
  const adjustments: string[] = [];
  if (pressureChances >= 3 && fiveManProtections && pressureSacks)
    adjustments.push(
      `They sent five or more on ${pressureChances} dropbacks and recorded ${pressureSacks} sacks there. You used five-man protection on ${fiveManProtections} of those snaps. Try keeping the back in on one call. That leaves one fewer route downfield.`,
    );
  if (opposingScrambles >= 2 && scrambleYards > 0)
    adjustments.push(
      `Their quarterback scrambled ${opposingScrambles} times for ${scrambleYards} yards on ${defensiveDropbacks} dropbacks. Try a spy in that package. It removes a defender from underneath coverage.`,
    );
  return {
    version: 1,
    teamId: team.id,
    adjustments,
    calls: [...calls.values()].sort((a, b) => b.count - a.count),
    rules,
    clips: { positive, negative },
  };
}

export function finalPacket(
  game: Pick<ReturnType<typeof runDrive>, "state" | "home" | "away"> & { rulesVersion?: RulesVersion },
  plays: ReportSnap[],
) {
  if (plays.length !== game.state.seq || plays.some((p, i) => p.seq !== i + 1))
    throw new Error("Incomplete scoring evidence");
  const rosters = {
    home: new Set(game.home.roster.map((player) => player.id)),
    away: new Set(game.away.roster.map((player) => player.id)),
  };
  // A side's team total and its named athlete's line must refer to the same
  // frozen roster. A null player is a legitimate team-only credit.
  for (const event of plays) {
    for (const credit of event.credits) {
      if (
        (credit.side !== "home" && credit.side !== "away") ||
        !Number.isFinite(credit.value) ||
        (credit.player !== null && !rosters[credit.side].has(credit.player))
      ) throw new Error(`Invalid official credit at snap ${event.seq}`);
    }
  }
  const squad =
    (game.rulesVersion ?? 1) >= 2
      ? [...rosters.home, ...rosters.away]
      : undefined;
  const summary = scorebook(plays, squad);
  if (
    summary.score.home !== game.state.score.home ||
    summary.score.away !== game.state.score.away
  )
    throw new Error("Official credits and terminal scoreboard differ");
  return {
    summary,
    home: callPacket(game.home, game.away, "home", plays, game.rulesVersion),
    away: callPacket(game.away, game.home, "away", plays, game.rulesVersion),
  };
}

/** Each RPC is a separate transaction. Losing a response either leaves the
 * lease to retry, or exposes the already committed checkpoint on the next claim. */
export async function drainQueue(
  rpc: Rpc,
  options: { chunks?: number; budgetMs?: number } = {},
) {
  const stop = performance.now() + (options.budgetMs ?? 20_000);
  let written = 0,
    completed = 0,
    failed = 0;
  for (let i = 0; i < (options.chunks ?? 12) && performance.now() < stop; i++) {
    const job = await rpc<Lease | null>("csf_claim_job", {});
    if (!job) break;
    const identity = { p_fixture_id: job.fixtureId, p_token: job.token };
    let stage = supportsRules(job.input.rulesVersion) ? "simulation" : "snapshot";
    try {
      const game = runDrive(job);
      let final = null;
      if (game.state.phase === "final") {
        stage = "storage";
        const previous = await rpc<ReportSnap[]>("csf_report_source", identity);
        stage = "credits";
        final = finalPacket(game, [...previous, ...game.events]);
      }
      stage = "storage";
      const stored = await rpc<boolean>("csf_store_chunk", {
        ...identity,
        p_before: job.chunk,
        p_state: game.state,
        p_events: game.events,
        p_final: final,
        p_names:
          job.chunk === 0
            ? Object.fromEntries(
                (["home", "away"] as const).map((side) => [
                  side,
                  Object.fromEntries(
                    game[side].roster.map((p) => [p.id, p.name]),
                  ),
                ]),
              )
            : null,
      });
      if (stored) {
        written++;
        if (final) completed++;
      }
    } catch {
      failed++;
      await rpc("csf_retry_job", { ...identity, p_code: stage });
    }
  }
  return { written, completed, failed };
}

export async function rebuildReports(rpc: Rpc, fixture: string) {
  const source = await rpc<{
    input: Lease["input"];
    state: GameState;
    events: ReportSnap[];
  } | null>("csf_rebuild_source", { p_fixture: fixture });
  if (!source || !supportsRules(source.input.rulesVersion)) return false;
  const packet = finalPacket(
    {
      rulesVersion: source.input.rulesVersion,
      state: source.state,
      home: teamSnapshot(source.input.home),
      away: teamSnapshot(source.input.away),
    },
    source.events,
  );
  return await rpc<boolean>("csf_restore_reports", {
    p_fixture: fixture,
    p_count: source.events.length,
    p_packet: packet,
  });
}
