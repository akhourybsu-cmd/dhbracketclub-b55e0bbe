import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { defaultPlan, generateRoster, starterBook } from "../../supabase/functions/_shared/call-sheet/book";
import { PrivatePractice } from "@/components/callSheet/PrivatePractice";
import { PracticePeriods } from "@/components/callSheet/PracticePeriods";

afterEach(cleanup);

describe("practice drills", () => {
  it("runs a selected defensive call against a scout run from the two, without editing the weekly plan", async () => {
    const props = { book: starterBook(), plan: defaultPlan(), roster: generateRoster("team") };
    const before = JSON.stringify(props);
    render(<PrivatePractice {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "Defense" }));
    fireEvent.click(screen.getByRole("button", { name: /3rd & goal/ }));
    fireEvent.click(screen.getByRole("button", { name: /Your defense/ }));
    const defense = await screen.findByRole("dialog", { name: "Your defense" });
    fireEvent.change(within(defense).getByRole("searchbox"), { target: { value: "Tampa" } });
    fireEvent.click(within(defense).getByRole("button", { name: /Tampa carry/ }));
    fireEvent.click(screen.getByRole("button", { name: /Scout offense/ }));
    const offense = await screen.findByRole("dialog", { name: "Scout offense" });
    const inside = props.book.plays.find((p) => p.id === "inside-zone")!;
    fireEvent.click(within(offense).getByRole("button", { name: new RegExp(inside.name) }));
    fireEvent.click(screen.getByRole("button", { name: "Run install" }));
    const film = await screen.findByRole("group", { name: "Practice rep film" });
    expect(within(film).getAllByRole("button")).toHaveLength(12);
    expect(screen.getByRole("status")).toHaveTextContent("Tampa carry vs " + inside.name);
    expect(screen.getByRole("status")).toHaveTextContent(/\d+\/\d+ stops/);
    fireEvent.click(within(film).getAllByRole("button")[0]);
    const call = screen.getByRole("group", { name: "Calls at the line" });
    expect(call).toHaveTextContent("Your defense");
    expect(call).toHaveTextContent("Tampa carry");
    expect(call).toHaveTextContent("REF offense");
    expect(screen.getByLabelText("Broadcast scoreboard")).toHaveTextContent("3rd & goal");
    expect(screen.getByLabelText("Broadcast scoreboard")).toHaveTextContent("Opp 2");
    expect(JSON.stringify(props)).toBe(before);
  });

  it("rehearses the longer distance at the correct spot and prevents invalid seeds", async () => {
    render(<PrivatePractice book={starterBook()} plan={defaultPlan()} roster={generateRoster("team")} />);
    fireEvent.click(screen.getByRole("button", { name: /3rd & 10/ }));
    const run = screen.getByRole("button", { name: "Run install" });
    const seed = screen.getByLabelText("Practice seed");
    fireEvent.change(seed, { target: { value: "0" } });
    expect(run).toBeDisabled();
    fireEvent.change(seed, { target: { value: "12" } });
    fireEvent.click(run);
    fireEvent.click(await screen.findByRole("button", { name: "Inspect first rep" }));
    expect(screen.getByLabelText("Broadcast scoreboard")).toHaveTextContent("3rd & 10");
    expect(screen.getByLabelText("Broadcast scoreboard")).toHaveTextContent("Own 25");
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
