import { describe, it, expect } from "vitest";
import { defaultPlan, generateRoster, starterBook } from "../../supabase/functions/_shared/call-sheet/book";
import {
  initialGame,
  scorebook,
  simulateGame,
  simulateSnap,
  type GameInput,
  type GameState,
  type PassFlight,
  type SnapDecision,
} from "../../supabase/functions/_shared/call-sheet/engine";
import { passDirection, interferenceSpot } from "../../supabase/functions/_shared/call-sheet/flight";
import { hashY } from "../../supabase/functions/_shared/call-sheet/spatialGeometry";

const club = (name: string) => ({
  id: name,
  name,
  book: starterBook(),
  plan: defaultPlan(),
  roster: generateRoster(name),
});
const game: GameInput = {
  rulesVersion: 5,
  gameId: "callsnap-49",
  seed: "football",
  home: club("Bay"),
  away: club("Ridge"),
};
game.home.plan.openingScript = ["screen"];
function state(direction: 1 | -1, ballHash: number): GameState {
  return {
    ...initialGame(game),
    phase: "snap",
    period: direction === 1 ? 1 : 2,
    clock: 440,
    offense: "home",
    drive: 4,
    yard: 50,
    down: 1,
    lineToGain: 60,
    toGo: 10,
    direction,
    ballHash,
  };
}
const throwBall = (call: SnapDecision, direction: 1 | -1 = 1, hash = 0) =>
  simulateSnap(game, state(direction, hash), call);
const pass: PassFlight = {
  release: [-4, 1],
  touch: [9, -10],
  direction: "forward",
  eligible: true,
  catchable: true,
  releasedAt: 1.9,
  touchedAt: 2.55,
  passerContact: false,
};

describe("DH Pro 5 pass rulings", () => {
  it("requires actual forward flight, eligibility and catchability at contact beyond one yard", () => {
    expect(interferenceSpot(pass, 2.1, 7.3)).toBe(7);
    expect(interferenceSpot(undefined, 2.1, 8)).toBeNull();
    for (const t of [1.7, 1.9, 2.55, 2.8]) expect(interferenceSpot(pass, t, 7)).toBeNull();
    for (const depth of [-2, 0, 1]) expect(interferenceSpot(pass, 2.1, depth)).toBeNull();
    for (const patch of [{ eligible: false }, { catchable: false }, { direction: "backward" as const }])
      expect(interferenceSpot({ ...pass, ...patch }, 2.1, 8)).toBeNull();
  });
  it("never accepts pass interference on a sack, scramble or discard, even when the play is erased", () => {
    let dpi = 0,
      offside = 0,
      held = 0;
    for (let n = 0; n < 72; n++) {
      const { events } = simulateGame({ ...game, gameId: "audit-" + n }, false);
      for (const e of events) {
        if (e.penalty?.name === "Offside" && e.penalty.disposition === "declined" && e.counted) offside++;
        if (e.penalty?.name === "Defensive holding" && e.geometry?.pass) {
          expect(e.penalty.contactAt).toBeLessThan(e.geometry.pass.releasedAt);
          held++;
        }
        if (e.penalty?.name !== "Pass interference") continue;
        const f = e.geometry?.pass;
        expect(f).toMatchObject({ direction: "forward", eligible: true, catchable: true });
        expect(e.penalty.spot).toBeGreaterThan(e.before.yard + 1);
        expect(e.penalty.contactAt).toBeGreaterThan(f!.releasedAt);
        expect(e.penalty.contactAt).toBeLessThan(f!.touchedAt);
        if (e.penalty.disposition === "accepted") dpi++;
      }
    }
    expect(dpi).toBeGreaterThan(0);
    expect(held).toBeGreaterThan(0);
    expect(offside).toBeGreaterThan(0);
  }, 15000);
  it.each([1, -1] as const)("keeps the pass moving forward from inside the end zone facing %i", (direction) => {
    const { event } = simulateSnap(game, { ...state(direction, 0), yard: 1, lineToGain: 11 }, {
      outcome: "incomplete",
      pass: { release: [-5, 0], touch: [-1, 6] },
      seconds: 4,
    });
    const control = event.ball.control!;
    const release = control.findIndex((p) => p.kind === "flight");
    const xs = control.slice(release, release + 2).map((p) => event.ball.path.find(([t]) => t === p.t)?.[1]);
    expect(xs).toEqual(direction === 1 ? [-4, 0] : [104, 100]);
  });
  it("treats a level or backward pass as live unless contact interrupts forward motion", () => {
    expect(passDirection(-4, -4, false)).toBe("backward");
    expect(passDirection(-4, -5, true)).toBe("forward");
    const backwards: SnapDecision = {
      outcome: "incomplete",
      pass: { release: [-3, 0], touch: [-5, 6] },
      lost: false,
      seconds: 4,
    };
    const drop = throwBall(backwards);
    expect(drop.event.outcome).toBe("fumble");
    expect(drop.state).toMatchObject({ yard: 45, down: 2, clockRunning: true });
    expect(drop.event.ball.control?.map((p) => p.kind)).toContain("loose");
    expect(drop.event.ball.carrier).toBe(drop.event.participants.recoverer);
    const stats = scorebook([drop.event]).teams;
    expect(stats.home.fumbles).toBe(1);
    expect(stats.home.passAttempts).toBeUndefined();
    expect(stats.away.forcedFumbles).toBeUndefined();
    const lost = throwBall({ ...backwards, lost: true, returnYards: 7 });
    expect(lost.state).toMatchObject({ offense: "away", yard: 62 });
    expect(lost.event.turnover).toBe(true);
    const carry = throwBall({ ...backwards, outcome: "complete", yards: 6 });
    expect(carry.event.outcome).toBe("run");
    expect(carry.event.participants.runner).toEqual(carry.event.participants.target);
    expect(scorebook([carry.event]).teams.home.rushYards).toBe(6);
    const hit = throwBall({ ...backwards, pass: { ...backwards.pass, passerContact: true } });
    expect(hit.event.outcome).toBe("incomplete");
    expect(hit.state.clockRunning).toBe(false);
  });
  it.each([1, -1] as const)("makes the release, screen and whistle agree in direction %i", (direction) => {
    const { event, state: next } = throwBall(
      { outcome: "complete", airYards: -8, yards: 3, pass: { touch: [-8, 9] } },
      direction,
    );
    const flight = event.geometry!.pass!;
    expect(flight.release[0]).toBeLessThan(-8);
    expect(flight.direction).toBe("forward");
    const at = event.ball.control!.find((c) => c.kind === "flight")!.t;
    const caught = event.ball.control!.find((c) => c.holder === event.participants.target)!.t;
    const x = (t: number) => event.ball.path.find((p) => p[0] === t)![1];
    expect((x(caught) - x(at)) * direction).toBeGreaterThan(0);
    expect(next.ballHash).toBe(direction);
    expect(event.ball.path.at(-1)!.slice(1)).toEqual([50 + 3 * direction, event.geometry!.dead!.y]);
  });
  it.each([1, -1] as const)(
    "uses the real interior or side zone spot and preserves incompletions in direction %i",
    (direction) => {
      for (const prior of [-1, -0.225, 0, 0.52, 1]) {
        const miss = throwBall({ outcome: "incomplete", pass }, direction, prior);
        expect(miss.state.ballHash).toBe(prior);
        for (const lateral of [-11, -1.25, 0, 1.25, 11]) {
          const catchSnap = throwBall(
            { outcome: "complete", pass: { touch: [9, lateral] }, yards: 12 },
            direction,
            prior,
          );
          const y = catchSnap.event.geometry!.dead!.y;
          expect(hashY(catchSnap.state)).toBeCloseTo(Math.max(23.57, Math.min(29.73, y)), 3);
        }
      }
    },
  );
});
