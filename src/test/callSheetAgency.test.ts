import { beforeAll, describe, expect, it } from "vitest";
import { agencyScenarios } from "../../scripts/lib/call-sheet-agency.ts";
import { defaultPlan, generateRoster, starterBook } from "../../supabase/functions/_shared/call-sheet/book";
import { initialGame, simulateSnap } from "../../supabase/functions/_shared/call-sheet/engine";

describe("football coaching treatments with matched seeds", () => {
  let rows: ReturnType<typeof agencyScenarios>;
  beforeAll(() => {
    rows = agencyScenarios(1600, "regression-pairs-v1");
  });
  it("keeps the sixth protector out of the progression and cuts pressure against two different overloads", () => {
    for (const r of rows.slice(0, 2)) {
      expect(r.metrics.pressure.high95).toBeLessThan(-4);
      expect(r.metrics.backTarget.treatment).toBe(0);
      expect(r.metrics.backTarget.control).toBeGreaterThan(15);
    }
  });
  it("allows faster releases against pressure and still permits defensive stops", () => {
    for (const r of rows.slice(2, 4)) {
      expect(r.metrics.pressure.high95).toBeLessThan(-10);
      expect(r.metrics.conversion.treatment).toBeGreaterThan(0);
      expect(r.metrics.conversion.treatment).toBeLessThan(r.count);
    }
  });
  it("trades underneath help for fewer scrambles without changing the pass rush", () => {
    for (const r of rows.slice(4)) {
      expect(r.metrics.scramble.high95).toBeLessThan(0);
      expect(r.metrics.underneath.low95).toBeGreaterThan(0);
      expect(r.changedRushCount).toBe(0);
      expect(r.changedSharedArrival).toBe(0);
      // Earlier outlets can beat the same rush after the linebacker leaves the hook.
      expect(r.metrics.pressure.high95).toBeLessThan(0);
    }
  });
  it("retains the archived spy treatment for version one fixtures", () => {
    for (const r of agencyScenarios(1600, "regression-pairs-v1", 1).slice(4)) {
      expect(Math.abs(r.metrics.pressure.deltaPP)).toBeLessThan(1);
      expect(r.metrics.scramble.high95).toBeLessThan(0);
      expect(r.metrics.underneath.low95).toBeGreaterThan(0);
    }
  });
  it.each([1, 2, 3] as const)("records the observed halftime adjustment under rules %i", (rulesVersion) => {
    const book = starterBook(),
      homePlan = defaultPlan(),
      awayPlan = defaultPlan();
    awayPlan.rules = [{ unit: "defense", situation: "scrambleAdjustment", playId: "spy-one" }];
    homePlan.openingScript = ["quick-outs"];
    const team = (id: string, plan: typeof homePlan) => ({ id, name: id, plan, roster: generateRoster(id), book });
    const input = {
      rulesVersion,
      gameId: "agency-install",
      seed: "rep-9",
      home: team("A", homePlan),
      away: team("B", awayPlan),
      postseason: false,
    };
    const state = initialGame(input);
    Object.assign(state, {
      phase: "snap",
      down: 3,
      toGo: 5,
      lineToGain: 59,
      yard: 54,
      offense: "home",
      period: 3,
      clock: 720,
      drive: 4,
    });
    state.scrambles.home = 2;
    const { event } = simulateSnap(input, state);
    expect(event.privateTrace.away).toMatchObject({
      callId: "spy-one",
      reason: expect.stringContaining("two QB scrambles"),
    });
    expect(event.privateTrace.home).toMatchObject({ callId: "quick-outs" });
    expect(event.actors).toHaveLength(22);
    expect(event.actors.some((a) => a.side === "away" && a.role === "spy")).toBe(true);
  });
});
