import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { PlayerRecords } from "@/components/callSheet/PlayerRecords";
import { playerRecords, type LeagueState, type PlayerRecord } from "@/lib/callSheet/api";

vi.mock("@/lib/callSheet/api", () => ({ playerRecords: vi.fn() }));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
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
  seasons: [season],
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
function setup(hidden = false) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  const reveal = vi.fn();
  const view = render(
    <QueryClientProvider client={client}>
      <PlayerRecords club="harbor" member="jo" state={state} hidden={hidden} reveal={reveal} />
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByText("Player statistics"));
  return { ...view, reveal };
}

it("keeps settled statistics behind spoiler controls without fetching a roster", async () => {
  const { reveal } = setup(true);
  fireEvent.click(await screen.findByRole("button", { name: "Show season results" }));
  expect(reveal).toHaveBeenCalledOnce();
  expect(playerRecords).not.toHaveBeenCalled();
});

it("displays a QB's recorded yards and zero-snap reserves, distinguishing older measures from zero", async () => {
  vi.mocked(playerRecords).mockResolvedValue(records);
  setup();
  const qb = await screen.findByRole("article", { name: "Jo Green statistics" });
  expect(within(qb).getByText("184")).toBeVisible();
  fireEvent.change(screen.getByLabelText("Position"), { target: { value: "OL" } });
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
  fireEvent.change(screen.getByLabelText("Franchise"), { target: { value: "away" } });
  await waitFor(() =>
    expect(playerRecords).toHaveBeenCalledWith("harbor", "s1", "away", true, expect.any(AbortSignal)),
  );
});
