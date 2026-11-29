import type { PropsWithChildren } from "react";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useNexusCore } from "@/hooks/useNexusCore";
import { ENDLESS } from "@/lib/nexus/core/catalog";
import { STARTER_LOADOUT } from "@/lib/nexus/core/progression";

const backend = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: backend }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "player" } }) }));
vi.mock("@/contexts/ClubContext", () => ({ useClub: () => ({ club: { id: "club" } }) }));
afterEach(() => { cleanup(); vi.resetAllMocks(); });

function start(version: number | string) {
  const row = { credits: 6, total_waves: 2, total_runs: 1, endless_best: 2, loadout: STARTER_LOADOUT, unlocks: [] };
  backend.rpc.mockImplementation(async (name, args) => {
    if (name === "nexus_core_ruleset") return typeof version === "number" ? { data: version } : { error: { code: version, message: "Rules unavailable" } };
    if (name === "nexus_core_profile") return { data: row };
    if (name === "nexus_core_unlock") return { data: { ...row, credits: 0, unlocks: [args.p_item] } };
    if (name === "nexus_core_begin_endless") return { data: { id: args.p_id, balance_version: args.p_balance_version, research: {}, seed: 42, difficulty: 1, loadout: args.p_loadout } };
    throw new Error("Unexpected request");
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0 } } });
  const wrapper = ({ children }: PropsWithChildren) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return renderHook(useNexusCore, { wrapper });
}

describe("ranked Nexus protocol", () => {
  it("acknowledges unlocks and fits the new weapon on a ticket that round-trips from the server", async () => {
    const { result } = start(7);
    await waitFor(() => expect(result.current.ruleset).toBe(7));
    await act(() => result.current.unlock("repulsor"));
    await waitFor(() => expect(result.current.profile?.unlocks).toContain("repulsor"));
    expect(result.current.ruleset).toBe(7);
    await act(async () => {
      const run = await result.current.begin(ENDLESS, "ticket", { weapons: ["repulsor"], module: null });
      expect(run).toMatchObject({ balanceVersion: 7, registered: true, upgrades: { repulsor: 1 } });
    });
    await waitFor(() => expect(result.current.profile?.loadout.weapons).toEqual(["repulsor"]));
  });
  it("still deploys on the old server and caps a future server at the supported client version", async () => {
    const old = start("PGRST202");
    await waitFor(() => expect(old.result.current.profile?.credits).toBe(6));
    const run = await old.result.current.begin(ENDLESS, "old");
    expect(run.balanceVersion).toBe(6);
    old.unmount();
    const newer = start(8);
    await waitFor(() => expect(newer.result.current.profile?.credits).toBe(6));
    expect(newer.result.current.ruleset).toBe(7);
  });
  it("reports a real failure reading the rules without opening an unverified run", async () => {
    const { result } = start("503");
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.profile).toBeUndefined();
    expect(backend.rpc).not.toHaveBeenCalledWith("nexus_core_begin_endless", expect.anything());
  });
});
