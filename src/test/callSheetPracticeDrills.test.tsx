import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { defaultPlan, generateRoster, starterBook } from "../../supabase/functions/_shared/call-sheet/book";
import { CoachDesk } from "@/components/callSheet/CoachDesk";
import { PracticePeriods } from "@/components/callSheet/PracticePeriods";

afterEach(cleanup);

describe("weekly training", () => {
  it("uses the weekly plan and call forecast without offering a separate game", () => {
    const save = vi.fn();
    render(<CoachDesk book={starterBook()} plan={defaultPlan()} roster={generateRoster("team")}
      section="Training" onSave={save} />);
    expect(within(screen.getByRole("group", { name: "Practice periods" })).getAllByRole("button")).toHaveLength(6);
    expect(screen.queryByText("Private practice")).toBeNull();
    expect(screen.queryByLabelText("Practice seed")).toBeNull();
    expect(screen.queryByRole("button", { name: "Run install" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Sample another call" }));
    expect(screen.getByRole("heading", { name: "What would we call?" })).toBeVisible();
    expect(save).not.toHaveBeenCalled();
  });

  it("only allows repairing an incomplete practice allocation before locking", () => {
    const change = vi.fn();
    const period = { offense: 2, defense: 2, special: 1, recovery: 0 };
    const ui = render(<PracticePeriods value={period} change={change} locked />);
    const restore = screen.getByRole("button", { name: "Restore six periods" });
    expect(restore).toBeDisabled();
    ui.rerender(<PracticePeriods value={period} change={change} locked={false} />);
    fireEvent.click(restore);
    expect(change).toHaveBeenCalledWith(defaultPlan().practice);
  });

  it("can move a period into an empty unit, cancel a selection and inspect locked periods", () => {
    const change = vi.fn();
    const period = { offense: 3, defense: 2, special: 1, recovery: 0 };
    const ui = render(<PracticePeriods value={period} change={change} locked={false} />);
    const chip = screen.getByRole("button", { name: "Offense period 2 of 3" });
    fireEvent.click(chip);
    fireEvent.keyDown(chip, { key: "Escape" });
    expect(change).not.toHaveBeenCalled();
    expect(chip).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(chip);
    fireEvent.click(screen.getByRole("button", { name: "Move one offense period to Recovery" }));
    expect(change).toHaveBeenCalledTimes(1);
    expect(change).toHaveBeenCalledWith({ offense: 2, defense: 2, special: 1, recovery: 1 });
    ui.rerender(<PracticePeriods value={period} change={change} locked />);
    expect(chip).toBeDisabled();
  });
});
