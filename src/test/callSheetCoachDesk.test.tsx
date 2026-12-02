import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { CoachDesk } from "@/components/callSheet/CoachDesk";
import { defaultPlan, generateRoster, starterBook } from "../../supabase/functions/_shared/call-sheet/book";

vi.mock("@/components/callSheet/PrivatePractice", () => ({ PrivatePractice: () => null }));
const inputs = { book: starterBook(), plan: defaultPlan(), roster: generateRoster("program") };
afterEach(() => {
  cleanup();
  sessionStorage.clear();
});
describe("coaching workspace", () => {
  it("submits a confirmed 51-player scouting class immediately and once", async () => {
    const signed = inputs.roster.filter((p) => p.position === "QB" || p.position === "WR")
      .filter((p) => p.depth === 1);
    let finish!: () => void;
    const save = vi.fn<React.ComponentProps<typeof CoachDesk>["onSave"]>(
      () => new Promise<void>((resolve) => { finish = resolve; }),
    );
    const props = { ...inputs, teamId: "program", revision: "1/0/2", roster: signed, canPlan: false, onSave: save };
    const view = render(<CoachDesk {...props} section="Locker room" />);
    fireEvent.click(screen.getByRole("button", { name: "Scout players" }));
    fireEvent.click(screen.getByRole("button", { name: "Review remaining players" }));
    fireEvent.click(screen.getByRole("button", { name: "Sign 51 players" }));

    expect(save).toHaveBeenCalledTimes(1);
    const [patch, base] = save.mock.calls[0];
    expect(base).toBe("1/0/2");
    expect(patch.roster).toHaveLength(53);
    expect(patch.roster?.slice(0, 2)).toEqual(signed);
    view.rerender(<CoachDesk {...props} roster={[...signed]} section="Locker room" />);
    expect(save).toHaveBeenCalledTimes(1);
    const receipt = screen.getByRole("status", { name: "Signing update" });
    expect(receipt).toHaveAttribute("data-state", "draft");
    view.rerender(<CoachDesk {...props} roster={patch.roster!} revision="1/0/3" section="Locker room" />);
    await act(async () => { finish(); });
    expect(receipt).toHaveAttribute("data-state", "signed");
    expect(receipt).toHaveTextContent("51 players signed");
    expect(save).toHaveBeenCalledTimes(1);
  });
  it("keeps the autosave deadline when the same official roster is refreshed", async () => {
    vi.useFakeTimers();
    try {
      const save = vi.fn(async () => {});
      const props = { ...inputs, revision: "1/2/3", onSave: save };
      const view = render(<CoachDesk {...props} section="Playbook" />);
      fireEvent.click(screen.getByRole("button", { name: "Duplicate" }));
      for (let i = 0; i < 2; i++) {
        await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
        view.rerender(<CoachDesk {...props} roster={[...inputs.roster]} section="Playbook" />);
      }
      expect(save).not.toHaveBeenCalled();
      await act(async () => { await vi.advanceTimersByTimeAsync(200); });
      expect(save).toHaveBeenCalledOnce();
    } finally {
      vi.useRealTimers();
    }
  });
  it("authors a legal protected quick out with native keyboard-accessible inputs and saves the book revision", async () => {
    const save = vi.fn(async () => {});
    render(<CoachDesk {...inputs} onSave={save} revision="1/2/3" />);
    fireEvent.click(screen.getByRole("button", { name: "Playbook" }));
    fireEvent.click(screen.getByRole("button", { name: "Duplicate" }));
    fireEvent.change(screen.getByLabelText("Play name"), { target: { value: "Slot switch" } });
    const advanced = screen.getByText("Advanced settings", {selector: "summary"});
    expect(advanced.closest("details")).not.toHaveAttribute("open");
    expect(screen.getByLabelText("Route")).toBeVisible();
    advanced.focus();
    expect(advanced).toHaveFocus();
    fireEvent.click(advanced);
    expect(advanced.closest("details")).toHaveAttribute("open");
    expect(screen.getByLabelText("Read order")).toBeVisible();
    expect(screen.getByLabelText("Lateral break")).toBeVisible();
    fireEvent.change(screen.getByLabelText("Protection"), { target: { value: "6" } });
    fireEvent.change(screen.getByLabelText("Route"), { target: { value: "out" } });
    fireEvent.click(screen.getByRole("button", { name: "Save now" }));
    await waitFor(() => expect(save).toHaveBeenCalledOnce());
    const patch = save.mock.calls[0] as unknown as [{ book: typeof inputs.book }, string];
    expect(patch[1]).toBe("1/2/3");
    expect(patch[0].book.plays[patch[0].book.plays.length - 1]).toMatchObject({
      name: "Slot switch",
      protection: 6,
      revision: 1,
    });
    expect(
      patch[0].book.plays[patch[0].book.plays.length - 1]?.assignments.find((a) => a.slot === "B")?.task,
    ).toBe("protect");
  });
  it("lets a locked coach inspect every positional room while preserving the submitted roster", () => {
    render(<CoachDesk {...inputs} onSave={vi.fn()} locked />);
    fireEvent.click(screen.getByRole("button", { name: "Locker room" }));
    const receiver = inputs.roster.find((p) => p.position === "WR")!;
    fireEvent.change(screen.getByRole("searchbox", { name: "Search roster" }), { target: { value: "WR" } });
    fireEvent.click(screen.getByRole("button", { name: `Open ${receiver.name}, WR, number ${receiver.number}` }));
    expect(screen.getByRole("dialog", { name: receiver.name })).toBeVisible();
    expect(screen.queryByRole("button", { name: "Edit player" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Set lineup" })).not.toBeInTheDocument();
  });
  it("keeps a stale editor from saving over a second device until the coach chooses a resolution", () => {
    const save = vi.fn(async () => {});
    const r = render(<CoachDesk {...inputs} onSave={save} revision={1} draftKey="member-team-week" />);
    fireEvent.change(screen.getByLabelText(/Tempo/), { target: { value: 63 } });
    r.rerender(<CoachDesk {...inputs} onSave={save} revision={2} draftKey="member-team-week" />);
    expect(screen.getByRole("alert")).toHaveTextContent(/newer revision/);
    expect(screen.queryByRole("button", { name: "Save now" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Load latest revision" }));
    expect(screen.getByLabelText(/Tempo/)).toHaveValue("50");
    expect(save).not.toHaveBeenCalled();
  });
  it("recovers a tab-scoped unsaved plan after a remount", () => {
    const props = { ...inputs, onSave: vi.fn(async () => {}), revision: "1", draftKey: "club-member-team-3" };
    const first = render(<CoachDesk {...props} />);
    fireEvent.change(screen.getByLabelText(/Tempo/), { target: { value: 64 } });
    first.unmount();
    render(<CoachDesk {...props} />);
    expect(screen.getByLabelText(/Tempo/)).toHaveValue("64");
  });
});

describe("sideline controls", () => {
  it("browses diagrammed calls by family and formation without changing the saved book", async () => {
    const save = vi.fn();
    render(<CoachDesk {...inputs} locked onSave={save} />);
    fireEvent.click(screen.getByRole("button", { name: "Playbook" }));
    fireEvent.click(screen.getByRole("button", { name: "Browse plays" }));
    expect(screen.getByRole("dialog", { name: "Play index" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Starred" }));
    expect(screen.getByRole("status")).toHaveTextContent(/No starred plays/);
    fireEvent.click(screen.getByRole("button", { name: "Defense" }));
    fireEvent.change(screen.getByRole("searchbox", { name: "Search plays" }), { target: { value: "Tampa" } });
    fireEvent.click(screen.getByRole("button", { name: "Select Tampa carry" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.getByRole("group", { name: "Tampa carry assignments" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Next play" }));
    expect(screen.getByRole("group", { name: "Boundary trap assignments" })).toBeInTheDocument();
    expect(save).not.toHaveBeenCalled();
  });
  it("reassigns one practice period without leaving an invalid intermediate plan", async () => {
    const save = vi.fn(async () => {});
    render(<CoachDesk {...inputs} onSave={save} />);
    fireEvent.click(screen.getByRole("button", { name: "Practice" }));
    fireEvent.click(screen.getByRole("button", { name: "Offense · 2 periods" }));
    expect(screen.queryByRole("button", { name: "Save now" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Move one offense period to Recovery" }));
    fireEvent.click(screen.getByRole("button", { name: "Save now" }));
    await waitFor(() =>
      expect(save).toHaveBeenCalledWith(
        expect.objectContaining({
          plan: expect.objectContaining({ practice: { offense: 1, defense: 2, special: 1, recovery: 2 } }),
        }),
        undefined,
      ),
    );
  });
  it("reorders the opening script using its visible numbered slots", async () => {
    const save = vi.fn(async () => {});
    render(<CoachDesk {...inputs} onSave={save} />);
    fireEvent.click(screen.getByRole("button", { name: "Move script entry 2 up" }));
    fireEvent.click(screen.getByRole("button", { name: "Save now" }));
    await waitFor(() =>
      expect(save).toHaveBeenCalledWith(
        expect.objectContaining({
          plan: expect.objectContaining({ openingScript: ["quick-outs", "inside-zone"] }),
        }),
        undefined,
      ),
    );
  });
});

describe("franchise drafts between matchups", () => {
  const franchiseDraftKey = "club:member:season:program";
  const week = (n: number) => franchiseDraftKey + ":" + n;
  it("recovers unsaved team edits through rollover while leaving last week's call sheet behind", async () => {
    const save = vi.fn(async () => {}),
      props = { ...inputs, onSave: save, franchiseDraftKey, revision: "4/7/2" };
    const first = render(<CoachDesk {...props} key={week(1)} draftKey={week(1)} />);
    fireEvent.change(screen.getByLabelText(/Tempo/), { target: { value: 68 } });
    fireEvent.click(screen.getByRole("button", { name: "Playbook" }));
    fireEvent.change(screen.getByLabelText("Play name"), { target: { value: "Traveling call" } });
    fireEvent.click(screen.getByRole("button", { name: "Locker room" }));
    const starter = inputs.roster[0];
    fireEvent.click(screen.getByRole("button", {name: `Open ${starter.name}, QB, number ${starter.number}`}));
    fireEvent.click(screen.getByRole("button", {name: "Edit player"}));
    fireEvent.change(screen.getByLabelText("Player name"), { target: { value: "Traveling starter" } });
    fireEvent.click(screen.getByRole("button", {name: "Apply changes"}));
    first.rerender(<CoachDesk {...props} key={week(2)} draftKey={week(2)} revision="4/0/2" />);
    expect(screen.getByLabelText(/Tempo/)).toHaveValue("50");
    fireEvent.click(screen.getByRole("button", { name: "Playbook" }));
    expect(screen.getByLabelText("Play name")).toHaveValue("Traveling call");
    fireEvent.click(screen.getByRole("button", { name: "Locker room" }));
    expect(screen.getByRole("button", { name: /^Open Traveling starter, QB/ })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Save now" }));
    await waitFor(() => expect(save).toHaveBeenCalledOnce());
    const [patch, token] = save.mock.calls[0] as unknown as [Record<string, unknown>, string];
    expect(Object.keys(patch).sort()).toEqual(["book", "roster"]);
    expect(token).toBe("4/0/2");
  });
  it("migrates old week-keyed franchise edits on a bye and requires review when the playbook changed elsewhere", () => {
    const b = starterBook();
    b.plays.find((p) => p.id === "quick-outs")!.name = "Legacy install";
    const roster = generateRoster("program");
    roster[0].name = "Keep this player";
    sessionStorage.setItem(
      "csf.draft." + week(1),
      JSON.stringify({ revision: "1/5/3", patch: { book: b, roster, plan: { ...defaultPlan(), tempo: 75 } } }),
    );
    const foreign = "csf.draft.club:other:season:program:1";
    sessionStorage.setItem(foreign, "unrelated");
    render(
      <CoachDesk
        {...inputs}
        onSave={vi.fn()}
        franchiseDraftKey={franchiseDraftKey}
        draftKey={week(2)}
        revision="2/0/3"
        canPlan={false}
      />,
    );
    expect(screen.getByLabelText("Play name")).toHaveValue("Legacy install");
    expect(screen.getByRole("alert")).toHaveTextContent(/newer revision/);
    expect(screen.queryByRole("button", { name: "Save now" })).not.toBeInTheDocument();
    expect(sessionStorage.getItem(foreign)).toBe("unrelated");
    fireEvent.click(screen.getByRole("button", { name: "Load latest revision" }));
    expect(screen.getByLabelText("Play name")).toHaveValue("Quick outs");
    fireEvent.click(screen.getByRole("button", { name: "Locker room" }));
    expect(screen.getByRole("button", { name: /^Open Keep this player, QB/ })).toBeVisible();
    expect(sessionStorage.getItem("csf.draft." + week(1))).toBeNull();
  });
  it("preserves team changes while a sheet is locked and recognizes an acknowledgement after remount", async () => {
    const save = vi.fn(async () => {}),
      b = starterBook();
    b.plays.find((p) => p.id === "quick-outs")!.name = "Acknowledged";
    sessionStorage.setItem("csf.draft." + week(1), JSON.stringify({ revision: "1/7/0", patch: { book: b } }));
    render(
      <CoachDesk
        {...inputs}
        book={structuredClone(b)}
        onSave={save}
        franchiseDraftKey={franchiseDraftKey}
        draftKey={week(2)}
        revision="2/0/0"
        canPlan={false}
      />,
    );
    await waitFor(() => expect(screen.queryByText(/Unsaved changes/)).not.toBeInTheDocument());
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Play name")).toHaveValue("Acknowledged");
    expect(save).not.toHaveBeenCalled();
  });
});
