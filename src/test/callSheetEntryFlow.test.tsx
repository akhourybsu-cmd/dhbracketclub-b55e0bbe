import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { leagueState, type LeagueState } from "@/lib/callSheet/api";
import CallSheetPage from "@/pages/CallSheetPage";
import { storeDeskDraft } from "@/components/callSheet/deskDraft";
import { generateRoster, starterBook } from "../../supabase/functions/_shared/call-sheet/book";

const coach = vi.hoisted(() => ({ club: "harbor", member: "jo" }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: coach.member } }) }));
vi.mock("@/contexts/ClubContext", () => ({
  useClub: () => ({ club: { id: coach.club, name: "Harbor Club" }, isClubAdmin: false }),
}));
vi.mock("@/lib/callSheet/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/callSheet/api")>()),
  leagueState: vi.fn(),
}));

const empty: LeagueState = {
  season: null,
  seasons: [],
  teams: [],
  standings: [],
  myTeamId: null,
  fixtures: [],
  manager: false,
  book: null,
  roster: null,
  plan: null,
};
const opening = { name: "Call Sheet Football opening" };
const office = { name: "Football destinations" };
const receipt = "dh:csf:harbor:jo:kickoff:v1";
function enter(url = "/call-sheet") {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: 0 } } });
  return render(
    <MemoryRouter initialEntries={[url]}>
      <QueryClientProvider client={client}>
        <CallSheetPage />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}
beforeEach(() => {
  coach.club = "harbor";
  coach.member = "jo";
  localStorage.clear();
  sessionStorage.clear();
  vi.mocked(leagueState).mockReset().mockResolvedValue(empty);
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("entering Call Sheet Football", () => {
  it("introduces each new club member once and moves focus into their office", async () => {
    const first = enter();
    const intro = await screen.findByRole("region", opening);
    expect(screen.queryByRole("navigation", office)).toBeNull();
    fireEvent.click(within(intro).getByRole("button", { name: "Skip intro" }));
    expect(await screen.findByRole("navigation", office)).toBeVisible();
    expect(screen.getByRole("main", { name: "Call Sheet Football" })).toHaveFocus();
    expect(localStorage.getItem(receipt)).toBe("seen");
    first.unmount();
    const returning = enter();
    expect(await screen.findByRole("region", { name: "First season setup" })).toBeVisible();
    expect(screen.queryByRole("region", opening)).toBeNull();
    returning.unmount();
    coach.member = "kai";
    const otherMember = enter();
    expect(await screen.findByRole("region", opening)).toBeVisible();
    otherMember.unmount();
    coach.member = "jo";
    coach.club = "mill";
    enter();
    expect(await screen.findByRole("region", opening)).toBeVisible();
  });
  it("takes an invitation straight to the requested season without consuming the first launch", async () => {
    enter("/call-sheet?club=harbor&season=fall");
    expect(await screen.findByRole("region", { name: "First season setup" })).toBeVisible();
    expect(leagueState).toHaveBeenCalledWith("harbor", "fall", expect.any(AbortSignal));
    expect(screen.queryByRole("region", opening)).toBeNull();
    expect(localStorage.getItem(receipt)).toBeNull();
  });
  it("opens the office immediately for a franchise owner on a fresh device", async () => {
    vi.mocked(leagueState).mockResolvedValue({
      ...empty,
      returningTeam: {
        id: "team",
        city: "Harbor",
        name: "Pilots",
        abbr: "HBR",
        color: "#234567",
        awayColor: "#eeeeee",
        crest: "wing",
        stadium: "Port Field",
        ownerId: "jo",
        cpu: false,
      },
    });
    enter();
    expect(await screen.findByRole("region", { name: "First season setup" })).toBeVisible();
    expect(screen.queryByRole("region", opening)).toBeNull();
    expect(localStorage.getItem(receipt)).toBeNull();
  });
  it("lets coaches replay the opening and reopen their current guide from the game menu", async () => {
    localStorage.setItem(receipt, "seen");
    enter();
    await screen.findByRole("region", { name: "First season setup" });
    const menu = () => fireEvent.click(screen.getByRole("button", { name: "Game menu" }));
    menu();
    fireEvent.click(screen.getByRole("button", { name: "Replay opening" }));
    const intro = await screen.findByRole("region", opening);
    fireEvent.keyDown(intro, { key: "Escape" });
    menu();
    fireEvent.click(screen.getByRole("button", { name: "First-season guide" }));
    const guide = await screen.findByRole("dialog", { name: "First-season guide" });
    expect(within(guide).getByRole("list", { name: "How a season works" })).toBeVisible();
    fireEvent.keyDown(guide, { key: "Escape" });
    await waitFor(() => expect(screen.getByRole("button", { name: "Game menu" })).toHaveFocus());
  });
  it("keeps the football dock in play and puts the library exit inside the game menu", async () => {
    enter("/call-sheet?view=film");
    await screen.findByText("Your first league reel arrives after kickoff.");
    const dock = within(screen.getByRole("navigation", office));
    expect(screen.queryByText(/DH Games/)).toBeNull();
    const menu = dock.getByRole("button", { name: "Game menu" });
    fireEvent.click(menu);
    const popup = screen.getByRole("dialog", { name: "Game menu" });
    expect(within(popup).getByRole("link", { name: "Return to DH Games" })).toHaveAttribute("href", "/dh-games");
    fireEvent.click(within(popup).getByRole("button", { name: "Show results" }));
    expect(within(popup).getByRole("button", { name: "Hide results" })).toBeVisible();
    fireEvent.keyDown(popup, { key: "Escape" });
    await waitFor(() => expect(menu).toHaveFocus());
    fireEvent.click(dock.getByRole("button", { name: "League office" }));
    expect(await screen.findByRole("region", { name: "First season setup" })).toBeVisible();
    expect(screen.queryByText(/DH Games/)).toBeNull();
  });
  it("keeps an invitation scoped to the club that issued it", () => {
    enter("/call-sheet?club=elsewhere&season=fall");
    expect(screen.getByText("This league belongs to another club.")).toBeVisible();
    expect(leagueState).not.toHaveBeenCalled();
  });

  it.each([
    ["film", "Your first league reel arrives after kickoff."],
    ["plan", "Enter a franchise in the league office to open its coaching desk."],
  ])("keeps %s tied to the league before enrollment", async (view, status) => {
    enter("/call-sheet?view=" + view);
    expect(await screen.findByText(status)).toBeVisible();
    expect(screen.queryByText("Private exhibition")).toBeNull();
    expect(screen.queryByLabelText("Replay seed")).toBeNull();
  });

  it("opens a reset franchise empty even with an old draft in the same tab, and gates kickoff", async () => {
    const team = {
      id: "pilots",
      city: "Harbor",
      name: "Pilots",
      abbr: "HBR",
      color: "#234567",
      awayColor: "#eeeeee",
      crest: "wing",
      stadium: "Port Field",
      ownerId: "jo",
      cpu: false,
    };
    const oldDesk = "harbor:jo:fall:pilots";
    storeDeskDraft(
      { patch: { roster: generateRoster(team.id), book: starterBook() }, bases: { roster: "0", book: "0" } },
      oldDesk + ":1",
      oldDesk,
    );
    vi.mocked(leagueState).mockResolvedValue({
      ...empty,
      manualSetup: true,
      franchiseResetAt: "2026-12-02T12:00:00+00:00",
      myTeamId: team.id,
      season: {
        id: "fall",
        number: 1,
        name: "Fall league",
        status: "active",
        week: 1,
        regularWeeks: 6,
        deadlineHours: 0,
        championId: null,
      },
      teams: [team, { ...team, id: "foxes", name: "Foxes", ownerId: "kai" }],
      fixtures: [
        {
          id: "game",
          week: 1,
          stage: "regular",
          homeId: team.id,
          awayId: "foxes",
          homeScore: null,
          awayScore: null,
          status: "scheduled",
          homeReady: false,
          awayReady: false,
          forfeit: false,
        },
      ],
      roster: { revision: 0, data: [] },
      book: { revision: 0, data: { version: 1, plays: [] } },
    });
    enter("/call-sheet?view=plan&workspace=roster");
    const locker = await screen.findByRole("region", { name: "Roster recruitment" });
    expect(within(locker).getByRole("progressbar", { name: "Signed players" })).toHaveValue(0);
    expect(screen.getByRole("button", { name: "Lock sheet" })).toBeDisabled();
    expect(screen.queryByText("Private exhibition")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Playbook" }));
    expect(screen.queryByLabelText("Play name")).toBeNull();
    expect(screen.getByRole("button", { name: "Create play" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Template library" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "League office" }));
    fireEvent.click(screen.getByRole("button", { name: "Open roster" }));
    expect(screen.getByRole("region", { name: "Roster recruitment" })).toBeVisible();
  });
});
