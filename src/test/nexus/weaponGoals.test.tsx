import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CoreWeaponGoal } from "@/components/nexus/core/CoreWeaponGoal";
import { ENDLESS } from "@/lib/nexus/core/catalog";
import { createRun } from "@/lib/nexus/core/engine";
import { readCoreRun, saveCoreRun } from "@/lib/nexus/core/persistence";
import { AUXILIARIES, STARTER_LOADOUT } from "@/lib/nexus/core/progression";
import type { CoreProfile, CoreRun } from "@/lib/nexus/core/types";
import { nextWeaponGoal } from "@/lib/nexus/core/weaponGoal";
import NexusHomePage from "@/pages/NexusHomePage";
import NexusResultsPage from "@/pages/NexusResultsPage";

const backend = vi.hoisted(() => ({ finish: vi.fn(), begin: vi.fn() }));
const starter: CoreProfile = {
  credits: 0, research: {}, campaign: {}, challenges: {}, bestWave: 0,
  totalRuns: 0, totalWaves: 0, unlocks: [], loadout: STARTER_LOADOUT,
};
let profile: CoreProfile;

vi.mock("@/hooks/useNexusCore", () => ({
  useNexusCore: () => ({ profile, userId: "member", clubId: "club", ruleset: 7, ...backend }),
}));

afterEach(cleanup);
beforeEach(() => {
  localStorage.clear();
  profile = { ...starter };
  backend.finish.mockReset();
  backend.begin.mockReset();
});

describe("Nexus weapon goals", () => {
  it("checks lifetime waves and available credits independently against the installed rules", () => {
    expect(nextWeaponGoal(starter, 6)?.weapon.id).toBe("orbit");
    const first = nextWeaponGoal(starter, 7)!;
    expect(first.weapon.id).toBe("repulsor");
    expect(first.stage).toBe("progress");
    const { waves, cost } = first.weapon;
    expect(nextWeaponGoal({ ...starter, credits: cost }, 7)?.stage).toBe("progress");
    expect(nextWeaponGoal({ ...starter, totalWaves: waves }, 7)?.stage).toBe("progress");
    const ready = nextWeaponGoal({ ...starter, totalWaves: waves, credits: cost }, 7)!;
    render(<MemoryRouter><CoreWeaponGoal goal={ready} /></MemoryRouter>);
    expect(screen.getByRole("link", { name: "Unlock Repulsor ring" })).toHaveAttribute(
      "href", "/nexus/loadout/endless?item=repulsor",
    );
  });

  it("leads from actual ownership to the next loadout and stops recommending fully owned weapons", () => {
    const stocked: CoreProfile = { ...starter, totalWaves: 5000, credits: 5000, unlocks: ["repulsor"] };
    expect(nextWeaponGoal(stocked, 7)).toMatchObject({ stage: "equip", weapon: { id: "repulsor" } });
    stocked.loadout = { weapons: ["repulsor"], module: null };
    expect(nextWeaponGoal(stocked, 7)).toMatchObject({ stage: "unlock", weapon: { id: "orbit" } });
    expect(nextWeaponGoal({ ...stocked, unlocks: AUXILIARIES.map(item => item.id) }, 7)).toBeNull();
  });
});

const completedRun = (): CoreRun => ({
  ...createRun(ENDLESS, {}, "previous", 374, STARTER_LOADOUT, 6),
  phase: "defeat", cleared: 2, wave: 3,
});

function debrief(state?: unknown) {
  return (
    <MemoryRouter initialEntries={[{ pathname: "/nexus/results/endless", state }]}>
      <Routes>
        <Route path="/nexus/results/:missionId" element={<NexusResultsPage />} />
        <Route path="/nexus/battle/endless" element={<p>Recovered active defense</p>} />
      </Routes>
    </MemoryRouter>
  );
}

describe("Nexus run debrief", () => {
  it("holds replay and progress until the server confirms a legacy run, then protects a newer checkpoint", async () => {
    const run = completedRun();
    saveCoreRun(run, "member", "club");
    let confirm!: (receipt: { reward: number; waves: number; stars: number; bonus: number }) => void;
    backend.finish.mockImplementation(() => new Promise(resolve => { confirm = resolve; }));
    const view = render(debrief());
    expect(screen.getByRole("button", { name: "PLAY AGAIN" })).toBeDisabled();
    expect(screen.queryByRole("link", { name: /Repulsor/ })).toBeNull();
    expect(document.querySelector(".nc-reward-currency strong")).toHaveTextContent("—");

    profile = { ...starter, totalWaves: 2, bestWave: 2, totalRuns: 1, credits: 6 };
    view.rerender(debrief());
    confirm({ reward: 6, waves: 6, stars: 0, bonus: 0 });
    expect(await screen.findByText("Rewards saved")).toBeVisible();
    expect(screen.getByRole("link", { name: "Unlock Repulsor ring" })).toBeVisible();
    await waitFor(() => expect(readCoreRun("member", "club")?.rewardClaimed).toBe(true));

    saveCoreRun(createRun(ENDLESS, {}, "newer", 230), "member", "club");
    fireEvent.click(screen.getByRole("button", { name: "PLAY AGAIN" }));
    expect(await screen.findByText("Recovered active defense")).toBeVisible();
    expect(backend.begin).not.toHaveBeenCalled();
    expect(readCoreRun("member", "club")?.id).toBe("newer");
  });

  it("rejects a foreign member's or another club's result handoff", () => {
    const handoff = { completedRun: completedRun(), userId: "member", clubId: "another-club" };
    render(debrief(handoff));
    expect(screen.getByText("No completed run on this device.")).toBeVisible();
    expect(backend.finish).not.toHaveBeenCalled();
  });
});

describe("Nexus title controls", () => {
  it("collects an outstanding reward instead of deploying over it", () => {
    saveCoreRun(completedRun(), "member", "club");
    render(<MemoryRouter initialEntries={["/nexus"]}>
      <Routes>
        <Route path="/nexus" element={<NexusHomePage />} />
        <Route path="/nexus/results/endless" element={<p>Collect this run</p>} />
      </Routes>
    </MemoryRouter>);
    fireEvent.click(screen.getByRole("button", { name: "COLLECT REWARDS" }));
    expect(screen.getByText("Collect this run")).toBeVisible();
    expect(backend.begin).not.toHaveBeenCalled();
  });

  it("rechecks the device when Play is tapped in a stale tab", () => {
    render(<MemoryRouter initialEntries={["/nexus"]}>
      <Routes>
        <Route path="/nexus" element={<NexusHomePage />} />
        <Route path="/nexus/battle/endless" element={<p>Resume this run</p>} />
      </Routes>
    </MemoryRouter>);
    expect(screen.getByText("Protect the core. Your cannon fires automatically.")).toBeVisible();
    expect(screen.getByRole("link", { name: "View Repulsor ring" })).toHaveAttribute(
      "href", "/nexus/loadout/endless?item=repulsor",
    );
    saveCoreRun(createRun(ENDLESS, {}, "deployed-elsewhere", 810), "member", "club");
    fireEvent.click(screen.getByRole("button", { name: "PLAY" }));
    expect(screen.getByText("Resume this run")).toBeVisible();
    expect(backend.begin).not.toHaveBeenCalled();
  });
});
