import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { LeagueOffice } from "@/components/callSheet/LeagueOffice";
import { SeasonRecords } from "@/components/callSheet/SeasonRecords";
import { jerseyInk } from "@/lib/callSheet/crest";
import { decodeCrest, encodeCrest } from "../../supabase/functions/csf-crest/png";
import { checkPng, fitCrest } from "../../supabase/functions/csf-crest/normalize";
import type { Fixture, LeagueState, Team } from "@/lib/callSheet/api";

afterEach(cleanup);
const teams: Team[] = ["Pilots", "Rooks", "Lynx"].map((name, i) => ({
  id: "team" + i,
  ownerId: "u" + i,
  city: "Inlet",
  name,
  abbr: "T" + i,
  color: "#264753",
  awayColor: "#ffffff",
  crest: "wing",
  cpu: false,
  readiness: { ready: true, rosterReady: true, bookReady: true },
  stadium: "Field " + i,
}));
const season = {
  id: "season",
  number: 1,
  status: "enrollment" as const,
  name: "Winter",
  week: 0,
  regularWeeks: 6,
  championId: null,
  deadlineHours: 0,
};
const base: LeagueState = {
  season,
  seasons: [season],
  teams,
  standings: [],
  myTeamId: null,
  fixtures: [],
  manager: false,
  book: null,
  roster: null,
  plan: null,
};
const fixture: Fixture = {
  id: "game",
  week: 1,
  stage: "regular",
  homeId: "team0",
  awayId: "team1",
  status: "scheduled",
  homeReady: true,
  awayReady: false,
  homeScore: null,
  awayScore: null,
  forfeit: false,
};
function mount(changes: Partial<LeagueState>, action = vi.fn().mockResolvedValue(undefined)) {
  const onGame = vi.fn(),
    onCoach = vi.fn(),
    onSeason = vi.fn();
  render(
    <LeagueOffice state={{ ...base, ...changes }} {...{ action, onGame, onCoach, onSeason }} busy={false} />,
  );
  return { action, onGame, onCoach, onSeason };
}
describe("Call Sheet league office", () => {
  it("lets a commissioner open enrollment with a disclosed window; spectators cannot create a season", async () => {
    const { action } = mount({ manager: true, season: null, seasons: [] });
    fireEvent.click(screen.getByRole("button", { name: "Open a season" }));
    fireEvent.change(screen.getByLabelText("Season name"), { target: { value: "Harbor Cup" } });
    fireEvent.click(screen.getByRole("button", { name: "3 days" }));
    fireEvent.click(screen.getByRole("button", { name: "Open enrollment" }));
    await waitFor(() =>
      expect(action).toHaveBeenCalledWith("createSeason", { name: "Harbor Cup", deadlineHours: 72 }),
    );
    cleanup();
    mount({ season: null });
    expect(screen.queryByRole("button", { name: "Open a season" })).not.toBeInTheDocument();
  });
  it("enters original franchise colors and initials, with undo and a small-size crest preview", async () => {
    const { action } = mount({ teams: [] });
    fireEvent.click(screen.getByRole("button", { name: "Create your franchise" }));
    const d = within(screen.getByRole("dialog"));
    expect(d.getByRole("button", { name: "Enter franchise" })).toBeDisabled();
    for (const [label, value] of [
      ["City or locality", "Eastport"],
      ["Team nickname", "Owls"],
      ["Scoreboard initials", "epo"],
      ["Home ground", "Clay Field"],
    ])
      fireEvent.change(d.getByLabelText(label), { target: { value } });
    fireEvent.click(d.getByRole("button", { name: "Crest" }));
    fireEvent.click(d.getByRole("button", { name: "bolt crest" }));
    fireEvent.click(d.getByRole("button", { name: "Undo design" }));
    expect(d.getByRole("button", { name: "wing crest" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(d.getByRole("button", { name: "Enter franchise" }));
    await waitFor(() =>
      expect(action).toHaveBeenCalledWith(
        "join",
        expect.objectContaining({
          seasonId: "season",
          city: "Eastport",
          name: "Owls",
          abbr: "EPO",
          crest: "wing",
          stadium: "Clay Field",
        }),
      ),
    );
  });
  it("keeps franchise details when moving between studio panels before enrollment", async () => {
    mount({ teams: [] });
    fireEvent.click(screen.getByRole("button", { name: "Create your franchise" }));
    const dialog = within(screen.getByRole("dialog"));
    fireEvent.change(dialog.getByLabelText("City or locality"), { target: { value: "Little Creek" } });
    fireEvent.click(dialog.getByRole("button", { name: "Uniform" }));
    expect(dialog.getByLabelText("Home uniform", { selector: "input" })).toBeVisible();
    fireEvent.click(dialog.getByRole("button", { name: "outline" }));
    fireEvent.click(dialog.getByRole("button", { name: "Complete team identity" }));
    expect(dialog.getByLabelText("City or locality")).toHaveValue("Little Creek");
    fireEvent.click(dialog.getByRole("button", { name: "Uniform" }));
    expect(dialog.getByRole("button", { name: "outline" })).toHaveAttribute("aria-pressed", "true");
  });
  it("jumps across a long schedule and marks only settled weeks", () => {
    const fixtures = Array.from({ length: 12 }, (_, i) => ({ ...fixture, id: "g" + i, week: i + 1 }));
    mount({ season: { ...season, status: "active", week: 6 }, fixtures, myTeamId: teams[0].id });
    const rail = screen.getByRole("group", { name: "Jump to week" });
    expect(within(rail).getAllByRole("button")).toHaveLength(5);
    expect(screen.getByRole("meter", { name: "Settled weeks" })).toHaveAttribute("aria-valuenow", "5");
    fireEvent.click(within(rail).getByRole("button", { name: "Show week 8" }));
    expect(screen.getByRole("heading", { name: "Week 8" })).toBeVisible();
    expect(screen.getByRole("img", { name: "Inlet Rooks at Inlet Pilots" })).toBeVisible();
  });
  it("covers playoff opponents and scores separately for spectators", () => {
    mount({
      season: { ...season, status: "archived", week: 7 },
      fixtures: [{ ...fixture, week: 7, stage: "final", status: "final", homeScore: 37, awayScore: 19 }],
    });
    const schedule = within(screen.getByRole("region", { name: "Fixture schedule" }));
    expect(schedule.queryByText("Inlet Pilots")).not.toBeInTheDocument();
    fireEvent.click(schedule.getByRole("button", { name: "Reveal matchup" }));
    expect(schedule.getByText("Inlet Pilots")).toBeVisible();
    expect(schedule.queryByText("37")).not.toBeInTheDocument();
  });
  it("re-covers revealed playoff pairings across weeks when global score hiding is restored", () => {
    const state: LeagueState = {
      ...base,
      season: { ...season, status: "archived", week: 8 },
      fixtures: [
        {
          ...fixture,
          id: "semi",
          week: 7,
          stage: "semifinal",
          status: "final",
          homeScore: 37,
          awayScore: 19,
        },
        {
          ...fixture,
          id: "championship",
          week: 8,
          stage: "final",
          status: "final",
          homeScore: 24,
          awayScore: 21,
        },
      ],
    };
    const props = { state, action: vi.fn(), busy: false, onCoach: vi.fn(), onGame: vi.fn() };
    const { rerender } = render(<LeagueOffice {...props} hideScores />);
    const schedule = within(screen.getByRole("region", { name: "Fixture schedule" }));
    fireEvent.click(schedule.getByRole("button", { name: "Reveal matchup" }));
    fireEvent.click(schedule.getByRole("button", { name: "Previous week" }));
    fireEvent.click(schedule.getByRole("button", { name: "Reveal matchup" }));
    expect(schedule.getByText("Inlet Pilots")).toBeVisible();
    rerender(<LeagueOffice {...props} hideScores={false} />);
    expect(schedule.getByText("37")).toBeVisible();
    rerender(<LeagueOffice {...props} hideScores />);
    expect(schedule.getByRole("heading", { name: "Semifinals" })).toBeVisible();
    expect(schedule.queryByText("Inlet Pilots")).not.toBeInTheDocument();
    expect(schedule.queryByText("37")).not.toBeInTheDocument();
    fireEvent.click(schedule.getByRole("button", { name: "Next week" }));
    expect(schedule.getByRole("heading", { name: "Championship" })).toBeVisible();
    expect(schedule.getByRole("button", { name: "Reveal matchup" })).toBeVisible();
  });
  it("returns a member's existing franchise and keeps retryable failures visible", async () => {
    const { action } = mount(
      { returningTeam: teams[0] },
      vi.fn().mockRejectedValueOnce(new Error("League paused")).mockResolvedValue(undefined),
    );
    fireEvent.click(screen.getByRole("button", { name: "Return with Pilots" }));
    fireEvent.click(screen.getByRole("button", { name: "Enter this season" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("League paused");
    fireEvent.click(screen.getByRole("button", { name: "Enter this season" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(action).toHaveBeenCalledWith("join", { seasonId: "season" });
  });
  it("shows the actual preview week, rotating byes and confirms schedule publication", async () => {
    const { action } = mount({
      manager: true,
      fixtures: [
        { ...fixture, status: "preview" },
        { ...fixture, id: "g2", week: 2, status: "preview", homeId: "team2" },
      ],
    });
    expect(screen.getByText("Inlet Lynx")).toBeVisible();
    expect(screen.getByText("· Bye")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Next week" }));
    expect(screen.getByRole("heading", { name: "Week 2" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Manage league" }));
    fireEvent.click(screen.getByRole("button", { name: "Publish season" }));
    expect(action).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Publish and open week one" }));
    await waitFor(() => expect(action).toHaveBeenCalledWith("start", { seasonId: "season" }));
  });
  it("lists every franchise and its missing requirements before allowing publication", () => {
    const { action } = mount({
      manager: true,
      myTeamId: teams[0].id,
      teams: [
        teams[0],
        { ...teams[1], readiness: { ready: false, rosterReady: true, bookReady: false } },
        { ...teams[2], readiness: { ready: false, rosterReady: false, bookReady: false } },
      ],
    });
    fireEvent.click(screen.getByRole("button", { name: "Review kickoff" }));
    const review = within(screen.getByRole("region", { name: "Franchise readiness" }));
    expect(review.getByRole("heading")).toHaveTextContent("1/3 ready");
    const names = ["Inlet Pilots", "Inlet Rooks", "Inlet Lynx"];
    const statuses = ["Ready for kickoff", "Playbook incomplete", "Roster and playbook incomplete"];
    const rows = review.getAllByRole("listitem");
    expect(rows).toHaveLength(3);
    rows.forEach((row, index) => {
      expect(row).toHaveTextContent(names[index]);
      expect(row).toHaveTextContent(statuses[index]);
    });
    const publish = screen.getByRole("button", { name: "Publish and open week one" });
    expect(publish).toBeDisabled();
    fireEvent.click(publish);
    expect(action).not.toHaveBeenCalled();
  });
  it("allows a two-team season with one CPU and confirms withdrawal before changing enrollment", async () => {
    const { action } = mount({
      manager: true,
      myTeamId: teams[0].id,
      teams: [teams[0], { ...teams[1], cpu: true, ownerId: null }],
    });
    expect(screen.getByRole("button", { name: "Review kickoff" })).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "Manage league" }));
    expect(screen.getByRole("button", { name: "Publish season" })).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "Withdraw this season" }));
    expect(action).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Confirm withdrawal" }));
    await waitFor(() => expect(action).toHaveBeenCalledWith("leaveEnrollment", { seasonId: "season" }));
  });
  it("opens the coach's committed live broadcast and offers a manager safe job recovery", async () => {
    const { action, onGame } = mount({
      manager: true,
      myTeamId: teams[0].id,
      season: { ...season, status: "active", week: 1 },
      fixtures: [
        {
          ...fixture,
          status: "queued",
          progress: { quarter: 2, drives: 4 },
          job: { chunks: 4, quarter: 2, failures: 1, retryAt: "2099-02-01T00:00:00Z", leaseUntil: null },
        },
      ],
    });
    const open = screen.getAllByRole("button", { name: "Watch live film" })[0];
    fireEvent.click(open);
    expect(onGame).toHaveBeenCalledWith("game");
    fireEvent.click(screen.getByRole("button", { name: "Manage league" }));
    fireEvent.click(screen.getByRole("button", { name: "Resume from last drive" }));
    await waitFor(() => expect(action).toHaveBeenCalledWith("recover", { fixtureId: "game" }));
  });
  it("protects standings and unpublished film while keeping disclosed completed broadcasts available", () => {
    const { onGame } = mount({
      season: { ...season, status: "active", week: 1 },
      fixtures: [{ ...fixture, status: "final", homeScore: null, awayScore: null }],
      standings: teams.map((t, i) => ({
        teamId: t.id,
        wins: 3 - i,
        losses: i,
        ties: 0,
        pf: 4,
        pa: 2,
        rank: i + 1,
      })),
    });
    expect(screen.queryByRole("button", { name: "Watch broadcast" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Standings" }));
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Reveal standings" }));
    expect(screen.getByRole("table")).toBeVisible();
    expect(onGame).not.toHaveBeenCalled();
    cleanup();
    const result = mount({
      season: { ...season, status: "active", week: 1 },
      fixtures: [{ ...fixture, status: "final", homeScore: 17, awayScore: 10 }],
    });
    expect(screen.queryByText("17")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Watch broadcast" }));
    expect(result.onGame).toHaveBeenCalledWith("game");
  });
  it.each([
    ["regular", "Both teams receive a tie in the standings."],
    ["final", "The higher regular-season seed advances without a game."],
  ] as const)(
    "requires a reason and explains the double absence ruling for a %s game",
    async (stage, rule) => {
      const { action } = mount({
        manager: true,
        season: { ...season, status: "active", week: 1 },
        fixtures: [{ ...fixture, stage, homeReady: false, canResolveDoubleAbsence: true }],
      });
      fireEvent.click(screen.getByRole("button", { name: "Manage league" }));
      fireEvent.click(screen.getByRole("button", { name: "Resolve double absence" }));
      const dialog = within(screen.getByRole("dialog", { name: "Resolve a double absence?" }));
      expect(dialog.getByText(/No points or player statistics/)).toHaveTextContent(rule);
      expect(dialog.getByText("Inlet Pilots vs. Inlet Rooks")).toBeVisible();
      const confirm = dialog.getByRole("button", { name: "Confirm double absence" });
      expect(confirm).toBeDisabled();
      fireEvent.change(dialog.getByLabelText("Reason for the league record"), {
        target: { value: "Window expired for both teams" },
      });
      fireEvent.click(confirm);
      await waitFor(() =>
        expect(action).toHaveBeenCalledWith("resolveDoubleAbsence", {
          fixtureId: "game",
          seasonId: "season",
          reason: "Window expired for both teams",
        }),
      );
    },
  );
  it.each([
    ["regular", null, "Administrative tie"],
    ["final", "team1", "T1 advances by seed"],
  ] as const)("shows the %s administrative outcome without a score or film", (stage, winnerId, label) => {
    mount({
      season: { ...season, status: "active", week: 1 },
      myTeamId: "team0",
      fixtures: [{ ...fixture, stage, winnerId, status: "final", forfeit: true, doubleAbsence: true }],
    });
    expect(screen.getByText(label)).toBeInTheDocument();
    expect(
      screen.getByText(
        winnerId ? "Inlet Rooks advances as the higher seed." : "Both teams receive a tie in the standings.",
      ),
    ).toBeVisible();
    expect(screen.queryByRole("button", { name: /^(watch|resume)\b/i })).not.toBeInTheDocument();
    expect(screen.queryByText("Scores hidden")).not.toBeInTheDocument();
  });

  it("presents large rivalry lists from the selected franchise’s perspective", () => {
    const client = new QueryClient();
    const franchises = [...teams, { ...teams[0], id: "team3", name: "Foxes", abbr: "T3" }];
    const rivalries = franchises.flatMap((home, index) =>
      franchises.slice(index + 1).map((away) => ({
        home: home.id, away: away.id, homeWins: 1, awayWins: 3, ties: 0,
      })),
    );
    client.setQueryData(["call-sheet", "club", "coach", "records", season.id, season.week, season.status], {
      awards: [], rivalries,
    });
    render(
      <QueryClientProvider client={client}>
        <SeasonRecords club="club" member="coach" expanded state={{ ...base, teams: franchises, myTeamId: "team3" }} />
      </QueryClientProvider>,
    );
    const focus = screen.getByLabelText("Head to head franchise");
    expect(focus).toHaveValue("team3");
    expect(screen.getAllByText("3–1")).toHaveLength(3);
    expect(screen.queryByText("1–3")).toBeNull();
    fireEvent.change(focus, { target: { value: "team0" } });
    expect(screen.getAllByText("1–3")).toHaveLength(3);
    expect(screen.queryByText("3–1")).toBeNull();
  });

  it("keeps both absence rulings in the weekly digest and opens film only for played games", async () => {
    const client = new QueryClient();
    const onOpen = vi.fn();
    const current = { ...season, status: "active" as const, week: 8 };
    client.setQueryData(
      ["call-sheet", "club", "coach", "records", current.id, current.week, current.status],
      {
        awards: [],
        rivalries: [],
      },
    );
    const settled = {
      homeId: "team0",
      awayId: "team1",
      homeScore: null,
      awayScore: null,
      forfeit: true,
      doubleAbsence: true,
    };
    const state: LeagueState = {
      ...base,
      season: current,
      digests: [
        { week: 7, data: { standings: [], games: [{ ...settled, fixtureId: "semi", winnerId: "team1" }] } },
        { week: 6, data: { standings: [], games: [{ ...settled, fixtureId: "tie", winnerId: null }] } },
        {
          week: 5,
          data: {
            standings: [],
            games: [
              {
                fixtureId: "played",
                homeId: "team0",
                awayId: "team1",
                homeScore: 17,
                awayScore: 10,
                forfeit: false,
              },
            ],
          },
        },
      ],
    };
    render(
      <QueryClientProvider client={client}>
        <SeasonRecords club="club" member="coach" state={state} onOpen={onOpen} />
      </QueryClientProvider>,
    );
    fireEvent.click(screen.getByText("Season leaders & rivalries"));
    const week = await screen.findByLabelText("Digest week");
    expect(screen.getByText(/T1 advances by seed/)).toBeVisible();
    expect(screen.queryByRole("button", { name: /film/i })).not.toBeInTheDocument();
    fireEvent.change(week, { target: { value: "6" } });
    expect(screen.getByText(/Administrative tie/)).toBeVisible();
    expect(screen.queryByRole("button", { name: /film/i })).not.toBeInTheDocument();
    fireEvent.change(week, { target: { value: "5" } });
    fireEvent.click(screen.getByRole("button", { name: /10 – 17 · Film/ }));
    expect(onOpen).toHaveBeenCalledWith("played", 1);
  });

  it("shows only permitted absence actions and records the affected team and reason", async () => {
    const { action } = mount({
      manager: true,
      season: { ...season, status: "active", week: 1 },
      fixtures: [{ ...fixture, canCaretakeAway: true }],
    });
    fireEvent.click(screen.getByRole("button", { name: "Manage league" }));
    expect(screen.queryByRole("button", { name: "Record forfeit" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Resolve double absence" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Apply fallback" }));
    const confirm = screen.getByRole("button", { name: "Lock fallback plan" });
    expect(confirm).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Reason for the league record"), {
      target: { value: "Coach left the club" },
    });
    fireEvent.click(confirm);
    await waitFor(() =>
      expect(action).toHaveBeenCalledWith("caretaker", {
        fixtureId: "game",
        teamId: "team1",
        seasonId: "season",
        reason: "Coach left the club",
      }),
    );
  });
});
describe("franchise images", () => {
  it("chooses readable ink for dark and bright uniforms", () => {
    expect(jerseyInk("#151617")).toBe("#fff");
    expect(jerseyInk("#f3ffdc")).toBe("#101521");
  });
  it("decodes independently encoded pixels, removes metadata from public images and rejects corruption", () => {
    const original = Uint8Array.from(
      atob(
        "iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAAFHRFWHRhcnRpc3QAZmllbGQgbGlicmFyecopcIUAAABCSURBVHic7dGhDQAwEIBASD6//8btFq3B4RAnwOAZZND3vR4QUHjfw/6bgw77b04EEUQQQQQRRBBBBBFEEEEEESAXrh9bwA1ikVQAAAAASUVORK5CYII=",
      ),
      (c) => c.charCodeAt(0),
    );
    const image = decodeCrest(original);
    expect(image.width).toBe(32);
    expect(image.height).toBe(32);
    for (let y = 0; y < 32; y++)
      for (let x = 0; x < 32; x++) {
        const i = (y * 32 + x) * 4;
        expect(Array.from(image.data.slice(i, i + 4))).toEqual([4 * x, 6 * y, x + y, (x + y) % 3 ? 255 : 0]);
      }
    const fresh = encodeCrest(image.data, 32, 32);
    expect(new TextDecoder().decode(fresh)).not.toContain("field library");
    expect(decodeCrest(fresh).data).toEqual(image.data);
    const corrupt = original.slice();
    corrupt[corrupt.length - 12] ^= 1;
    expect(() => decodeCrest(corrupt)).toThrow();
  });
  it("bounds PNG dimensions and payload prior to decoding", () => {
    const b = new Uint8Array(33);
    b.set([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82]);
    const v = new DataView(b.buffer);
    v.setUint32(16, 32);
    v.setUint32(20, 512);
    b[24] = 8;
    b[25] = 6;
    expect(() => checkPng(b)).not.toThrow();
    v.setUint32(16, 300000);
    expect(() => checkPng(b)).toThrow();
    expect(() => checkPng(new Uint8Array(600000))).toThrow();
    b[0] = 23;
    expect(() => checkPng(b)).toThrow();
  });
  it("centers non-square images without distorting the crest and retains transparency", () => {
    const out = fitCrest(Uint8Array.from([255, 0, 0, 255, 0, 0, 0, 0]), 2, 1, 4);
    expect(out).toHaveLength(64);
    expect(Array.from(out.slice(0, 16))).toEqual(Array(16).fill(0));
    expect(Array.from(out.slice(16, 20))).toEqual([255, 0, 0, 255]);
    expect(out[31]).toBe(0);
  });
});
