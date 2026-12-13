import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CoachDesk } from "@/components/callSheet/CoachDesk";
import { defaultPlan, generateRoster, starterBook } from "../../supabase/functions/_shared/call-sheet/book";

vi.mock("@/components/callSheet/PrivatePractice", () => ({ PrivatePractice: () => null }));
const book = starterBook();
const inputs = { book, plan: defaultPlan(), roster: generateRoster("caller") };
function category(name: string) {
  return within(screen.getByRole("group", { name: "Call categories" })).getByRole("button", { name });
}
const current = () => screen.getByRole("button", { name: "Browse plays" });
afterEach(() => {
  cleanup();
  sessionStorage.clear();
});

describe("categorised play calling", () => {
  it("edits a route from the field and stages that play on the call sheet only when asked", async () => {
    const save = vi.fn(async () => {});
    render(<CoachDesk {...inputs} onSave={save} />);
    fireEvent.click(screen.getByRole("button", { name: "Playbook" }));
    fireEvent.click(screen.getByRole("button", { name: "S run corner" }));
    fireEvent.click(screen.getByRole("button", { name: "Trace call" }));
    expect(screen.getByRole("button", { name: "S run corner" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Open in call sheet" }));
    expect(current()).toHaveTextContent("S · corner");
    expect(save).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Add to opening script" }));
    fireEvent.click(screen.getByRole("button", { name: "Save now" }));
    await waitFor(() => expect(save).toHaveBeenCalledWith(expect.objectContaining({
      book: expect.objectContaining({ plays: expect.arrayContaining([
        expect.objectContaining({ id: "quick-outs", assignments: expect.arrayContaining([
          expect.objectContaining({ slot: "S", task: "corner" }),
        ]) }),
      ]) }),
      plan: expect.objectContaining({ openingScript: [...inputs.plan.openingScript, "quick-outs"] }),
    }), undefined));
  });

  it("remembers each category's last call and pages only through that category", () => {
    const save = vi.fn();
    render(<CoachDesk {...inputs} onSave={save} />);
    fireEvent.click(screen.getByRole("button", { name: "Playbook" }));
    const runs = book.plays.filter((play) => play.kind === "run");
    fireEvent.click(category("Run"));
    expect(current()).toHaveTextContent(runs[0].name);
    fireEvent.click(screen.getByRole("button", { name: "Previous play" }));
    expect(current()).toHaveTextContent(runs[runs.length - 1].name);
    fireEvent.click(category("Pass"));
    expect(current()).toHaveTextContent("Quick outs");
    fireEvent.click(category("Run"));
    expect(current()).toHaveTextContent(runs[runs.length - 1].name);
    expect(screen.queryByRole("button", { name: "Save now" })).toBeNull();
    expect(save).not.toHaveBeenCalled();
  });

  it("pages from the focused call window without opening the library or editing the draft", () => {
    const save = vi.fn();
    render(<CoachDesk {...inputs} onSave={save} />);
    fireEvent.click(category("Pass"));
    const passes = book.plays.filter((p) => p.kind === "pass");
    const picker = current();
    picker.focus();
    fireEvent.keyDown(picker, { key: "ArrowRight" });
    expect(picker).toHaveFocus();
    expect(picker).toHaveTextContent(passes[1].name);
    const primary = passes[1].assignments.find((a) => a.read === 1)!;
    expect(picker).toHaveTextContent(primary.slot + " · " + primary.task);
    fireEvent.keyDown(picker, { key: "ArrowLeft" });
    expect(picker).toHaveTextContent(passes[0].name);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(save).not.toHaveBeenCalled();
  });

  it("adds the exact selected pass to the script and the selected defense to its weekly rule", async () => {
    const save = vi.fn(async () => {});
    render(<CoachDesk {...inputs} onSave={save} />);
    fireEvent.click(category("Pass"));
    fireEvent.click(current());
    const dialog = within(screen.getByRole("dialog", { name: "Play index" }));
    expect(dialog.getByRole("button", { name: "Pass" })).toHaveAttribute("aria-pressed", "true");
    expect(dialog.queryByRole("button", { name: "Select Inside zone" })).toBeNull();
    fireEvent.click(dialog.getByRole("button", { name: "Select Mesh cross" }));
    fireEvent.click(screen.getByRole("button", { name: "Add to opening script" }));
    fireEvent.click(category("Defense"));
    expect(screen.queryByRole("button", { name: "Add to opening script" })).toBeNull();
    fireEvent.change(screen.getByLabelText("When"), { target: { value: "spreadLook" } });
    fireEvent.click(screen.getByRole("button", { name: "Add priority rule" }));
    fireEvent.click(screen.getByRole("button", { name: "Save now" }));
    await waitFor(() =>
      expect(save).toHaveBeenCalledWith(
        {
          plan: {
            ...inputs.plan,
            openingScript: [...inputs.plan.openingScript, "mesh"],
            rules: [{ unit: "defense", situation: "spreadLook", playId: "one-robber" }],
          },
        },
        undefined,
      ),
    );
  });

  it("lets a locked coach browse while protecting every weekly installation", () => {
    const save = vi.fn();
    render(<CoachDesk {...inputs} locked onSave={save} />);
    fireEvent.click(category("Pass"));
    expect(screen.getByRole("button", { name: "Add to opening script" })).toBeDisabled();
    fireEvent.click(category("Defense"));
    expect(current()).toHaveTextContent("One robber");
    expect(screen.getByRole("button", { name: "Add priority rule" })).toBeDisabled();
    expect(save).not.toHaveBeenCalled();
  });
});
