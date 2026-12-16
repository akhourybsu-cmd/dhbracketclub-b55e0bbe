import { describe, expect, it } from "vitest";
import {
  defaultPlan, generateRoster, mirrorPlay, setProtection, starterBook, validatePlay, type Play,
} from "../../supabase/functions/_shared/call-sheet/book";
import { initialGame, simulateSnap, type EngineTeam, type GameInput } from "../../supabase/functions/_shared/call-sheet/engine";
import { tendencyFamily } from "../../supabase/functions/_shared/call-sheet/matchups";
import { assignCoverage, carrySeconds, extraProtection, openField } from "../../supabase/functions/_shared/call-sheet/leverage";
import { releaseSpot } from "../../supabase/functions/_shared/call-sheet/spatialGeometry";

const library = starterBook();
const play = (id: string) => structuredClone(library.plays.find(p => p.id === id)!);
const at = (p: Play, slot: string) => p.assignments.find(a => a.slot === slot)!;
function team(id: string, call: Play): EngineTeam {
  expect(validatePlay(call)).toEqual([]);
  return {
    id, name: id, plan: { ...defaultPlan(), openingScript: [] },
    roster: generateRoster(id), book: { version: 1, plays: [call] },
  };
}
function snaps(attack: Play, coverage: Play, history: string[] = [], n = 320) {
  const input: GameInput = {
    home: team("Bay", attack), away: team("Ridge", coverage),
    rulesVersion: 5, gameId: "callsnap", seed: "",
  };
  return Array.from({ length: n }, (_, i) => {
    input.seed = "diagram-" + i;
    const state = initialGame(input);
    Object.assign(state, { phase: "snap", offense: "home", direction: 1, yard: 50, down: 3, toGo: 5, lineToGain: 55, clock: 440, drive: 1 });
    state.lastFamilies.home = history;
    return simulateSnap(input, state, undefined, false).event;
  });
}

describe("DH Pro 5 blocking and leverage", () => {
  it("only buys time when the back actually reaches the pressure lane", () => {
    const blitz = play("press-one");
    const six = setProtection(play("verticals"), 6);
    const wide = structuredClone(six);
    at(wide, "B").x = 24;
    const board = snaps(six, blitz, [], 1)[0].before;
    const grade = (p: Play) => extraProtection(
      blitz.assignments.filter(a => a.task === "rush"),
      p.assignments.filter(a => a.task === "snap" || a.task === "protect"),
      releaseSpot(at(p, "QB"), board),
    );
    expect(grade(six).get(at(blitz, "M"))?.slot).toBe("B");
    expect(grade(wide).size).toBe(0);
    const pressure = (p: Play) => snaps(p, blitz).filter(e => e.pressureTime !== null).length;
    expect(pressure(six)).toBeLessThan(pressure(wide));
  });

  it("carries a seam with the spare safety, without reusing the primary coverage", () => {
    const d = play("quarters");
    const a = play("verticals");
    const defenders = [at(d, "CB1"), at(d, "CB2"), at(d, "FS")];
    const windows = [
      { route: at(a, "X"), depth: 21, distance: [1, 19, 14] },
      { route: at(a, "S"), depth: 16, distance: [2, 3, 8] },
    ];
    const [first, second] = assignCoverage(windows, defenders);
    expect(first.defender.slot).toBe("CB1");
    expect(second.defender.slot).toBe("CB2");
    expect(second.helper?.slot).toBe("FS");
    expect(second.help).toBeGreaterThan(first.help);
    expect(assignCoverage(windows, defenders.slice(0, 2)).every(w => !w.helper)).toBe(true);
  });

  it.each(["mesh", "verticals", "post-wheel"])("recognizes %s through name, side and checkdown changes", id => {
    const a = play(id);
    const seven = setProtection(a, 7);
    const family = tendencyFamily(a, true);
    expect(tendencyFamily({ ...mirrorPlay(seven), id: "copy", name: "Other" }, true)).toBe(family);
    const d = play("quarters");
    const fresh = snaps(seven, d);
    const seen = snaps(seven, d, Array(8).fill(family));
    expect(seen.filter(e => e.outcome === "complete").length)
      .toBeLessThan(fresh.filter(e => e.outcome === "complete").length);
    expect(seen.some(e => e.evidence.some(line => line.includes("anticipated")))).toBe(true);
    expect(seen.every(e => !e.participants.bracket || e.participants.cover !== e.participants.bracket)).toBe(true);
  });

  it.each([
    ["mesh", "QB", { x: -3, y: -3, depth: -4, breakX: 4 }],
    ["quick-outs", "CB1", { depth: 15, breakX: 12 }],
    ["inside-zone", "B", { depth: 9 }],
    ["inside-zone", "motion", { motion: "B" }],
    ["inside-zone", "B", { breakX: -8 }],
  ] as const)("the %s %s edit changes results with film disabled", (id, slot, edit) => {
    const a = play(id), d = play("one-robber");
    const base = snaps(a, d);
    Object.assign(slot === "motion" ? a : at(slot === "CB1" ? d : a, slot), edit);
    const revised = snaps(a, d);
    expect(base.some((e, i) => e.outcome !== revised[i].outcome || e.yards !== revised[i].yards)).toBe(true);
  });

  it("allows a long chase and charges more time for a longer path or a slower carrier", () => {
    const b = { ...snaps(play("inside-zone"), play("palms"), [], 1)[0].before, yard: 1 };
    const rolls = [0, 0.97];
    const extra = openField(b, 0, 5, play("palms").assignments, () => rolls.shift()!);
    expect(extra).toBeGreaterThan(69);
    const seconds = (gain: number, speed: number) => carrySeconds(b, [-7, 3], 1, gain, speed, 4);
    expect(seconds(extra, 85)).toBeGreaterThan(seconds(20, 85));
    expect(seconds(extra, 85)).toBeLessThan(seconds(extra, 65));
  });
});
