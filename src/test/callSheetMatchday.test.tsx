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
