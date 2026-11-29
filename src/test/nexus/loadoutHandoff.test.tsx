import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ENDLESS } from "@/lib/nexus/core/catalog";
import { createRun } from "@/lib/nexus/core/engine";
import { readCoreRun, saveCoreRun } from "@/lib/nexus/core/persistence";
import { ARMORY, STARTER_LOADOUT } from "@/lib/nexus/core/progression";
import type { CoreProfile, CoreRun } from "@/lib/nexus/core/types";
import NexusLoadoutPage from "@/pages/NexusLoadoutPage";

const api = vi.hoisted(() => ({
  unlock: vi.fn(),
  saveLoadout: vi.fn(),
  begin: vi.fn(),
}));
let profile: CoreProfile;
vi.mock("@/hooks/useNexusCore", () => ({
  useNexusCore: () => ({
    ...api,
    profile,
    userId: "member",
    clubId: "club",
    ruleset: 7,
  }),
}));

const ring = ARMORY.find((item) => item.id === "repulsor")!;
const fitted = { weapons: ["repulsor"], module: null };
beforeEach(() => {
  localStorage.clear();
  vi.resetAllMocks();
  profile = {
    credits: ring.cost,
    totalWaves: ring.waves,
    totalRuns: 1,
    bestWave: 2,
    research: {},
    campaign: {},
    challenges: {},
    unlocks: [],
    loadout: STARTER_LOADOUT,
  };
  api.unlock.mockImplementation(async () => {
    profile = { ...profile, credits: 0, unlocks: ["repulsor"] };
  });
});
afterEach(cleanup);

function enterLoadout(phase: CoreRun["phase"]) {
  const checkpoint = createRun(
    ENDLESS,
    {},
    "original-defense",
    193,
    STARTER_LOADOUT,
    7,
  );
  saveCoreRun({ ...checkpoint, phase }, "member", "club");
  render(
    <MemoryRouter
      initialEntries={["/nexus/loadout/endless?item=repulsor"]}
      future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
    >
      <Routes>
        <Route
          path="/nexus/loadout/:missionId"
          element={<NexusLoadoutPage />}
        />
        <Route
          path="/nexus/battle/endless"
          element={<h1>Playing saved defense</h1>}
        />
        <Route
          path="/nexus/results/endless"
          element={<h1>Collecting saved defense</h1>}
        />
      </Routes>
    </MemoryRouter>,
  );
}

async function unlockAndFit() {
  fireEvent.click(
    screen.getByRole("button", { name: /^Unlock Repulsor ring/ }),
  );
  const reveal = await screen.findByRole("dialog", { name: "Repulsor ring" });
  fireEvent.click(
    within(reveal).getByRole("button", { name: "Equip Repulsor ring" }),
  );
}

describe("next loadout during a saved defense", () => {
  it("saves newly fitted gear once before resuming the original wave with its original equipment", async () => {
    let accept!: () => void;
    api.saveLoadout.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          accept = resolve;
        }),
    );
    enterLoadout("wave");
    await unlockAndFit();
    const resume = screen.getByRole("button", { name: "Save & resume" });
    fireEvent.click(resume);
    fireEvent.click(resume);
    expect(api.saveLoadout).toHaveBeenCalledTimes(1);
    expect(api.saveLoadout).toHaveBeenCalledWith(fitted);
    expect(screen.queryByText("Playing saved defense")).toBeNull();
    await act(async () => accept());
    expect(await screen.findByText("Playing saved defense")).toBeVisible();
    expect(readCoreRun("member", "club")).toMatchObject({
      id: "original-defense",
      loadout: STARTER_LOADOUT,
    });
    expect(api.begin).not.toHaveBeenCalled();
  });

  it("retains the edit and unclaimed run on a failed save and follows Collect after a successful retry", async () => {
    api.saveLoadout
      .mockRejectedValueOnce(new Error("Connection lost"))
      .mockResolvedValueOnce(undefined);
    enterLoadout("defeat");
    await unlockAndFit();
    fireEvent.click(screen.getByRole("button", { name: "Save & collect" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Connection lost",
    );
    expect(
      screen.getByRole("button", { name: "Unequip Repulsor ring" }),
    ).toBeEnabled();
    expect(screen.queryByText("Collecting saved defense")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Save & collect" }));
    expect(await screen.findByText("Collecting saved defense")).toBeVisible();
    expect(api.saveLoadout.mock.calls).toEqual([[fitted], [fitted]]);
    expect(readCoreRun("member", "club")?.rewardClaimed).toBeFalsy();
    expect(api.begin).not.toHaveBeenCalled();
  });

  it("recovers a wave that finished in another tab without writing an unchanged loadout", async () => {
    enterLoadout("wave");
    const checkpoint = readCoreRun("member", "club")!;
    saveCoreRun({ ...checkpoint, phase: "defeat" }, "member", "club");
    fireEvent.click(screen.getByRole("button", { name: "Resume" }));
    expect(await screen.findByText("Collecting saved defense")).toBeVisible();
    expect(api.saveLoadout).not.toHaveBeenCalled();
    expect(api.begin).not.toHaveBeenCalled();
  });
});
