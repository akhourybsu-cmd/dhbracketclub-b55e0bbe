import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { SeasonStatistics } from "@/components/callSheet/SeasonStatistics";
import { teamStatistics, type TeamSeasonSplit, type TeamGameLine } from "@/lib/callSheet/teamStatistics";
import {
  playerRecords,
  leagueState,
  recordBook,
  type LeagueState,
  type PlayerRecord,
} from "@/lib/callSheet/api";

vi.mock("@/lib/callSheet/api", () => ({ playerRecords: vi.fn(), leagueState: vi.fn(), recordBook: vi.fn() }));
vi.mock("@/lib/callSheet/teamStatistics", () => ({ teamStatistics: vi.fn() }));
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
const season = {
  id: "s1",
  name: "Fall",
  number: 1,
  week: 3,
  regularWeeks: 6,
  status: "active" as const,
  championId: null,
  deadlineHours: 24,
};
const state: LeagueState = {
  season,
  seasons: [season, { id: "s0", name: "Inaugural", number: 0, status: "archived" }],
  myTeamId: "home",
  standings: [],
  fixtures: [],
  manager: false,
  book: null,
  roster: null,
  plan: null,
  teams: ["home", "away"].map((id) => ({
    id,
    city: "Port",
    name: id,
    abbr: id,
    color: "#234234",
    awayColor: "#fff",
    ownerId: null,
    cpu: false,
    stadium: "Pier",
    crest: "wing",
  })),
};
const noGames = { gamesOnRoster: 0, gamesDressed: 0, gamesPlayed: 0, detailedGames: 0, stats: {} };
const records: PlayerRecord[] = [
  {
    id: "qb",
    name: "Jo Green",
    position: "QB",
    number: 12,
    regular: {
      ...noGames,
      gamesOnRoster: 2,
      gamesDressed: 2,
      gamesPlayed: 2,
      detailedGames: 2,
      stats: { snaps: 52, passYards: 184 },
    },
    postseason: noGames,
  },
  {
    id: "center",
    name: "Morgan Hart",
    position: "OL",
    number: 60,
    regular: { ...noGames, gamesOnRoster: 2, gamesDressed: 0 },
    postseason: noGames,
  },
];
const empty: TeamSeasonSplit = {
  wins: 0,
  losses: 0,
  ties: 0,
  played: 0,
  forfeits: 0,
  boxScoreGames: 0,
  pointsFor: 0,
  pointsAgainst: 0,
  stats: {},
  opponentStats: {},
};
function setup(hidden = false) {
  if (!vi.mocked(teamStatistics).getMockImplementation())
    vi.mocked(teamStatistics).mockResolvedValue({
      seasonId: "s1",
      teamId: "home",
      regular: empty,
      postseason: empty,
      games: [],
      byeWeeks: [],
    });
  const onOpen = vi.fn();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  const reveal = vi.fn();
  const view = render(
    <QueryClientProvider client={client}>
      <SeasonStatistics
        clubId="harbor"
        memberId="jo"
        state={state}
        hidden={hidden}
        reveal={reveal}
        onOpen={onOpen}
      />
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByText("Franchise statistics"));
  return { ...view, reveal, onOpen };
}

it("keeps settled statistics behind spoiler controls without fetching a roster", async () => {
  const { reveal } = setup(true);
  fireEvent.click(await screen.findByRole("button", { name: "Show season results" }));
  expect(reveal).toHaveBeenCalledOnce();
  expect(playerRecords).not.toHaveBeenCalled();
  expect(recordBook).not.toHaveBeenCalled();
  expect(teamStatistics).not.toHaveBeenCalled();
});

it("displays a QB's recorded yards and zero-snap reserves, distinguishing older measures from zero", async () => {
  vi.mocked(playerRecords).mockResolvedValue(records);
  setup();
  fireEvent.click(await screen.findByRole("button", { name: "Players" }));
  fireEvent.click(await screen.findByRole("button", { name: /Jo Green/ }));
  const qb = await screen.findByRole("article", { name: "Jo Green statistics" });
  expect(within(qb).getByText("184")).toBeVisible();
  fireEvent.change(screen.getByLabelText("Position"), { target: { value: "OL" } });
  fireEvent.click(await screen.findByRole("button", { name: /Morgan Hart/ }));
  const ol = await screen.findByRole("article", { name: "Morgan Hart statistics" });
  expect(within(ol).getByText("0 played · 0 dressed · 2 on roster")).toBeVisible();
  expect(within(ol).getByText("Player snaps").nextElementSibling).toHaveTextContent("0");
  expect(within(ol).getByText("Run-blocking snaps").nextElementSibling).toHaveTextContent("—");
  fireEvent.click(screen.getByRole("button", { name: "Postseason" }));
  expect(within(ol).getByText("No published postseason games for this player.")).toBeVisible();
  fireEvent.change(screen.getByLabelText("Record"), { target: { value: "career" } });
  await waitFor(() =>
    expect(playerRecords).toHaveBeenCalledWith("harbor", "s1", "home", true, expect.any(AbortSignal)),
  );
  fireEvent.change(screen.getByLabelText("Statistics franchise"), { target: { value: "away" } });
  await waitFor(() =>
    expect(playerRecords).toHaveBeenCalledWith("harbor", "s1", "away", true, expect.any(AbortSignal)),
  );
});

it("opens the historical fixture from its own season with official for/against credits, byes and administrative decisions", async () => {
  const archived = { ...season, id: "s0", name: "Inaugural", status: "archived" as const };
  vi.mocked(leagueState).mockResolvedValue({
    ...state,
    season: archived,
    teams: state.teams.map((t) => ({ ...t, city: "Founders" })),
  });
  const box = {
    stats: { rushYards: 50, passYards: 100, sackYards: 10, plays: 35 },
    opponentStats: { passYards: 80, plays: 20 },
  };
  const played: TeamGameLine = {
    ...box,
    fixtureId: "final",
    week: 5,
    stage: "final",
    home: true,
    result: "W",
    pointsFor: 17,
    pointsAgainst: 14,
    opponentId: "away",
    forfeit: false,
    doubleAbsence: false,
    hasBoxScore: true,
  };
  vi.mocked(teamStatistics).mockImplementation(async (_club, seasonId, teamId) => ({
    seasonId,
    teamId,
    postseason: { ...empty, ...box, wins: 1, played: 1, boxScoreGames: 1, pointsFor: 17, pointsAgainst: 14 },
    regular: { ...empty, ties: 1, forfeits: 1 },
    games: [
      played,
      {
        ...played,
        fixtureId: "double",
        week: 2,
        stage: "regular",
        result: "T",
        forfeit: true,
        doubleAbsence: true,
        hasBoxScore: false,
        pointsFor: null,
        pointsAgainst: null,
      },
    ],
    byeWeeks: [1],
  }));
  const { onOpen } = setup();
  fireEvent.change(await screen.findByLabelText("Statistics season"), { target: { value: "s0" } });
  expect(await screen.findByRole("option", { name: "Founders home" })).toBeInTheDocument();
  expect(await screen.findByText("Week 1 · Bye")).toBeVisible();
  fireEvent.click(screen.getByText("Double absence", { exact: false }).closest("summary")!);
  expect(await screen.findByText(/after both teams were absent/)).toBeVisible();
  expect(screen.queryByText("Open game film")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Postseason" }));
  const table = await screen.findByRole("table", { name: "Team comparison" });
  expect(within(table).getByRole("row", { name: "Net yards 140 80" })).toBeVisible();
  fireEvent.click(screen.getByText("vs. Founders away"));
  fireEvent.click(await screen.findByRole("button", { name: "Open game film" }));
  expect(onOpen).toHaveBeenCalledWith("final", "s0");
  expect(teamStatistics).toHaveBeenCalledWith("harbor", "s0", "home", expect.any(AbortSignal));
});

it("distinguishes reserves before kickoff and missing historical film from a recorded zero", async () => {
  vi.mocked(playerRecords).mockResolvedValue([
    { ...records[1], regular: noGames },
    { ...records[0], regular: { ...noGames, gamesOnRoster: 3, gamesDressed: 3, creditedGames: 0 } },
  ]);
  setup();
  fireEvent.click(await screen.findByRole("button", { name: "Players" }));
  expect(await screen.findByRole("button", { name: /Morgan Hart.*No games/ })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: /Jo Green.*No scorebook/ }));
  const card = screen.getByRole("article", { name: "Jo Green statistics" });
  expect(within(card).getByText(/0 of 3 rostered games with an official scorebook/)).toBeVisible();
  expect(within(card).getByText("Gross passing yards").nextElementSibling).toHaveTextContent("—");
});

it("links league honors and the selected team to that archive, including the recorded snap", async () => {
  vi.mocked(leagueState).mockResolvedValue({
    ...state,
    season: { ...season, id: "s0", name: "Inaugural", status: "archived" },
    standings: [{ teamId: "away", rank: 1, wins: 1, losses: 0, ties: 1, pf: 27, pa: 13 }],
  });
  vi.mocked(recordBook).mockResolvedValue({
    awards: [
      {
        stat: "sacks",
        name: "Kai Lane",
        teamId: "away",
        total: 6,
        best: 3,
        fixtureId: "prior",
        sequence: 23,
      },
      {
        stat: "sacks",
        name: "August Day",
        teamId: "home",
        total: 6,
        best: 2,
        fixtureId: "second",
        sequence: null,
      },
    ],
    rivalries: [],
  });
  const { onOpen } = setup();
  fireEvent.change(await screen.findByLabelText("Statistics season"), { target: { value: "s0" } });
  fireEvent.click(await screen.findByRole("button", { name: "League" }));
  fireEvent.click(await screen.findByRole("button", { name: /Best game for Kai Lane/ }));
  expect(recordBook).toHaveBeenCalledWith("harbor", "s0", expect.any(AbortSignal));
  expect(onOpen).toHaveBeenCalledWith("prior", "s0", 23);
  expect(screen.getByText("August Day")).toBeVisible();
  expect(screen.queryByRole("button", { name: /Best game for August/ })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Port away team details" }));
  fireEvent.click(screen.getByRole("button", { name: "View away stats" }));
  expect(screen.getByRole("button", { name: "Team" })).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByLabelText("Statistics franchise")).toHaveValue("away");
  await waitFor(() =>
    expect(teamStatistics).toHaveBeenCalledWith("harbor", "s0", "away", expect.any(AbortSignal)),
  );
});

it("preserves shared ranks and a player's place in the full position group when searching", async () => {
  const [qb] = records;
  vi.mocked(playerRecords).mockResolvedValue([
    qb,
    { ...qb, id: "other", name: "Jay North", number: 9 },
    {
      ...qb,
      id: "third",
      name: "Otis West",
      number: 11,
      regular: { ...qb.regular, stats: { passYards: 91 } },
    },
  ]);
  setup();
  fireEvent.click(await screen.findByRole("button", { name: "Players" }));
  await screen.findByRole("button", { name: /Jo Green/ });
  fireEvent.change(screen.getByLabelText("Sort by"), { target: { value: "passYards" } });
  expect(screen.getAllByText("#1")).toHaveLength(2);
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "Otis" } });
  expect(screen.getByText("#3")).toBeVisible();
  expect(screen.queryByText("#1")).toBeNull();
});
