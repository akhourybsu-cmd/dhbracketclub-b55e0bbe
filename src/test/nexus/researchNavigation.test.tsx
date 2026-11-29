import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import NexusResearchPage from "@/pages/NexusResearchPage";
import { STARTER_LOADOUT } from "@/lib/nexus/core/progression";
import type { CoreProfile } from "@/lib/nexus/core/types";

const model = vi.hoisted(() => ({ ruleset: 7, profile: {} as CoreProfile }));
vi.mock("@/hooks/useNexusCore", () => ({
  useNexusCore: () => model,
  useNexusLedger: () => ({ data: [] }),
}));

function open(path = "/nexus/research") {
  render(<MemoryRouter initialEntries={[path]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><NexusResearchPage /></MemoryRouter>);
}

beforeEach(() => {
  model.ruleset = 7;
  model.profile = { credits: 0, totalRuns: 0, bestWave: 0, totalWaves: 0, campaign: {}, challenges: {}, research: {}, unlocks: [], loadout: STARTER_LOADOUT };
});
afterEach(cleanup);

describe("Nexus core lab", () => {
  it("starts at the first obtainable weapon and explains the missing credits once its waves are banked", async () => {
    model.profile = { ...model.profile, totalWaves: 2, credits: 3 };
    open();
    expect(screen.getByRole("heading", { name: "Repulsor ring" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Unlock Repulsor ring" })).toBeDisabled();
    expect(screen.getByRole("progressbar", { name: "Repulsor ring credit progress" })).toHaveAttribute("value", "3");
    expect(screen.getByText("3 / 6 credits")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText("1 power · Weapon")).toBeVisible());
  });
  it("handles an unavailable deep link on a v6 server and lets a keyboard player reach research", () => {
    model.ruleset = 6;
    open("/nexus/research?item=finisher");
    expect(screen.getByRole("heading", { name: "Orbital blades" })).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: /Finisher cannon/ })).toBeNull();
    fireEvent.keyDown(screen.getByRole("tab", { name: "Weapons" }), { key: "End" });
    expect(screen.getByRole("tab", { name: "Research" })).toHaveFocus();
    expect(screen.getByRole("tabpanel", { name: "Research" })).toBeInTheDocument();
  });
  it("shows the level and states the next upgrade price in credits", async () => {
    open("/nexus/research?tab=research");
    await waitFor(() => expect(screen.getByText("Level 0 / 30")).toBeVisible());
    expect(screen.getByRole("button", { name: "Research Weapon amplifier" })).toHaveTextContent(/Upgrade · \d+ credits/);
  });
  it("links to the fitted weapon without offering to buy it a second time", () => {
    model.profile = { ...model.profile, unlocks: ["repulsor"], loadout: { weapons: ["repulsor"], module: null } };
    open("/nexus/research?item=repulsor");
    expect(screen.getByRole("link", { name: "View loadout" })).toHaveAttribute("href", "/nexus/loadout/endless?item=repulsor");
    expect(screen.queryByRole("button", { name: "Unlock Repulsor ring" })).toBeNull();
  });
});
