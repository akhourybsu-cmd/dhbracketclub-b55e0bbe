import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Routes, Route, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { filmCuts, leagueState, loadFilm, scoutWeek, type LeagueState, type Team } from "@/lib/callSheet/api";
import type { FilmGame } from "@/components/callSheet/filmData";
import NotificationsPage from "@/pages/NotificationsPage";
import CallSheetPage from "@/pages/CallSheetPage";
import { defaultPlan, generateRoster, starterBook } from "../../supabase/functions/_shared/call-sheet/book";
import { initialGame, publicSnap, simulateSnap } from "../../supabase/functions/_shared/call-sheet/engine";

const inbox = vi.hoisted(() => ({ url: "", markRead: vi.fn() }));
vi.mock("@/hooks/useNotifications", () => ({
  useNotifications: () => ({
    items: [
      {
        id: "receipt",
        type: "call_sheet",
        title: "Week " + new URL(inbox.url, "https://club.test").searchParams.get("week") + " report",
        url: inbox.url,
        created_at: "2026-12-01T00:00:00Z",
      },
    ],
    unreadCount: 1,
    markRead: inbox.markRead,
  }),
}));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "coach" } }) }));
vi.mock("@/contexts/ClubContext", () => ({
  useClub: () => ({ club: { id: "harbor", name: "Harbor" }, isClubAdmin: false }),
}));
vi.mock("@/lib/callSheet/api", async (original) => ({
  ...(await original<typeof import("@/lib/callSheet/api")>()),
  leagueState: vi.fn(),
  scoutWeek: vi.fn(),
  loadFilm: vi.fn(),
  filmCuts: vi.fn(),
  leagueAction: vi.fn(async () => ({})),
}));

const pilots: Team = {
  id: "pilots",
  city: "Harbor",
  name: "Pilots",
  abbr: "PIL",
  crest: "wing",
  stadium: "Port Field",
  color: "#234567",
  awayColor: "#eeeeee",
  cpu: false,
  ownerId: "coach",
};
const foxes: Team = { ...pilots, id: "foxes", name: "Foxes", abbr: "FOX", ownerId: "opponent" };
const side = (team: Team) => ({
  ...team,
  roster: generateRoster(team.id),
  book: starterBook(),
  plan: defaultPlan(),
});
const input = { gameId: "sample", seed: "reports", home: side(pilots), away: side(foxes) };
const play = publicSnap(
  simulateSnap(input, { ...initialGame(input), phase: "snap", offense: "home" }, { outcome: "run", yards: 3 })
    .event,
);
const games: FilmGame[] = [5, 6, 7].map((week) => ({
  id: "fixture-" + week,
  week,
  postseason: week === 7,
  home: { ...pilots, abbreviation: pilots.abbr },
  away: { ...foxes, abbreviation: foxes.abbr },
  events: [{ ...play, seq: week, gameId: "fixture-" + week, after: { ...play.after, phase: "final" } }],
}));
const archive: LeagueState = {
  season: {
    id: "fall",
    number: 1,
    name: "Fall league",
    status: "archived",
    week: 7,
    regularWeeks: 6,
    championId: pilots.id,
    deadlineHours: 0,
  },
  seasons: [],
  teams: [pilots, foxes],
  myTeamId: pilots.id,
  standings: [],
  manager: false,
  roster: null,
  book: null,
  plan: null,
  fixtures: games.map((g) => ({
    id: g.id,
    week: g.week,
    stage: g.postseason ? "final" : "regular",
    homeId: pilots.id,
    awayId: foxes.id,
    status: "final",
    homeReady: true,
    awayReady: true,
    homeScore: 3,
    awayScore: 0,
    forfeit: false,
  })),
  reports: [
    { fixtureId: null, teamId: pilots.id, week: 2, data: { kind: "bye", recoveryPeriods: 6 } },
    ...games.map((game, i) => ({
      fixtureId: game.id,
      teamId: pilots.id,
      week: game.week,
      data: {
        calls: [
          {
            callId: "inside",
            label: ["Blue signal", "Red gate", "Championship sweep"][i],
            count: 3,
            clips: [game.week],
          },
        ],
      },
    })),
  ],
};
function Location() {
  return <output aria-label="Current link">{useLocation().search}</output>;
}
function openReceipt(query: string, fromInbox = false) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  inbox.url = "/call-sheet?club=harbor&season=fall&view=report&" + query;
  render(
    <MemoryRouter initialEntries={[fromInbox ? "/notifications" : inbox.url]}>
      <QueryClientProvider client={client}>
        <Routes>
          <Route path="/notifications" element={<NotificationsPage />} />
          <Route path="/call-sheet" element={<CallSheetPage />} />
        </Routes>
        <Location />
      </QueryClientProvider>
    </MemoryRouter>,
  );
  if (fromInbox) {
    fireEvent.click(screen.getByRole("button", { name: /^Week [0-9]+ report/ }));
    expect(inbox.markRead).toHaveBeenCalledWith("receipt");
  }
}
beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  localStorage.setItem("dh:csf:harbor:coach:hide-scores", "false");
  vi.clearAllMocks();
  vi.mocked(leagueState).mockResolvedValue(archive);
  vi.mocked(scoutWeek).mockImplementation(async (_club, _season, week) =>
    games.filter((g) => g.week === week),
  );
  vi.mocked(filmCuts).mockResolvedValue([]);
  vi.mocked(loadFilm).mockImplementation(async (_club, fixture) => ({
    game: games.find((g) => g.id === fixture.id)!,
    overlays: [],
    loadedChunks: 1,
    totalChunks: 1,
  }));
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it("opens a legacy bye receipt at the participant's original week without loading another game's film", async () => {
  openReceipt("week=2", true);
  expect(await screen.findByRole("region", { name: "Bye-week report" })).toHaveTextContent(
    "6 recovery periods",
  );
  expect(screen.getByLabelText("Review window ending")).toHaveValue("2");
  expect(screen.getByLabelText("Franchise")).toHaveValue(pilots.id);
  expect(screen.getByRole("button", { name: "Weekly review" })).toHaveAttribute("aria-pressed", "true");
  expect(leagueState).toHaveBeenCalledWith("harbor", "fall", expect.any(AbortSignal));
  expect(scoutWeek).not.toHaveBeenCalled();
});
it("opens the championship split, switches both the saved calls and clips with the fixture, and returns to that selection", async () => {
  openReceipt("week=7&team=pilots&fixture=fixture-7", true);
  expect(await screen.findByRole("button", { name: /^Championship sweep ·/ })).toBeVisible();
  expect(screen.getByLabelText("Season split")).toHaveValue("post");
  expect(screen.getByLabelText("Report")).toHaveValue("fixture-7");
  fireEvent.change(screen.getByLabelText("Season split"), { target: { value: "regular" } });
  expect(screen.getByRole("button", { name: /^Red gate ·/ })).toBeVisible();
  fireEvent.change(screen.getByLabelText("Report"), { target: { value: "fixture-5" } });
  const blue = screen.getByRole("button", { name: /^Blue signal ·/ });
  expect(screen.queryByRole("button", { name: /^Red gate ·/ })).toBeNull();
  fireEvent.click(blue);
  await waitFor(() => {
    const params = new URLSearchParams(screen.getByLabelText("Current link").textContent!);
    expect([params.get("view"), params.get("fixture"), params.get("snap")]).toEqual([
      "film",
      "fixture-5",
      "5",
    ]);
  });
  fireEvent.click(screen.getByRole("button", { name: "Back to scouting" }));
  expect(await screen.findByRole("button", { name: /^Blue signal ·/ })).toBeVisible();
  expect(screen.getByLabelText("Report")).toHaveValue("fixture-5");
});
it("shows public game film without the other franchise's private calls", async () => {
  openReceipt("week=6&team=foxes&fixture=fixture-6");
  expect(await screen.findByLabelText("Report")).toHaveValue("fixture-6");
  expect(screen.queryByText("Your calls")).toBeNull();
  expect(screen.queryByText("Red gate")).toBeNull();
});
it("rejects a mismatched week and fixture without substituting another report", async () => {
  openReceipt("week=5&team=pilots&fixture=fixture-7");
  expect(await screen.findByText(/no published report/)).toBeVisible();
  expect(scoutWeek).not.toHaveBeenCalled();
});
it("keeps the championship result hidden until the coach reveals scores", async () => {
  localStorage.removeItem("dh:csf:harbor:coach:hide-scores");
  openReceipt("week=7&team=pilots&fixture=fixture-7");
  const reveal = await screen.findByRole("button", { name: "Reveal results" });
  expect(scoutWeek).not.toHaveBeenCalled();
  fireEvent.click(reveal);
  expect(await screen.findByRole("button", { name: /^Championship sweep ·/ })).toBeVisible();
});

it("opens an administrative championship receipt without a scorebook or invented game film", async () => {
  vi.mocked(leagueState).mockResolvedValue({
    ...archive,
    fixtures: archive.fixtures.map((f) =>
      f.week === 7 ? { ...f, forfeit: true, doubleAbsence: true, homeScore: null, awayScore: null } : f,
    ),
  });
  openReceipt("week=7&team=pilots&fixture=fixture-7");
  expect(await screen.findByRole("region", { name: "Administrative game report" })).toHaveTextContent(
    "The higher seed advanced.",
  );
  expect(screen.queryByRole("table", { name: "Score by quarter" })).toBeNull();
  expect(scoutWeek).not.toHaveBeenCalled();
});
