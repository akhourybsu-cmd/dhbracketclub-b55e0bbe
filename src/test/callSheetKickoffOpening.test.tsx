import { StrictMode } from "react";
import { MemoryRouter } from "react-router-dom";
import { CallSheetEntry } from "@/components/callSheet/CallSheetEntry";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { KickoffOpening } from "@/components/callSheet/KickoffOpening";

describe("Call Sheet Football opening", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("identifies the game and club, moves focus into the opening, and can be skipped immediately", () => {
    const finish = vi.fn();
    render(
      <StrictMode>
        <KickoffOpening clubName="North Shore" onFinish={finish} />
      </StrictMode>,
    );

    expect(screen.getByRole("region", { name: "Call Sheet Football opening" })).toHaveFocus();
    expect(screen.getByRole("heading", { name: "Call Sheet Football" })).toBeVisible();
    expect(screen.getByText("North Shore")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Skip intro" }));
    fireEvent.click(screen.getByRole("button", { name: "Skip intro" }));
    act(() => vi.runAllTimers());
    expect(finish).toHaveBeenCalledTimes(1);
  });

  it.each(["Enter", " "])("lets a focused coach advance with the %j key", (key) => {
    const done = vi.fn();
    render(<KickoffOpening clubName="North Shore" onFinish={done} />);
    fireEvent.keyDown(screen.getByRole("region", { name: "Call Sheet Football opening" }), { key });
    expect(done).toHaveBeenCalledTimes(1);
  });

  it("keeps the same title and exit available while loading or recovering from an error", () => {
    const { rerender } = render(<MemoryRouter><CallSheetEntry /></MemoryRouter>);
    expect(screen.getByRole("heading", { name: "Call Sheet Football" })).toBeVisible();
    expect(screen.getByRole("status")).toHaveTextContent("Opening the clubhouse");
    expect(screen.getByRole("link", { name: "Return to DH Games" })).toHaveAttribute("href", "/dh-games");
    rerender(<MemoryRouter><CallSheetEntry failed /></MemoryRouter>);
    expect(screen.getByRole("alert")).toHaveTextContent("couldn’t open");
    expect(screen.getByRole("button", { name: "Try again" })).toBeEnabled();
    expect(screen.getByRole("link", { name: "Return to DH Games" })).toBeVisible();
  });

  it("keeps the original deadline when its parent rerenders with a new callback", () => {
    const initial = vi.fn();
    const latest = vi.fn();
    const { rerender } = render(<KickoffOpening clubName="North Shore" onFinish={initial} />);
    act(() => vi.advanceTimersByTime(1500));
    rerender(<KickoffOpening clubName="North Shore" onFinish={latest} />);
    act(() => vi.advanceTimersByTime(549));
    expect(latest).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(latest).toHaveBeenCalledTimes(1);
    expect(initial).not.toHaveBeenCalled();
  });

  it("uses a brief static hold for reduced motion", () => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    vi.spyOn(window, "matchMedia").mockReturnValue({ ...motion, matches: true });
    const finish = vi.fn();
    render(<KickoffOpening clubName="North Shore" onFinish={finish} />);
    act(() => vi.advanceTimersByTime(350));
    expect(finish).toHaveBeenCalledTimes(1);
  });

  it("immediately opens the office when reduced motion is enabled during the play", () => {
    const preference = new EventTarget();
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    vi.spyOn(window, "matchMedia").mockReturnValue({
      ...media,
      matches: false,
      addEventListener: preference.addEventListener.bind(preference),
      removeEventListener: preference.removeEventListener.bind(preference),
    });
    const finish = vi.fn();
    render(<KickoffOpening clubName="North Shore" onFinish={finish} />);
    act(() => {
      preference.dispatchEvent(Object.assign(new Event("change"), { matches: true }));
    });
    expect(finish).toHaveBeenCalledTimes(1);
    act(() => vi.runAllTimers());
    expect(finish).toHaveBeenCalledTimes(1);
  });

  it("lets a keyboard player leave with Escape and releases its timer on navigation", () => {
    const finish = vi.fn();
    const { unmount } = render(<KickoffOpening clubName="North Shore" onFinish={finish} />);
    fireEvent.keyDown(document.activeElement!, { key: "Escape" });
    expect(finish).toHaveBeenCalledTimes(1);
    unmount();
    const leftGame = vi.fn();
    const second = render(<KickoffOpening clubName="North Shore" onFinish={leftGame} />);
    second.unmount();
    act(() => vi.runAllTimers());
    expect(leftGame).not.toHaveBeenCalled();
  });
});
