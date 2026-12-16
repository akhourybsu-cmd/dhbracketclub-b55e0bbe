import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { defaultPlan, generateRoster, starterBook } from "../../supabase/functions/_shared/call-sheet/book";
import { initialGame, simulateChunk, simulateGame } from "../../supabase/functions/_shared/call-sheet/engine";
import type { SnapEvent } from "../../supabase/functions/_shared/call-sheet/engineTypes";

const team = (name: string) => ({
  id: name,
  name,
  book: starterBook(),
  plan: defaultPlan(),
  roster: generateRoster(name),
});

const digest = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");

function footballFacts(event: SnapEvent) {
  const { actors, ball, evidence, ...decision } = event;
  return decision;
}

it.each([4, 5] as const)("replays 30 DH Pro %i games from serialized checkpoints and reconciles the official points", (rulesVersion) => {
  const home = team("Harbor"), away = team("Grove");
  for (let i = 0; i < 30; i++) {
    const input = { home, away, gameId: "review-season", seed: "season" + i, rulesVersion, postseason: i % 3 === 0, wind: i % 15 };
    const uninterrupted = simulateGame(input, false);
    let state = initialGame(input);
    let played = 0;
    while (state.phase !== "final") {
      const checkpoint = JSON.parse(JSON.stringify(state)) as typeof state;
      const budget = 1 + (state.seq % 19);
      const batch = simulateChunk(input, checkpoint, budget, false);
      expect(digest(batch.events)).toBe(digest(uninterrupted.events.slice(played, played + batch.events.length)));
      played += batch.events.length;
      state = batch.state;
    }
    expect(state).toEqual(uninterrupted.state);
    const points = { home: 0, away: 0 };
    for (const play of uninterrupted.events) if (play.scoringSide) points[play.scoringSide] += play.points;
    expect(points).toEqual(state.score);
    if (i % 5 === 0) {
      const filmed = simulateGame(input);
      expect(filmed.state).toEqual(uninterrupted.state);
      expect(digest(filmed.events.map(footballFacts))).toBe(digest(uninterrupted.events.map(footballFacts)));
    }
  }
}, 30_000);
