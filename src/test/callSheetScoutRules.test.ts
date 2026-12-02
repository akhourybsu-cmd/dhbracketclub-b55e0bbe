import { describe, expect, it } from "vitest";
import {
  defaultPlan, generateRoster, matchesSituation, scoutSituations, selectCall, situationNames, starterBook,
  validatePlan, type CallContext,
} from "../../supabase/functions/_shared/call-sheet/book";
import { initialGame, scorebook, simulateSnap, type GameState, type SnapDecision } from "../../supabase/functions/_shared/call-sheet/engine";
import { finalPacket } from "../../supabase/functions/call-sheet-worker/worker";
import { drives, scoutCuts } from "@/components/callSheet/filmData";
import { measures, projectMeasure } from "@/components/callSheet/statistics";
import { scoutPlanPatch } from "@/lib/callSheet/scoutPlan";

const team = (id: string) => ({ id, name: id, roster: generateRoster(id), book: starterBook(), plan: defaultPlan() });
const input = { gameId: "scout-credits", seed: "weekly-report", rulesVersion: 3 as const, home: team("pilots"), away: team("foxes") };
const initial = initialGame(input);
function event(decision: SnapDecision, changes: Partial<GameState> = {}) {
  return simulateSnap(input, { ...initial, phase: "snap", offense: "home", drive: 1,
    yard: 35, down: 3, lineToGain: 42, toGo: 7, ...changes }, decision).event;
}
const context = (down: number, distance: number, margin: number): CallContext =>
  ({ down, distance, margin, clock: 535, quarter: 2, spot: 35, scriptIndex: 0 });

describe("scout recommendations", () => {
  it.each([
    [1, 10, 0, true, false], [1, 1, -8, true, false], [1, 10, 9, false, false],
    [3, 1, 0, false, false], [3, 4, -8, false, true], [3, 7, 8, false, true],
    [3, 8, 0, false, false], [3, 7, -9, false, false], [2, 5, 0, false, false],
  ] as const)("samples and calls the same play at down %i, distance %i and margin %i", (down, distance, margin, coverage, protection) => {
    const s = event({ outcome: "complete", yards: 3 }, { down, toGo: distance, lineToGain: 35 + distance, score: { home: Math.max(0, margin), away: Math.max(0, -margin) } });
    const c = context(down, distance, margin);
    for (const kind of ["coverage", "protection"] as const) {
      const cut = scoutCuts.find(item => item.adjustment.kind === kind)!;
      const patch = scoutPlanPatch(kind, input.home.book, input.home.plan);
      const rule = patch.plan.rules[0], book = patch.book ?? input.home.book;
      expect(validatePlan(patch.plan, book)).toEqual([]);
      expect(rule.situation).toBe(scoutSituations[kind]);
      expect(cut.label).toBe(situationNames[rule.situation]);
      const selection = selectCall(book, patch.plan, c, rule.unit, 0.5);
      const applies = kind === "coverage" ? coverage : protection;
      expect(cut.test(s)).toBe(applies);
      expect(selection.source === "rule: " + cut.label).toBe(applies);
      if (applies) {
        expect(selection.play.id).toBe(rule.playId);
        if (kind === "protection") expect(selection.play.protection).toBe(6);
      }
    }
  });
  it("preserves a coach's call with the same ID and reuses the protected variant on a repeat", () => {
    const old = { ...input.home.book.plays.find(p => p.kind === "run")!, id: "scout-protection" };
    const book = { ...input.home.book, plays: [...input.home.book.plays, old] };
    const next = scoutPlanPatch("protection", book, input.home.plan);
    expect(next.book?.plays).toContain(old);
    expect(next.plan.rules[0].playId).toBe("scout-protection-2");
    const again = scoutPlanPatch("protection", next.book!, next.plan);
    expect(again.book).toBeUndefined();
    expect(again.plan).toEqual(next.plan);
  });
  it("retains existing short-yardage and third-and-medium rules when installing a recommendation twice", () => {
    const plan = { ...input.home.plan, rules: [
      { unit: "defense" as const, situation: "short" as const, playId: "bear" },
      { unit: "offense" as const, situation: "thirdMedium" as const, playId: "quick-outs" },
    ] };
    const first = scoutPlanPatch("protection", input.home.book, plan);
    const second = scoutPlanPatch("protection", first.book ?? input.home.book, first.plan);
    expect(second.book).toBeUndefined();
    expect(second.plan.rules).toEqual(first.plan.rules);
    expect(first.plan.rules.slice(1)).toEqual(plan.rules);
    expect(matchesSituation("short", context(3, 1, 24))).toBe(true);
    expect(matchesSituation("thirdMedium", context(3, 6, 24))).toBe(true);
    expect(matchesSituation("thirdMedium", context(3, 7, 0))).toBe(false);
  });
});

describe("weekly production reconciles to official credits", () => {
  const pick = event({ outcome: "interception", yards: 18, airYards: 18, returnYards: 11 });
  const strip = event({ outcome: "fumble", basis: "sack", yards: -7, lost: true, returnYards: 8 });
  const catchFumble = event({ outcome: "fumble", basis: "complete", yards: 21, airYards: 9, lost: true, returnYards: 15 });
  const events = [pick, strip, catchFumble];
  const metric = (key: string, snaps = events) => projectMeasure(snaps, "home", measures.find(stat => stat.key === key)!);
  it("keeps the interception flight for film and credits zero offensive yards", () => {
    expect(pick.yards).toBe(18);
    expect(pick.airYards).toBe(18);
    expect(metric("yardsPerPlay", [pick])).toMatchObject({ value: 0, n: 1 });
    expect(metric("targetDepth", [pick])).toMatchObject({ sum: 18, n: 1 });
  });
  it("counts strip-sacks and catch-fumbles in the same dropbacks, yardage and target totals as team and individual lines", () => {
    const box = scorebook(events), line = box.teams.home;
    expect(line).toMatchObject({ plays: 3, dropbacks: 3, passYards: 21, sackYards: 7, targets: 2 });
    expect(box.players[strip.participants.qb]).toMatchObject({ dropbacks: 3, sacksTaken: 1, passYards: 21, sackYards: 7 });
    expect(box.players[catchFumble.participants.target].receivingYards).toBe(21);
    expect(metric("pressure", [strip]).n).toBe(1);
    expect(metric("pressure")).toMatchObject({ n: line.dropbacks, sum: box.teams.away.pressures ?? 0 });
    expect(metric("help").n).toBe(line.dropbacks);
    expect(metric("netPass").value).toBe(line.passYards - line.sackYards);
    expect(metric("yardsPerPlay")).toMatchObject({ sum: 14, n: 3 });
    expect(metric("targetDepth")).toMatchObject({ sum: line.airYards, n: line.targets });
    expect(metric("explosives").sum).toBe(1);
    expect(drives(events)[0]).toMatchObject({ plays: 3, yards: 14 });
    expect(scoutCuts[0].test(strip)).toBe(true);
  });
  it("includes a strip-sack in the private weekly pressure recommendation under current rules", () => {
    const sheet = events.map((s, i) => ({ ...s, seq: i + 1, rushers: 5, protectors: 5 }));
    const game = { home: input.home, away: input.away, state: { ...initial, seq: 3 } };
    expect(finalPacket({ ...game, rulesVersion: 3 }, sheet).home.adjustments.join(" ")).toContain("3 dropbacks and recorded 1 sack");
    expect(finalPacket({ ...game, rulesVersion: 2 }, sheet).home.adjustments).toEqual([]);
  });
});
