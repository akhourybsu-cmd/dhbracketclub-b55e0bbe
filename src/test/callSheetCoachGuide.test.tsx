import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { LeagueOffice } from "@/components/callSheet/LeagueOffice";
import type { Fixture, LeagueState, Season, Team } from "@/lib/callSheet/api";
import { generateRoster, starterBook } from "../../supabase/functions/_shared/call-sheet/book";

afterEach(cleanup);
const season: Season = {
  id: "east-preseason",
  name: "Harbor league",
  number: 1,
  status: "enrollment",
  week: 0,
  regularWeeks: 6,
  deadlineHours: 0,
  championId: null,
};
const home: Team = {
  id: "pilots",
  ownerId: "u1",
  name: "Pilots",
  city: "Port",
  abbr: "PLT",
  color: "#264753",
  awayColor: "#ffffff",
  crest: "wing",
  cpu: false,
  readiness: { ready: true, rosterReady: true, bookReady: true },
  stadium: "Wharf Field",
};
const visitor: Team = { ...home, id: "rooks", name: "Rooks", abbr: "ROK", ownerId: "u2" };
const game: Fixture = {
  id: "opener",
  week: 1,
  stage: "regular",
  homeId: home.id,
  awayId: visitor.id,
  homeReady: false,
  awayReady: false,
  status: "scheduled",
  homeScore: null,
  awayScore: null,
  forfeit: false,
};
const blank: LeagueState = {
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
const enrolled = { season, seasons: [season], teams: [home], myTeamId: home.id };
const playing = {
  ...enrolled,
  season: { ...season, status: "active" as const, week: 1 },
  teams: [home, visitor],
  fixtures: [game],
};
function mount(changes: Partial<LeagueState>, withGuide = false) {
  const props = {
    clubId: "port",
    action: vi.fn().mockResolvedValue(undefined),
    onCoach: vi.fn(),
    onGame: vi.fn(),
    onSeason: vi.fn(),
    busy: false,
  };
  function Entry() {
    const [guideOpen, setGuideOpen] = useState(withGuide);
    return (
      <>
        <button id="csf-game-menu" onClick={() => setGuideOpen(true)}>
          Game menu
        </button>
        <LeagueOffice
          {...props}
          state={{ ...blank, ...changes }}
          guideOpen={guideOpen}
          onGuideClose={() => setGuideOpen(false)}
        />
      </>
    );
  }
  render(<Entry />);
  return props;
}

const setup = () => within(screen.getByRole("region", { name: "First season setup" }));
describe("Call Sheet coach introduction", () => {
  it("guides the commissioner from the field guide to the real enrollment form", async () => {
    const { action } = mount({ manager: true }, true);
    const guide = within(screen.getByRole("dialog", { name: "First-season guide" }));
    expect(guide.getByRole("list", { name: "How a season works" })).toHaveTextContent(
      "game runs even while you’re away",
    );
    fireEvent.click(guide.getByRole("button", { name: "Open a season" }));
    const form = within(await screen.findByRole("dialog", { name: "Open enrollment" }));
    expect(form.getByRole("textbox", { name: "Season name" })).toHaveFocus();
    fireEvent.click(form.getByRole("button", { name: "Open enrollment" }));
    await waitFor(() =>
      expect(action).toHaveBeenCalledWith("createSeason", { name: "Season 1", deadlineHours: 0 }),
    );
  });
  it("tells a member who opens enrollment and returns focus to the game menu on dismiss", async () => {
    mount({});
    expect(setup().getByRole("heading", { name: "The season hasn’t opened yet" })).toBeVisible();
    expect(setup().queryByRole("button")).not.toBeInTheDocument();
    const menu = screen.getByRole("button", { name: "Game menu" });
    fireEvent.click(menu);
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    await waitFor(() => expect(menu).toHaveFocus());
  });
  it("opens the right editor from a blank franchise, even if the coach starts with the playbook", async () => {
    const { onCoach, action } = mount({ ...enrolled, manualSetup: true });
    const roster = setup().getByRole("button", { name: "Open roster" });
    expect(roster).toHaveAccessibleDescription("0/53 signed");
    expect(roster.closest("li")).toHaveAttribute("aria-current", "step");
    fireEvent.click(setup().getByRole("button", { name: "Build your roster" }));
    expect(onCoach).toHaveBeenCalledWith("Locker room");
    fireEvent.click(screen.getByRole("button", { name: "Game menu" }));
    const guide = within(screen.getByRole("dialog", { name: "First-season guide" }));
    const book = guide.getByRole("button", { name: "Open playbook" });
    expect(book).toHaveAccessibleDescription(/0\/3 types/);
    fireEvent.click(book);
    await waitFor(() => expect(onCoach).toHaveBeenLastCalledWith("Playbook"));
    expect(action).not.toHaveBeenCalled();
  });
  it("tracks independent quotas from saved work and keeps unfinished teams guided after week one", () => {
    const roster = generateRoster(home.id);
    const book = starterBook();
    mount({
      ...enrolled,
      manualSetup: true,
      book: { revision: 2, data: book },
      roster: { revision: 4, data: roster.slice(0, 5) },
    });
    expect(setup().getByRole("button", { name: "Open playbook" }).closest("li")).toHaveAttribute("data-done");
    expect(setup().getByRole("button", { name: "Open roster" })).toHaveAccessibleDescription("5/53 signed");
    cleanup();
    const { onCoach } = mount({
      ...playing,
      manualSetup: true,
      season: { ...playing.season, week: 2 },
      fixtures: [{ ...game, week: 2 }],
      roster: { revision: 3, data: roster },
      book: { revision: 1, data: { version: 1, plays: book.plays.filter((p) => p.kind === "run") } },
    });
    expect(setup().getByRole("button", { name: "Open roster" })).toHaveAccessibleDescription(
      /48\/48 dressed/,
    );
    expect(setup().getByRole("button", { name: "Open playbook" })).toHaveAccessibleDescription("1/3 types");
    fireEvent.click(setup().getByRole("button", { name: "Build your playbook" }));
    expect(onCoach).toHaveBeenCalledWith("Playbook");
  });
  it("keeps renewed franchises in the returning-team path", () => {
    mount({ season, seasons: [season], returningTeam: home });
    expect(setup().getByRole("heading", { name: "Bring your franchise back" })).toBeVisible();
    fireEvent.click(setup().getByRole("button", { name: "Return with Pilots" }));
    expect(screen.getByRole("dialog", { name: "Return to the sideline" })).toBeVisible();
  });
  it("gives a lone commissioner both a scoped invitation and the existing CPU setup", async () => {
    const { action } = mount({ ...enrolled, manager: true });
    fireEvent.click(setup().getByRole("button", { name: "Invite a coach" }));
    const invite = within(screen.getByRole("dialog", { name: "Invite a coach" }));
    fireEvent.click(invite.getByRole("button", { name: "Copy league link" }));
    const link = await invite.findByLabelText("League invitation link");
    expect(link).toHaveValue(window.location.origin + "/call-sheet?club=port&season=east-preseason");
    fireEvent.click(invite.getByRole("button", { name: "Close" }));
    fireEvent.click(setup().getByRole("button", { name: "Add CPU opponent" }));
    expect(screen.getByRole("dialog", { name: "CPU franchise" })).toBeVisible();
    expect(action).not.toHaveBeenCalled();
  });
  it("routes a member to their playbook while waiting and reserves publishing for a commissioner", () => {
    const { onCoach } = mount(enrolled);
    expect(setup().getByRole("heading", { name: "Your franchise is in" })).toBeVisible();
    expect(setup().queryByRole("button", { name: "Review kickoff" })).not.toBeInTheDocument();
    fireEvent.click(setup().getByRole("button", { name: "Open coaching desk" }));
    expect(onCoach).toHaveBeenCalledOnce();
    cleanup();
    mount({ ...enrolled, manager: true, teams: [home, { ...visitor, cpu: true, ownerId: null }] });
    fireEvent.click(setup().getByRole("button", { name: "Review kickoff" }));
    expect(screen.getByRole("button", { name: "Publish and open week one" })).toBeEnabled();
  });
  it("takes the coach from their actual opener to the playbook, then from locked calls to film", () => {
    const { onCoach } = mount(playing);
    expect(setup().getByRole("heading", { name: "Prepare for Rooks" })).toBeVisible();
    expect(setup().getByText("Call sheet").closest("li")).toHaveAttribute("aria-current", "step");
    fireEvent.click(setup().getByRole("button", { name: "Open coaching desk" }));
    expect(onCoach).toHaveBeenCalledOnce();
    cleanup();
    mount({ ...playing, fixtures: [{ ...game, homeReady: true }] });
    expect(setup().getByRole("heading", { name: "Your plan is locked" })).toBeVisible();
    expect(setup().getByText("Game film").closest("li")).toHaveAttribute("aria-current", "step");
    cleanup();
    const { onGame } = mount({ ...playing, fixtures: [{ ...game, status: "final" }] });
    fireEvent.click(setup().getByRole("button", { name: "Watch your game" }));
    expect(onGame).toHaveBeenCalledWith(game.id);
  });
  it("respects byes and closed coach seats; the setup rail leaves the routine weekly office", () => {
    mount({ ...playing, fixtures: [] });
    expect(setup().getByRole("heading", { name: "Bye week" })).toBeVisible();
    cleanup();
    mount({ ...playing, myTeamId: null });
    expect(screen.queryByRole("region", { name: "First season setup" })).not.toBeInTheDocument();
    expect(screen.getByText(/Coaching seats reopen next season/)).toBeVisible();
    cleanup();
    mount({ ...playing, season: { ...playing.season, week: 2 }, fixtures: [{ ...game, week: 2 }] });
    expect(screen.queryByRole("region", { name: "First season setup" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Prepare for Rooks" })).toBeVisible();
  });
  it("shows a full field to a member instead of offering enrollment past the 32-seat limit", () => {
    mount({ season, teams: Array.from({ length: 32 }, (_, i) => ({ ...home, id: "team-" + i })) });
    expect(screen.getByRole("heading", { name: "The field is full" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "Create your franchise" })).not.toBeInTheDocument();
  });
  it("reopens a guide from the archive without creating, joining, or exposing scores", async () => {
    const archive = { ...season, id: "last-year", status: "archived" as const, championId: home.id };
    const { onSeason, action } = mount({ ...enrolled, season: archive, seasons: [season, archive] }, true);
    const guide = within(screen.getByRole("dialog", { name: "First-season guide" }));
    expect(guide.queryByText(/win the title/)).not.toBeInTheDocument();
    fireEvent.click(guide.getByRole("button", { name: "Go to current season" }));
    await waitFor(() => expect(onSeason).toHaveBeenCalledWith(season.id));
    expect(action).not.toHaveBeenCalled();
  });
});
