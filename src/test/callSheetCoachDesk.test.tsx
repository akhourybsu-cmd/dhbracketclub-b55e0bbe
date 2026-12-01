import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { CoachDesk } from "@/components/callSheet/CoachDesk";
import { defaultPlan, generateRoster, starterBook } from "../../supabase/functions/_shared/call-sheet/book";

vi.mock("@/components/callSheet/PrivatePractice", () => ({ PrivatePractice: () => null }));
const inputs = { book: starterBook(), plan: defaultPlan(), roster: generateRoster("program") };
afterEach(() => {
  cleanup();
  sessionStorage.clear();
});
describe("coaching workspace", () => {
  it("authors a legal protected quick out with native keyboard-accessible inputs and saves the book revision", async () => {
    const save = vi.fn(async () => {});
    render(<CoachDesk {...inputs} onSave={save} revision="1/2/3" />);
    fireEvent.click(screen.getByRole("button", { name: "Playbook" }));
    fireEvent.click(screen.getByRole("button", { name: "Duplicate" }));
    fireEvent.change(screen.getByLabelText("Play name"), { target: { value: "Slot switch" } });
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
    fireEvent.change(screen.getByLabelText("Position room"), { target: { value: "WR" } });
    expect(screen.getByLabelText("Player name")).toHaveValue(inputs.roster.find((p) => p.position === "WR")?.name);
    expect(screen.getByLabelText("Player name")).toBeDisabled();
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
