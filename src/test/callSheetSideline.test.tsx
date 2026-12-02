import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { FilmArchive, FranchiseBanner } from "@/components/callSheet/Sideline";
import type { Fixture, Season, Team } from "@/lib/callSheet/api";

const home: Team = {
  id: "home",
  name: "Pilots",
  city: "Harbor",
  abbr: "HBR",
  color: "#284732",
  awayColor: "#ece5d8",
  crest: "shield",
  stadium: "Harbor Field",
  cpu: false,
  ownerId: "coach",
};
const away = { ...home, id: "away", name: "Foxes", city: "Grove", abbr: "FOX" };
const regular: Fixture = {
  id: "opener",
  stage: "regular",
  week: 1,
  status: "final",
  awayId: away.id,
  homeId: home.id,
  homeReady: true,
  awayReady: true,
  homeScore: 35,
  awayScore: 17,
  forfeit: false,
};
const final: Fixture = {
  ...regular,
  id: "title",
  stage: "final",
  week: 7,
  status: "queued",
  homeScore: null,
  awayScore: null,
};
const season: Season = {
  id: "season",
  name: "League",
  number: 1,
  status: "active",
  week: 7,
  regularWeeks: 6,
  championId: null,
  deadlineHours: 0,
};

describe("sideline and reel shelf", () => {
  it("opens the latest week and lets a coach watch an earlier fixture without displaying results", async () => {
    const open = vi.fn();
    function Shelf() {
      const [week, setWeek] = useState<number | null>(null);
      return (
        <FilmArchive
          films={[regular, final]}
          teams={[home, away]}
          week={week}
          onWeek={setWeek}
          onOpen={open}
        />
      );
    }
    render(<Shelf />);
    expect(screen.getByRole("button", { name: "Championship" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: /FOX at HBR.*On air/i }));
    expect(open).toHaveBeenLastCalledWith("title");
    fireEvent.click(screen.getByRole("button", { name: "Week 1" }));
    const saved = screen.getByRole("button", { name: /FOX at HBR.*Watch film/i });
    expect(saved).not.toHaveTextContent(/35|17/);
    fireEvent.click(saved);
    expect(open).toHaveBeenLastCalledWith("opener");
    expect(screen.queryByText("On air")).not.toBeInTheDocument();
  });
  it("keeps playoff participants off the shelf until the coach reveals them", () => {
    render(
      <FilmArchive
        films={[final]}
        teams={[home, away]}
        week={null}
        hidePlayoffTeams
        onWeek={() => {}}
        onOpen={() => {}}
      />,
    );
    expect(screen.queryByText("HBR", { exact: false })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Show playoff teams" }));
    expect(screen.getByRole("button", { name: /FOX at HBR/ })).toBeVisible();
  });
  it("shows the franchise's current competition stage and distinguishes an archived season", () => {
    const view = render(<FranchiseBanner team={home} season={season} fixture={final} />);
    expect(screen.getByRole("heading", { name: "Pilots" })).toBeVisible();
    expect(screen.getByText("Championship")).toBeVisible();
    view.rerender(<FranchiseBanner team={home} season={{ ...season, status: "archived" }} fixture={final} />);
    expect(screen.getByText("Season complete")).toBeVisible();
  });
});

it("puts the current opponent and host stadium on the coach's matchup marquee, including away games", () => {
  const hosts = { ...away, stadium: "Grove Bowl" };
  const visit = { ...regular, status: "scheduled" as const, homeId: hosts.id, awayId: home.id };
  const ui = render(<FranchiseBanner team={home} opponent={hosts} season={season} fixture={visit} />);
  expect(screen.getByText("Grove Bowl")).toBeVisible();
  expect(screen.getByText("Foxes")).toBeVisible();
  expect(screen.getByText("at")).toBeVisible();
  ui.rerender(<FranchiseBanner team={home} opponent={hosts} season={season} fixture={regular} />);
  expect(screen.getByText("Harbor Field")).toBeVisible();
  expect(screen.getByText("vs.")).toBeVisible();
  ui.rerender(<FranchiseBanner team={home} opponent={hosts} season={{ ...season, status: "archived" }} fixture={regular} />);
  expect(screen.queryByText("Foxes")).toBeNull();
  expect(screen.queryByText("Grove Bowl")).toBeNull();
});
