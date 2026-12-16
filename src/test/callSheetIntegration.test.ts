import { beforeEach, describe, expect, it, vi } from "vitest";
import { gameLibraryPathForRoute, visibleLibraryGames } from "@/lib/gameLibraries";
import { isGameShellRoute } from "@/lib/appNavigation";
const db = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: db }));
import { loadFilm, type Fixture, type Team, scoutWeek } from "@/lib/callSheet/api";
const team: Team = {
  id: "a",
  name: "Pilots",
  city: "Port",
  abbr: "PLT",
  color: "#286450",
  awayColor: "#e7dfcd",
  crest: "shield",
  stadium: "Seaplane Field",
  cpu: false,
  ownerId: "member",
};
const fixture: Fixture = {
  id: "f",
  week: 1,
  stage: "regular",
  status: "final",
  homeId: "a",
  awayId: "b",
  homeReady: true,
  awayReady: true,
  homeScore: 14,
  awayScore: 7,
  forfeit: false,
};
const teams = [team, { ...team, id: "b", name: "Foxes", abbr: "FOX" }];
beforeEach(() => {
  db.rpc.mockReset();
});
describe("Call Sheet integration", () => {
  it("enters through the installed modern games library and immersive shell", () => {
    expect(gameLibraryPathForRoute("/call-sheet?fixture=x")).toBe("/dh-games");
    expect(isGameShellRoute("/call-sheet")).toBe(true);
    expect(visibleLibraryGames("/dh-games", (s) => s === "call-sheet-football")).toMatchObject([
      { path: "/call-sheet", title: "Call Sheet Football" },
    ]);
  });
  it("opens the first drive immediately, preserves frozen names and only fetches new chunks on resume", async () => {
    let chunks = 3;
    db.rpc.mockImplementation((_name, args) =>
      Promise.resolve({
        error: null,
        data: {
          chunks,
          home: { ...team, name: "Original home", abbreviation: "OLD" },
          events: [{ seq: args.p_chunk + 1 }],
          overlay: [{ seq: args.p_chunk + 1, trace: null }],
        },
      }),
    );
    const streamed = vi.fn();
    const first = await loadFilm("club", fixture, teams, undefined, undefined, streamed);
    expect(streamed.mock.calls[0][0].game.events).toHaveLength(1);
    expect(first.game.home.name).toBe("Original home");
    chunks = 4;
    db.rpc.mockClear();
    const next = await loadFilm("club", fixture, teams, undefined, first);
    expect(db.rpc.mock.calls.map(([, args]) => args.p_chunk)).toEqual([0, 3]);
    expect(next.game.events.map((e) => e.seq)).toEqual([1, 2, 3, 4]);
    expect(next.overlays).toHaveLength(4);
  });
  it("loads a v5 reel independently of older cached drives and rejects mismatched packets", async () => {
    function packet(rulesVersion: number, seq: number, chunks = 1) {
      db.rpc.mockResolvedValueOnce({ data: { rulesVersion, chunks, events: [{ seq }] } });
    }
    packet(4, 10);
    const cached = await loadFilm("club", fixture, teams);
    packet(5, 1, 2);
    packet(5, 2, 2);
    const current = await loadFilm("club", fixture, teams, undefined, cached);
    expect(current.game.rulesVersion).toBe(5);
    expect(current.game.events.map((snap) => snap.seq)).toEqual([1, 2]);
    packet(5, 1, 2);
    packet(4, 2, 2);
    await expect(loadFilm("club", fixture, teams)).rejects.toThrow(/different rules/);
    packet(6, 1);
    await expect(loadFilm("club", fixture, teams)).rejects.toThrow(/Update DH Club/);
  });
  it("handles a queued kickoff and fails visibly on an inaccessible film", async () => {
    db.rpc.mockResolvedValueOnce({ data: { chunks: 0, events: [] }, error: null });
    expect((await loadFilm("club", fixture, teams)).game.events).toEqual([]);
    db.rpc.mockResolvedValueOnce({ data: null, error: { message: "Week not published" } });
    await expect(loadFilm("club", fixture, teams)).rejects.toThrow("Week not published");
  });
  it("refreshes authorized designs from packet zero while retaining the already recorded snaps", async () => {
    const opener = { unit: "offense", direction: 1, assignments: [] };
    const counter = { unit: "offense", direction: -1, assignments: [] };
    const queued = { ...fixture, status: "queued" as const };
    db.rpc.mockResolvedValueOnce({ data: { chunks: 1, events: [{ seq: 1 }], designs: { opener } } });
    const first = await loadFilm("club", queued, teams);
    db.rpc.mockResolvedValueOnce({ data: { chunks: 2, events: [{ seq: 1 }], designs: { opener, counter } } });
    db.rpc.mockResolvedValueOnce({ data: { chunks: 2, events: [{ seq: 2 }], overlay: [{ seq: 2, trace: { callId: "counter" } }] } });
    const polled = await loadFilm("club", queued, teams, undefined, first);
    expect(polled.game.events[0]).toBe(first.game.events[0]);
    expect(polled.game.events.map((snap) => snap.seq)).toEqual([1, 2]);
    expect(polled.overlays[0].trace?.callId).toBe("counter");
    expect(polled.game.designs).toEqual({ opener, counter });
    expect(first.game.designs).toEqual({ opener });
    db.rpc.mockResolvedValueOnce({ data: { chunks: 2, events: [{ seq: 1 }], designs: {} } });
    const refresh = await loadFilm("club", fixture, teams, undefined, polled);
    expect(refresh.game.designs).toEqual({});
    expect(refresh.game.events).toBe(polled.game.events);
  });
  it("keeps the weekly scout independent of full animation packets", async () => {
    db.rpc.mockResolvedValueOnce({
      error: null,
      data: [{ id: "f", week: 1, rulesVersion: 5, homeId: "a", awayId: "b", events: [{ seq: 1 }], postseason: false }],
    });
    const game = (await scoutWeek("club", "season", 1, teams))[0];
    expect(game.rulesVersion).toBe(5);
    expect(game.events[0]).toMatchObject({
      seq: 1,
      actors: [],
      evidence: [],
      ball: { path: [], carrier: null },
    });
    expect(db.rpc).toHaveBeenCalledWith("csf_scout_week", { p_club: "club", p_season: "season", p_week: 1 });
  });
});

import { scorebook } from "../../supabase/functions/_shared/call-sheet/scorebook";
import type { BoardState } from "../../supabase/functions/_shared/call-sheet/engineTypes";
it("projects team and individual credits once, assigns points to their scoring period and retains empty quarters", () => {
  const before = { period: 1 } as BoardState;
  const result = scorebook([
    {
      before,
      points: 6,
      scoringSide: "home",
      credits: [
        { side: "home", player: "qb", stat: "passYards", value: 20 },
        { side: "home", player: "receiver", stat: "receivingYards", value: 20 },
      ],
    },
    {
      before: { ...before, period: 3 },
      points: 2,
      scoringSide: "away",
      credits: [{ side: "away", player: null, stat: "safeties", value: 1 }],
    },
  ]);
  expect(result.score).toEqual({ home: 6, away: 2 });
  expect(result.quarters).toEqual([
    { home: 6, away: 0 },
    { home: 0, away: 0 },
    { home: 0, away: 2 },
  ]);
  expect(result.teams.home.passYards).toBe(20);
  expect(result.players.qb.passYards).toBe(20);
  expect(result.teams.away.safeties).toBe(1);
});
