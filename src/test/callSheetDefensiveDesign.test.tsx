import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CoachDesk } from "@/components/callSheet/CoachDesk";
import {
  defaultPlan, effectiveCoverage, generateRoster, hasCustomDuty, mirrorPlay, restoreShellDuty, setCoverageShell,
  starterBook, validatePlay, type Play, type Shell,
} from "../../supabase/functions/_shared/call-sheet/book";
import { initialGame, simulateSnap, type GameInput } from "../../supabase/functions/_shared/call-sheet/engine";
import { protectionContest, rushLandmarks } from "../../supabase/functions/_shared/call-sheet/rushLane";

const book = starterBook();
const play = (id: string) => structuredClone(book.plays.find((p) => p.id === id)!);
const at = (p: Play, slot: string) => p.assignments.find((a) => a.slot === slot)!;
const home = generateRoster("design-home"), away = generateRoster("design-away");
function snap(defense: Play, seed: number, rulesVersion: 3 | 4 = 4) {
  const plan = defaultPlan();
  const input: GameInput = {
    seed: "stunt-" + seed, gameId: "paired-film", rulesVersion,
    home: { id: "home", name: "Harbor", roster: home, plan, book: { version: 1, plays: [play("quick-outs")] } },
    away: { id: "away", name: "Grove", roster: away, plan, book: { version: 1, plays: [defense] } },
  };
  const start = initialGame(input);
  Object.assign(start, { phase: "snap", offense: "home", yard: 43, toGo: 6, down: 3, lineToGain: 49 });
  return simulateSnap(input, start).event;
}

afterEach(() => { cleanup(); sessionStorage.clear(); });

describe("defensive design in DH Pro 4", () => {
  it("turns shell choices into assigned landmarks, also for legacy shell-only edits and flipped calls", () => {
    const base = play("press-one");
    for (const original of [base, mirrorPlay(base)]) {
      const halves = setCoverageShell(original, "cover2");
      const thirds = setCoverageShell(halves, "cover3");
      const fs = at(thirds, "FS");
      expect(fs.task).toBe("deep third");
      expect(fs.x + fs.breakX).toBe(0);
      expect(at(halves, "FS").task).toBe("deep half");
      expect(at(halves, "CB1").task).toBe("flat");
      expect(at(thirds, "CB1").task).toBe("deep third");
      expect(at(thirds, "LE")).toEqual(at(original, "LE"));
      expect(effectiveCoverage({ ...original, shell: "cover2" })).toEqual(halves);
      expect(setCoverageShell(thirds, original.shell)).toEqual(original);
    }
    for (const p of book.plays.filter((p) => p.unit === "defense"))
      for (const shell of ["man", "cover2", "cover3", "quarters"] as Shell[])
        expect(validatePlay(setCoverageShell(p, shell))).toEqual([]);
  });

  it("carries existing authored overrides across shell changes and can return an individual to the shell", () => {
    const original = play("press-one");
    Object.assign(at(original, "A"), { task: "spy", depth: 2 });
    const old = effectiveCoverage({ ...original, shell: "cover3" });
    expect(hasCustomDuty(old, at(old, "A"))).toBe(true);
    expect(at(setCoverageShell(old, "cover2"), "A").task).toBe("spy");
    const reset = restoreShellDuty(old, "A");
    expect(hasCustomDuty(reset, at(reset, "A"))).toBe(false);
    expect(at(reset, "A").task).toBe("hook");
  });

  it("shows customized duties in the coaching desk and keeps them until the coach restores the shell", () => {
    render(<CoachDesk roster={[]} book={{ version: 1, plays: [play("press-one")] }} plan={defaultPlan()}
      teamId="shell-editor" onSave={vi.fn()} canPlan={false} />);
    const shell = screen.getByLabelText("Coverage shell");
    fireEvent.change(shell, { target: { value: "cover2" } });
    const player = screen.getByLabelText("Player", { selector: "select" });
    fireEvent.change(player, { target: { value: "CB1" } });
    const duty = screen.getByLabelText("Responsibility");
    expect(duty).toHaveValue("flat");
    fireEvent.change(duty, { target: { value: "man" } });
    fireEvent.change(shell, { target: { value: "cover3" } });
    expect(duty).toHaveValue("man");
    expect(within(player).getByRole("option", { name: "CB1 · man · custom" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Use shell assignment for CB1" }));
    expect(duty).toHaveValue("deep third");
    expect(screen.queryByRole("button", { name: "Use shell assignment for CB1" })).toBeNull();
  });

  it("grades and films the drawn rush across the actual protection, in either direction", () => {
    for (const sign of [1, -1]) {
      const base = sign === 1 ? play("press-one") : mirrorPlay(play("press-one"));
      const stunt = structuredClone(base);
      const end = at(stunt, "LE");
      end.breakX = 10 * sign;
      const blockers = play("quick-outs").assignments.filter((a) => a.task === "snap" || a.task === "protect");
      const normal = protectionContest(at(base, "LE"), blockers);
      const crossed = protectionContest(end, blockers);
      expect(crossed.blocker.slot).not.toBe(normal.blocker.slot);
      expect(crossed.delay).toBeGreaterThan(normal.delay);
      let featured = 0, changes = 0;
      for (let i = 0; i < 120; i++) {
        const a = snap(base, i), b = snap(stunt, i);
        if (!a.counted || !b.counted || !b.actors.length) continue;
        if (a.outcome !== b.outcome || a.yards !== b.yards || a.pressureTime !== b.pressureTime) changes++;
        const rusher = b.actors.find((actor) => actor.id === b.participants.rusher);
        if (!rusher?.path.some(([t, x, y]) => t === 0.41 &&
          Math.abs(x - (b.before.yard + rushLandmarks(end).end[0])) < 0.01 &&
          Math.abs(y - (26.65 + (b.before.ballHash ?? 0) * 3.08 + rushLandmarks(end).end[1])) < 0.02)) continue;
        featured++;
        const protector = b.actors.find((actor) => actor.id === b.participants.blocker)!;
        expect(protector.path.find(([t]) => t === 0.3)).toEqual(rusher.path.find(([t]) => t === 0.3));
      }
      expect(featured).toBeGreaterThan(0);
      expect(changes).toBeGreaterThan(0);
    }
  });

  it("does not credit an unreachable blocker on an uncovered edge", () => {
    const wide = play("press-one");
    Object.assign(at(wide, "LE"), { x: -13, breakX: -2 });
    const protectors = play("quick-outs").assignments.filter((a) => a.task === "snap" || a.task === "protect");
    expect(protectionContest(at(wide, "LE"), protectors).engaged).toBe(false);
    let unblocked = 0;
    for (let i = 0; i < 100; i++) {
      const e = snap(wide, i);
      const winner = e.actors.find((p) => p.id === e.participants.rusher && p.path.some(([t, , y]) =>
        t === 0.41 && Math.abs(y - (26.65 + (e.before.ballHash ?? 0) * 3.08 - 15)) < 0.02));
      if (winner) {
        expect(e.participants.blocker).toBeUndefined();
        unblocked++;
      }
    }
    expect(unblocked).toBeGreaterThan(0);
  });

  it("changes real matchups for a legacy shell edit while v3 keeps the same original football", () => {
    const one = play("press-one"), two = { ...one, shell: "cover2" as const };
    let changes = 0, coverage = 0;
    for (let i = 0; i < 90; i++) {
      const a = snap(one, i), b = snap(two, i);
      if (!a.counted || !b.counted) continue;
      if (["complete", "incomplete", "sack"].includes(b.outcome)) expect(b.defenseConcept).toBe("Cover 2");
      if (a.outcome !== b.outcome || a.yards !== b.yards || a.participants.cover !== b.participants.cover) changes++;
      if (b.actors.some((p) => p.role === "deep half")) coverage++;
      if (i < 10) expect(snap(one, i, 3)).toEqual(snap(two, i, 3));
    }
    expect(changes).toBeGreaterThan(5);
    expect(coverage).toBeGreaterThan(50);
  });
});
