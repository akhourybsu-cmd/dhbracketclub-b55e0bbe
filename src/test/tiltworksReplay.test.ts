import { describe, expect, it } from "vitest";
import { createGame, skipBonus, tickGame } from "@/lib/tiltworks/game";
import { CabinetTape, GAME_KEY, MAX_EVENTS, MAX_TICKS, RULESET, verifyCabinet } from "@/lib/tiltworks/replay";
import { blankControls } from "@/components/tiltworks/inputs";
import { arcadeValidators } from "../../supabase/functions/_shared/arcade/validators";

function play(skip: boolean) {
  const game = createGame("standard");
  const tape = new CabinetTape();
  let launches = 0;
  while (game.phase !== "results" && game.tick < 75000) {
    const c = blankControls();
    if (game.phase === "ready") c.launch = ++launches === 1 ? .0475823627 : 1;
    if (game.phase === "play" && game.tick === 12) c.nudge = -1;
    c.left = game.tick > 35 && game.tick < 41;
    c.right = game.tick > 37 && game.tick < 44;
    tape.record(game.tick + 1, c);
    tickGame(game, c);
    if (skip && game.phase === "bonus") {
      tape.skip(game.tick);
      skipBonus(game);
    }
  }
  expect(game.phase).toBe("results");
  expect(game.turn).toBe(3);
  return { tape, game, replay: tape.finish(game)! };
}

describe("Switchyard club verification", () => {
  it.each([false,true])("replays a complete standard game including short pull and optional bonus skips (%s)", skip => {
    const { replay: { events, summary } } = play(skip);
    expect(events.filter(([, c]) => c === -1)).toHaveLength(skip ? 3 : 0);
    const validator = arcadeValidators.find(v => v.key === GAME_KEY && v.version === RULESET)!;
    expect(validator.ticksPerSecond).toBe(240);
    expect(summary.score).toBeGreaterThan(0);
    expect(validator.verify("123", JSON.parse(JSON.stringify(events)), summary)).toEqual(summary);
  });

  it("refuses to submit practice, diagnostic, abandoned, oversized and recovered games", () => {
    const { tape, game } = play(true);
    for (const overrides of [{ mode: "multi" as const }, { diagnostics:true }, { phase:"ready" as const },
      { recovered:true }, { turn:2 }, { tick:MAX_TICKS + 1 }]) {
      expect(tape.finish({ ...game, ...overrides })).toBeNull();
    }
    for (let i = 0; i < MAX_EVENTS; i++) tape.skip(i);
    expect(tape.finish(game)).toBeNull();
  });

  it("rejects invented scores, Super flags, durations, post-drain input and malformed controls", () => {
    const { replay: { events, summary } } = play(true);
    for (const field of ["score", "simulationTicks", "wave", "kills"] as const) {
      expect(() => verifyCabinet("1",events,{ ...summary, [field]:summary[field]+1 })).toThrow();
    }
    for (const altered of [events.slice(0,-1), [...events,events[0]], [[1,-1], ...events],
      [[1,12],...events.slice(1)], [[1,16_000_016],...events.slice(1)],
      [[1,1.5],...events.slice(1)], [[1,16],[2,16],...events.slice(2)]]) {
      expect(() => verifyCabinet("1", altered, summary)).toThrow();
    }
  });
});
