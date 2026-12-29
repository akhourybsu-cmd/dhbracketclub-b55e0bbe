import { afterEach, describe, expect, it, vi } from "vitest";
import { createGame, tickGame } from "@/lib/tiltworks/game";
import { Trace } from "@/components/tiltworks/trace";
import { TickClock, Inputs, switchTime, blankControls, type Edge } from "@/components/tiltworks/inputs";
import { bestKey, bestOnDevice, initialPreferences, loadPreferences, recordResult, savePreferences } from "@/components/tiltworks/records";

describe("Tiltworks · monotonic clock and ownership", () => {
  it("uses recent event timing without rewinding an already drawn bat", () => {
    expect(switchTime({ timeStamp: 101 }, 114)).toBe(101);
    for (const timeStamp of [0, -1, 150, 2, 1.7e12]) expect(switchTime({ timeStamp },114)).toBe(114);
    const controls = new Inputs(new TickClock());
    controls.consume(28);
    controls.press("a","left",101);
    controls.release("a",106);
    expect(controls.consume(29).left).toBe(true);
    expect(controls.consume(30).left).toBe(false);
  });

  it("preserves sub-tick press, release and re-press edges between paints", () => {
    const input = new Inputs(new TickClock());
    input.press("p1", "left", 5);
    input.release("p1", 5.2);
    input.press("p1", "left", 5.6);
    input.release("p1", 5.9);
    input.press("p4", "right", 5.7);
    input.release("p4", 6);
    const edges: Edge[] = [];
    const frames = Array.from({ length: 6 }, (_, index) => {
      const { left, right } = input.consume(index + 1, edge => edges.push(edge));
      return [left, right];
    });
    expect(frames).toEqual([[false,false],[true,true],[false,false],[true,false],[false,false],[false,false]]);
    expect(edges.map(e => e.tick)).toEqual([2,2,3,3,4,5]);
  });

  it("keeps duplicate contacts and opposite flips independent through cancels", () => {
    const input = new Inputs(new TickClock());
    input.press("p1", "left", 0);
    input.press("p2", "left", 0);
    input.press("p3", "right", 0);
    input.press("kbd", "right", 0);
    input.press("p4", "nudgeLeft", 0);
    input.move("p2", 1, 999, 1);
    expect(input.press("p1", "right", 2)).toBe(false);
    expect(input.consume(1)).toMatchObject({ left:true, right:true, nudge:-1 });
    input.release("p1", 5, true);
    input.release("p1", 6);
    input.release("p3", 6);
    expect(input.consume(2)).toMatchObject({ left:true, right:true, nudge:0 });
    input.release("p2", 9);
    expect(input.consume(3)).toMatchObject({ left:false, right:true });
    input.release("kbd", 14);
    input.clear();
    expect(input.active).toBe(false);
    expect(input.consume(4)).toEqual(blankControls());
  });

  it("charges via a spring pull or a hold, never on cancellation or lost ownership", () => {
    const input = new Inputs(new TickClock());
    input.press("p1", "plunger", 0, 5);
    expect(input.press("p2", "plunger", 2, 8)).toBe(false);
    input.move("p1", 3, 30, 50);
    expect(input.consume(1).charge).toBe(.5);
    input.release("p1", 5, true);
    input.release("p1", 5);
    expect(input.consume(2)).toEqual(blankControls());
    input.press("p2", "plunger", 9);
    input.move("p2", 10, 72, 90);
    expect(input.consume(3).charge).toBe(.8);
    input.release("p2", 13);
    expect(input.consume(4).launch).toBe(.8);
    expect(input.consume(5).launch).toBe(0);
    input.press("Space", "plunger", 23);
    input.consume(6);
    input.release("Space", 1050);
    expect(input.consume(253).launch).toBe(1);
    expect(input.consume(254)).toEqual(blankControls());
  });

  it("allows a replacement pull on the same frame as a canceled one", () => {
    const input = new Inputs(new TickClock());
    input.press("old", "plunger", 0);
    input.move("old", 1, 80, 90);
    input.press("bat", "left", 1);
    input.release("old", 2, true);
    expect(input.press("new","plunger",3)).toBe(true);
    expect(input.consume(1)).toEqual({ ...blankControls(), left:true });
    input.move("new",5,20,80);
    input.release("new",6);
    expect(input.consume(2).charge).toBe(.25);
    expect(input.consume(3).launch).toBe(.25);
  });

  it("restores only final holds from the frozen cue without replaying a released tap", () => {
    const clock = new TickClock();
    clock.reset(800, 100);
    const input = new Inputs(clock);
    input.press("other","left",100);
    input.press("touch","right",250);
    input.release("touch",320);
    input.release("other",430);
    input.press("key","left",750);
    expect(input.consume(101)).toEqual({ ...blankControls(), left:true });
    expect(input.consume(102)).toEqual({ ...blankControls(), left:true });
    input.release("key",810);
    expect(input.consume(103)).toEqual(blankControls());
  });

  it("suspends long gaps and starts the new timeline at a deliberate resume", () => {
    const clock = new TickClock();
    clock.reset(500, 23);
    expect(clock.due(525)).toBe(29);
    expect(clock.due(3000)).toBeNull();
    clock.reset(4000, 29);
    expect(clock.due(3500)).toBe(29);
    expect(clock.due(3600)).toBe(29);
    expect(clock.tickAt(4025)).toBe(35);
  });

  it("replays a diagnostic run from controls alone and stops at its recorded length", () => {
    const first = createGame("right");
    const second = createGame("right");
    const inputs = new Inputs(new TickClock());
    const trace = new Trace(inputs);
    inputs.press("p1","right",0);
    inputs.release("p1",1300);
    inputs.press("p2","right",1380);
    trace.start(false);
    for (let tick = 1; tick <= 500; tick++) {
      const value = inputs.consume(tick);
      trace.beforeTick(first, value);
      tickGame(first, value);
      trace.afterTick(first);
    }
    expect(trace.length).toBe(500);
    trace.start(true);
    for (let tick = 1; tick <= 500; tick++) {
      expect(trace.replayEnded).toBe(false);
      const value = trace.replayFrame(second);
      if (!value) throw new Error("missing controls");
      trace.beforeTick(second, value);
      tickGame(second, value);
      trace.afterTick(second);
    }
    expect(trace.replayEnded).toBe(true);
    expect(second.events).toEqual(first.events);
    expect(second.balls).toEqual(first.balls);
    expect(second.score).toBe(first.score);
  });

  function run(hz: number) {
    const clock = new TickClock();
    const input = new Inputs(clock);
    const game = createGame();
    const samples = [];
    const events = [];
    let last = 0;
    input.press("p", "plunger", 10);
    input.release("p", 791);
    for (let i = 0; i < 38; i++) {
      const id = i % 2 ? "left" : "right";
      const at = 810 + i * 134;
      input.press(id, id, at);
      input.release(id, at + (i % 3 ? 74 : 3));
    }
    for (let frame = 1; frame <= hz * 6; frame++) {
      if (frame === 5 || frame === 6 || frame === 36) continue;
      const due = clock.due(frame * 1000 / hz);
      if (due == null) throw new Error("short dropped frame caused a pause");
      while (game.tick < due) {
        tickGame(game, input.consume(game.tick + 1));
        for (const event of game.events) if (event.seq > last) {
          last = event.seq;
          events.push(event);
        }
        if (game.tick % 48 === 0) samples.push([game.score, game.turn, game.phase,
          ...game.balls.map(b => [b.where,b.x,b.y,b.vx,b.vy,b.spin]),
          ...game.bats.map(b => [b.angle,b.omega])]);
      }
    }
    return { samples, events };
  }

  it("replays tick-indexed inputs identically at 30/60/90/120 Hz with dropped frames", () => {
    const expected = run(60);
    expect(expected.samples).toHaveLength(30);
    expect(expected.events.length).toBeGreaterThan(2);
    for (const rate of [30,90,120]) expect(run(rate)).toEqual(expected);
  });
});

describe("Tiltworks · device records", () => {
  afterEach(() => { vi.unstubAllGlobals(); localStorage.clear(); });
  const key = bestKey("me","club","switchyard-13",1);
  const end = { phase:"results", mode:"standard", score: 5000, recovered:false } as const;
  it("awards only a new completed standard best to the correct scope", () => {
    recordResult(key, { ...end, phase:"play" }, false);
    recordResult(key, { ...end, mode:"left" }, false);
    recordResult(key, { ...end, recovered:true }, false);
    recordResult(key, end, true);
    expect(bestOnDevice(key)).toBe(0);
    expect(recordResult(key, end, false).saved).toBe(true);
    expect(recordResult(key, { ...end, score: 250 }, false).saved).toBe(false);
    expect(bestOnDevice(key)).toBe(5000);
    expect(bestOnDevice(bestKey("me","club","switchyard-13",2))).toBe(0);
    expect(bestOnDevice(bestKey("me","other","switchyard-13",1))).toBe(0);
    expect(bestOnDevice(bestKey("them","club","switchyard-13",1))).toBe(0);
    expect(bestOnDevice(bestKey("me","club","other",1))).toBe(0);
  });
  it("retains settings separately and copes with invalid or denied storage", () => {
    savePreferences({ ...initialPreferences, muted:true, reach: 200, volume: -1 });
    expect(loadPreferences()).toMatchObject({ muted:true, reach:12, volume:0 });
    vi.stubGlobal("localStorage", undefined);
    expect(loadPreferences()).toEqual(initialPreferences);
    expect(recordResult(key, end, false)).toEqual({ best:0, saved:false, error:true });
    expect(() => savePreferences(initialPreferences)).not.toThrow();
  });
});
