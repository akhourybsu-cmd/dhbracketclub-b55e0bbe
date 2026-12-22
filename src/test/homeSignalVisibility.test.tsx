import type { ReactNode } from "react";
import { renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import { useHomeSignals } from "@/hooks/useHomeSignals";

const source = vi.hoisted(() => ({
  rpc: vi.fn().mockResolvedValue({ data: { score: 150, unlocked: 2, goals: [] }, error: null }),
  from: vi.fn(),
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: source }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "member" } }) }));
vi.mock("@/contexts/ClubContext", () => ({ useClub: () => ({ club: { id: "club" } }) }));
vi.mock("@/lib/nexus/core/persistence", () => ({
  readCoreRun: () => ({ registered: true, balanceVersion: 4, scenarioId: "endless", wave: 5 }),
}));

it("hides cached signals immediately after a club disables their sources, including during refresh", async () => {
  const client = new QueryClient();
  const root = ["home-signals", "member", "club"];
  client.setQueryData([...root, "progress"], { score: 150, unlocked: 2, goals: [] });
  client.setQueryData([...root, "drop"], [{ title: "Bookmarked" }]);
  client.setQueryData([...root, "forge"], { title: "Monday" });
  client.setQueryData([...root, "portfolio"], { total_value: 25 });
  const view = renderHook((installed: Set<string>) => useHomeSignals(installed), {
    initialProps: new Set(["nexus-defense", "workout-competition", "daily-find", "portfolio-wars"]),
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
  expect(view.result.current.data.checkpoint?.waveLabel).toBe("Wave 5");
  expect(view.result.current.data.forge.data?.title).toBe("Monday");
  expect(view.result.current.data.drop.data?.[0].title).toBe("Bookmarked");
  expect(view.result.current.data.portfolio.data?.total_value).toBe(25);
  view.rerender(new Set<string>());
  const current = view.result.current;
  expect(current.data.checkpoint).toBeNull();
  for (const signal of [current.data.drop, current.data.forge, current.data.portfolio]) {
    expect(signal).toEqual({ data: undefined, loading: false, error: false });
  }
  await current.refresh();
  expect(source.from).not.toHaveBeenCalled();
  expect(source.rpc).toHaveBeenCalledOnce();
  expect(current.data.progress.data?.score).toBe(150);
  view.unmount();
  client.clear();
});
