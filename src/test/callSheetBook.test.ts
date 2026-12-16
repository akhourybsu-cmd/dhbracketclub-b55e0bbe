import { describe, expect, it } from "vitest";
import {
  archetypes,
  archetypeRatings,
  matchesSituation,
  callWeights,
  defaultPlan,
  formations,
  generateRoster,
  mirrorPlay,
  ratingCost,
  selectCall,
  setFormation,
  setProtection,
  setMotion,
  progression,
  publicOffenseConcept,
  setRead,
  setRoute,
  skill,
  starterBook,
  validateBook,
  validatePlan,
  validatePlay,
  validateRoster,
} from "../../supabase/functions/_shared/call-sheet/book";
const b = starterBook(),
  ctx = { quarter: 2, clock: 240, spot: 45, down: 3, distance: 5, margin: 0, scriptIndex: 0 };
describe("Coach's book", () => {
  it("fields 53 fictional players from identical positional budgets with 48 active and fixed reserves", () => {
    const a = generateRoster("coach-a"),
      z = generateRoster("coach-z");
    expect(a).toEqual(generateRoster("coach-a"));
    expect(a.filter((v) => v.active)).toHaveLength(48);
    expect(validateRoster(a, "coach-a")).toEqual([]);
    expect(a.map((p) => [p.position, ratingCost(p.ratings)])).toEqual(
      z.map((p) => [p.position, ratingCost(p.ratings)]),
    );
    expect(a[0].name).not.toBe(z[0].name);
    const qb = a[0];
    expect(skill(qb, "shortAccuracy")).not.toBe(skill(qb, "movement"));
    qb.name = "Custom Starter";
    qb.number = 99;
    expect(validateRoster(a, "coach-a")).toEqual([]);
    qb.ratings.speed = 95;
    expect(validateRoster(a, "coach-a")).not.toEqual([]);
  });
  it("rejects duplicate jerseys, substitution ranks, ineligible player ids and roster size", () => {
    const a = generateRoster("A");
    a[1] = { ...a[1], number: a[0].number, depth: a[0].depth };
    expect(validateRoster(a, "A")).toHaveLength(2);
    expect(validateRoster(a, "B")).not.toEqual([]);
    expect(validateRoster(a.slice(1), "A")).not.toEqual([]);
  });
  it("ships 16 offensive concepts and 12 differing defensive looks with legal personnel in every base formation", () => {
    expect(b.plays.filter((p) => p.unit === "offense")).toHaveLength(16);
    expect(b.plays.filter((p) => p.unit === "defense")).toHaveLength(12);
    expect(validateBook(b)).toEqual([]);
    for (const p of b.plays) {
      for (const f of formations[p.unit]) expect(validatePlay(setFormation(p, f))).toEqual([]);
      expect(mirrorPlay(mirrorPlay(p))).toEqual(p);
    }
  });
  it("six-man and seven-man protection consume real receiving options and preserve a legal progression", () => {
    const play = b.plays.find((p) => p.id === "quick-outs")!;
    const six = setProtection(play, 6),
      seven = setProtection(six, 7);
    expect(six.assignments.find((a) => a.slot === "B")).toMatchObject({ task: "protect", read: 0 });
    expect(seven.assignments.find((a) => a.slot === "Y")).toMatchObject({ task: "protect" });
    for (const p of [six, seven, setProtection(seven, 5)]) expect(validatePlay(p)).toEqual([]);
    six.assignments.find((a) => a.slot === "B")!.read = 1;
    expect(validatePlay(six).join(" ")).toMatch(/block and be/);
  });
  it("restores the screen, custom landmarks, motion and read after changing protection and reloading", () => {
    const stock = b.plays.find((p) => p.id === "screen")!;
    const six = setProtection(stock, 6);
    expect(progression(six)[0].slot).toBe("S");
    expect(publicOffenseConcept(six)).not.toContain("screen");
    expect(setProtection(six, 5)).toEqual(stock);
    const custom: typeof stock = JSON.parse(JSON.stringify(setMotion(setRoute(stock, "B", "corner"), "B")));
    const back = custom.assignments.find((a) => a.slot === "B")!;
    back.depth = 16;
    back.breakX = -7;
    for (const path of [[6], [7], [6, 7], [7, 6], [6, 7, 6, 7]]) {
      let play = custom;
      for (const count of path) {
        play = JSON.parse(JSON.stringify(setProtection(play, count)));
        expect(validatePlay(play)).toEqual([]);
        expect(play.motion).toBeNull();
        expect(play.assignments.find((a) => a.slot === "B")?.savedRoute)
          .toEqual({ task: "corner", read: 1, depth: 16, breakX: -7, motion: true });
      }
      expect(setProtection(play, 5)).toEqual(custom);
      expect(setProtection(mirrorPlay(play), 5)).toEqual(mirrorPlay(custom));
    }
    expect(stock.assignments.find((a) => a.slot === "B")?.task).toBe("screen");
  });
  it("keeps the new live order and new motion when the back and tight end return", () => {
    const mesh = b.plays.find((p) => p.id === "mesh")!;
    const base = setMotion(setRead(setRead(mesh, "Y", 1), "B", 2), "B");
    const max = setProtection(base, 7);
    expect(publicOffenseConcept(max)).toBe("cross · curl · corner");
    expect(publicOffenseConcept(setProtection(b.plays.find((p) => p.id === "verticals")!, 7))).toBe("3 verticals");
    const edited = setMotion(setRead(max, "S", 1), "Z");
    const six = setProtection(edited, 6);
    expect(progression(six).map((a) => a.slot)).toEqual(["Y", "S", "X", "Z"]);
    const restored = setProtection(six, 5);
    expect(progression(restored).map((a) => a.slot)).toEqual(["Y", "B", "S", "X", "Z"]);
    expect(restored.motion).toBe("Z");
    expect(validatePlay(restored)).toEqual([]);
  });
  it("restores the original order of a legacy protected play and rejects hidden invalid assignments", () => {
    const screen = b.plays.find((p) => p.id === "screen")!;
    const seven = setProtection(screen, 7);
    const legacy = structuredClone(seven);
    for (const a of legacy.assignments) delete a.savedRoute;
    expect(validatePlay(legacy)).toEqual([]);
    expect(setProtection(legacy, 5)).toEqual(screen);
    for (const invalid of [{ read: 5 }, { read: 0 }, { task: "carry" }, { depth: 38 }, { private: "leak" }, { motion: 1 }]) {
      const bad = structuredClone(seven);
      Object.assign(bad.assignments.find((a) => a.slot === "B")!.savedRoute!, invalid);
      expect(validatePlay(bad)).not.toEqual([]);
    }
    const defense = b.plays.find((p) => p.kind === "coverage" && p.assignments.some((a) => a.task === "flat"))!;
    expect(setRoute(defense, defense.assignments.find((a) => a.task === "flat")!.slot, "go")).toBe(defense);
  });
  it("lets a slot receiver break early and take the first read without sacrificing his teammates", () => {
    const p = b.plays.find((p) => p.id === "mesh")!;
    const q = setRead(setRoute(p, "S", "out"), "S", 1);
    const slot = q.assignments.find((a) => a.slot === "S")!;
    expect(slot).toMatchObject({ task: "out", depth: 6, read: 1 });
    expect(validatePlay(q)).toEqual([]);
    expect(q).not.toEqual(p);
    slot.x = 35;
    expect(validatePlay(q)).not.toEqual([]);
  });
  it("rejects impossible lineups, motions, editions and malformed plan references", () => {
    const p = structuredClone(b.plays[0]);
    p.assignments[1].slot = "QB";
    expect(validatePlay(p).join(" ")).toMatch(/once/);
    const plan = defaultPlan();
    plan.practice.recovery = 5;
    plan.openingScript = ["absent"];
    expect(validatePlan(plan, b)).toHaveLength(2);
    expect(validateBook({ version: 1, plays: [b.plays[0], b.plays[0]] })).not.toEqual([]);
  });
  it("resumes opening script after a priority override and weighs tendencies in context", () => {
    const p = defaultPlan();
    p.rules = [{ unit: "offense", situation: "thirdMedium", playId: "mesh" }];
    expect(selectCall(b, p, ctx, "offense", 0)).toMatchObject({ play: { id: "mesh" }, scriptUsed: false });
    expect(selectCall(b, p, { ...ctx, down: 1 }, "offense", 0)).toMatchObject({
      play: { id: "inside-zone" },
      scriptUsed: true,
    });
    expect(validatePlan(p, b)).toEqual([]);
    const w = callWeights(b, p, { ...ctx, scriptIndex: 8 }, "offense");
    expect(w.reduce((n, w) => n + w.weight, 0)).toBeCloseTo(1, 10);
    expect(w.filter((w) => w.play.kind === "run").reduce((n, w) => n + w.weight, 0)).toBeCloseTo(0.46);
  });
});

describe("coaching limits", () => {
  it("keeps every founding archetype inside the original player's budget", () => {
    for (const p of generateRoster("alpha"))
      for (const style of archetypes) {
        const allocation = archetypeRatings(p, style);
        expect(ratingCost(allocation)).toBeLessThanOrEqual(ratingCost(p.ratings));
        expect(Math.max(...Object.values(allocation))).toBeLessThanOrEqual(95);
        expect(Math.min(...Object.values(allocation))).toBeGreaterThanOrEqual(45);
      }
  });
  it("protects a covered end from being called as an immediate receiver", () => {
    const p = structuredClone(b.plays.find((v) => v.id === "mesh")!);
    const z = p.assignments.find((a) => a.slot === "Z")!;
    z.y = 0;
    expect(validatePlay(p).join(" ")).toMatch(/covered/);
  });
  it("acts on observed scrambles and field alignment only when authorized", () => {
    expect(matchesSituation("scrambleAdjustment", { ...ctx, quarter: 2, scrambles: 3 })).toBe(false);
    expect(matchesSituation("scrambleAdjustment", { ...ctx, quarter: 3, scrambles: 2 })).toBe(true);
    expect(matchesSituation("spreadLook", { ...ctx, offensiveFormation: "Spread" })).toBe(true);
    expect(matchesSituation("goalToGo", { ...ctx, spot: 96, distance: 4 })).toBe(true);
    const p = defaultPlan();
    p.rules = [{ unit: "offense", situation: "scrambleAdjustment", playId: "mesh" }];
    expect(validatePlan(p, b)).not.toEqual([]);
  });
});
