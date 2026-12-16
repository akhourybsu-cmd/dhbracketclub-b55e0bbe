import { describe, expect, it } from "vitest";
import { defaultPlan, generateRoster, starterBook } from "../../supabase/functions/_shared/call-sheet/book";
import {
  initialGame,
  scorebook,
  simulateSnap,
  type GameInput,
  type GameState,
  type SnapDecision,
} from "../../supabase/functions/_shared/call-sheet/engine";
import { situationalCall, stopForInjury } from "../../supabase/functions/_shared/call-sheet/clock";

const team = (name: string) => ({
  id: name,
  name,
  roster: generateRoster(name),
  book: starterBook(),
  plan: defaultPlan(),
});
const game: GameInput = {
  gameId: "kicks",
  seed: "football",
  rulesVersion: 5,
  home: team("Bay"),
  away: team("Ridge"),
};
const leading = { home: 19, away: 20 };
const state = (patch: Partial<GameState> = {}): GameState => ({
  ...initialGame(game),
  phase: "snap",
  drive: 4,
  offense: "away",
  period: 4,
  clock: 90,
  warnings: [4],
  direction: 1,
  score: { home: 26, away: 24 },
  timeouts: { home: 0, away: 0 },
  yard: 40,
  lineToGain: 50,
  down: 1,
  toGo: 10,
  ...patch,
});
const falseStart: SnapDecision = {
  outcome: "penalty",
  penalty: { name: "False start", against: "away", disposition: "accepted", yards: 5 },
};
const snap = (play: SnapDecision, patch: Partial<GameState> = {}) => simulateSnap(game, state(patch), play);
const run: SnapDecision = { outcome: "run", yards: 3, seconds: 5 };
const fumble: SnapDecision = { ...run, outcome: "fumble", basis: "run", yards: 6, lost: false };

describe("DH Pro 5 final drives", () => {
  it.each([1, 2, 3])("protects a %i point lead without taking a safety", (lead) => {
    for (const yard of [1, 2, 3, 4]) {
      const start = state({ yard, lineToGain: yard + 10, clock: 2, score: { home: 20 - lead, away: 20 } });
      const result = simulateSnap(game, start);
      expect(result.event).toMatchObject({ outcome: yard === 1 ? "run" : "kneel", points: 0 });
      expect(result.state.score).toEqual(start.score);
      expect(result.state.clock).toBe(0);
      expect(simulateSnap(game, result.state).state.phase).toBe("final");
    }
  });
  it("checks every projected snap, down and timeout before going to the knee", () => {
    const choice = (yard: number, down: number, timeouts: number, clock: number) =>
      situationalCall(
        game,
        state({ yard, down, score: leading, timeouts: { home: timeouts, away: 0 }, clock }),
      );
    expect(choice(2, 1, 0, 42)).toBe("kneel");
    expect(choice(2, 1, 0, 43)).toBe("secure");
    expect(choice(2, 1, 1, 42)).toBe("secure");
    expect(choice(3, 1, 1, 42)).toBe("kneel");
    expect(choice(4, 3, 1, 42)).toBeNull();
    expect(choice(3, 1, 0, 120)).toBe("secure");
    expect(choice(4, 1, 0, 120)).toBe("kneel");
    expect(choice(4, 1, 1, 120)).toBeNull();
    expect(choice(1, 4, 0, 2)).toBe("secure");
    expect(choice(3, 4, 0, 3)).toBeNull();
  });
  it("uses a genuine last play when time is too short to waste a down", () => {
    for (const clock of [7, 10]) {
      const start = state({
        yard: 72,
        lineToGain: 82,
        clock,
        clockRunning: true,
        score: { home: 26, away: 20 },
      });
      const { event } = simulateSnap(game, start);
      expect(event.offenseConcept).toBe("End zone");
      expect(event.geometry?.pass?.touch[0]).toBe(28);
      expect(event.outcome).not.toBe("spike");
    }
    const kick = simulateSnap(game, state({ yard: 90, lineToGain: 100, clock: 1 }));
    expect(kick.event.offenseConcept).toBe("Field goal");
    for (const down of [1, 4]) {
      const hurried = simulateSnap(
        game,
        state({ yard: 90, lineToGain: 100, clock: 7, clockRunning: true, down }),
      );
      expect(hurried.event.offenseConcept).toBe("End zone");
    }
    const change = simulateSnap(
      game,
      state({ yard: 90, lineToGain: 100, clock: 13, clockRunning: true, down: 4 }),
    );
    expect(change.event.offenseConcept).toBe("Field goal");
    expect(change.event.clock?.setup).toBe(12);
    const spike = simulateSnap(game, state({ yard: 90, lineToGain: 100, clock: 10, clockRunning: true }));
    expect(spike.event.outcome).toBe("spike");
    expect(spike.state.clock).toBeGreaterThan(0);
    expect(spike.state.clockRunning).toBe(false);
    expect(simulateSnap(game, spike.state).event.offenseConcept).toBe("Field goal");
  });
  it("lets time expire after an inbounds self-recovery with no timeout", () => {
    const after = snap(fumble, { yard: 90, lineToGain: 100, clock: 10 });
    expect(after.state).toMatchObject({ yard: 96, clock: 5, clockRunning: true, playClock: 40 });
    expect(after.event.clock).toMatchObject({ restart: "running", reason: "Inbounds offensive recovery" });
    expect(after.event.participants.recoverer).toBe(after.event.participants.runner);
    const expiry = simulateSnap(game, JSON.parse(JSON.stringify(after.state)));
    expect(expiry.event.outcome).toBe("periodEnd");
    expect(simulateSnap(game, expiry.state).state).toMatchObject({
      phase: "final",
      score: { home: 26, away: 24 },
    });
    const saved = simulateSnap(game, { ...after.state, timeouts: { home: 0, away: 1 } });
    expect(saved.event.clock).toMatchObject({ restart: "snap", timeout: "away" });
    expect(simulateSnap(game, saved.state).event.offenseConcept).toBe("Field goal");
  });
  it("uses the actual possession, sideline and injury rulings on loose balls", () => {
    expect(snap({ ...fumble, lost: true }).event.clock?.reason).toBe("Change of possession");
    expect(snap(fumble, { down: 4 }).state.clockRunning).toBe(false);
    expect(snap({ ...fumble, outOfBounds: true }).event.clock).toMatchObject({
      restart: "snap",
      reason: "Out of bounds",
    });
    const { state: s, event: e } = snap(fumble, { timeouts: { home: 0, away: 1 } });
    stopForInjury(s, e, "away", game);
    expect(s.clockRunning).toBe(false);
    expect(e.clock).toMatchObject({ reason: "Injury timeout", timeout: "away" });
    expect(s.timeouts.away).toBe(0);
  });
  it("disallows a teammate's forward advance on fourth down or after the warning", () => {
    const player = game.away.roster.find((p) => p.role === "Center")!.id;
    const play = { ...fumble, recoveryId: player, advance: 5 };
    const early = snap(play, { clock: 340, warnings: [] });
    expect(early.event.participants.recoverer).toBe(player);
    expect(early.state).toMatchObject({ yard: 51, down: 1 });
    expect(scorebook([early.event]).players[player]).toMatchObject({
      fumbleRecoveries: 1,
      fumbleRecoveryYards: 5,
    });
    expect(snap(play).state).toMatchObject({ yard: 46, down: 2 });
    expect(snap(play, { clock: 340, warnings: [], down: 4 }).state).toMatchObject({
      offense: "home",
      yard: 54,
    });
    expect(snap({ ...play, advance: -2 }).state.yard).toBe(44);
  });
});

describe("DH Pro 5 flag and clock administration", () => {
  it.each([
    [4, 90, 80],
    [5, 51, 41],
    [4, 14, 4],
    [2, 90, 80],
  ])("charges a runoff in Q%i at %i", (period, clock, expected) => {
    const start = state({ period, clock, warnings: [period], clockRunning: true });
    const result = simulateSnap(game, start, falseStart);
    expect(result.state).toMatchObject({
      clock: expected,
      clockRunning: true,
      playClock: 30,
      down: 1,
      yard: 35,
    });
    expect(result.event.clock).toMatchObject({ restart: "ready", runoff: 10, playClock: 30 });
    const resumed = simulateSnap(game, JSON.parse(JSON.stringify(result.state)), undefined, false);
    expect(resumed.state).toEqual(simulateSnap(game, result.state).state);
    expect(resumed.event.clock!.setup).toBeLessThanOrEqual(30);
  });
  it("charges a timeout when available and allows the defense to decline the runoff", () => {
    const saved = snap(falseStart, { clockRunning: true, timeouts: { home: 0, away: 1 } });
    expect(saved.state).toMatchObject({ clock: 90, clockRunning: false, timeouts: { away: 0 } });
    expect(saved.event.clock?.timeout).toBe("away");
    const declined = snap(falseStart, { clockRunning: true, score: leading });
    expect(declined.event.clock?.reason).toContain("runoff declined");
    expect(declined.state.clock).toBe(90);
    expect(snap(falseStart, { clock: 8, clockRunning: true }).state.clock).toBe(0);
    expect(snap(falseStart, { clock: 8, clockRunning: false }).state.clock).toBe(8);
    const postseason = simulateSnap(
      { ...game, postseason: true },
      state({ period: 5, clockRunning: true }),
      falseStart,
    );
    expect(postseason.state.clock).toBe(90);
  });
  it("separates setup time from live play, even at minimum tempo", () => {
    const slow = { ...game, away: { ...game.away, plan: { ...game.away.plan, tempo: 0 } } };
    for (const playClock of [25, 30, 40] as const) {
      const before = state({ period: 1, clock: 660, clockRunning: true, playClock });
      const { event } = simulateSnap(slow, before);
      expect(event.clock!.setup).toBeLessThan(playClock);
      expect(event.clock!.setup).toBeGreaterThanOrEqual(playClock - 2);
    }
  });
  it.each(["accepted", "declined"] as const)(
    "starts on the snap after an %s late offensive hold",
    (disposition) => {
      const decision = {
        ...run,
        penalty: { name: "Offensive holding", against: "away" as const, disposition, yards: 10 },
      };
      expect(snap(decision, { clock: 245 }).state.clockRunning).toBe(false);
      expect(snap(decision, { clock: 500 }).state.clockRunning).toBe(true);
      expect(snap(decision, { period: 2, clock: 105 }).state.clockRunning).toBe(false);
    },
  );
  it.each([1, 2, 3, 4, 5])("replays offsetting fouls in the correct period for Q%i", (period) => {
    const start = state({ period, clock: 1 });
    const next = simulateSnap(game, start, {
      ...run,
      penalty: { name: "Offside", against: "home", yards: 0, disposition: "offsetting" },
    });
    if (period === 1 || period === 3) {
      expect(next.state.untimed).toBe(false);
      expect(simulateSnap(game, next.state).state).toMatchObject({
        period: period + 1,
        down: 1,
        yard: 40,
        clock: 900,
      });
    } else {
      expect(next.state.untimed).toBe(true);
      const delay = simulateSnap(game, next.state, falseStart);
      expect(delay.state).toMatchObject({ untimed: true, clock: 0, down: 1, yard: 35 });
      const neutral = simulateSnap(game, delay.state, {
        ...falseStart,
        penalty: { name: "Neutral zone infraction", against: "home", yards: 5, disposition: "accepted" },
      });
      expect(neutral.state).toMatchObject({ untimed: true, clock: 0, down: 1, yard: 40 });
      expect(simulateSnap(game, neutral.state, run).state.untimed).toBe(false);
    }
  });
  it("enforces a downfield hold at the earlier of foul and end of run, or the previous spot behind the line", () => {
    const held = (spot: number) =>
      snap({
        ...run,
        yards: 8,
        penalty: { name: "Offensive holding", spot, against: "away", yards: 10, disposition: "accepted" },
      });
    expect(held(37).state.yard).toBe(30);
    expect(held(44).state.yard).toBe(34);
    expect(held(52).state.yard).toBe(38);
    expect(held(0).state).toMatchObject({ phase: "freeKick", score: { home: 28, away: 24 } });
  });
  it("charges a grounding loss of down at the worse spot, including fourth down and end zone", () => {
    const thrown: SnapDecision = {
      outcome: "throwaway",
      seconds: 4,
      penalty: {
        name: "Intentional grounding",
        spot: 27,
        against: "away",
        yards: 10,
        disposition: "accepted",
      },
    };
    expect(snap(thrown).state).toMatchObject({ down: 2, yard: 27, toGo: 23, clock: 76 });
    expect(snap(thrown, { down: 4 }).state).toMatchObject({ offense: "home", yard: 73, down: 1 });
    expect(snap({ ...thrown, penalty: { ...thrown.penalty!, spot: -1 } }).event.points).toBe(2);
  });
});

it("awards a fresh series when the offense still crossed the sticks after enforcement", () => {
  const { state: next, event } = snap({
    ...run,
    yards: 28,
    penalty: { name: "Offensive holding", spot: 62, against: "away", yards: 10, disposition: "accepted" },
  });
  expect(next).toMatchObject({ yard: 52, lineToGain: 62, down: 1, toGo: 10 });
  expect(scorebook([event]).teams.away.firstDowns).toBe(1);
  expect(scorebook([event]).teams.away.firstDownsByPenalty).toBeUndefined();
});

it("distinguishes a live defensive hold from a dead-ball flag on an untimed replay", () => {
  const { state: extended } = snap(
    {
      outcome: "penalty",
      seconds: 3,
      penalty: { name: "Defensive holding", against: "home", yards: 5, disposition: "accepted" },
    },
    { clock: 3 },
  );
  expect(extended).toMatchObject({ clock: 0, untimed: true, yard: 45, down: 1 });
  expect(simulateSnap(game, extended, falseStart).state).toMatchObject({
    clock: 0,
    untimed: true,
    yard: 40,
    down: 1,
  });
});

it("does not manufacture a defender's forced fumble credit on a dropped backward delivery", () => {
  const { event } = snap({ outcome: "incomplete", pass: { release: [-2, 0], touch: [-4, 2] }, lost: false });
  expect(event.outcome).toBe("fumble");
  expect(scorebook([event]).teams.home.forcedFumbles).toBeUndefined();
  expect(scorebook([event]).teams.away.fumbles).toBe(1);
});
