import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { crossedBeats, filmBeats } from "@/components/callSheet/filmCues";
import { StadiumSoundButton, StadiumSoundControls, StadiumSoundProvider } from "@/components/callSheet/StadiumSound";
import { StadiumAudio } from "@/components/callSheet/stadiumAudio";
import { useFilmSound, useSheetSound } from "@/components/callSheet/useFilmSound";
import { defaultPlan, generateRoster, starterBook } from "../../supabase/functions/_shared/call-sheet/book";
import {
  ENGINE_VERSION, initialGame, simulateSnap, type GameState, type SnapDecision,
} from "../../supabase/functions/_shared/call-sheet/engine";

const team = (id: string) => ({ id, name: id, roster: generateRoster(id), book: starterBook(), plan: defaultPlan() });
const input = {
  gameId: "radio", seed: "summer", home: team("Stone"), away: team("Oak"), rulesVersion: ENGINE_VERSION,
} as const;
function record(decision?: SnapDecision, extra: Partial<GameState> = {}) {
  return simulateSnap(input, {
    ...initialGame(input), offense: "home", phase: "snap", down: 1, direction: 1,
    yard: 35, lineToGain: 45, toGo: 10, ...extra,
  }, decision).event;
}
const score = record({ outcome: "complete", yards: 65, airYards: 27 });

describe("the stadium follows the official film", () => {
  it("times throws and catches to control changes, with no early scoring cue", () => {
    const beats = filmBeats(score);
    const flight = score.ball.control!.findIndex((entry) => entry.kind === "flight");
    expect(beats).toEqual([
      { at: 0, cue: "snap" },
      { at: score.ball.control![flight].t, cue: "pass" },
      { at: score.ball.control![flight + 1].t, cue: "catch" },
      { at: 1, cue: "whistle" }, { at: 1, cue: "touchdown" },
    ]);
    expect(crossedBeats(beats, -1, 0)).toEqual(["snap"]);
    expect(crossedBeats(beats, 0, 0.99)).toEqual(["catch"]);
    expect(crossedBeats(beats, 0.54, 1)).toEqual(["whistle", "touchdown"]);
    expect(crossedBeats(beats, 1, 1)).toEqual([]);
    const incomplete = record({ outcome: "incomplete" });
    expect(filmBeats(incomplete).map(({ cue }) => cue)).toEqual(["snap", "pass", "whistle"]);
  });
  it("distinguishes the tee from a snap and a dead kick from a return", () => {
    const kick = record({ outcome: "kickoff", touchback: true }, { phase: "kickoff" });
    expect(filmBeats(kick)).toEqual([{ at: 0.26, cue: "kick" }, { at: 1, cue: "whistle" }]);
    const punt = record({ outcome: "punt", yards: 43, returnYards: 13 });
    expect(filmBeats(punt).map(({ cue }) => cue)).toEqual(["snap", "kick", "catch", "whistle"]);
  });
  it("never awards a nullified touchdown or invents contact at a sideline stop", () => {
    const foul = { name: "Holding", against: "home" as const, yards: 10 };
    const flag = record({ outcome: "run", yards: 65, penalty: { ...foul, disposition: "accepted" } });
    expect(filmBeats(flag)).toEqual([{ at: 1, cue: "flag" }]);
    const sideline = record({ outcome: "run", yards: 11, outOfBounds: true });
    expect(filmBeats(sideline).map(({ cue }) => cue)).toEqual(["snap", "whistle", "firstDown"]);
    expect(filmBeats(record({ outcome: "sack", yards: -3 }))).toContainEqual({ at: 0.96, cue: "sack" });
    expect(filmBeats(record({ outcome: "run", yards: 3 }))).toContainEqual({ at: 0.96, cue: "tackle" });
  });
  it("separates a loose ball from a recovery, a takeaway and a return for six", () => {
    const lost = record({ outcome: "fumble", yards: 3, lost: true });
    const recovered = record({ outcome: "fumble", yards: 3, lost: false });
    expect(filmBeats(lost).map(({ cue }) => cue)).toEqual(["snap", "loose", "whistle", "turnover"]);
    expect(filmBeats(recovered).map(({ cue }) => cue)).toEqual(["snap", "loose", "whistle"]);
    const pick = record({ outcome: "interception", yards: 1, returnYards: 36 }, { period: 5 });
    expect(filmBeats(pick).filter(({ at }) => at === 1).map(({ cue }) => cue)).toEqual(["final", "touchdown"]);
  });
  it("does not double-sound a period change after a huddle runs off the clock", () => {
    const runoff = record(undefined, { period: 1, clock: 2, clockRunning: true });
    expect(runoff.outcome).toBe("periodEnd");
    expect(filmBeats(runoff)).toEqual([]);
    expect(filmBeats(record(undefined, { clock: 0 }))).toEqual([{ at: 1, cue: "period" }]);
    expect(filmBeats(record(undefined, { period: 4, clock: 0, score: { home: 21, away: 0 } })))
      .toEqual([{ at: 1, cue: "final" }]);
  });
});

const contexts: Recorder[] = [];
class Recorder {
  state = "running";
  destination = {};
  currentTime = 0;
  sampleRate = 8000;
  sources: ReturnType<Recorder["source"]>[] = [];
  constructor() { contexts.push(this); }
  close = vi.fn(async () => { this.state = "closed"; });
  createBuffer = vi.fn(() => ({ duration: 3, getChannelData: () => new Float32Array(24000) }));
  createGain() { return { gain: this.param(), ...this.node() }; }
  createBiquadFilter() { return { frequency: this.param(), Q: this.param(), ...this.node() }; }
  createOscillator() { return this.add(); }
  createBufferSource() { return Object.assign(this.add(), { buffer: null }); }
  private node() { return { connect: (node: unknown) => node, disconnect: vi.fn() }; }
  private param() {
    return { value: 0, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn(),
      linearRampToValueAtTime: vi.fn(), setTargetAtTime: vi.fn() };
  }
  private source() { return { ...this.node(), frequency: this.param(), start: vi.fn(), stop: vi.fn() }; }
  private add() {
    const source = this.source();
    this.sources.push(source);
    return source;
  }
}

function Replay({ frame = -1, playing = false, replay = 0 }) {
  useFilmSound(score, replay, playing, frame < 0 ? "intro" : frame < 1 ? "action" : "recap", Math.max(frame, 0));
  const confirm = useSheetSound();
  return (
    <main className="csf-shell">
      <button>Play</button><button onClick={confirm}>File</button><StadiumSoundControls />
    </main>
  );
}
function renderReplay(frame = -1, playing = false, replay = 0) {
  return <StadiumSoundProvider><Replay frame={frame} playing={playing} replay={replay} /></StadiumSoundProvider>;
}

describe("Call Sheet audio lifecycle", () => {
  beforeEach(() => {
    localStorage.clear();
    contexts.length = 0;
    vi.stubGlobal("AudioContext", Recorder);
  });
  afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });
  it("waits for a gesture on a game control, remembers mute, and releases sources and context", () => {
    localStorage.setItem("csf:film:audioLevel", "0.16");
    const main = render(renderReplay());
    expect(screen.getByRole("slider")).toHaveValue("0.16");
    fireEvent.click(document.body);
    expect(contexts).toHaveLength(0);
    fireEvent.click(screen.getByText("Play"));
    const ctx = contexts[0];
    main.rerender(renderReplay(0, true));
    expect(ctx.sources.length).toBeGreaterThan(3);
    expect(ctx.createBuffer).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Sound" }));
    expect(ctx.close).toHaveBeenCalledOnce();
    expect(ctx.sources.every((source) => source.disconnect.mock.calls.length)).toBe(true);
    main.unmount();
    render(renderReplay());
    fireEvent.click(screen.getByText("Play"));
    expect(contexts).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Sound" }));
    expect(contexts).toHaveLength(2);
    cleanup();
    expect(contexts[1].close).toHaveBeenCalledOnce();
  });
  it("respects DH master, UI, ambient, combat and reward settings, even mid-play", () => {
    const settings = "dh-club-sound-settings-v1";
    localStorage.setItem(settings, JSON.stringify({ categories: { ui: false, ambient: false, combat: false } }));
    const main = render(renderReplay());
    fireEvent.click(screen.getByText("Play"));
    main.rerender(renderReplay(0, true));
    const ctx = contexts[0];
    expect(ctx.sources).toHaveLength(0);
    fireEvent.click(screen.getByText("File"));
    expect(ctx.sources).toHaveLength(2);
    localStorage.setItem(settings, JSON.stringify({ master: false }));
    fireEvent(window, new StorageEvent("storage", { key: settings }));
    expect(ctx.close).toHaveBeenCalledOnce();
    expect(screen.getByRole("button", { name: "Sound" })).toBeDisabled();
    fireEvent.click(screen.getByText("Play"));
    expect(contexts).toHaveLength(1);
  });
  it("does not play skipped events after scrubbing, allows a true replay, and stops when hidden", () => {
    const play = vi.spyOn(StadiumAudio.prototype, "play");
    const main = render(renderReplay());
    fireEvent.click(screen.getByText("Play"));
    main.rerender(renderReplay(0, true));
    main.rerender(renderReplay(1, false));
    main.rerender(renderReplay(1, true));
    expect(play.mock.calls.map(([cue]) => cue)).toEqual(["key", "snap"]);
    main.rerender(renderReplay(-1, true, 1));
    main.rerender(renderReplay(0, true, 1));
    main.rerender(renderReplay(1, true, 1));
    main.rerender(renderReplay(1, true, 1));
    expect(play.mock.calls.map(([cue]) => cue)).toEqual(["key", "snap", "snap", "whistle", "touchdown"]);
    vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    fireEvent(document, new Event("visibilitychange"));
    expect(contexts[0].close).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByText("Play"));
    expect(contexts).toHaveLength(1);
  });
  it("runs silently without a provider or Web Audio", () => {
    vi.stubGlobal("AudioContext", undefined);
    render(<><Replay /><StadiumSoundButton />{renderReplay(1, true)}</>);
    expect(screen.queryByRole("button", { name: "Sound" })).toBeNull();
    expect(contexts).toHaveLength(0);
  });
});
