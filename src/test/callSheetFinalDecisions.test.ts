import { describe, expect, it } from "vitest";
import { defaultPlan, generateRoster, starterBook } from "../../supabase/functions/_shared/call-sheet/book";
import {
  initialGame, publicSnap, simulateChunk, simulateSnap, type GameInput, type GameState, type SnapDecision,
  type SnapEvent,
} from "../../supabase/functions/_shared/call-sheet/engine";
import { chooseKick } from "../../supabase/functions/_shared/call-sheet/kicking";
import { finalPacket } from "../../supabase/functions/call-sheet-worker/worker";

function fixture(gameId: string, seed: string, rulesVersion: GameInput["rulesVersion"] = 4): GameInput {
  const team = (name: string) => ({ id: name, name, roster: generateRoster(name), book: starterBook(), plan: defaultPlan() });
  return { gameId, seed, rulesVersion, home: team("Harbor"), away: team("Grove") };
}

describe("DH Pro 4 terminal possessions", () => {
  it("keeps Grove's reply alive at the exact fourth down that ended the original fixture", () => {
    const archived = fixture("review-ot", "season25", 3);
    const reply = simulateChunk(archived, initialGame(archived), 175, false).state;
    expect(reply).toMatchObject({
      offense: "away", period: 5, clock: 256, down: 4, toGo: 1, yard: 43, score: { home: 20, away: 17 },
    });
    const old = simulateSnap(archived, reply, undefined, false);
    expect(old.event).toMatchObject({ outcome: "punt", yards: 56 });
    expect(old.state.phase).toBe("final");
    const fixed = simulateSnap({ ...archived, rulesVersion: 4 }, reply, undefined, false);
    expect(fixed.event.privateTrace.away?.callId).toBeTruthy();
    expect(["punt", "blockedKick", "missedFieldGoal", "fieldGoal"]).not.toContain(fixed.event.outcome);
  });

  it.each([false, true])("chooses a tying field goal in range or a conversion when three cannot help (playoffs %s)", (postseason) => {
    const game = fixture("reply-range", "season25");
    const kicker = game.home.roster.find((player) => player.position === "K")!;
    const state: GameState = {
      ...initialGame(game), phase: "snap", period: postseason ? 6 : 5, down: 4, toGo: 8, clock: 420,
      offense: "home", score: { home: 17, away: 20 }, otPossessions: { home: 0, away: 1 },
    };
    const choose = (s: Partial<GameState>) =>
      chooseKick({ ...state, ...s }, game.home.plan, kicker, 0, postseason, () => 0.999, 4);
    expect(choose({ yard: 84 })).toBe("fieldGoal");
    expect(choose({ yard: 38 })).toBe("play");
    expect(choose({ yard: 84, score: { home: 17, away: 21 } })).toBe("play");
    expect(choose({ yard: 23, score: { home: 20, away: 20 } })).toBe("punt");
  });

  it("takes the safe untimed try after the go-ahead touchdown and preserves the archived defensive return", () => {
    for (const rules of [3, 4] as const) {
      const game = fixture("review", "try359", rules);
      const state: GameState = {
        ...initialGame(game), phase: "snap", period: 4, clock: 1, down: 3, toGo: 2, yard: 98, lineToGain: 100,
        offense: "home", score: { home: 14, away: 19 }, warnings: [4],
      };
      const touchdown = simulateSnap(game, state, { outcome: "run", yards: 2, seconds: 3 });
      expect(touchdown.state).toMatchObject({ phase: "try", score: { home: 20, away: 19 }, clock: 0, yard: 98 });
      const attempt = simulateSnap(game, touchdown.state);
      if (rules === 3) {
        expect(attempt.event).toMatchObject({ outcome: "twoPoint", points: 2, scoringSide: "away" });
        expect(attempt.state.score).toEqual({ home: 20, away: 21 });
      } else {
        expect(attempt.event).toMatchObject({ outcome: "twoPoint", offenseConcept: "Try kneel", points: 0 });
        expect(attempt.state).toMatchObject({ phase: "final", score: { home: 20, away: 19 } });
        const quarterback = attempt.event.participants.qb;
        expect(attempt.event.ball.carrier).toBe(quarterback);
        expect(attempt.event.credits.filter((c) => c.stat === "twoPointAttempts")).toMatchObject([{ player: quarterback, value: 1 }]);
        expect(attempt.event.credits.some((c) => c.stat === "rushAttempts")).toBe(false);
      }
    }
  });

  it("protects a two-point lead at zero, but contests a tie, a deficit and a live clock", () => {
    const game = fixture("try-context", "try359");
    function tryAt(lead: number, period = 4, clock = 0, postseason = false) {
      return simulateSnap({ ...game, postseason }, {
        ...initialGame(game), phase: "try", period, yard: 98, clock, offense: "home",
        score: { home: 20, away: 20 - lead }, warnings: [period],
      }).event;
    }
    expect(tryAt(2).offenseConcept).toBe("Try kneel");
    expect(tryAt(1, 5).offenseConcept).toBe("Try kneel");
    expect(tryAt(0).offenseConcept).toBe("Point after");
    expect(tryAt(-2).offenseConcept).toBe("Two-point try");
    expect(tryAt(1, 4, 48).offenseConcept).toBe("Two-point try");
    expect(tryAt(1, 5, 0, true).offenseConcept).toBe("Two-point try");
  });
});

it("reports the exact ordered coaching decision after the huddle crosses four minutes", () => {
  const game = fixture("private-rule-recap", "test2");
  const rule = { unit: "defense", situation: "fourMinute", playId: "press-one" } as const;
  game.home.plan.rules = [rule, { ...rule }];
  let state: GameState = {
    ...initialGame(game), period: 4, clock: 252, phase: "snap", down: 4, toGo: 8, yard: 86,
    lineToGain: 94, offense: "home", direction: -1,
  };
  const plays: SnapEvent[] = [];
  const advance = (decision?: SnapDecision) => {
    const result = simulateSnap(game, state, decision);
    plays.push(result.event);
    state = result.state;
    return result.event;
  };
  advance({ outcome: "fieldGoal", seconds: 0 });
  advance({ outcome: "kickoff", touchback: true, seconds: 0 });
  advance({ outcome: "run", yards: 3, seconds: 3 });
  const boundary = advance();
  expect(boundary.before.clock).toBe(249);
  const trace = boundary.privateTrace.home;
  expect(trace).toMatchObject({ callId: "press-one", reason: expect.stringMatching(/^rule: /), eligibleRules: [0, 1] });
  expect(trace!.decisionClock).toBeLessThanOrEqual(240);
  expect(JSON.stringify(publicSnap(boundary))).not.toContain("eligibleRules");
  while (state.phase !== "final") advance();
  const fired = plays.filter((play) => play.privateTrace.home?.eligibleRules?.[0] === 0);
  const packet = finalPacket({ ...game, state }, plays);
  expect(fired.length).toBeGreaterThan(0);
  expect(packet.home.rules[0]).toMatchObject({ fired: fired.length, opportunities: fired.length });
  expect(packet.home.rules[0].clips).toContain(boundary.seq);
  expect(packet.home.rules[1]).toMatchObject({ fired: 0, opportunities: fired.length, clips: [] });
});

it("records the clock-management and kick calls the spectators actually watched", () => {
  const game = fixture("public-call", "week-one");
  const late: GameState = {
    ...initialGame(game), period: 4, phase: "snap", offense: "home", down: 1, yard: 38,
    score: { home: 17, away: 14 }, clock: 23, warnings: [4], timeouts: { home: 0, away: 0 },
  };
  const kneel = simulateSnap(game, late).event;
  expect(kneel).toMatchObject({ outcome: "kneel", offenseConcept: "Kneel", privateTrace: { home: null, away: null } });
  const spike = simulateSnap(game, { ...late, score: { home: 14, away: 17 }, clockRunning: true }).event;
  expect(spike).toMatchObject({ outcome: "spike", offenseConcept: "Spike", privateTrace: { home: null, away: null } });
  for (const kicked of ["punt", "fieldGoal"] as const) {
    const blocked = simulateSnap(game, late, { outcome: "blockedKick", kicked, yards: -4, seconds: 4 });
    expect(blocked.event.offenseConcept).toBe(kicked === "punt" ? "Punt" : "Field goal");
  }
  expect(simulateSnap(game, initialGame(game)).event.offenseConcept).toBe("Kickoff");
});
