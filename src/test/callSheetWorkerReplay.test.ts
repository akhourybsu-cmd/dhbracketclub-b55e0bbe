import { createHash } from "node:crypto";
import type { Credit, SnapEvent } from "../../supabase/functions/_shared/call-sheet/engineTypes";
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

it.each([1, 5] as const)("resumes a v%i overtime game after losing its in-memory worker", (rulesVersion) => {
  const team = (id: string) => ({
    id,
    name: id,
    roster: generateRoster(id),
    book: starterBook(),
    plan: defaultPlan(),
  });
  const game = {
    gameId: "test-overtime-restart",
    rulesVersion,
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
      rulesVersion,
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

// Reference digests captured by running the published workers at ba6431ad, 104b2f7b, c8b3a5c0 and 8cf0e189.
it.each([
  {
    rulesVersion: 1, fixtureId: "league-before-v2", score: { home: 44, away: 27 },
    eventsHash: "b0a30343d71e4c54828c037e00202eeeaca17e2a58615b8c06af10cf35de5383",
    stateHash: "0146ca03898c8a00d24f3e3fc88e34bc3060d1ba420eed04b1775654dac9d179",
    packetHash: "ae3e08bbaf8fca09cbee5b3c491b2d925dd499394547988365e3d2d9f7cd4994",
  },
  {
    rulesVersion: 2, fixtureId: "league-before-v3", score: { home: 0, away: 17 },
    eventsHash: "4116e0e814885829847767001a121ec0d306e2d10a14f5923b89124242fa55e7",
    stateHash: "154cb8293785b1764c4f77990dbd00efb2ddae7e83a1065a8e7115ebd7d5e1f6",
    packetHash: "ba29d7bc7596f7d45cadb97f78c39be479f289a7d54548fba3fd9be73fb505d4",
  },
  {
    rulesVersion: 3, fixtureId: "league-before-v4", score: { home: 21, away: 22 },
    eventsHash: "08d391388590edbb9ef219fabd1f4ae008029354117a2705ed8f259192e422ae",
    stateHash: "31b497b11a1c902e785daccc8cb23b5d0cfad01d6a91e0d86cff8b8d75ee365e",
    packetHash: "e37d4dbe4f9f0419796c7a688863415dd98fc783fdcd4c3016022341589370bc",
  },
  {
    rulesVersion: 4, fixtureId: "league-before-v5", score: { home: 7, away: 16 },
    eventsHash: "daed138457b60cbd0856a3c746a3946e1606fe70719c288aad08a6a235d749bd",
    stateHash: "ad31e76164b2b55d891d96df4367e23af901aa1e497484523add42a01fbd6ad0",
    packetHash: "3d840971a1ca7a97a1d903a5aa8cfe1dd0944ff08112e2c5cb42a271a18d0aeb",
  },
])("reproduces rules v$rulesVersion film, checkpoint and scoring packet", (reference) => {
  const job: Lease = {
    fixtureId: reference.fixtureId,
    seed: "kickoff-2026",
    token: "fixture",
    chunk: 0,
    state: null,
    input: {
      rulesVersion: reference.rulesVersion,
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
  const digest = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
  expect(drive.state.score).toEqual(reference.score);
  expect(digest(events)).toBe(reference.eventsHash);
  expect(digest(drive.state)).toBe(reference.stateHash);
  expect(digest(finalPacket(drive, events))).toBe(reference.packetHash);
  expect(() => runDrive({ ...job, state: null, input: { ...job.input, rulesVersion: 99 } })).toThrow(/Unsupported/);
});

it("keeps a substitute's credits under their athlete identity across a persisted game", () => {
  const home = generateRoster("substitution");
  const [starter, relief] = home.filter((player) => player.position === "QB");
  const reliefId = "waiver-quarterback";
  const job: Lease = {
    fixtureId: "credited-substitute", token: "test", seed: "quarterback-room", chunk: 0, state: null,
    input: {
      rulesVersion: 4, postseason: false,
      home: {
        id: "substitution", name: "Harbor",
        roster: home.map((p) => p.id === relief.id ? { ...p, athleteId: reliefId } : p),
        condition: { [starter.id]: { stamina: 100, development: 0, workload: 0, unavailable: true } },
      },
      away: { id: "visitors", name: "Grove" },
    },
  };
  const tape: SnapEvent[] = [];
  let drive: ReturnType<typeof runDrive>;
  do {
    drive = runDrive(job);
    tape.push(...drive.events);
    job.state = drive.state;
    job.chunk++;
  } while (drive.state.phase !== "final");

  const { summary } = finalPacket(drive, tape);
  expect(summary.players[starter.id]).toEqual({ snaps: 0 });
  expect(summary.players[relief.id]).toBeUndefined();
  expect(summary.players[reliefId].passAttempts).toBeGreaterThan(0);
  expect(summary.players[reliefId].passAttempts).toBe(summary.teams.home.passAttempts);
  for (const e of tape) {
    for (const side of ["home", "away"] as const) {
      const work = e.credits.filter((c) => c.side === side);
      const active = new Set(work.filter((c) => c.stat === "snaps").map((c) => c.player));
      expect(active.size).toBe(e.counted ? 11 : 0);
      expect(work.every((c) => c.player === null || active.has(c.player))).toBe(true);
    }
  }
  expect(finalPacket(drive, JSON.parse(JSON.stringify(tape))).summary).toEqual(summary);

  const first = tape[0];
  for (const corrupt of [
    { side: "away", player: reliefId, stat: "tackles", value: 1 },
    { side: "home", player: relief.id, stat: "passAttempts", value: 1 },
    { side: "home", player: null, stat: "penaltyYards", value: NaN },
  ] satisfies Credit[]) {
    const evidence = [{ ...first, credits: [...first.credits, corrupt] }, ...tape.slice(1)];
    expect(() => finalPacket(drive, evidence)).toThrow(`Invalid official credit at snap ${first.seq}`);
  }
});
