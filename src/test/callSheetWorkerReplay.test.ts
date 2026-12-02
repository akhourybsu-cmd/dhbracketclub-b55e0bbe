import { createHash } from "node:crypto";
import type { SnapEvent } from "../../supabase/functions/_shared/call-sheet/engineTypes";
import { expect, it } from "vitest";
import {
  defaultPlan,
  generateRoster,
  starterBook,
} from "../../supabase/functions/_shared/call-sheet/book";
import {
  initialGame,
  simulateChunk,
  simulateGame,
} from "../../supabase/functions/_shared/call-sheet/engine";
import {
  runDrive,
  finalPacket,
  type Lease,
} from "../../supabase/functions/call-sheet-worker/worker";

it("resumes an actual overtime game after losing its in-memory worker", () => {
  const team = (id: string) => ({
    id,
    name: id,
    roster: generateRoster(id),
    book: starterBook(),
    plan: defaultPlan(),
  });
  const game = {
    gameId: "test-overtime-restart",
    seed: "0",
    home: team("H"),
    away: team("A"),
    postseason: true,
  };
  // Select a real overtime matchup from deterministic reference inputs.
  // This also tolerates intentional pre-release balance changes.
  for (let n = 0; n < 200; n++) {
    game.seed = String(n);
    if (simulateGame(game, false).state.period > 4) break;
  }
  const official = simulateGame(game);
  expect(official.state.period).toBeGreaterThan(4);
  let state = initialGame(game);
  while (state.period < 5) state = simulateChunk(game, state, 1, false).state;
  const before = state.seq;
  const job: Lease = {
    fixtureId: game.gameId,
    seed: game.seed,
    token: "local-check",
    chunk: 0,
    input: {
      rulesVersion: 1,
      home: game.home,
      away: game.away,
      postseason: true,
    },
    state,
  };
  const resumed = [];
  while (job.state?.phase !== "final") {
    const step = runDrive(JSON.parse(JSON.stringify(job)) as Lease);
    resumed.push(...step.events);
    job.state = step.state;
    job.chunk++;
  }
  expect(resumed).toEqual(official.events.slice(before));
  expect(job.state).toEqual(official.state);
});

it("reproduces a pre-upgrade official game's complete film, checkpoint and scoring packet", () => {
  const job: Lease = {
    fixtureId: "league-before-v2",
    seed: "kickoff-2026",
    token: "fixture",
    chunk: 0,
    state: null,
    input: {
      rulesVersion: 1,
      home: { id: "home-legacy", name: "Harbor" },
      away: { id: "away-legacy", name: "Grove" },
      postseason: true,
      wind: 8,
    },
  };
  const events: SnapEvent[] = [];
  let drive: ReturnType<typeof runDrive>;
  do {
    drive = runDrive(structuredClone(job));
    events.push(...drive.events);
    job.state = drive.state;
    job.chunk++;
  } while (job.state.phase !== "final");
  // Captured from the published ba6431ad worker before rules v2.
  const digest = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
  expect(drive.state.score).toEqual({ home: 44, away: 27 });
  expect(digest(events)).toBe("b0a30343d71e4c54828c037e00202eeeaca17e2a58615b8c06af10cf35de5383");
  expect(digest(drive.state)).toBe("0146ca03898c8a00d24f3e3fc88e34bc3060d1ba420eed04b1775654dac9d179");
  expect(digest(finalPacket(drive, events))).toBe("ae3e08bbaf8fca09cbee5b3c491b2d925dd499394547988365e3d2d9f7cd4994");
  expect(() => runDrive({ ...job, state: null, input: { ...job.input, rulesVersion: 99 } })).toThrow(/Unsupported/);
});
