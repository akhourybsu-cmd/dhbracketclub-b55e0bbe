import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { HomeFeatureGrid } from "@/components/home/HomeFeatureGrid";
import type { HomeSignals } from "@/lib/home/signals";

const idle = { loading: false, error: false };
const active: HomeSignals = {
  checkpoint: { missionName: "Endless Defense", waveLabel: "Wave 7" },
  drop: { ...idle, data: [{ id: "two words", kind: "article", title: "Harbor notes", created_at: "2026-11-28T12:00:00Z" }] },
  portfolio: { ...idle, data: { total_value: 800, valued_at: "2026-11-28T12:00:00Z", season: { starting_cash: 1000, status: "active" }, history: [] } },
  forge: { ...idle, data: { id: "session", title: "Leg day" } },
  progress: idle,
};

function grid(slugs: string[], signals?: HomeSignals, selected?: string[]) {
  return <MemoryRouter><HomeFeatureGrid installed={new Set(slugs)} updates={[]} signals={signals} slugs={selected}/></MemoryRouter>;
}

describe("Home feature tiles", () => {
  it("applies personal order after rejecting duplicates and unavailable cards, even when disabled data is cached", () => {
    const selected = ["unknown", "portfolio-wars", "workout-competition", "nexus-defense", "dh-games", "dh-games", "nfl-pickem", "daily-find", "draft-arena"];
    const names = () => screen.queryAllByRole("heading", { level: 3 }).map(heading => heading.textContent);
    const view = render(grid(["nfl-pickem", "nexus-defense", "daily-find", "draft-arena"], active, selected));
    expect(names()).toEqual(["Nexus Defense", "DH Games", "NFL Game Center", "The Drop"]);
    view.rerender(grid(["nfl-pickem", "deep-claim", "draft-arena"], active, selected));
    expect(names()).toEqual(["DH Games", "NFL Game Center", "Draft Arena"]);
    expect(screen.getByText("1 game installed")).toBeVisible();
    expect(screen.getByText("Deep Claim")).toBeVisible();
    expect(screen.queryByText(/Harbor notes|wave 7|nexus|leg day|portfolio/i)).toBeNull();
    view.rerender(grid(["nfl-pickem"], active, ["draft-arena", "dh-games"]));
    expect(screen.queryByRole("region", { name: "In focus" })).toBeNull();
    view.rerender(grid(["daily-find"], active, []));
    expect(screen.queryByRole("region", { name: "In focus" })).toBeNull();
  });
  it("keeps the latest Drop, its compose link, the real portfolio return and both saved activities accessible within four tiles", () => {
    render(grid(["nexus-defense", "draft-arena", "daily-find", "workout-competition", "portfolio-wars"], active));
    const tiles = within(screen.getByRole("region", { name: "In focus" }));
    expect(tiles.getAllByRole("article")).toHaveLength(4);
    expect(tiles.getByRole("link", { name: /Harbor notes/ })).toHaveAttribute("href", "/finds/two%20words");
    expect(tiles.getByRole("link", { name: "Add a Drop" })).toHaveAttribute("href", "/finds?compose=1");
    expect(tiles.getByText("-20.0% this season")).toBeVisible();
    expect(tiles.getByRole("link", { name: /Resume defense/ })).toHaveAttribute("href", "/nexus/battle/endless");
    expect(tiles.getByRole("link", { name: /Leg day.*Resume workout/ })).toHaveAttribute("href", "/workouts/log");
  });

  it("renders only the club's installed features while a signal is unavailable", () => {
    render(grid(["daily-find"], { ...active, drop: { loading: false, error: true } }));
    expect(screen.getByRole("link", { name: /Latest post unavailable/ })).toHaveAttribute("href", "/finds");
    expect(screen.queryByRole("link", { name: /Compete|Resume defense|portfolio/i })).toBeNull();
  });
});
