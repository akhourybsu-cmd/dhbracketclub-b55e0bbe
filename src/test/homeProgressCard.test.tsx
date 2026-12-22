import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { HomeProgressCard } from "@/components/home/HomeProgressCard";
import type { HomeGoal, HomeSignals } from "@/lib/home/signals";

const goal: HomeGoal = {
  key: "first-drop",
  title: "Make the Drop",
  category: "drop",
  unit: "count",
  value: 2,
  target: 3,
  tier: 2,
  points: 50,
  progress: 2 / 3,
  tracked: true,
};

function card(progress: HomeSignals["progress"], installed = new Set<string>(), onRefresh = vi.fn()) {
  const idle = { loading: false, error: false };
  return <MemoryRouter><HomeProgressCard
    installed={installed}
    signals={{ progress, drop: idle, portfolio: idle, forge: idle, checkpoint: null }}
    onRefresh={onRefresh}
  /></MemoryRouter>;
}

describe("Member scorecard", () => {
  it("skips retired and disabled goals without changing lifetime points", () => {
    const data = {
      score: 750, unlocked: 10, club_rank: 1, goals: [
        { ...goal, category: "obsolete", title: "Retired goal" },
        goal,
        { ...goal, category: "club", key: "active_days", title: "Club Regular" },
      ],
    };
    render(card({ loading: false, error: false, data }));
    expect(screen.getByText("750")).toBeVisible();
    expect(screen.queryByText(/Retired goal|Make the Drop/)).toBeNull();
    expect(screen.getByRole("link", { name: "View goal: Club Regular" })).toHaveAttribute("href", "/feats?goal=active_days");
  });
  it("distinguishes an unknown score, a failed read, and a member with zero points", () => {
    const refresh = vi.fn();
    const view = render(card({ loading: true, error: false }));
    expect(screen.getByRole("status")).toHaveTextContent("Loading your score");
    expect(screen.queryByRole("progressbar")).toBeNull();
    expect(screen.queryByText(/feats? unlocked/)).toBeNull();

    view.rerender(card({ loading: false, error: true }, new Set(), refresh));
    expect(screen.getByRole("status")).toHaveTextContent("Score unavailable");
    fireEvent.click(screen.getByRole("button", { name: "Refresh your progress" }));
    expect(refresh).toHaveBeenCalledOnce();

    view.rerender(card({ loading: false, error: false, data: { score: 0, unlocked: 0, club_rank: 1, goals: [] } }));
    expect(screen.getByText("0 feats unlocked")).toBeVisible();
    expect(screen.getByText("Newcomer")).toBeVisible();
    expect(screen.queryByText("#1 in club")).toBeNull();
    expect(screen.getByRole("progressbar", { name: "DH rank progress" })).toHaveAttribute("value", "0");
  });

  it("links to an installed goal and keeps the confirmed score visible during a failed refresh", () => {
    const data = { score: 1240, unlocked: 13, club_rank: 2, goals: [goal] };
    const view = render(card({ loading: false, error: false, data }));
    expect(screen.getByRole("link", { name: "Find your next feat" })).toHaveAttribute("href", "/feats");
    const enabled = new Set(["daily-find"]);
    view.rerender(card({ loading: false, error: false, data }, enabled));
    expect(screen.getByRole("link", { name: "View goal: Make the Drop" })).toHaveAttribute("href", "/feats?goal=first-drop");
    expect(screen.getByText("Tracked goal")).toBeVisible();
    expect(screen.getByText("260 DH")).toBeVisible();
    expect(screen.getByText("#2 in club")).toBeVisible();

    view.rerender(card({ loading: false, error: true, data }, enabled));
    expect(screen.getByText("1,240")).toBeVisible();
    expect(screen.getByRole("button", { name: "Refresh your progress" })).toBeEnabled();
  });
});
