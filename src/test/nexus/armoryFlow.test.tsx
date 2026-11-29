import { useState } from "react";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
  waitFor,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CoreLoadoutEditor } from "@/components/nexus/core/CoreLoadoutEditor";
import {
  ARMORY,
  STARTER_LOADOUT,
  loadoutPower,
} from "@/lib/nexus/core/progression";
import type {
  CoreLoadout,
  CoreProfile,
  UnlockId,
} from "@/lib/nexus/core/types";

const ring = ARMORY.find((item) => item.id === "repulsor")!;
const empty: CoreProfile = {
  credits: 0,
  totalWaves: 0,
  bestWave: 0,
  totalRuns: 0,
  research: {},
  campaign: {},
  challenges: {},
  unlocks: [],
  loadout: STARTER_LOADOUT,
};

function mount(
  patch: Partial<CoreProfile>,
  focusId: UnlockId,
  {
    ruleset = 7,
    receipt = async () => true,
  }: { ruleset?: number; receipt?: () => Promise<boolean> } = {},
) {
  const unlock = vi.fn(receipt);
  const changed = vi.fn();
  function Harness() {
    const [profile, setProfile] = useState({ ...empty, ...patch });
    const [value, setValue] = useState(profile.loadout);
    const [purchasing, setPurchasing] = useState<UnlockId | null>(null);
    async function onUnlock(id: UnlockId) {
      setPurchasing(id);
      const accepted = await unlock();
      if (accepted)
        setProfile((p) => ({
          ...p,
          unlocks: [...p.unlocks, id],
          credits: p.credits - ARMORY.find((a) => a.id === id)!.cost,
        }));
      setPurchasing(null);
      return accepted;
    }
    return (
      <CoreLoadoutEditor
        profile={profile}
        ruleset={ruleset}
        value={value}
        onChange={(next: CoreLoadout) => {
          setValue(next);
          changed(next);
        }}
        focusId={focusId}
        purchasing={purchasing}
        disabled={!!purchasing}
        onUnlock={onUnlock}
      />
    );
  }
  render(
    <MemoryRouter
      future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
    >
      <Harness />
    </MemoryRouter>,
  );
  return { unlock, changed };
}
afterEach(cleanup);

describe("Nexus armory", () => {
  it("shows both deficits before purchase and explains what the weapon does", () => {
    const { unlock } = mount({}, "repulsor");
    const button = screen.getByRole("button", {
      name: `Unlock ${ring.name} for ${ring.cost} credits`,
    });
    expect(button).toBeDisabled();
    expect(button).toHaveTextContent(`${ring.waves} more waves`);
    expect(button).toHaveTextContent(`${ring.cost} more credits`);
    expect(
      screen.getByText("Pushes nearby enemies away from the hull."),
    ).toBeInTheDocument();
    fireEvent.click(button);
    expect(unlock).not.toHaveBeenCalled();
  });

  it("shows the selected weapon's power, ownership and rack usage without opening details", async () => {
    mount(
      { unlocks: ["orbit"], loadout: { weapons: ["orbit"], module: null } },
      "orbit",
    );
    await waitFor(() =>
      expect(screen.getByText("1 power · Equipped")).toBeVisible(),
    );
    expect(
      screen.getByRole("tab", { name: "Inspect Orbital blades" }),
    ).toHaveAccessibleDescription("Equipped");
    const weapons = screen.getByRole("tab", { name: /^Weapons/ });
    expect(weapons).toHaveTextContent("1/4 power");
    fireEvent.keyDown(weapons, { key: "End" });
    const support = screen.getByRole("tab", { name: /^Support/ });
    expect(support).toHaveFocus();
    expect(screen.getByRole("tabpanel", { name: /^Support/ })).toContainElement(
      screen.getByRole("heading", { name: "Repair nanites" }),
    );
    fireEvent.keyDown(support, { key: "Home" });
    const ringTab = screen.getByRole("tab", { name: "Inspect Repulsor ring" });
    fireEvent.click(ringTab);
    expect(ringTab).toHaveAccessibleDescription("Locked");
    await waitFor(() =>
      expect(
        screen.getByText(`${ring.power} power · ${ring.waves} career waves`),
      ).toBeVisible(),
    );
  });

  it("reveals the weapon after confirmation and equips it without leaving the loadout", async () => {
    let confirm!: (ok: boolean) => void;
    const { unlock, changed } = mount(
      { credits: ring.cost, totalWaves: ring.waves },
      "repulsor",
      {
        receipt: () =>
          new Promise<boolean>((resolve) => {
            confirm = resolve;
          }),
      },
    );
    const buy = screen.getByRole("button", { name: /^Unlock Repulsor ring/ });
    fireEvent.click(buy);
    fireEvent.click(buy);
    expect(unlock).toHaveBeenCalledTimes(1);
    expect(buy).toBeDisabled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await act(async () => {
      confirm(true);
    });
    const reveal = within(
      screen.getByRole("dialog", { name: "Repulsor ring" }),
    );
    fireEvent.click(
      reveal.getByRole("button", { name: "Equip Repulsor ring" }),
    );
    expect(changed).toHaveBeenCalledWith({
      weapons: ["repulsor"],
      module: null,
    });
    expect(
      screen.getByRole("button", { name: "Hardpoint 1: Repulsor ring" }),
    ).toBeInTheDocument();
  });

  it("keeps the loadout intact after an unconfirmed purchase", async () => {
    const { changed } = mount(
      { credits: ring.cost, totalWaves: ring.waves },
      "repulsor",
      { receipt: async () => false },
    );
    await act(async () => {
      fireEvent.click(
        screen.getByRole("button", { name: /^Unlock Repulsor ring/ }),
      );
    });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /^Unlock Repulsor ring/ }),
    ).toBeEnabled();
    expect(changed).not.toHaveBeenCalled();
  });

  it("offers only a legal swap and preserves the other hardpoint and support", () => {
    const { changed } = mount(
      {
        loadout: { weapons: ["rail", "orbit"], module: "repair" },
        unlocks: ["rail", "orbit", "finisher", "repair"],
      },
      "finisher",
    );
    fireEvent.click(
      screen.getByRole("button", {
        name: "Choose hardpoint for Finisher cannon",
      }),
    );
    const swap = within(
      screen.getByRole("dialog", { name: "Equip Finisher cannon" }),
    );
    expect(
      swap.queryByRole("button", { name: /Replace Orbital blades/ }),
    ).not.toBeInTheDocument();
    expect(changed).not.toHaveBeenCalled();
    fireEvent.click(swap.getByRole("button", { name: /Replace Rail lance/ }));
    expect(changed).toHaveBeenCalledWith({
      weapons: ["finisher", "orbit"],
      module: "repair",
    });
    expect(loadoutPower(changed.mock.calls[0][0])).toBe(3);
  });

  it("names both removals before fitting a three-power weapon onto a full two-by-two build", () => {
    const { changed } = mount(
      {
        loadout: { weapons: ["arc", "mortar"], module: "stasis" },
        unlocks: ["rail", "arc", "mortar", "stasis"],
      },
      "rail",
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Choose hardpoint for Rail lance" }),
    );
    const dialog = within(
      screen.getByRole("dialog", { name: "Equip Rail lance" }),
    );
    expect(
      dialog.getByRole("button", { name: /Replace Chain arc \+ Siege mortar/ }),
    ).toBeVisible();
    fireEvent.click(dialog.getByRole("button", { name: "Keep loadout" }));
    expect(changed).not.toHaveBeenCalled();
  });

  it("keeps the v6 catalog usable when a member opens a v7 equipment link during rollout", () => {
    mount({}, "repulsor", { ruleset: 6 });
    expect(
      screen.queryByRole("tab", { name: "Inspect Repulsor ring" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("tab", { name: "Inspect Orbital blades" }),
    ).toHaveAttribute("aria-selected", "true");
  });
});
