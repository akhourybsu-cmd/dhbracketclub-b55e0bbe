import { describe, expect, it, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { ENDLESS } from "@/lib/nexus/core/catalog";
import { buyUpgrade, createRun, stats } from "@/lib/nexus/core/engine";
import { rewardBreakdown } from "@/lib/nexus/core/economy";
import { readCoreRun, saveCoreRun } from "@/lib/nexus/core/persistence";
import type { CoreProfile, CoreRun } from "@/lib/nexus/core/types";
import { firstWeaponTarget, quickBattleChoices } from "@/components/nexus/core/battleChoices";
import { CoreArena } from "@/components/nexus/core/CoreArena";
import { CoreWeaponPanel } from "@/components/nexus/core/CoreWeaponPanel";
import NexusBattlePage from "@/pages/NexusBattlePage";

const profile: CoreProfile = {
  credits: 0, bestWave: 0, totalWaves: 0, totalRuns: 0, unlocks: [],
  campaign: {}, challenges: {}, research: {}, loadout: { weapons: [], module: null },
};
vi.mock("@/hooks/useNexusCore", () => ({
  useNexusCore: () => ({ userId: "member", clubId: "club", profile }),
}));
vi.mock("@/hooks/useNexusSfx", () => ({useNexusSfx: () => ({play: vi.fn()})}));
afterEach(() => { cleanup(); localStorage.clear(); });

function starter(version = 7) {
  return createRun(ENDLESS, {}, "run", 42, profile.loadout, version);
}
function visit(state?: object) {
  return render(<MemoryRouter initialEntries={[{ pathname: "/nexus/battle/endless", state }]}>
    <Routes>
      <Route path="/nexus/battle/:missionId" element={<NexusBattlePage />} />
      <Route path="/nexus" element={<h1>Nexus command center</h1>} />
    </Routes>
  </MemoryRouter>);
}
function choices(run: CoreRun) {
  return quickBattleChoices(run, ENDLESS, stats(run, ENDLESS).maxHp);
}

describe("Nexus quick deck", () => {
  it("shows a firm saving goal for the second target without spending automatically", () => {
    const run = starter();
    run.wave = 3;
    run.energy = 0;
    expect(choices(run).find(c => c.recommended)?.id).toBe("multishot");
    expect(buyUpgrade(run, ENDLESS, "multishot")).toBe(run);
    expect(run.upgrades.multishot ?? 0).toBe(0);
  });

  it("suggests actual hull recovery at low health, equipped weapons only and excludes capped ranks", () => {
    const run = createRun(ENDLESS, {}, "armed", 42, {weapons: ["finisher", "repulsor"], module: null}, 7);
    run.wave = 8;
    expect(firstWeaponTarget(profile, run, 6)).toBeNull();
    run.upgrades.damage = 4;
    run.upgrades.repulsor = 10;
    expect(choices(run).find(c => c.recommended)?.id).toBe("finisher");
    run.hp = 1;
    expect(choices(run).find(c => c.recommended)?.id).toBe("hull");
    expect(choices(run).some(c => c.id === "repulsor")).toBe(false);
    const panel = render(<CoreWeaponPanel run={run} scenario={ENDLESS} expanded onInstall={() => {}} />);
    expect(within(panel.container).getByText("Repulsor ring")).toBeVisible();
    expect(within(panel.container).getByText("Finisher cannon")).toBeVisible();
    expect(within(panel.container).queryByText("Prism laser")).toBeNull();
  });

  it("draws a radial shove and a targeted finishing shot at the engine coordinates", () => {
    const run = starter();
    run.effects = [
      {id: 1, kind: "repulsor", x: 0, y: 0, value: 125, life: .2, maxLife: .3},
      {id: 2, kind: "finisher", x: -88, y: 71, life: .12, maxLife: .24},
    ];
    const {container} = render(<CoreArena run={run} scenario={ENDLESS} />);
    expect(container.querySelector('.nc-repulsor-shot circle[r="125"]')).toBeInTheDocument();
    const ray = container.querySelector('[data-shot="finisher"] line');
    expect(ray).toHaveAttribute("x2", "-88");
    expect(ray).toHaveAttribute("y2", "71");
  });

  it("opens the quick deck, buys exactly the displayed rank, and keeps manual categories a tap away", () => {
    const run = starter();
    saveCoreRun(run, "member", "club");
    visit();
    fireEvent.click(screen.getByRole("button", {name: "Start defense"}));
    expect(screen.getByRole("tab", { name: "Quick" })).toHaveAttribute("aria-selected", "true");
    const buy = screen.getByRole("button", { name: /Suggested: Weapon power, level 0/ });
    fireEvent.click(buy);
    expect(screen.getByRole("status")).toHaveTextContent("Weapon power · Lv 1");
    const following = screen.getByRole("button", {name: /Suggested: Fire rate, level 0/});
    fireEvent.click(following, {detail: 2});
    expect(readCoreRun("member", "club")?.upgrades.haste ?? 0).toBe(0);
    expect(readCoreRun("member", "club")?.energy).toBe(run.energy - 28);
    fireEvent.keyDown(screen.getByRole("tab", {name: "Quick"}), {key: "ArrowRight"});
    expect(screen.getByRole("tab", {name: "Attack"})).toHaveFocus();
    expect(screen.getByRole("button", {name: /Weapon power, level 1/})).toBeVisible();
  });

  it("restores an older ticket with the original categories", () => {
    saveCoreRun(starter(6), "member", "club");
    visit();
    fireEvent.click(screen.getByRole("button", {name: "Start defense"}));
    expect(screen.getByRole("tab", {name: "Attack"})).toHaveAttribute("aria-selected", "true");
    expect(screen.queryByRole("tab", { name: "Quick" })).toBeNull();
  });

  it("announces hull danger on return and keeps the numerical meter available", () => {
    const run = starter();
    Object.assign(run, { phase: "wave", wave: 3, waveTime: 5, hp: 22 });
    saveCoreRun(run, "member", "club");
    visit();
    fireEvent.click(screen.getByRole("button", { name: "Resume defense" }));
    expect(screen.getByRole("status")).toHaveTextContent("Hull critical");
    expect(screen.getByRole("progressbar", { name: "Hull integrity" })).toHaveAttribute("aria-valuenow", "22");
  });

  it("shows ability availability between waves and the energy still needed for the next upgrade", () => {
    const run = starter();
    Object.assign(run, { phase: "intermission", wave: 1, cleared: 1, breakTime: 3, energy: 7.5 });
    saveCoreRun(run, "member", "club");
    visit();
    fireEvent.click(screen.getByRole("button", { name: "Resume defense" }));
    const nova = screen.getByRole("button", { name: "Nova burst available next wave" });
    expect(nova).toBeDisabled();
    expect(nova).toHaveTextContent("WAIT");
    expect(screen.getByRole("button", { name: "Overdrive available next wave" })).toBeDisabled();
    const power = screen.getByRole("button", { name: /Suggested: Weapon power, level 0, 28 energy. 21 more needed/ });
    expect(power).toBeDisabled();
    expect(power).toHaveTextContent("21 short");
    fireEvent.click(screen.getByRole("button", { name: /Send next wave now/ }));
    fireEvent.click(screen.getByRole("button", { name: "Overdrive ready" }));
    expect(screen.getByRole("button", {name: /Overdrive ready in .*active for/})).toHaveAttribute("data-active");
  });

  it("uses cumulative cleared waves and real bankable credits to offer the first weapon", () => {
    const run = starter();
    run.cleared = 1;
    const preview = (p: CoreProfile) => firstWeaponTarget(p, run, rewardBreakdown(run, ENDLESS, p).total);
    expect(preview(profile)).toMatchObject({name: "Repulsor ring", ready: false, label: "1/2 waves"});
    expect(preview({...profile, totalWaves: 1, credits: 3})).toMatchObject({ready: true});
    expect(preview({...profile, unlocks: ["orbit"]})).toBeNull();
    expect(preview({...profile, totalWaves: 2, credits: 6})).toBeNull();
    run.cleared = 2;
    expect(preview(profile)).toMatchObject({ready: true});
  });

  it("lets a player keep fighting, review rewards, or return without spending the run", () => {
    const run = starter();
    run.phase = "intermission";
    run.wave = 2;
    run.cleared = 2;
    run.breakTime = 3;
    saveCoreRun(run, "member", "club");
    visit();
    fireEvent.click(screen.getByRole("button", {name: "Resume defense"}));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", {name: /Repulsor ring available after collection/}));
    const pause = screen.getByRole("alertdialog");
    expect(pause).toHaveTextContent("Credits to collect");
    expect(within(pause).getByRole("button", {name: "End run & collect"})).toBeVisible();
    fireEvent.click(within(pause).getByRole("button", {name: "Resume defense"}));
    expect(readCoreRun("member", "club")?.phase).toBe("intermission");
    expect(profile.unlocks).toEqual([]);
  });

  it("rejects another club's launch state when no matching device checkpoint exists", () => {
    visit({freshRun: starter(), autoStart: true, userId: "member", clubId: "other"});
    expect(screen.getByRole("link", {name: "Prepare core"})).toBeVisible();
    expect(readCoreRun("member", "club")).toBeNull();
  });

  it("keeps an unsaved defense open and retries the latest checkpoint before exiting", () => {
    saveCoreRun(starter(), "member", "club");
    visit();
    fireEvent.click(screen.getByRole("button", { name: "Start defense" }));
    const storage = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Storage full", "QuotaExceededError");
    });
    try {
      fireEvent.click(screen.getByRole("button", { name: /Suggested: Weapon power/ }));
      fireEvent.click(screen.getByRole("button", { name: "Pause defense" }));
      const pause = screen.getByRole("alertdialog");
      fireEvent.click(within(pause).getByRole("button", { name: /save & exit/i }));
      expect(screen.getByRole("alertdialog")).toBeVisible();
      expect(within(pause).getByRole("alert")).toHaveTextContent(/couldn’t save/i);
      expect(readCoreRun("member", "club")?.upgrades.damage ?? 0).toBe(0);
      storage.mockRestore();
      fireEvent.click(within(pause).getByRole("button", { name: "Retry save & exit" }));
      expect(screen.getByRole("heading", { name: "Nexus command center" })).toBeVisible();
      expect(readCoreRun("member", "club")?.upgrades.damage).toBe(1);
    } finally {
      storage.mockRestore();
    }
  });
});
