import { describe, expect, it } from "vitest";
import {
  createAuthoredCall,
  defaultPlan,
  generateRoster,
  starterBook,
  validatePlay,
} from "../../supabase/functions/_shared/call-sheet/book";
import type { Play } from "../../supabase/functions/_shared/call-sheet/book";
import {
  initialGame,
  simulateSnap,
  type GameInput,
} from "../../supabase/functions/_shared/call-sheet/engine";

import { tendencyFamily } from "../../supabase/functions/_shared/call-sheet/matchups";

const book = starterBook();
const diagram = (id: string) => structuredClone(book.plays.find((p) => p.id === id)!);
const home = generateRoster("matchup-home"),
  away = generateRoster("matchup-away");

function reps(attack: Play, defense: Play, count = 700) {
  expect(validatePlay(attack)).toEqual([]);
  expect(validatePlay(defense)).toEqual([]);
  const input: GameInput = {
    rulesVersion: 2,
    seed: "",
    gameId: "matchup-field",
    home: {
      id: "H",
      name: "Harbor",
      roster: home,
      plan: defaultPlan(),
      book: { version: 1, plays: [attack] },
    },
    away: {
      id: "A",
      name: "Grove",
      roster: away,
      plan: defaultPlan(),
      book: { version: 1, plays: [defense] },
    },
  };
  return Array.from({ length: count }, (_, i) => {
    input.seed = "diagram-pair-" + i;
    const state = initialGame(input);
    Object.assign(state, { phase: "snap", offense: "home", down: 1, yard: 30, toGo: 10, lineToGain: 40 });
    return simulateSnap(input, state, undefined, false).event;
  }).filter((e) => e.counted && e.privateTrace.home);
}

describe("ruleset two field matchups", () => {
  it("scouts custom play tendencies from assignments even after a coach renames a call", () => {
    const custom = createAuthoredCall("run", "draw-a", "Counter left");
    const runner = custom.assignments.find((a) => a.task === "carry")!;
    runner.breakX = -8 - runner.x;
    const renamed = { ...custom, id: "draw-b", name: "Change of pace" };
    expect(tendencyFamily(custom)).toBe(tendencyFamily(renamed));
    const opposite = structuredClone(custom);
    opposite.assignments.find((a) => a.task === "carry")!.breakX = 8 - runner.x;
    expect(tendencyFamily(opposite)).not.toBe(tendencyFamily(custom));
  });

  it("makes an outside lane harder to run when the defense puts its fits in that lane", () => {
    const outside = diagram("stretch");
    const lane = outside.assignments.find((a) => a.task === "carry")!;
    const gap = lane.x + lane.breakX;
    const install = (aim: number) => {
      const d = diagram("one-robber");
      for (const a of d.assignments) {
        if (["M", "W", "A"].includes(a.slot)) {
          a.task = "fit";
          a.breakX = aim - a.x;
        }
      }
      return d;
    };
    const vacant = reps(outside, install(-gap));
    const filled = reps(outside, install(gap));
    const average = (events: typeof vacant) => events.reduce((n, e) => n + e.yards, 0) / events.length;
    expect(average(vacant) - average(filled)).toBeGreaterThan(0.55);
    expect(vacant.some((e) => e.yards >= 30)).toBe(true);
    expect(filled.some((e) => e.yards < 0)).toBe(true);
  });

  it("assigns coverage and pressure to actual defenders when a coach exchanges a corner and edge rusher", () => {
    const d = diagram("three-sky");
    const corner = d.assignments.find((a) => a.slot === "CB1")!;
    const edge = d.assignments.find((a) => a.slot === "LE")!;
    corner.task = "rush";
    edge.task = "flat";
    const events = reps(diagram("quick-outs"), d);
    const startingLeftCorner = away.find((p) => p.position === "DB")!;
    expect(
      events.some((e) => e.participants.rusher === startingLeftCorner.id && e.pressureTime !== null),
    ).toBe(true);
    expect(events.some((e) => e.participants.cover === startingLeftCorner.id)).toBe(false);
    expect(
      events
        .filter((e) => e.outcome === "interception")
        .every((e) => e.participants.interceptor === e.participants.cover),
    ).toBe(true);
  });

  it("hands the ball to the athlete playing the drawn carry slot and credits the blocker at that gap", () => {
    const play = diagram("inside-zone");
    const left = structuredClone(play),
      right = structuredClone(play);
    for (const [p, gap] of [
      [left, -4],
      [right, 4],
    ] as const) {
      const back = p.assignments.find((a) => a.slot === "B")!;
      back.breakX = gap - back.x;
    }
    const first = (p: Play) => reps(p, diagram("one-robber"), 3)[0];
    const l = first(left),
      r = first(right);
    expect(l.participants.runner).toBe(home.find((p) => p.position === "RB")!.id);
    expect(l.participants.blocker).not.toBe(r.participants.blocker);
    expect(home.some((p) => p.id === l.participants.blocker && p.position === "OL")).toBe(true);
  });
});
