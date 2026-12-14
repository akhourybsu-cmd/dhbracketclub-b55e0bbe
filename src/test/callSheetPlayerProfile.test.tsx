import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, it, expect, vi } from "vitest";
import { SeasonStatistics } from "@/components/callSheet/SeasonStatistics";
import { playerHistory, playerRecords, type LeagueState } from "@/lib/callSheet/api";
import { aggregateGames, type PlayerGame, type PlayerHistory } from "@/lib/callSheet/playerHistory";

vi.mock("@/lib/callSheet/api", () => ({
  playerRecords: vi.fn(),
  playerHistory: vi.fn(),
  leagueState: vi.fn(),
}));
vi.mock("@/lib/callSheet/teamStatistics", () => ({ teamStatistics: vi.fn() }));

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

const season = {
  id: "s2",
  name: "Autumn",
  number: 2,
  status: "active" as const,
  week: 8,
  regularWeeks: 6,
  deadlineHours: 24,
  championId: null,
};
const prior = { id: "s1", name: "Inaugural", number: 1, status: "archived" as const };
const state: LeagueState = {
  season,
  seasons: [season, prior],
  myTeamId: "port",
  standings: [],
  fixtures: [],
  manager: false,
  roster: null,
  plan: null,
  book: null,
  teams: [
    {
      id: "port",
      city: "Port",
      name: "Fleet",
      abbr: "PRT",
      color: "#223344",
      awayColor: "#fff",
      ownerId: "coach",
      cpu: false,
      stadium: "Pier",
      crest: "wing",
    },
  ],
};

const home: PlayerGame = {
  fixtureId: "opener",
  week: 1,
  stage: "regular",
  home: true,
  opponentId: "bay",
  opponent: "BAY",
  pointsFor: 24,
  pointsAgainst: 17,
  credited: true,
  dressed: true,
  detailed: true,
  stats: { snaps: 46, passAttempts: 20, completions: 14, passYards: 211, passingTD: 2 },
};
const road: PlayerGame = {
  ...home,
  fixtureId: "road",
  week: 2,
  home: false,
  opponentId: "falls",
  opponent: "FLS",
  pointsFor: 7,
  pointsAgainst: 13,
  stats: { snaps: 28, passAttempts: 10, completions: 6, passYards: 80 },
};
const playoff: PlayerGame = {
  ...home,
  fixtureId: "semi",
  week: 7,
  stage: "semifinal",
  opponentId: "harbor",
  opponent: "HBR",
  stats: { ...home.stats, passYards: 336 },
};
const history: PlayerHistory = {
  athleteId: "athlete-12",
  seasons: [
    { ...prior, games: [{ ...home, fixtureId: "first", stats: { ...home.stats, passYards: 234 } }] },
    { ...season, games: [home, road, playoff] },
  ],
};

function openDirectory() {
  vi.mocked(playerRecords).mockResolvedValue([
    {
      id: "athlete-12",
      name: "Jules Grove",
      number: 12,
      position: "QB",
      regular: aggregateGames([home, road]),
      postseason: aggregateGames([playoff]),
    },
    {
      id: "athlete-7",
      name: "Rae Soto",
      number: 7,
      position: "QB",
      regular: aggregateGames([{ ...home, stats: { snaps: 0 } }]),
      postseason: aggregateGames([]),
    },
  ]);
  vi.mocked(playerHistory).mockResolvedValue(history);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0, gcTime: 0 } } });
  const onOpen = vi.fn();
  render(
    <QueryClientProvider client={client}>
      <SeasonStatistics fullPage clubId="club" memberId="coach" state={state} onOpen={onOpen} />
    </QueryClientProvider>,
  );
  return onOpen;
}

async function openProfile() {
  const onOpen = openDirectory();
  fireEvent.click(await screen.findByRole("button", { name: /Jules Grove/ }));
  const card = within(await screen.findByRole("article", { name: "Jules Grove statistics" }));
  const select = (name: string) => fireEvent.click(card.getByRole("button", { name }));
  return { card, select, onOpen };
}

it("opens directly on the player directory and ranks official production before searching by jersey", async () => {
  openDirectory();
  await screen.findByRole("button", { name: /Rae Soto/ });
  fireEvent.change(screen.getByLabelText("Sort by"), { target: { value: "passYards" } });
  const list = within(screen.getByRole("region", { name: "Leaders" }));
  expect(list.getAllByRole("button")[0]).toHaveTextContent("Jules Grove");
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "#7" } });
  expect(list.getByRole("button")).toHaveTextContent("Rae Soto");
  expect(playerHistory).not.toHaveBeenCalled();
});

it("keeps player totals and advanced rates usable before requesting individual game history", async () => {
  const { card, select } = await openProfile();
  expect(card.getByText("291")).toBeVisible();
  select("Advanced");
  expect(card.getByText("Passer rating")).toBeVisible();
  expect(card.getByText("66.7%")).toBeVisible();
  expect(playerHistory).not.toHaveBeenCalled();
  select("Career");
  expect(await card.findByRole("row", { name: /Inaugural.*234/ })).toBeVisible();
  expect(card.getByRole("row", { name: /Autumn.*291/ })).toBeVisible();
  expect(card.getByRole("row", { name: /Career.*525/ })).toBeVisible();
  select("Efficiency");
  // 34 completions on 50 attempts, pooled from both seasons.
  expect(card.getByRole("row", { name: /Career.*68\.0%/ })).toBeVisible();
  select("By stat");
  expect(card.getByRole("row", { name: /Career.*525.*175\.0.*234/ })).toBeVisible();
  fireEvent.change(card.getByLabelText("Compare"), { target: { value: "completions" } });
  expect(card.getByRole("row", { name: /Career.*34.*11\.3/ })).toBeVisible();
  select("Totals");
  expect(playerHistory).toHaveBeenCalledWith(
    "club",
    "s2",
    "port",
    { athlete: "athlete-12" },
    expect.any(AbortSignal),
  );
  select("Splits");
  expect(card.getByRole("row", { name: /Home.*211/ })).toBeVisible();
  expect(card.getByRole("row", { name: /Road.*80/ })).toBeVisible();
  expect(playerHistory).toHaveBeenCalledOnce();
});

it("keeps the selected season's game log separate from playoff games and opens the exact fixture", async () => {
  const { card, select, onOpen } = await openProfile();
  select("Game log");
  const opponent = await card.findByText(/BAY/);
  expect(card.getByText("W 24–17")).toBeVisible();
  expect(card.getByText(/FLS/)).toBeVisible();
  expect(card.queryByText(/HBR/)).toBeNull();
  fireEvent.click(opponent.closest("summary")!);
  const film = within(opponent.closest("details")!).getByRole("button", { name: /film/i });
  expect(film).toBeVisible();
  fireEvent.click(film);
  expect(onOpen).toHaveBeenCalledWith("opener", "s2");
  fireEvent.click(screen.getByRole("button", { name: "Postseason" }));
  expect(await card.findByText(/HBR/)).toBeVisible();
  expect(card.queryByText(/BAY|FLS/)).toBeNull();
});

it("opens an archived player game with its own season and fixture IDs", async () => {
  const { card, select, onOpen } = await openProfile();
  select("Career");
  fireEvent.click(await card.findByRole("button", { name: /Inaugural/ }));
  expect(card.getByLabelText("Game log season")).toHaveValue("s1");
  fireEvent.click(card.getByText(/BAY/));
  fireEvent.click(await card.findByRole("button", { name: /film/i }));
  expect(onOpen).toHaveBeenCalledWith("first", "s1");
});

it("retries a failed history request without losing the selected profile", async () => {
  const { card, select } = await openProfile();
  vi.mocked(playerHistory).mockRejectedValue(new Error("Offline"));
  select("Game log");
  const retry = await card.findByRole("button", { name: /retry/i });
  vi.mocked(playerHistory).mockResolvedValue(history);
  fireEvent.click(retry);
  expect(await card.findByText(/FLS/)).toBeVisible();
  expect(card.queryByRole("button", { name: /retry/i })).toBeNull();
});
