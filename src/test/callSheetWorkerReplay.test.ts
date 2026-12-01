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
