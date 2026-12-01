import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FranchiseEditor } from "@/components/callSheet/FranchiseEditor";

afterEach(cleanup);

function type(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label, { selector: "input" }), { target: { value } });
}

describe("first franchise setup", () => {
  it("takes a named team through crest and uniform, then enrolls the design the coach reviewed", async () => {
    const save = vi.fn().mockResolvedValue(undefined);
    render(<FranchiseEditor busy={false} cpu={false} onSave={save} />);
    expect(screen.getByRole("button", { name: "Choose crest" })).toBeDisabled();
    type("City or locality", "Harbor Point");
    fireEvent.keyDown(screen.getByLabelText("City or locality"), { key: "Enter" });
    expect(screen.getByLabelText("Team nickname")).toHaveFocus();
    type("Team nickname", "Pilots");
    expect(screen.getByLabelText("Scoreboard initials")).toHaveValue("HP");
    expect(screen.getByLabelText("Home ground")).toHaveValue("Harbor Point Field");
    fireEvent.click(screen.getByRole("button", { name: "Choose crest" }));
    expect(screen.getByRole("heading", { name: "Choose your crest" })).toHaveFocus();
    fireEvent.click(screen.getByRole("button", { name: "anchor crest" }));
    fireEvent.click(screen.getByRole("button", { name: "Choose uniform" }));
    expect(screen.getByRole("heading", { name: "Set your uniform" })).toHaveFocus();
    type("Away uniform", "#ab9866");
    expect(screen.getByRole("img", { name: "Away uniform" })).toBeVisible();
    expect(save).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Enter franchise" }));
    await waitFor(() =>
      expect(save).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          name: "Pilots",
          abbr: "HP",
          stadium: "Harbor Point Field",
          crest: "anchor",
          awayColor: "#ab9866",
        }),
      ),
    );
  });

  it("preserves manual identity values and focuses the first missing one when returning from kit design", () => {
    render(<FranchiseEditor busy={false} cpu={false} onSave={vi.fn()} />);
    type("City or locality", "Eastborough");
    type("Team nickname", "Owls");
    type("Scoreboard initials", "o");
    type("Home ground", "River Park");
    type("City or locality", "New East");
    fireEvent.click(screen.getByRole("button", { name: "Uniform" }));
    fireEvent.click(screen.getByRole("button", { name: "Complete team identity" }));
    expect(screen.getByLabelText("Scoreboard initials")).toHaveFocus();
    expect(screen.getByLabelText("Scoreboard initials")).toHaveValue("O");
    expect(screen.getByLabelText("Home ground")).toHaveValue("River Park");
    type("Scoreboard initials", "owl");
    expect(screen.getByRole("button", { name: "Enter franchise" })).toBeEnabled();
  });

  it("shows garment edits from the field preview and keeps each undo step meaningful", () => {
    render(<FranchiseEditor busy={false} cpu={false} onSave={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Uniform" }));
    const undo = screen.getByRole("button", { name: "Undo design" });
    fireEvent.click(screen.getByRole("button", { name: "single" }));
    expect(undo).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: "chevrons" }));
    expect(screen.queryByRole("img", { name: "Home uniform" })).toBeNull();
    const double = screen.getByRole("button", { name: "double" });
    double.focus();
    fireEvent.click(double);
    const kit = screen.getByRole("img", { name: "Home uniform" });
    expect(kit).toBeVisible();
    fireEvent.click(double);
    expect(screen.getByRole("img", { name: "Home uniform" })).toBe(kit);
    expect(double).toHaveFocus();
    fireEvent.click(undo);
    expect(screen.getByRole("button", { name: "single" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(undo);
    expect(undo).toBeDisabled();
  });

  it("allows a CPU team to enter directly and keeps its form available after a failed save", async () => {
    let resolveSave: () => void = () => {};
    const save = vi
      .fn()
      .mockRejectedValueOnce(new Error("Enrollment is temporarily unavailable."))
      .mockImplementationOnce(
        () =>
          new Promise<void>((resolve) => {
            resolveSave = resolve;
          }),
      );
    render(<FranchiseEditor busy={false} cpu onSave={save} />);
    type("City or locality", "Salem");
    type("Team nickname", "Hawks");
    expect(screen.queryByRole("button", { name: "Choose crest" })).not.toBeInTheDocument();
    const enter = screen.getByRole("button", { name: "Add CPU franchise" });
    fireEvent.click(enter);
    expect(await screen.findByRole("alert")).toHaveTextContent("Enrollment is temporarily unavailable.");
    expect(screen.getByLabelText("Team nickname")).toHaveValue("Hawks");
    fireEvent.click(enter);
    fireEvent.click(enter);
    expect(save).toHaveBeenCalledTimes(2);
    expect(screen.getByLabelText("City or locality")).toBeDisabled();
    expect(enter).toHaveAccessibleName("Entering franchise…");
    await act(async () => resolveSave());
    expect(enter).toBeEnabled();
  });
});
