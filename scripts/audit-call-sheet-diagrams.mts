// Replay the audit's 16 × 12 midfield grid plus short, early and goal-line runs.
// Node 22+: node scripts/audit-call-sheet-diagrams.mts > diagrams.json
import assert from "node:assert/strict";
import { defaultPlan, generateRoster, starterBook, validatePlay, type Play } from "../supabase/functions/_shared/call-sheet/book.ts";
import { ENGINE_VERSION, initialGame, simulateSnap, type EngineTeam, type GameInput, type SnapEvent } from "../supabase/functions/_shared/call-sheet/engine.ts";

const stock = starterBook().plays;
const play = (id: string) => structuredClone(stock.find(p => p.id === id)!);
const plan = { ...defaultPlan(), openingScript: [] };
const rosters = { Bay: generateRoster("Bay"), Ridge: generateRoster("Ridge") };
function team(id: keyof typeof rosters, call: Play): EngineTeam {
  assert.deepEqual(validatePlay(call), []);
  return { name: id, id, roster: rosters[id], plan, book: { version: 1, plays: [call] } };
}

const midfield = { down: 3, toGo: 5, yard: 50 };
const situations = {
  midfield,
  early: { down: 1, toGo: 10, yard: 25 },
  short: { down: 3, toGo: 1, yard: 50 },
  goal: { down: 3, toGo: 2, yard: 98 },
};
function setup(offense: Play, defense: Play, field = midfield) {
  const home = team("Bay", offense), away = team("Ridge", defense);
  return (i: number) => {
    const input: GameInput = { rulesVersion: ENGINE_VERSION, home, away, gameId: "callsnap", seed: "diagram-" + i };
    const state = initialGame(input);
    Object.assign(state, field, {
      phase: "snap", offense: "home", direction: 1, lineToGain: field.yard + field.toGo, clock: 440, drive: 1,
    });
    return simulateSnap(input, state, undefined, false).event;
  };
}
function credit(e: SnapEvent, key: string) {
  return e.credits.find(c => c.side === "home" && c.stat === key)?.value ?? 0;
}
function matrix(name: keyof typeof situations) {
  const field = situations[name];
  const rows = [];
  for (const attack of stock.filter(p => p.kind === "run" || (p.kind === "pass" && name === "midfield"))) {
    for (const defense of stock.filter(p => p.kind === "coverage")) {
      const snap = setup(attack, defense, field);
      let called = 0, counted = 0, won = 0, yards = 0;
      for (let i = 0; i < 500; i++) {
        const e = snap(i);
        called += Number(!!e.privateTrace.home);
        if (!e.counted) continue;
        counted++;
        const net = credit(e, "rushYards") + credit(e, "passYards") - credit(e, "sackYards");
        yards += net;
        won += field.down === 3 ? credit(e, "thirdDownConversions") : Number(!e.turnover && net >= 5);
      }
      rows.push({ offense: attack.id, defense: defense.id, opportunities: 500, called, counted, won, yards });
    }
  }
  return { name, ...field, metric: field.down === 3 ? "credited third downs" : "five or more yards retained", rows };
}
function compare(name: string, call: string, edit: (a: Play, d: Play) => void) {
  const a = play(call), d = play("one-robber");
  const baseline = setup(structuredClone(a), structuredClone(d));
  edit(a, d);
  const edited = setup(a, d);
  let resultChanges = 0, pressureChanges = 0, yardageChanges = 0;
  for (let i = 0; i < 2000; i++) {
    const before = baseline(i), after = edited(i);
    resultChanges += Number(before.outcome !== after.outcome || before.yards !== after.yards);
    pressureChanges += Number(before.pressureTime !== after.pressureTime);
    yardageChanges += Number(before.yards !== after.yards);
  }
  assert.ok(resultChanges > 0, name + " has no effect on competitive outcomes");
  return { name, call, pairs: 2000, resultChanges, pressureChanges, yardageChanges };
}
const at = (p: Play, slot: string) => p.assignments.find(a => a.slot === slot)!;
const controls = [
  compare("QB alignment and drop", "mesh", a => Object.assign(at(a, "QB"), { x: -3, y: -3, depth: -4, breakX: 4 })),
  compare("man path", "quick-outs", (_, d) => Object.assign(at(d, "CB1"), { depth: 15, breakX: 12 })),
  compare("carry depth", "inside-zone", a => { at(a, "B").depth = 9; }),
  compare("back motion", "inside-zone", a => { a.motion = "B"; }),
  compare("run lane", "inside-zone", a => { at(a, "B").breakX = -8; }),
];
const grids = (Object.keys(situations) as (keyof typeof situations)[]).map(matrix);
console.log(JSON.stringify({ rulesVersion: ENGINE_VERSION, controls, grids }, null, 2));
