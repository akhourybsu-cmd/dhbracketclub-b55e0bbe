import { afterEach, describe, it, expect, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import LeagueOffice from "@/components/callSheet/LeagueOffice";
import type { Fixture, LeagueState, Team } from "@/lib/callSheet/api";

afterEach(cleanup);
const teams: Team[] = ["Pilots", "Bears", "Wind", "Crows"].map((name, i) => ({
  id: name,
  name,
  city: "Port",
  abbr: name.toUpperCase().slice(0, 3),
  crest: "shield",
  stadium: "Field " + i,
  color: "#224034",
  awayColor: "#fefefe",
  cpu: false,
  ownerId: "owner-" + i,
}));
const season = {
  id: "league",
  name: "Coast",
  number: 4,
  week: 4,
  status: "active" as const,
  regularWeeks: 6,
  championId: null,
  deadlineHours: 24,
};
function match(week: number, homeId: string, awayId: string, homeScore: number, awayScore: number): Fixture {
  return {
    id: "m" + week + homeId,
    week,
    stage: "regular",
    status: "final",
    homeId,
    awayId,
    homeScore,
    awayScore,
    homeReady: true,
    awayReady: true,
    forfeit: false,
    winnerId: homeScore === awayScore ? null : homeScore > awayScore ? homeId : awayId,
  };
}
const state: LeagueState = {
  season,
  seasons: [season],
  teams,
  roster: null,
  book: null,
  plan: null,
  manager: false,
  myTeamId: "Pilots",
  fixtures: [
    match(1, "Pilots", "Bears", 31, 0),
    match(2, "Wind", "Pilots", 14, 7),
    match(3, "Pilots", "Crows", 7, 7),
    match(4, "Wind", "Crows", 7, 14),
    match(4, "Pilots", "Bears", 28, 27),
  ],
  standings: [
    { teamId: "Bears", rank: 1, wins: 2, losses: 1, ties: 0, pf: 41, pa: 45 },
    {
      teamId: "Pilots",
      rank: 2,
      wins: 1,
      losses: 1,
      ties: 1,
      pf: 45,
      pa: 21,
      seedReason: "Head-to-head mini-table",
    },
    { teamId: "Crows", rank: 3, wins: 1, losses: 1, ties: 1, pf: 26, pa: 34 },
    { teamId: "Wind", rank: 4, wins: 1, losses: 2, ties: 0, pf: 26, pa: 23 },
  ],
};
function mount(changes: Partial<LeagueState> = {}, hideScores = false) {
  const props = {
    state: { ...state, ...changes },
    action: vi.fn(),
    onGame: vi.fn(),
    onCoach: vi.fn(),
    busy: false,
  };
  const view = render(<LeagueOffice {...props} hideScores={hideScores} />);
  return {
    ...props,
    toggle: (hidden: boolean) => view.rerender(<LeagueOffice {...props} hideScores={hidden} />),
  };
}
function standings() {
  fireEvent.click(screen.getByRole("button", { name: "Standings" }));
  return within(screen.getByRole("table", { name: "Regular season standings" }));
}
describe("League scoreboard", () => {
  it("preserves the official order and separates full point margins, percentage and tiebreaks", () => {
    mount();
    const table = standings();
    expect(table.getAllByRole("button")[0]).toHaveAccessibleName("Port Bears team details");
    const team = table.getByRole("button", { name: "Port Pilots team details" });
    const row = within(team.closest("tr")!);
    expect(row.getByText("1–1–1")).toBeVisible();
    expect(row.getByText(".500")).toBeVisible();
    expect(row.getByText("+24")).toBeVisible();
    expect(table.getByText("Playoff line · Top 2")).toBeVisible();
    fireEvent.click(screen.getByText("How teams are ranked"));
    expect(screen.getByText(/Head-to-head mini-table/)).toBeVisible();
    fireEvent.click(team);
    const detail = within(table.getByRole("region", { name: "Port Pilots team details" }));
    expect(detail.getByText("Home").nextElementSibling).toHaveTextContent("1–0–1");
    expect(detail.getByText("Road").nextElementSibling).toHaveTextContent("0–1–0");
    expect(detail.getByText("Streak").nextElementSibling).toHaveTextContent("T1");
    expect(detail.queryByText("WK 4")).toBeNull();
    expect(detail.getAllByRole("listitem")).toHaveLength(3);
    fireEvent.click(team);
    expect(table.queryByRole("region")).toBeNull();
  });
  it("keeps partial calendars from implying streaks and preserves hidden results on re-entry", () => {
    const { toggle } = mount({}, true);
    fireEvent.click(screen.getByRole("button", { name: "Standings" }));
    expect(screen.queryByRole("table")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Reveal standings" }));
    const bears = screen.getByRole("button", { name: "Port Bears team details" });
    fireEvent.click(bears);
    expect(screen.queryByRole("list", { name: "Recent games" })).toBeNull();
    toggle(false);
    toggle(true);
    expect(screen.queryByRole("table")).toBeNull();
  });
  it("counts settled forfeits in form but leaves playoff games outside regular standings", () => {
    mount({
      season: { ...season, status: "archived", week: 7, championId: "Pilots" },
      fixtures: [
        ...state.fixtures.slice(0, 2),
        {
          ...match(3, "Pilots", "Crows", 0, 0),
          forfeit: true,
          doubleAbsence: true,
          homeScore: null,
          awayScore: null,
        },
        { ...match(7, "Pilots", "Bears", 49, 14), stage: "final" },
      ],
    });
    const table = standings();
    fireEvent.click(table.getByRole("button", { name: "Port Pilots team details" }));
    const detail = within(table.getByRole("region", { name: "Port Pilots team details" }));
    expect(detail.getByText("Champion")).toBeVisible();
    expect(detail.queryByText("WK 7")).toBeNull();
    expect(detail.getByText("Streak").nextElementSibling).toHaveTextContent("T1");
    expect(table.getByText("Playoff cut · Top 2")).toBeVisible();
  });
  it("pins the coach's game and reveals the winner only alongside a published score", () => {
    const { toggle, onGame } = mount({}, true);
    const board = within(screen.getByRole("region", { name: "Fixture schedule" }));
    const own = within(board.getAllByRole("article")[0]);
    expect(own.getByText("Port Pilots")).toBeVisible();
    expect(own.queryByLabelText("Winner")).toBeNull();
    expect(own.queryByText("28")).toBeNull();
    toggle(false);
    expect(own.getByText("28")).toBeVisible();
    expect(own.getByLabelText("Winner")).toBeInTheDocument();
    fireEvent.click(own.getByRole("button", { name: "Watch broadcast" }));
    expect(onGame).toHaveBeenCalledWith("m4Pilots");
  });
});
