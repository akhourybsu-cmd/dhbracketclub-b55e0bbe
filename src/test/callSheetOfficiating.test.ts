import { describe, expect, it } from "vitest";
import { defaultPlan, generateRoster, starterBook } from "../../supabase/functions/_shared/call-sheet/book";
import {
  initialGame,
  simulateSnap,
  scorebook,
  type GameState,
  type SnapDecision,
} from "../../supabase/functions/_shared/call-sheet/engine";
const franchise = (id: string) => ({
  id,
  name: id,
  roster: generateRoster(id),
  book: starterBook(),
  plan: defaultPlan(),
});
const input = { gameId: "administration", seed: "v1", home: franchise("Copper"), away: franchise("Cliff") };
const at = (extra: Partial<GameState> = {}): GameState => ({
  ...initialGame(input),
  offense: "home",
  direction: 1,
  phase: "snap",
  yard: 35,
  lineToGain: 45,
  down: 1,
  toGo: 10,
  drive: 2,
  ...extra,
});
const snap = (s: GameState, d: SnapDecision) => simulateSnap(input, s, d);
describe("DH Pro field rulings", () => {
  it("allows the second team an overtime possession after the first kickoff is returned for a touchdown", () => {
    const scored = snap(at({ phase: "kickoff", period: 5 }), {
      outcome: "kickoff",
      yards: 60,
      returnYards: 95,
    });
    expect(scored.state).toMatchObject({
      phase: "try",
      yard: 85,
      offense: "away",
      score: { home: 0, away: 6 },
      otPossessions: { home: 0, away: 1 },
    });
    const extra = snap(scored.state, { outcome: "extraPoint", made: true, seconds: 0 });
    expect(extra.state.phase).toBe("kickoff");
    const returned = snap(extra.state, {
      outcome: "kickoff",
      touchback: true,
      touchbackSpot: 35,
      seconds: 0,
    });
    expect(returned.state).toMatchObject({ phase: "snap", offense: "home", yard: 35 });
  });
  it("ends overtime on a first-possession defensive touchdown or safety", () => {
    const intercepted = snap(at({ period: 5, yard: 14, lineToGain: 24 }), {
      outcome: "interception",
      yards: 1,
      returnYards: 15,
    });
    expect(intercepted.state).toMatchObject({ phase: "final", score: { home: 0, away: 6 } });
    const safety = snap(at({ period: 5, yard: 3, lineToGain: 13 }), { outcome: "sack", yards: -4 });
    expect(safety.state).toMatchObject({ phase: "final", score: { home: 0, away: 2 } });
  });
  it("continues tied playoff overtime and expires regular overtime at ten minutes", () => {
    const expired = at({ period: 5, clock: 0, yard: 76, down: 2, lineToGain: 80, toGo: 4 });
    expect(simulateSnap(input, expired).state.phase).toBe("final");
    expect(simulateSnap({ ...input, postseason: true }, expired).state).toMatchObject({
      period: 6,
      clock: 900,
      phase: "snap",
      offense: "home",
      yard: 76,
      down: 2,
      toGo: 4,
      lineToGain: 80,
    });
  });
  it("records two for a defensive return of a missed try and the original scorer kicks off", () => {
    const { state, event } = snap(at({ phase: "try", yard: 85, score: { home: 6, away: 0 } }), {
      outcome: "extraPoint",
      made: false,
      defensiveTryReturn: true,
      seconds: 0,
    });
    expect(state).toMatchObject({ phase: "kickoff", offense: "home", score: { home: 6, away: 2 } });
    expect(event).toMatchObject({ scoringSide: "away", points: 2 });
    expect(scorebook([event]).teams.away.defensiveConversions).toBe(1);
  });
  it("preserves the completed pass, receiving yards and YAC when the receiver loses the ball", () => {
    const { event, state } = snap(at(), {
      outcome: "fumble",
      basis: "complete",
      yards: 12,
      airYards: 8,
      lost: true,
      returnYards: 4,
    });
    const totals = scorebook([event]),
      receiver = event.participants.target;
    expect(receiver).toBeTruthy();
    expect(event.participants.runner).toBe(receiver);
    expect(totals.teams.home).toMatchObject({
      passYards: 12,
      receivingYards: 12,
      receptions: 1,
      completions: 1,
      yac: 4,
      fumblesLost: 1,
    });
    expect(totals.players[receiver]).toMatchObject({ receivingYards: 12, fumblesLost: 1 });
    expect(totals.teams.home.rushAttempts).toBeUndefined();
    expect(totals.teams.away.fumbleRecoveries).toBe(1);
    expect(state).toMatchObject({ offense: "away", yard: 57 });
  });
  it("uses the placekick spot on a missed field goal, with a floor at the receiving team's 20", () => {
    expect(snap(at({ yard: 63 }), { outcome: "missedFieldGoal" }).state).toMatchObject({
      offense: "away",
      yard: 44,
    });
    expect(snap(at({ yard: 94 }), { outcome: "missedFieldGoal" }).state.yard).toBe(20);
  });
  it("administers type-specific touchbacks and a fair-caught punt", () => {
    for (const spot of [20, 35] as const)
      expect(
        snap(at({ phase: "kickoff" }), { outcome: "kickoff", touchback: true, touchbackSpot: spot }).state
          .yard,
      ).toBe(spot);
    const punt = snap(at({ yard: 44 }), {
      outcome: "punt",
      yards: 43,
      returnYards: 0,
      fielding: "fair catch",
    });
    expect(punt.state.yard).toBe(13);
    expect(punt.event.commentary).toContain("Fair catch");
  });
  it("charges an elected late false-start runoff and preserves half-distance enforcement", () => {
    const penalty = {
      outcome: "penalty",
      seconds: 0,
      penalty: { name: "False start", against: "home", yards: 5, disposition: "accepted" },
    } as const;
    const s = at({
      period: 4,
      clock: 18,
      clockRunning: true,
      timeouts: { home: 0, away: 0 },
      yard: 6,
      lineToGain: 16,
    });
    expect(snap(s, penalty).state).toMatchObject({ clock: 8, yard: 3, toGo: 13, down: 1 });
    expect(penalty.penalty.yards).toBe(5);
    expect(snap({ ...s, timeouts: { home: 1, away: 0 } }, penalty).state).toMatchObject({
      clock: 18,
      timeouts: { home: 0, away: 0 },
    });
  });
  it("awards defensive interference to the foul spot and permits an untimed down", () => {
    const snapResult = snap(at({ period: 4, clock: 3, down: 3, toGo: 21, lineToGain: 56 }), {
      outcome: "incomplete",
      seconds: 3,
      penalty: { name: "Pass interference", against: "away", yards: 18, disposition: "accepted" },
    });
    expect(snapResult.state).toMatchObject({
      yard: 53,
      lineToGain: 63,
      toGo: 10,
      down: 1,
      clock: 0,
      untimed: true,
    });
    expect(snapResult.event.counted).toBe(false);
    const play = snap(snapResult.state, { outcome: "fieldGoal", seconds: 0 });
    expect(play.event.points).toBe(3);
  });
});

it.each([
  ["post-wheel", "quarters", { RB: 2, WR: 2, TE: 1 }, { DB: 6, LB: 1, DL: 4 }],
  ["stick", "press-one", { WR: 4, TE: 0, RB: 1 }, { DB: 5, LB: 2, DL: 4 }],
  ["outside-zone", "bear", { WR: 2, TE: 2, RB: 1 }, { DB: 4, LB: 2, DL: 5 }],
] as const)("dresses the actual personnel for %s vs %s", (attack, coverage, offCount, defCount) => {
  const team = (side: "home" | "away", playId: string) => ({
    ...input[side],
    plan: {
      ...input[side].plan,
      rules: [
        {
          unit: side === "home" ? ("offense" as const) : ("defense" as const),
          situation: "thirdMedium" as const,
          playId,
        },
      ],
    },
  });
  const match = { ...input, home: team("home", attack), away: team("away", coverage) };
  const state = at({ down: 3, toGo: 5, lineToGain: 40 });
  const { event } = simulateSnap(match, state, { outcome: "run", yards: 3 });
  for (const [side, counts] of [
    ["home", offCount],
    ["away", defCount],
  ] as const) {
    const actors = event.actors.filter((a) => a.side === side);
    expect(new Set(actors.map((a) => a.id)).size).toBe(11);
    for (const [position, n] of Object.entries(counts))
      expect(actors.filter((a) => a.position === position)).toHaveLength(n);
  }
});

it("replaces an injured specialist with the active emergency kicker without changing the frozen depth chart", () => {
  const kicker = input.home.roster.find((p) => p.position === "K")!;
  const punter = input.home.roster.find((p) => p.position === "P")!;
  const { event } = simulateSnap(input, at({ injuries: { [kicker.id]: 24 } }), {
    outcome: "fieldGoal",
    seconds: 5,
  });
  expect(event.participants.kicker).toBe(punter.id);
  expect(event.actors.map((v) => v.id)).not.toContain(kicker.id);
  expect(input.home.roster.find((p) => p.id === kicker.id)?.active).toBe(true);
});
