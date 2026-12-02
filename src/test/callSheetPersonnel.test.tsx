import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { PersonnelDesk } from "@/components/callSheet/PersonnelDesk";
import { loadPersonnel, personnelAction, type PersonnelData } from "@/lib/callSheet/personnel";
import type { LeagueState } from "@/lib/callSheet/api";
import { generateRoster, starterBook } from "../../supabase/functions/_shared/call-sheet/book";
vi.mock("@/lib/callSheet/personnel", () => ({ loadPersonnel: vi.fn(), personnelAction: vi.fn() }));
vi.mock("@/lib/callSheet/api", () => ({ leagueAction: vi.fn() }));
const book = starterBook(),
  roster = generateRoster("coach");
const state = {
  manager: false,
  myTeamId: "coach",
  season: {
    id: "fall",
    number: 1,
    name: "Fall",
    week: 2,
    status: "active",
    regularWeeks: 6,
    championId: null,
    deadlineHours: 0,
  },
  seasons: [],
  teams: [],
  fixtures: [],
  standings: [],
  roster: { revision: 1, data: roster },
  book: { revision: 2, data: book },
  plan: null,
} satisfies LeagueState;
const incoming = { ...book.plays[0], id: "shared-456", name: "Cloud run", revision: 1 };
const data: PersonnelData = {
  templates: [{ id: "copy", name: "Cloud run", play: incoming, teamId: "other" }],
  freeAgents: [
    {
      id: "athlete",
      name: "Cal Mercer",
      number: 10,
      position: "QB",
      ratings: roster[0].ratings,
      available: true,
      claimedBy: null,
    },
  ],
  claims: [],
  allowance: 1,
};
beforeEach(() => {
  vi.mocked(loadPersonnel).mockResolvedValue(data);
  vi.mocked(personnelAction).mockResolvedValue(undefined);
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
function mount(opts: Partial<React.ComponentProps<typeof PersonnelDesk>> = {}) {
  const onImport = vi.fn().mockResolvedValue(undefined),
    onNotice = vi.fn(),
    query = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={query}>
      <PersonnelDesk
        {...{ club: "club", member: "member", state, book, roster, locked: false, onImport, onNotice, ...opts }}
      />
    </QueryClientProvider>,
  );
  return { onImport, onNotice };
}
describe("football operations", () => {
  it("fetches a club and season on demand and privately imports an independent copy", async () => {
    const { onImport } = mount();
    expect(loadPersonnel).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Club templates" }));
    fireEvent.click(await screen.findByRole("button", { name: "Import private copy" }));
    await waitFor(() => expect(onImport).toHaveBeenCalledOnce());
    expect(onImport.mock.calls[0][0]).toMatchObject({ name: "Cloud run", favorite: false, revision: 1 });
    expect(onImport.mock.calls[0][0].id).not.toBe(incoming.id);
    expect(vi.mocked(loadPersonnel).mock.calls[0].slice(0, 2)).toEqual(["club", "fall"]);
  });
  it("asks before committing a conditional waiver release and records the exact same-position slot", async () => {
    mount();
    fireEvent.click(screen.getByRole("button", { name: "Waivers" }));
    fireEvent.click(await screen.findByRole("button", { name: "Claim player" }));
    expect(personnelAction).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Confirm claim" }));
    await waitFor(() =>
      expect(personnelAction).toHaveBeenCalledWith("club", "fall", {
        action: "claim",
        data: { candidateId: "athlete", slotId: "coach-2" },
      }),
    );
  });
  it("refuses template publication when the coaching desk is locked or has an unsaved edit", async () => {
    mount({ locked: true });
    fireEvent.click(screen.getByRole("button", { name: "Club templates" }));
    fireEvent.change(await screen.findByLabelText("Public template name"), { target: { value: "Motion read" } });
    expect(screen.getByRole("button", { name: "Publish to club" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Import private copy" })).toBeDisabled();
  });
  it("only allows a namesake waiver claim when the conflicting player would be released", async () => {
    mount({ roster: roster.map((p, i) => i === 0 ? { ...p, name: "CAL   MERCER" } : p) });
    fireEvent.click(screen.getByRole("button", { name: "Waivers" }));
    expect(await screen.findByRole("button", { name: "Claim player" })).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent("Cal Mercer");
    fireEvent.change(screen.getByLabelText("Player to release on a successful claim"), { target: { value: roster[0].id } });
    expect(screen.getByRole("button", { name: "Claim player" })).toBeEnabled();
  });
});
