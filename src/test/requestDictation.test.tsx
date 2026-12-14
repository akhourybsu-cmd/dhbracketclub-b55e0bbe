import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DictationButton } from "@/components/requests/DictationButton";

const result = (transcript: string, isFinal = true) => ({ isFinal, 0: { transcript } });

function mockSpeech(name = "SpeechRecognition") {
  const sessions: Mic[] = [];
  class Mic {
    constructor() { sessions.push(this); }
    start = vi.fn();
    stop = vi.fn();
    abort = vi.fn();
    onresult: (event: { resultIndex: number; results: ReturnType<typeof result>[] }) => void;
    onerror: (event: { error: string }) => void;
    onend: () => void;
  }
  vi.stubGlobal(name, Mic);
  return sessions;
}

function mount() {
  const props = { onTranscript: vi.fn(), onListeningChange: vi.fn() };
  const view = render(<DictationButton {...props} />);
  return { ...view, ...props };
}

const click = (name = "Dictate") => fireEvent.click(screen.getByRole("button", { name }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("change request dictation", () => {
  it("explains keyboard dictation when the speech API is unavailable", () => {
    mount();
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByText(/keyboard’s mic/)).toBeVisible();
  });

  it.each(["SpeechRecognition", "webkitSpeechRecognition"])("uses %s only on tap and waits for final text after Stop", name => {
    const sessions = mockSpeech(name);
    const { onTranscript, onListeningChange } = mount();
    expect(sessions).toHaveLength(0);
    click();
    const mic = sessions[0];
    expect(mic.start).toHaveBeenCalledOnce();
    expect(onListeningChange).toHaveBeenCalledWith(true);
    const first = result(" New screen ");
    act(() => mic.onresult({ resultIndex: 0, results: [first, result("draft", false)] }));
    act(() => mic.onresult({ resultIndex: 0, results: [first] }));
    expect(onTranscript.mock.calls).toEqual([["New screen"]]);
    click("Stop dictation");
    expect(mic.stop).toHaveBeenCalledOnce();
    expect(screen.getByRole("button", { name: /Finishing/ })).toBeDisabled();
    expect(onListeningChange).toHaveBeenCalledTimes(1);
    act(() => mic.onresult({ resultIndex: 1, results: [first, result("for teams")] }));
    act(() => mic.onend());
    expect(onTranscript.mock.calls).toEqual([["New screen"], ["for teams"]]);
    expect(onListeningChange.mock.calls).toEqual([[true], [false]]);
    expect(screen.getByRole("button", { name: "Dictate" })).toBeEnabled();
  });

  it("allows retry after a permission error without accepting stale results", () => {
    const sessions = mockSpeech();
    const { onTranscript } = mount();
    click();
    const late = sessions[0].onresult;
    act(() => sessions[0].onerror({ error: "not-allowed" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Allow microphone access");
    click();
    expect(screen.queryByRole("alert")).toBeNull();
    act(() => late({ resultIndex: 0, results: [result("old")] }));
    act(() => sessions[1].onresult({ resultIndex: 0, results: [result("new")] }));
    expect(onTranscript.mock.calls).toEqual([["new"]]);
  });

  it("closes on unmount and ignores queued browser events", () => {
    const sessions = mockSpeech();
    const { unmount, onTranscript, onListeningChange } = mount();
    click();
    const mic = sessions[0];
    const late = mic.onresult;
    unmount();
    expect(mic.abort).toHaveBeenCalledOnce();
    expect(onListeningChange).toHaveBeenLastCalledWith(false);
    act(() => late({ resultIndex: 0, results: [result("other club")] }));
    expect(onTranscript).not.toHaveBeenCalled();
  });

  it("releases the form if the speech service never finishes after Stop", () => {
    vi.useFakeTimers();
    const sessions = mockSpeech();
    const { onListeningChange } = mount();
    click();
    click("Stop dictation");
    act(() => vi.advanceTimersByTime(5000));
    expect(sessions[0].abort).toHaveBeenCalledOnce();
    expect(onListeningChange).toHaveBeenLastCalledWith(false);
    expect(screen.getByRole("alert")).toHaveTextContent("Check the last phrase");
    expect(screen.getByRole("button", { name: "Dictate" })).toBeEnabled();
  });
});
