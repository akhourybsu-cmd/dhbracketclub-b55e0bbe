import { describe, expect, it } from "vitest";
import { defaultPlan, generateRoster, starterBook, validatePlay, type Play } from "../../supabase/functions/_shared/call-sheet/book";
import { initialGame, simulateGame, simulateSnap, type GameInput } from "../../supabase/functions/_shared/call-sheet/engine";
import { canReachBoundary, catchWindow, hashY, routeShape } from "../../supabase/functions/_shared/call-sheet/spatialGeometry";

const catalogue = starterBook();
const play = (id: string) => structuredClone(catalogue.plays.find((p) => p.id === id)!);
const team = (id: string) => ({ id, name: id, roster: generateRoster(id), plan: defaultPlan(), book: catalogue });
const home = team("Harbor"), away = team("Grove");
function matchup(attack: Play, defense = play("one-robber")): GameInput {
  return {
    rulesVersion: 4, gameId: "review-spatial", seed: "geometry",
    home: { ...home, book: { version: 1, plays: [attack] } },
    away: { ...away, book: { version: 1, plays: [defense] } },
  };
}
function field(input: GameInput, direction: -1 | 1 = 1, ballHash: -1 | 0 | 1 = 0) {
  const s = initialGame(input);
  return { ...s, phase: "snap" as const, yard: 40, lineToGain: 50, down: 1, toGo: 10,
    offense: "home" as const, direction, ballHash, period: direction === 1 ? 1 : 2 };
}

describe("DH Pro 4 resolved field geometry", () => {
  it("runs the drawn curl past the catch point, and truncates throws before a break under pressure", () => {
    const attack = play("quick-outs");
    const a = attack.assignments.find((a) => a.slot === "S")!;
    a.task = "curl";
    const s = field(matchup(attack)), profile = routeShape(a, s);
    const full = catchWindow(profile, 5, 0), early = catchWindow(profile, 1, -3);
    expect(full).toHaveLength(3);
    expect(full[1].slice(1)).toEqual([a.y + a.depth + 2.5, a.x]);
    expect(full[2].slice(1)).toEqual([a.y + a.depth, a.x + a.breakX]);
    expect(early).toHaveLength(2);
    expect(early[1][1]).toBeLessThan(full[1][1]);
    expect(early[1][2]).toBe(a.x);
    expect(profile.ready).toBeGreaterThan(routeShape({ ...a, task: "out" }, s).ready);
  });

  it("uses the receiver's actual stem, break and catch in both the matchup and the film", () => {
    const out = play("quick-outs"), curl = structuredClone(out);
    const slot = curl.assignments.find((a) => a.slot === "S")!;
    slot.task = "curl";
    expect(validatePlay(curl)).toEqual([]);
    const first = matchup(out), second = matchup(curl);
    let changed = 0, curls = 0, early = 0;
    for (let n = 0; n < 220; n++) {
      first.seed = second.seed = "landmark-" + n;
      const state = field(first);
      const a = simulateSnap(first, state, undefined, false).event;
      const b = simulateSnap(second, state).event;
      if ([a.outcome, a.yards, a.airYards, a.participants.target, a.pressureTime].join("|") !==
          [b.outcome, b.yards, b.airYards, b.participants.target, b.pressureTime].join("|")) changed++;
      const path = b.geometry?.route, target = b.actors.find((actor) => actor.id === b.participants.target);
      if (!path || target?.role !== "target curl") continue;
      for (const [, depth, lateral] of path.slice(1)) {
        expect(target.path.some(([, x, y]) =>
          Math.abs(x - (state.yard + depth)) < 0.02 && Math.abs(y - (hashY(state) + lateral)) < 0.02)).toBe(true);
      }
      const catchAt = path.at(-1)!;
      expect(b.airYards).toBe(Math.round(catchAt[1]));
      if (b.outcome === "complete") {
        const receipt = b.ball.control!.find((control) => control.holder === target.id)!;
        const caught = b.ball.path.find(([t]) => t === receipt.t)!;
        expect(caught[1]).toBeCloseTo(state.yard + catchAt[1], 2);
      }
      if (path.length === 3) curls++;
      if (Math.abs(catchAt[1] - (slot.y + slot.depth)) > 0.02 || Math.abs(catchAt[2] - (slot.x + slot.breakX)) > 0.02) early++;
    }
    expect(changed).toBeGreaterThan(10);
    expect(curls).toBeGreaterThan(8);
    expect(early).toBeGreaterThan(0);
  });

  it("gives a shifted back, quarterback and tackler the same exchange and contact on either side and hash", () => {
    for (const side of [-1, 1] as const) for (const direction of [-1, 1] as const) for (const ballHash of [-1, 1] as const) {
      const attack = play("inside-zone"), carry = attack.assignments.find((a) => a.task === "carry")!;
      carry.x = 10 * side;
      carry.breakX = -4 * side;
      expect(validatePlay(attack)).toEqual([]);
      const input = matchup(attack), s = field(input, direction, ballHash);
      const snap = simulateSnap(input, s).event;
      expect(snap.outcome).toBe("run");
      const run = snap.geometry!.run!;
      expect(run.lane).toBe(6 * side);
      expect(run.exchange[1] * side).toBeGreaterThan(0);
      expect(run.contact[1] * side).toBeGreaterThan(0);
      const origin = direction === 1 ? s.yard : 100 - s.yard;
      for (const [t, point, people] of [[0.25, run.exchange, ["qb", "runner"]], [0.49, run.contact, ["runner", "tackler"]]] as const) {
        const location = [origin + direction * point[0], hashY(s) + direction * point[1]];
        for (const id of people) {
          const actor = snap.actors.find((a) => a.id === snap.participants[id])!;
          const place = actor.path.find(([time]) => time === t)!;
          expect(place[1]).toBeCloseTo(location[0], 2);
          expect(place[2]).toBeCloseTo(location[1], 2);
        }
        expect(snap.ball.path.find(([time]) => time === t)?.slice(1)).toEqual(
          snap.actors.find((a) => a.id === snap.participants.runner)!.path.find(([time]) => time === t)?.slice(1),
        );
      }
    }
  });

  it("records one physical sideline spot on called exits and never stops a short central catch at the boundary", () => {
    const input = { ...matchup(play("quick-outs")), gameId: "sideline-review", home, away };
    expect(canReachBoundary(field(input), 0, -1, 4)).toBe(false);
    const found = new Set<string>();
    for (let i = 0; i < 12; i++) {
      input.seed = i === 0 ? "review-17" : "exit-" + i;
      const { events } = simulateGame(input);
      for (const e of events) {
        if (!e.commentary.includes("Out of bounds.")) continue;
        const { x, y, side } = e.geometry!.exit!;
        expect(y).toBe(side === "near" ? 0 : 53.3);
        expect(e.ball.path.at(-1)).toEqual([1, x, y]);
        const carrier = e.actors.find((a) => a.id === e.ball.carrier)!;
        expect(carrier.path.at(-1)).toEqual([1, x, y]);
        if (e.after.phase === "snap") expect(e.after.ballHash).toBe(side === "near" ? -1 : 1);
        found.add(e.outcome);
      }
    }
    expect([...found].sort()).toEqual(["complete", "run", "scramble"]);
  });

  it("clears a provisional boundary when a strip, a scoring play or an accepted foul supersedes the exit", () => {
    const input = matchup(play("inside-zone")), state = field(input);
    const loose = simulateSnap(input, state, { outcome: "fumble", basis: "run", outOfBounds: true, yards: 12, lost: true, returnYards: 3 }).event;
    expect(loose.turnover).toBe(true);
    expect(loose.commentary).not.toContain("Out of bounds.");
    expect(loose.geometry?.exit).toBeUndefined();
    const touchdown = simulateSnap(input, { ...state, yard: 98, lineToGain: 100, toGo: 2 },
      { outcome: "run", yards: 4, outOfBounds: true }).event;
    expect(touchdown.points).toBe(6);
    expect(touchdown.geometry?.exit).toBeUndefined();
    const erased = simulateSnap(input, state, { outcome: "run", yards: 10, outOfBounds: true,
      penalty: { name: "Offensive holding", against: "home", yards: 10, disposition: "accepted" } }).event;
    expect(erased.outcome).toBe("penalty");
    expect(erased.geometry).toBeUndefined();
  });

  it("keeps motion in stock run fits and preserves legacy spatial evidence", () => {
    const still = play("inside-zone"), moving = { ...still, motion: "S" };
    const a = matchup(still), b = matchup(moving);
    let changes = 0;
    for (let n = 0; n < 500; n++) {
      a.seed = b.seed = "motion-" + n;
      const state = field(a);
      if (simulateSnap(a, state, undefined, false).event.yards !== simulateSnap(b, state, undefined, false).event.yards) changes++;
    }
    expect(changes).toBeGreaterThan(0);
    const old = { ...b, rulesVersion: 3 as const };
    expect(simulateSnap(old, field(old)).event).not.toHaveProperty("geometry");
  });
});
