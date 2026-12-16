import { describe, expect, it } from "vitest";
import { generateRoster, defaultPlan, starterBook } from "../../supabase/functions/_shared/call-sheet/book";
import {
  initialGame, simulateGame, simulateSnap, scorebook,
  type GameState, type GameInput, type SnapDecision, type SnapEvent,
} from "../../supabase/functions/_shared/call-sheet/engine";
import { giveawaySide } from "../../supabase/functions/_shared/call-sheet/scorebook";
import { buildTracking } from "../../supabase/functions/_shared/call-sheet/tracking";
import { resolveKick } from "../../supabase/functions/_shared/call-sheet/kicking";
import { stream } from "../../supabase/functions/_shared/call-sheet/state";

const team = (id: string) => ({ id, name: id, plan: defaultPlan(), book: starterBook(), roster: generateRoster(id) });
const input: GameInput = {
  rulesVersion: 5, gameId: "kicks", seed: "football", home: team("Bay"), away: team("Ridge"),
};
function scenario(extra: Partial<GameState> = {}): GameState {
  return {
    ...initialGame(input), period: 4, clock: 3, warnings: [4], phase: "kickoff", offense: "away", direction: 1,
    yard: 35, score: { home: 20, away: 19 }, ...extra,
  };
}
function run(call: SnapDecision, extra: Partial<GameState> = {}) {
  return simulateSnap(input, scenario(extra), call);
}
const actor = (e: SnapEvent, player: string) => e.actors.find(a => a.id === player)!;
const controls = (e: SnapEvent) => e.ball.control!.filter(c => c.kind === "held").map(c => c.holder);
const x = (direction: 1 | -1, yard: number) => direction === 1 ? yard : 100 - yard;

describe("DH Pro 5 kick administration", () => {
  it("charges no time for a clean own recovery and retains the archived elapsed time", () => {
    const call: SnapDecision = { outcome: "onside", made: true, yards: 14, seconds: 3 };
    const { event, state } = run(call);
    expect(state).toMatchObject({ clock: 3, offense: "away", yard: 49 });
    const { recoverer } = event.participants;
    expect(event.geometry!.onside).toEqual({
      recoverer, firstToucher: recoverer, firstTouchYard: 49, recoveryYard: 49,
      illegalTouch: false, liveSeconds: 0, muffed: false,
    });
    expect(actor(event, recoverer).side).toBe("away");
    expect(controls(event)).toEqual([recoverer]);
    expect(actor(event, recoverer).path.at(-1)).toEqual(event.ball.path.at(-1));
    const legacy = simulateSnap({ ...input, rulesVersion: 4 }, scenario(), call);
    expect(legacy.state.clock).toBe(0);
    expect(legacy.event.geometry?.onside).toBeUndefined();
  });

  it("awards a short kick to the receiving side unless it touched first", () => {
    const call: SnapDecision = { outcome: "onside", made: true, yards: 8, seconds: 2 };
    const illegal = run(call);
    expect(illegal.state).toMatchObject({ clock: 3, offense: "home", yard: 57 });
    expect(illegal.event.geometry?.onside).toMatchObject({ illegalTouch: true, liveSeconds: 0 });
    const { event, state } = run({ ...call, muffed: true });
    expect(state).toMatchObject({ clock: 1, offense: "away", yard: 43 });
    expect(event.geometry?.onside).toMatchObject({ illegalTouch: false, liveSeconds: 2, firstTouchYard: 42 });
    const { firstToucher, recoverer } = event.participants;
    expect(actor(event, firstToucher).side).toBe("home");
    expect(controls(event)).toEqual([recoverer]);
    const looseAt = event.ball.control!.find(c => c.kind === "loose")!.t;
    expect(actor(event, firstToucher).path.find(([t]) => t === looseAt)).toEqual(event.ball.path.find(([t]) => t === looseAt));
    const hands = run({ ...call, made: false });
    expect(hands.state).toMatchObject({ clock: 1, offense: "home", yard: 57 });
    expect(actor(hands.event, hands.event.participants.recoverer).side).toBe("home");
  });

  it("handles muffed punt recoveries without an imaginary return and counts both overtime opportunities", () => {
    const call: SnapDecision = { outcome: "punt", muffed: true, lost: true, yards: 42, returnYards: 3, seconds: 7 };
    const field = { phase: "snap" as const, period: 5, clock: 210, down: 4, score: { home: 17, away: 17 } };
    const { state, event } = run(call, field);
    expect(state).toMatchObject({ phase: "snap", offense: "away", yard: 77, down: 1, otPossessions: { home: 1, away: 1 } });
    expect(giveawaySide(event)).toBe("home");
    const { muffer, recoverer } = event.participants;
    const book = scorebook([event]);
    expect(book.players[muffer]).toMatchObject({ fumblesLost: 1, fumbles: 1 });
    expect(book.players[recoverer].fumbleRecoveries).toBe(1);
    expect(book.teams.home.puntReturns).toBeUndefined();
    expect(event.returnYards).toBe(0);
    expect(controls(event).at(-1)).toBe(recoverer);
    expect(event.ball.control!.some(c => c.kind === "loose")).toBe(true);
    const saved = run({ ...call, lost: false }, field);
    expect(giveawaySide(saved.event)).toBeUndefined();
    expect(saved.state).toMatchObject({ offense: "home", yard: 23, otPossessions: { home: 0, away: 1 } });
    expect(controls(saved.event).at(-1)).toBe(saved.event.participants.muffer);
    const final = run(call, { ...field, score: { home: 17, away: 20 } });
    expect(final.state.phase).toBe("final");
    const touchback = run({ ...call, touchback: true, yards: 67 }, field);
    expect(touchback.state).toMatchObject({ offense: "home", yard: 20 });
    expect(touchback.event.participants.muffer).toBeUndefined();
  });

  it("can sample either recovery on a fieldable punt without new dice in v4", () => {
    const seen = new Set<boolean>();
    const field = scenario({ phase: "snap", yard: 29 });
    for (let seq = 0; seq < 1500; seq++) {
      const kick = (version: number) => resolveKick("punt", field, input.away.plan, 40, 0,
        input.away.roster, input.home.roster, stream(field.hash, seq, 7), version);
      const call = kick(5);
      if (!call.muffed) continue;
      expect(call).toEqual(kick(5));
      expect(kick(4).muffed).toBeUndefined();
      expect(call.yards! + field.yard).toBeLessThan(100);
      seen.add(!!call.lost);
    }
    expect(seen).toEqual(new Set([true, false]));
  });
});

describe.each([1, -1] as const)("DH Pro 5 recorded film in direction %i", direction => {
  const field = { direction, offense: direction === 1 ? "away" as const : "home" as const };
  it("holds ten coverage men and nine setup blockers until first legal touch", () => {
    const e = run({ outcome: "kickoff", yards: 61, returnYards: 23, seconds: 7 }, field).event;
    const cover = e.actors.filter(a => a.side === field.offense && a.id !== e.participants.kicker);
    const setup = e.actors.filter(a => a.side !== field.offense && x(direction, a.path[0][1]) >= 65 &&
      x(direction, a.path[0][1]) <= 70);
    expect(cover).toHaveLength(10);
    expect(cover.every(a => a.path[0][1] === x(direction, 60))).toBe(true);
    expect(setup).toHaveLength(9);
    expect(setup.filter(a => a.path[0][1] === x(direction, 65)).length).toBeGreaterThanOrEqual(7);
    const arrival = e.ball.control!.find(c => c.kind === "held")!;
    for (const a of [...cover, ...setup]) {
      const [, ...at] = a.path[0];
      expect(a.path.find(([t]) => t === arrival.t)?.slice(1)).toEqual(at);
      expect(a.path.filter(([t]) => t < arrival.t).every(([, x, y]) => at[0] === x && at[1] === y)).toBe(true);
    }
    expect(arrival.holder).toBe(e.participants.returner);
    expect(e.ball.path.at(-1)).toEqual(actor(e, e.participants.returner).path.at(-1));
    expect(e.ball.path.at(-1)![1]).toBe(x(direction, 73));
  });

  it("places the actual holder on every try and placekick without confusing a blocked punt", () => {
    for (const outcome of ["extraPoint", "fieldGoal", "missedFieldGoal", "blockedKick"] as const) {
      const e = run({ outcome, kicked: "fieldGoal", seconds: 0, made: false },
        { ...field, phase: outcome === "extraPoint" ? "try" : "snap", yard: 85 }).event;
      const id = e.participants.holder;
      expect(id).toBe(input[field.offense].roster.find(a => a.active && a.role === "Holder")?.id);
      expect(controls(e)[0]).toBe(id);
      expect(actor(e, id).path[0][1]).toBe(x(direction, 78));
      expect(e.ball.path.find(([t]) => t === 0.17)).toEqual([0.17, x(direction, 78), 26.65]);
    }
    const punt = run({ outcome: "blockedKick", kicked: "punt", yards: -4 }, { ...field, phase: "snap" }).event;
    expect(punt.participants.holder).toBeUndefined();
    expect(controls(punt)[0]).toBe(punt.participants.kicker);
  });

  it("gives control and the correct goal to the player scoring a defensive try", () => {
    for (const outcome of ["extraPoint", "twoPoint"] as const) {
      const e = run({ outcome, defensiveTryReturn: true, made: false, seconds: 0 },
        { ...field, phase: "try", yard: outcome === "extraPoint" ? 85 : 98 }).event;
      const scorer = e.credits.find(c => c.stat === "defensiveConversions")!.player!;
      expect(controls(e).at(-1)).toBe(scorer);
      expect(actor(e, scorer).side).toBe(e.scoringSide);
      expect(e.ball.path.at(-1)).toEqual(actor(e, scorer).path.at(-1));
      expect(e.ball.path.at(-1)![1]).toBe(x(direction, 0));
    }
  });

  it("starts a legal spike under center and kills it immediately", () => {
    const e = run({ outcome: "spike", seconds: 1 }, { ...field, phase: "snap" }).event;
    expect(Math.abs(actor(e, e.participants.qb).path[0][1] - x(direction, 35))).toBeLessThan(1);
    expect(e.ball.control!.find(c => c.kind === "flight")!.t).toBeLessThan(0.2);
    expect(e.ball.control!.find(c => c.kind === "dead")!.t).toBeLessThan(0.25);
  });
});

it("preserves credited contacts with film off and hits the recorded point on film", () => {
  const game = { ...input, seed: "film-0" };
  const on = simulateGame(game), off = simulateGame(game, false);
  expect(on.state).toEqual(off.state);
  const checked = new Set<string>();
  for (const [index, e] of on.events.entries()) {
    expect(e.geometry).toEqual(off.events[index].geometry);
    const credits = e.credits.filter(c => ["passBreakups","tackles","assists"].includes(c.stat));
    expect(e.geometry?.contacts?.length ?? 0).toBe(credits.length);
    for (const { player, kind, at } of e.geometry?.contacts ?? []) {
      expect(actor(e, player).path).toContainEqual(at);
      expect(e.ball.path).toContainEqual(at);
      if (kind === "deflection") expect(e.ball.control!.find(c => c.kind === "dead")!.t).toBe(at[0]);
      checked.add(kind);
    }
  }
  expect(checked).toEqual(new Set(["tackle","deflection","assist"]));
});

it("reserves the control frame for first touch when a curl breaks at 99% of its route", () => {
  const offenseActors = input.away.roster.slice(0,11);
  const target = offenseActors[6].id;
  const film = buildTracking({
    rulesVersion: 5, before: scenario({ phase: "snap", yard: 58 }), offenseActors,
    defenseActors: input.home.roster.slice(0,11), outcome: "complete", yards: 15,
    airYards: 12, yac: 3, returnYards: 0, participants: { qb: offenseActors[0].id, target },
    geometry: {
      route: [[0, 0, 6], [0.99, 12.5, 6], [1, 12.35, 5.88]],
      pass: { release: [-6.1, 0.65], touch: [12.35, 5.88], direction: "forward", releasedAt: 2.67,
        touchedAt: 3.53, eligible: true, catchable: true, passerContact: false },
    },
  });
  const caught = film.ball.control!.find(c => c.holder === target)!.t;
  expect(film.actors.find(a => a.id === target)!.path.filter(([t]) => t === caught)).toEqual([[caught, 70.35, 32.53]]);
  expect(film.ball.path.find(([t]) => t === caught)).toEqual([caught, 70.35, 32.53]);
});
