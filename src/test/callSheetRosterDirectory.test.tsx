import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LockerRoom } from "@/components/callSheet/LockerRoom";
import { generateRoster } from "../../supabase/functions/_shared/call-sheet/book";

const roster = generateRoster("district");
const core = {
  teamId: "district",
  roster,
  locked: false,
  saving: false,
  seasonStarted: false,
  children: null,
};
const starter = roster[0];
const open = () =>
  fireEvent.click(screen.getByRole("button", { name: `Open ${starter.name}, QB, number ${starter.number}` }));
afterEach(cleanup);

describe("football roster directory", () => {
  it("opens every player from an unfiltered directory and searches within the selected unit", () => {
    render(<LockerRoom {...core} edit={vi.fn()} />);
    const room = within(screen.getByRole("region", { name: "Team roster" }));
    expect(room.getAllByRole("button", { name: /^Open / })).toHaveLength(53);
    expect(room.queryByLabelText("Player name")).toBeNull();
    fireEvent.click(room.getByRole("button", { name: "Special teams" }));
    expect(room.getAllByRole("button", { name: /^Open / })).toHaveLength(3);
    fireEvent.change(room.getByRole("searchbox"), { target: { value: "long snapper" } });
    expect(room.getAllByRole("button", { name: /^Open / })).toHaveLength(1);
    fireEvent.click(room.getByRole("button", { name: "Defense" }));
    expect(room.getByText("No players match your search.")).toBeVisible();
  });
  it("prevents duplicate names, leaves cancelled profiles unchanged, and commits an explicit rename", () => {
    const edit = vi.fn();
    render(<LockerRoom {...core} edit={edit} />);
    open();
    expect(screen.queryByLabelText("Player name")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Edit player" }));
    fireEvent.change(screen.getByLabelText("Player name"), {
      target: { value: roster[1].name.toUpperCase().replace(" ", "   ") },
    });
    expect(screen.getByRole("button", { name: "Apply changes" })).toBeDisabled();
    expect(screen.getByText("A teammate already has this name.")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(edit).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Edit player" }));
    expect(screen.getByLabelText("Player name")).toHaveValue(starter.name);
    fireEvent.change(screen.getByLabelText("Player name"), { target: { value: "Harvey Lane" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply changes" }));
    expect(edit.mock.calls[0][0][0]).toEqual({ ...starter, name: "Harvey Lane" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  it("locks a newly submitted profile while its editor is open and preserves player records when swapping depth", () => {
    const edit = vi.fn();
    const view = render(<LockerRoom {...core} edit={edit} />);
    open();
    fireEvent.click(screen.getByRole("button", { name: "Edit player" }));
    fireEvent.change(screen.getByLabelText("Player name"), { target: { value: "Unsaved name" } });
    view.rerender(<LockerRoom {...core} edit={edit} profileLocks={{ [starter.id]: "frozen" }} />);
    expect(screen.getByText("Profile locked · Game sheet submitted")).toBeVisible();
    expect(screen.queryByLabelText("Player name")).toBeNull();
    expect(screen.queryByRole("button", { name: "Apply changes" })).toBeNull();
    view.rerender(<LockerRoom {...core} edit={edit} profileLocks={{ [starter.id]: "played" }} />);
    expect(screen.getByText("Profile locked · Official appearance")).toBeVisible();
    expect(screen.queryByRole("button", { name: "Edit player" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Set lineup" }));
    fireEvent.change(screen.getByLabelText("Depth rank"), { target: { value: "2" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply lineup" }));
    expect(edit.mock.calls[0][0]).toEqual(
      roster.map((p, i) => (i === 0 ? { ...p, depth: 2 } : i === 1 ? { ...p, depth: 1 } : p)),
    );
  });
});
