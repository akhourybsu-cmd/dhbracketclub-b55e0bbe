import { expect, it } from "vitest";
import { defaultPlan, generateRoster, starterBook } from "../../supabase/functions/_shared/call-sheet/book";
import {
  initialGame,
  simulateSnap,
  publicSnap,
  scorebook,
  type GameState,
  type Side,
  type SnapDecision,
  type SnapEvent,
} from "../../supabase/functions/_shared/call-sheet/engine";
import { finalPacket } from "../../supabase/functions/call-sheet-worker/worker";
import { drives, trackAt, stadiumX } from "../components/callSheet/filmData";

const club = (id: string) => ({
  id,
  name: id,
  roster: generateRoster(id),
  book: starterBook(),
  plan: defaultPlan(),
});
const input = { gameId: "golden-drive", seed: "pro-v1", home: club("Switchbacks"), away: club("Comets") };
input.home.plan.rules = [{ situation: "thirdMedium", unit: "offense", playId: "quick-outs" }];

// Supply earlier quarter credits through the same adjudicator so the official
// report reducer can reconcile its complete scoring ledger with the terminal board.
function fourthQuarter() {
  let state = initialGame(input);
  const history: SnapEvent[] = [];
  for (const side of ["home", "away"] as const) {
    const points: SnapDecision[] = [
      { outcome: "run", yards: 1 },
      { outcome: "extraPoint", made: true },
      { outcome: "fieldGoal" },
      { outcome: "run", yards: 1 },
      { outcome: "extraPoint", made: true },
    ];
    if (side === "away") points.push({ outcome: "fieldGoal" });
    points.forEach((decision, i) => {
      const period = side === "home" ? 1 : 2;
      const phase = decision.outcome === "extraPoint" ? "try" : "snap";
      const station: GameState = {
        ...state,
        period,
        phase,
        offense: side,
        drive: 1 + history.length,
        direction: side === "home" ? 1 : -1,
        clock: 800 - i * 30,
        down: 1,
        toGo: 1,
        yard: 99,
        lineToGain: 100,
        clockRunning: false,
      };
      const step = simulateSnap(input, station, { ...decision, seconds: 0 });
      state = step.state;
      history.push(step.event);
    });
  }
  const snapState: GameState = {
    ...state,
    period: 4,
    phase: "snap",
    clock: 74,
    down: 3,
    toGo: 5,
    yard: 64,
    lineToGain: 69,
    offense: "home",
    direction: -1,
    drive: 12,
    clockRunning: false,
  };
  return { state: snapState, history };
}
const completion: SnapDecision = {
  outcome: "complete",
  yards: 8,
  airYards: 6,
  outOfBounds: true,
  seconds: 6,
};
it("officiates, records, broadcasts and grades the tying 45-yard kick from one Q4 ledger", () => {
  const start = fourthQuarter();
  let state = start.state;
  const plays: SnapEvent[] = [];
  for (const call of [
    completion,
    ...Array.from({ length: 3 }, (): SnapDecision => ({ outcome: "incomplete", seconds: 6 })),
    { outcome: "fieldGoal" as const, seconds: 5 },
  ]) {
    const step = simulateSnap(input, state, call);
    state = step.state;
    plays.push(step.event);
  }
  const [catchSnap, , , thirdMiss, kick] = plays;
  expect(catchSnap.before).toMatchObject({
    period: 4,
    clock: 74,
    score: { home: 17, away: 20 },
    yard: 64,
    down: 3,
    toGo: 5,
  });
  expect(catchSnap.after).toMatchObject({ clock: 68, down: 1, yard: 72, toGo: 10, lineToGain: 82 });
  expect(simulateSnap(input, start.state, completion).state.clockRunning).toBe(false);
  expect(catchSnap.privateTrace.home).toMatchObject({ callId: "quick-outs", reason: "rule: Third and 4–6" });
  expect(catchSnap.commentary).toMatch(/8 yards.*Out of bounds/);
  const received = catchSnap.participants.target;
  expect(catchSnap.actors.find((a) => a.id === received)?.role).toContain("target");
  expect(trackAt(catchSnap.ball.path, 1)?.[0]).toBe(stadiumX(catchSnap.before, 72));
  expect(thirdMiss.after).toMatchObject({ clock: 50, yard: 72, down: 4, toGo: 10, lineToGain: 82 });
  expect(kick.after).toMatchObject({ clock: 45, phase: "kickoff", score: { home: 20, away: 20 } });
  expect(kick.commentary).toMatch(/45 yards.*good/);
  const publicPlays = plays.map(publicSnap);
  expect(publicPlays[0]).not.toHaveProperty("privateTrace");
  expect(drives(publicPlays)).toHaveLength(1);
  expect(drives(publicPlays)[0]).toMatchObject({
    seconds: 29,
    endYard: 72,
    result: "Field goal",
    plays: 4,
    yards: 8,
  });
  const totals = scorebook(plays);
  expect(totals.players[catchSnap.participants.qb]).toMatchObject({
    passAttempts: 4,
    completions: 1,
    passYards: 8,
  });
  expect(totals.players[received]).toMatchObject({ receivingYards: 8, receptions: 1, yac: 2 });
  expect(totals.quarters[3]).toEqual({ home: 3, away: 0 });
  const report = finalPacket({ ...input, state }, [...start.history, ...plays]);
  expect(report.summary.score).toEqual(state.score);
  expect(report.home.rules[0]).toMatchObject({ opportunities: 1, fired: 1, clips: [catchSnap.seq] });
  expect(report.home.clips.positive).toContain(catchSnap.seq);
});
it("keeps the original first-down marker after a false start before the same throw", () => {
  const { state } = fourthQuarter();
  const penalty = simulateSnap(input, state, {
    outcome: "penalty",
    seconds: 0,
    penalty: { name: "False start", against: "home", yards: 5, disposition: "accepted" },
  });
  expect(penalty.event.counted).toBe(false);
  expect(penalty.state).toMatchObject({ yard: 59, down: 3, toGo: 10, lineToGain: 69, clock: 74 });
  const thrown = simulateSnap(input, penalty.state, completion);
  expect(thrown.state).toMatchObject({ yard: 67, down: 4, toGo: 2, lineToGain: 69, clock: 68 });
  expect(scorebook([penalty.event, thrown.event]).teams.home.plays).toBe(1);
});
it("reverses the field exactly once on an interception return in place of the completion", () => {
  const { state } = fourthQuarter();
  const result = simulateSnap(input, state, {
    outcome: "interception",
    yards: 8,
    airYards: 8,
    returnYards: 12,
    seconds: 8,
  });
  expect(result.state).toMatchObject({
    offense: "away" as Side,
    direction: 1,
    yard: 40,
    down: 1,
    lineToGain: 50,
    clock: 66,
    score: { home: 17, away: 20 },
  });
  expect(trackAt(result.event.ball.path, 1)?.[0]).toBe(40);
  const stat = scorebook([result.event]);
  expect(stat.teams.away.returnYards).toBe(12);
  expect(stat.teams.home.passYards ?? 0).toBe(0);
});
