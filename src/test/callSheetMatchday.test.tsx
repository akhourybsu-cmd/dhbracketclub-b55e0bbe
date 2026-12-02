import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { MatchdaySheet } from "@/components/callSheet/MatchdaySheet";
import type { Fixture } from "@/lib/callSheet/api";

const fixture: Fixture = {
  id: "opener",
  week: 1,
  stage: "regular",
  status: "scheduled",
  homeId: "harbor",
  awayId: "grove",
  homeReady: false,
  awayReady: false,
  homeScore: null,
  awayScore: null,
  forfeit: false,
};

afterEach(cleanup);

it("keeps a submitted lock pending through Escape or a second click until the league responds", async () => {
  let accept!: () => void;
  const onLock = vi.fn(
    () =>
      new Promise<void>((resolve) => {
        accept = resolve;
      }),
  );
  const props = {
    fixture,
    revision: "1/1/1",
    matchup: "vs. Grove Foxes",
    locked: false,
    busy: false,
    dirty: false,
    onWatch: vi.fn(),
    onReopen: vi.fn(),
    onLock,
  };
  const ui = render(<MatchdaySheet {...props} />);
  fireEvent.click(screen.getByRole("button", { name: "Lock sheet" }));
  const review = await screen.findByRole("dialog", { name: "Send this sheet to kickoff?" });
  expect(within(review).getByRole("button", { name: "Keep editing" })).toHaveFocus();
  const confirm = within(review).getByRole("button", { name: "Confirm lock" });
  fireEvent.click(confirm);
  fireEvent.click(confirm);
  fireEvent.keyDown(review, { key: "Escape" });
  expect(review).toHaveAttribute("aria-busy", "true");
  expect(within(review).getByRole("button", { name: "Keep editing" })).toBeDisabled();
  expect(onLock).toHaveBeenCalledExactlyOnceWith(fixture.id);

  ui.rerender(<MatchdaySheet {...props} locked />);
  await act(async () => accept());
  await waitFor(() => expect(screen.getByRole("button", { name: "Reopen" })).toHaveFocus());
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("files the visible stamp only from league state and keeps a rejected sheet open for editing", async () => {
  const props = {
    revision: "1/1/1", matchup: "at Grove Foxes", locked: false, dirty: false, busy: false,
    onLock: vi.fn().mockRejectedValue(new Error("Revision expired")), onReopen: vi.fn(), onWatch: vi.fn(),
  };
  const ui = render(<MatchdaySheet {...props} fixture={{ ...fixture, homeReady: false, awayReady: true }} />);
  const strip = screen.getByRole("region", { name: "Matchday sheet" });
  expect(within(strip).getByRole("img", { name: "1 of 2 sheets filed" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Lock sheet" }));
  expect(within(screen.getByRole("list", { name: "Included in this sheet" })).getAllByRole("listitem")).toHaveLength(3);
  fireEvent.click(screen.getByRole("button", { name: "Confirm lock" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(strip).toHaveAttribute("data-locked", "false");
  expect(within(strip).getByRole("button", { name: "Lock sheet" })).toBeEnabled();

  const queued = { ...fixture, status: "queued" as const, homeReady: true, awayReady: true };
  ui.rerender(<MatchdaySheet {...props} locked fixture={queued} />);
  expect(within(strip).getByText("Kickoff queued")).toBeVisible();
  expect(within(strip).getByRole("img", { name: "2 of 2 sheets filed" })).toBeVisible();
  expect(within(strip).queryByRole("button", { name: "Watch film" })).toBeNull();
  ui.rerender(<MatchdaySheet {...props} locked fixture={{ ...queued, progress: { quarter: 1, drives: 1 } }} />);
  expect(within(strip).getByText("On air")).toBeVisible();
  fireEvent.click(within(strip).getByRole("button", { name: "Watch film" }));
  expect(props.onWatch).toHaveBeenCalledWith(fixture.id);
  ui.rerender(<MatchdaySheet {...props} />);
  expect(within(strip).getByText("Bye week")).toBeVisible();
  expect(within(strip).queryByRole("img")).toBeNull();
  expect(within(strip).queryByRole("button")).toBeNull();
});
