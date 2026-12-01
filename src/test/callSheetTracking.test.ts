import { describe, it, expect } from "vitest";
import { buildTracking, type TrackingInput } from "../../supabase/functions/_shared/call-sheet/tracking";
import {
  generateRoster,
  starterBook,
  offSlots,
  defSlots,
} from "../../supabase/functions/_shared/call-sheet/book";
const book = starterBook(),
  off = generateRoster("h"),
  def = generateRoster("a");
const o = offSlots.map((slot, i) => ({ ...off[i], slot })),
  d = defSlots.map((slot, i) => ({ ...def[20 + i], slot }));
const base: TrackingInput = {
  before: {
    period: 1,
    clock: 600,
    offense: "home",
    yard: 36,
    lineToGain: 46,
    down: 1,
    toGo: 10,
    direction: 1,
    score: { home: 0, away: 0 },
    timeouts: { home: 3, away: 3 },
    phase: "snap",
    drive: 1,
  },
  outcome: "complete",
  offensePlay: book.plays.find((p) => p.id === "quick-outs"),
  defensePlay: book.plays.find((p) => p.unit === "defense"),
  offenseActors: o,
  defenseActors: d,
  participants: { qb: o[0].id, target: o[6].id, runner: o[10].id, tackler: d[7].id, rusher: d[0].id },
  yards: 8,
  airYards: 6,
  yac: 2,
  returnYards: 0,
  pressureTime: 2.3,
};
describe("recorded tracking", () => {
  it("preserves eleven identities per side and aligns the target and ball at catch and final spot", () => {
    const m = buildTracking(base),
      target = m.actors.find((a) => a.id === base.participants.target)!;
    expect(new Set(m.actors.map((a) => a.id)).size).toBe(22);
    const catchPoint = target.path.find((p) => p[1] === 42)!;
    expect(m.ball.path).toContainEqual(catchPoint);
    expect(m.ball.path.at(-1)).toEqual(target.path.at(-1));
    expect(m.ball.path.at(-1)?.[1]).toBe(44);
    expect(m.evidence).toContain("Pressure arrived in 2.3 seconds.");
    for (const a of m.actors) {
      expect(a.path[0][0]).toBe(0);
      expect(a.path.at(-1)?.[0]).toBe(1);
      expect(a.path.map((x) => x[0])).toEqual(a.path.map((x) => x[0]).sort((x, y) => x - y));
    }
  });
  it("mirrors movement in stadium coordinates and holds a dead or nullified ball", () => {
    const m = buildTracking({ ...base, before: { ...base.before, direction: -1 } });
    expect(m.ball.path[0][1]).toBe(64);
    expect(m.ball.path.at(-1)?.[1]).toBe(56);
    const flag = buildTracking({ ...base, outcome: "penalty" });
    expect(flag.ball.path[0].slice(1)).toEqual(flag.ball.path.at(-1)?.slice(1));
    expect(buildTracking({ ...base, outcome: "periodEnd" }).actors).toEqual([]);
  });
  it("records a return from the actual interception, independent of the viewing camera", () => {
    const input: TrackingInput = {
      ...base,
      outcome: "interception",
      turnover: true,
      returnYards: 9,
      participants: { ...base.participants, returner: d[5].id },
    };
    const m = buildTracking(input);
    const defender = m.actors.find((a) => a.id === d[5].id)!;
    expect(m.ball.carrier).toBe(d[5].id);
    expect(m.ball.path.at(-1)).toEqual(defender.path.at(-1));
    expect(m.ball.path.at(-1)?.[1]).toBe(33);
    expect(buildTracking(input)).toEqual(m);
  });
  it("preserves gross punt and return endpoints and places touchbacks at the goal line", () => {
    const input: TrackingInput = {
      ...base,
      outcome: "punt",
      kickYards: 42,
      returnYards: 11,
      participants: { kicker: o[3].id, returner: d[4].id },
    };
    const punt = buildTracking(input);
    expect(punt.ball.path.find((a) => a[0] === 0.65)?.[1]).toBe(78);
    expect(punt.ball.path.at(-1)?.[1]).toBe(67);
    const touched = buildTracking({ ...input, outcome: "kickoff", touchback: true, returnYards: 0 });
    expect(touched.ball.path.at(-1)?.[1]).toBe(100);
  });
});

it("keeps official game outcomes and score credits identical with or without broadcast tracking", async () => {
  const { simulateGame, scorebook } = await import("../../supabase/functions/_shared/call-sheet/engine");
  const { defaultPlan } = await import("../../supabase/functions/_shared/call-sheet/book");
  const team = (id: string) => ({
    id,
    name: id,
    roster: generateRoster(id),
    plan: defaultPlan(),
    book: starterBook(),
  });
  const input = { gameId: "recorded", seed: "recorded-regression", home: team("west"), away: team("east") };
  const film = simulateGame(input, true),
    headless = simulateGame(input, false);
  expect(film.state).toEqual(headless.state);
  expect(scorebook(film.events)).toEqual(scorebook(headless.events));
  for (const s of film.events) {
    if (!s.actors.length) continue;
    expect(s.actors.filter((a) => a.side === "home")).toHaveLength(11);
    expect(new Set(s.actors.map((a) => a.id)).size).toBe(22);
    if (s.outcome === "complete" && !s.turnover) {
      const p = s.ball.path[s.ball.path.length - 1];
      expect(p[1]).toBeCloseTo(
        (s.before.direction === 1 ? s.before.yard : 100 - s.before.yard) + s.before.direction * s.yards,
        2,
      );
      const carrier = s.actors.find((a) => a.id === s.ball.carrier);
      expect(carrier?.id).toBe(s.participants.target);
      expect(carrier?.path[carrier.path.length - 1]).toEqual(p);
    }
    expect(s.ball.control?.[0]).toMatchObject({ kind: "snap", t: 0 });
  }
});
