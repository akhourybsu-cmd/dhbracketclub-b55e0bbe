import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useClubRun } from "@/components/tiltworks/clubRun";
import { GAME_KEY, RULESET } from "@/lib/tiltworks/replay";

const api = vi.hoisted(() => ({ start: vi.fn(), submit: vi.fn(), refresh: vi.fn() }));
vi.mock("@/components/arcade/ArcadeStandings", () => ({ useRefreshArcadeBoards: () => api.refresh }));
vi.mock("@/lib/arcade/client", () => ({
  startArcadeRun: api.start, submitArcadeRun: api.submit, ArcadeError: class extends Error {},
}));
const scope = { clubId:"club", gameKey:GAME_KEY, rulesetVersion:RULESET };
const ticket = { ...scope, status:"started", runId:"ticket", expiresAt:"2099-01-01T00:00:00Z" };
const recording = { events:[], summary:{ score:25000, wave:0, kills:0, simulationTicks:5000 } };
const posted = { status:"verified", rank:1, leaderboard:{entries:[]} };

beforeEach(() => {
  vi.resetAllMocks();
  api.start.mockResolvedValue(ticket);
  api.submit.mockResolvedValue(posted);
});
afterEach(() => { cleanup(); sessionStorage.clear(); });

it("never admits drills or sends abandoned or excluded games", async () => {
  const {result} = renderHook(() => useClubRun("club","me"));
  act(() => result.current.begin(false));
  expect(api.start).not.toHaveBeenCalled();
  await act(async () => { result.current.begin(true); result.current.begin(false); });
  expect(result.current.status.kind).toBe("idle");
  await act(async () => { result.current.begin(true); result.current.finish(null); });
  expect(result.current.status.kind).toBe("local");
  expect(api.submit).not.toHaveBeenCalled();
});

it("keeps play local on service failure or a mismatched ticket", async () => {
  const {result} = renderHook(() => useClubRun("club","me"));
  api.start.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce({...ticket,clubId:"other"});
  for (let n=0;n<2;n++) {
    await act(async () => { result.current.begin(true); });
    expect(result.current.status.kind).toBe("local");
    await act(async () => { result.current.finish(recording); });
  }
  expect(api.submit).not.toHaveBeenCalled();
});

it("retries a lost response on reload only in the original club and account", async () => {
  const {result,unmount} = renderHook(() => useClubRun("club","me"));
  api.submit.mockRejectedValueOnce(new Error("lost"));
  await act(async () => { result.current.begin(true); result.current.finish(recording); });
  expect(result.current.status.kind).toBe("pending");
  unmount();
  renderHook(() => useClubRun("other","me")).unmount();
  renderHook(() => useClubRun("club","them")).unmount();
  expect(api.submit).toHaveBeenCalledTimes(1);
  const restored = renderHook(() => useClubRun("club","me"));
  await waitFor(() => expect(restored.result.current.waiting).toBe(0));
  expect(api.submit).toHaveBeenCalledTimes(2);
  expect(api.submit.mock.calls[1]).toEqual(api.submit.mock.calls[0]);
  expect(api.refresh).toHaveBeenCalledWith(scope, posted.leaderboard);
  expect(sessionStorage.length).toBe(0);
});

it("prevents a late receipt from replacing a new game's status", async () => {
  let complete!: (data:unknown)=>void;
  api.submit.mockImplementationOnce(() => new Promise(resolve => { complete = resolve; }));
  const {result} = renderHook(() => useClubRun("club","me"));
  await act(async () => { result.current.begin(true); result.current.finish(recording); result.current.finish(recording); });
  expect(api.submit).toHaveBeenCalledTimes(1);
  await act(async () => { result.current.begin(true); complete(posted); });
  expect(result.current.status.kind).toBe("ranked");
});
