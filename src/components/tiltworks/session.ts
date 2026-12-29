import { createGame, objective, skipBonus, tickGame } from "@/lib/tiltworks/game";
import { createRenderer } from "@/lib/tiltworks/render";
import { createAudio } from "@/lib/tiltworks/audio";
import { HZ, type Game, type Mode } from "@/lib/tiltworks/types";
import { actions, Inputs, keyboard, switchTime, TickClock, type Action } from "./inputs";
import { recordResult, type Preferences } from "./records";
import { CabinetTape, type Recording } from "@/lib/tiltworks/replay";
import { Trace } from "./trace";

export const debugMode = () => import.meta.env.DEV &&
  new URLSearchParams(window.location.search).has("tiltdebug");

export function readPanel(g: Game, paused = false, resuming = false) {
  return {
    mode: g.mode, phase: g.phase, paused, resuming, turn: g.turn, score: g.score,
    tilt: g.tilted ? 3 : Math.min(2, Math.ceil(g.tilt)), digits: g.starting ? 3 : g.digits,
    multiball: g.multiball, jackpots: g.jackpots, recovered: g.recovered, skill: g.skill,
    fork: g.forkBall >= 0 && g.tick < g.forkUntil ? g.forkSide : undefined,
    starting: g.starting,
    save: Math.max(0, Math.ceil((g.saveUntil - g.tick) / HZ)),
    objective: objective(g), ramps: g.ramps, orbits: g.orbits, combos: g.combos,
    bonus: g.endBonus, multiplier: g.multiplier, routes: g.routes, highestJackpot: g.highestJackpot,
  };
}

type Panel = ReturnType<typeof readPanel>;
type Publish = (snapshot: Panel, result?: ReturnType<typeof recordResult>) => void;

export function attachTable(
  host: HTMLElement,
  canvas: HTMLCanvasElement,
  bestKey: string,
  settings: Preferences,
  publish: Publish,
  finish?: (tape: Recording | null) => void,
) {
  const clock = new TickClock();
  const inputs = new Inputs(clock);
  const renderer = createRenderer(canvas);
  const audio = createAudio();
  const debug = debugMode() ? new Trace(inputs) : null;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const grip = host.querySelector<HTMLElement>(".tw-grips")!;
  const pull = grip.querySelector<HTMLElement>(".tw-pull")!;
  let tape: CabinetTape | undefined;
  let game = createGame("attract");
  let prefs = settings;
  let paused = false;
  let resumeAt = 0;
  let raf = 0;
  let disposed = false;
  let previous: Panel | undefined;
  let plungerTravel = 60;
  let lastCharge = -1;
  let lastDraw = 0;

  function sync() {
    const panel = readPanel(game, paused, !!resumeAt);
    if (previous && (Object.keys(panel) as (keyof Panel)[]).every(k => panel[k] === previous![k])) return;
    const finished = panel.phase === "results" && previous?.phase !== "results";
    previous = panel;
    if (finished && tape) {
      finish?.(tape.finish(game));
      tape = undefined;
    }
    publish(panel, finished ? recordResult(bestKey, game, !!debug) : undefined);
  }

  function draw(at: number) {
    if (disposed) return;
    const charge = inputs.state.charge;
    renderer.draw(game, {
      attract: game.phase === "attract",
      reduced: prefs.reduced || reduced.matches,
      contrast: prefs.contrast,
      subdued: prefs.subdued,
      debug: !!debug?.lines,
      charge,
      time: at,
    });
    if (charge !== lastCharge) {
      grip.style.setProperty("--charge", String(charge));
      pull.dataset.power = Math.round(charge * 100) + "%";
      lastCharge = charge;
    }
    lastDraw = at;
    debug?.drawn(game, performance.now());
  }

  function request() {
    if (!raf && !disposed && !paused && !document.hidden && game.phase !== "results")
      raf = requestAnimationFrame(frame);
  }

  function step() {
    const state = debug?.replayFrame(game) ?? inputs.consume(game.tick + 1, debug?.consumed);
    tape?.record(game.tick + 1, state);
    debug?.beforeTick(game, state);
    const previousPhase = game.phase;
    tickGame(game, state);
    renderer.sample(game);
    // The bonus hides the grips. A pointer released while those elements are
    // hidden might no longer deliver its up event to the original control.
    if (game.phase === "bonus" && previousPhase !== "bonus") release();
    debug?.afterTick(game);
  }

  function frame() {
    raf = 0;
    if (disposed || paused || document.hidden) return;
    const now = performance.now();
    if (game.phase === "attract") {
      if (now - lastDraw >= 1000 / 30) draw(now);
      if (!reduced.matches && !prefs.reduced) request();
      return;
    }
    const target = clock.due(now);
    if (target === null) {
      // A slow first paint can delay serving the ball on a cold device.
      // Never drop a player's queued input or advance an unattended live ball.
      if ((game.tick === 0 || game.phase === "ready") && !resumeAt && !inputs.active && !debug?.replaying) {
        resetClock(now);
        request();
      } else pause();
      return;
    }
    if (resumeAt && now >= resumeAt) resumeAt = 0;
    if (!resumeAt) {
      while (game.tick < target && game.phase !== "results") {
        if (debug?.replayEnded) { pause(); return; }
        step();
      }
      audio.update(game);
    }
    draw(now);
    sync();
    if (game.phase === "results") {
      release();
      return;
    }
    request();
  }

  function resetClock(now: number) {
    clock.reset(now, game.tick, debug?.slow ? .25 : 1);
    debug?.resetFrame();
  }

  function start(mode: Mode, replay = false) {
    release();
    audio.stop();
    if (mode !== "attract") audio.unlock();
    game = createGame(mode);
    tape = mode === "standard" && !debug && finish ? new CabinetTape() : undefined;
    lastDraw = -Infinity; // Repaint once on a reduced-motion return to attract.
    if (debug) {
      debug.start(replay);
      game.diagnostics = true;
    }
    previous = undefined;
    paused = false;
    resumeAt = 0;
    resetClock(performance.now());
    sync();
    request();
    host.focus({ preventScroll: true });
  }

  function pause() {
    if (game.phase === "results" || game.phase === "attract") { audio.stop(); return; }
    paused = true;
    resumeAt = 0;
    release();
    game.charge = 0;
    audio.stop();
    cancelAnimationFrame(raf);
    raf = 0;
    draw(performance.now());
    sync();
  }

  function resume() {
    if (!paused || document.hidden) return;
    paused = false;
    release();
    // Keep the current bat pose while fingers find their holds.
    resumeAt = performance.now() + 800;
    resetClock(resumeAt);
    audio.unlock();
    sync();
    request();
    host.focus({ preventScroll: true });
  }

  function release() {
    for (const [id, action] of inputs.owners) {
      const el = grip.querySelector<HTMLElement>('[data-tw-control="' + action + '"]');
      if (el) {
        delete el.dataset.held;
        if (id.startsWith("p") && el.hasPointerCapture(Number(id.slice(1)))) el.releasePointerCapture(Number(id.slice(1)));
      }
    }
    inputs.clear();
  }

  function settle() {
    if (paused || game.phase !== "bonus" || debug?.replaying) return;
    tape?.skip(game.tick);
    debug?.skipped.add(game.tick);
    skipBonus(game);
    sync();
    request();
    host.focus({ preventScroll: true });
  }

  function configure(next: Preferences) {
    prefs = next;
    audio.configure(next.volume, next.muted, next.haptics);
    draw(performance.now());
    request();
  }

  function down(id: string, action: Action, at: number, y = 0) {
    if (paused || debug?.replaying || (game.phase !== "ready" && game.phase !== "play")) return false;
    if (action === "plunger" && game.phase !== "ready") return false;
    if ((action === "nudgeLeft" || action === "nudgeRight") && (game.phase !== "play" || game.tilted)) return false;
    if (resumeAt && action !== "left" && action !== "right") return false;
    if (!inputs.press(id, action, at, y)) return false;
    if (action === "plunger") plungerTravel = Math.min(90, Math.max(46, grip.clientHeight * .11));
    const button = grip.querySelector<HTMLElement>('[data-tw-control="' + action + '"]');
    if (button) button.dataset.held = "true";
    return true;
  }
  function up(id: string, at: number, cancelled = false) {
    const action = inputs.owners.get(id);
    inputs.release(id, at, cancelled);
    if (action && !inputs.held(action)) {
      const button = grip.querySelector<HTMLElement>('[data-tw-control="' + action + '"]');
      if (button) delete button.dataset.held;
    }
  }

  function pointerDown(e: PointerEvent) {
    const at = switchTime(e);
    if (e.button !== 0 || !(e.target instanceof Element)) return;
    const control = e.target.closest<HTMLElement>("[data-tw-control]");
    const action = control?.dataset.twControl as Action;
    if (!control || !actions.includes(action)) return;
    e.preventDefault();
    if (down("p" + e.pointerId, action, at, e.clientY)) {
      try { control.setPointerCapture(e.pointerId); }
      catch { up("p" + e.pointerId, at, true); }
    }
  }

  function pointerMove(e: PointerEvent) {
    inputs.move("p" + e.pointerId, switchTime(e), e.clientY, plungerTravel);
  }

  function pointerEnd(e: PointerEvent) {
    const at = switchTime(e);
    const id = "p" + e.pointerId;
    if (e.type === "pointerup") inputs.move(id, at, e.clientY, plungerTravel);
    up(id, at, e.type !== "pointerup");
  }

  function keyDown(e: KeyboardEvent) {
    const at = switchTime(e);
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.defaultPrevented || paused ||
        game.phase === "attract" || game.phase === "results") return;
    if (e.target instanceof Element && e.target.closest("input, textarea, select, [contenteditable=true]")) return;
    if (e.code === "Escape" || e.code === "KeyP") {
      e.preventDefault();
      pause();
      return;
    }
    if (e.code === "Space" && e.target instanceof HTMLButtonElement) return;
    const action = keyboard[e.code];
    if (!action) return;
    e.preventDefault();
    if (game.phase === "bonus" && e.code === "Space") settle();
    else down("k" + e.code, action, at);
  }

  function keyUp(e: KeyboardEvent) {
    const id = "k" + e.code;
    if (inputs.owners.has(id)) {
      e.preventDefault();
      up(id, switchTime(e));
    }
  }

  function visibility() {
    if (document.hidden) {
      pause();
      cancelAnimationFrame(raf);
      raf = 0;
    } else request();
  }

  // The grips are persistent. Never unmount a held contact on a HUD update.
  const listeners = new AbortController();
  const opts = { signal: listeners.signal };
  grip.addEventListener("pointerdown", pointerDown, opts);
  grip.addEventListener("pointermove", pointerMove, opts);
  grip.addEventListener("pointerup", pointerEnd, opts);
  grip.addEventListener("pointercancel", pointerEnd, opts);
  grip.addEventListener("lostpointercapture", pointerEnd, opts);
  grip.addEventListener("contextmenu", e => e.preventDefault(), opts);
  grip.addEventListener("dragstart", e => e.preventDefault(), opts);
  window.addEventListener("keydown", keyDown, opts);
  window.addEventListener("keyup", keyUp, opts);
  window.addEventListener("blur", pause, opts);
  window.addEventListener("pagehide", pause, opts);
  window.addEventListener("gamepaddisconnected", pause, opts);
  window.addEventListener("orientationchange", pause, opts);
  window.screen.orientation?.addEventListener?.("change", pause, opts);
  window.matchMedia("(orientation: portrait)").addEventListener?.("change", pause, opts);
  document.addEventListener("visibilitychange", visibility, opts);
  reduced.addEventListener?.("change", () => configure(prefs), opts);
  configure(prefs);
  sync();

  return {
    start, pause, resume, settle, configure, debug,
    get game() { return game; },
    unlock: () => audio.unlock(),
    single() {
      if (!debug || game.phase === "results" || game.phase === "attract" || debug.replayEnded) return;
      if (!paused) pause();
      step();
      draw(performance.now());
      sync();
    },
    slow() {
      if (!debug) return;
      debug.slow = !debug.slow;
      resetClock(resumeAt || performance.now());
    },
    replay() {
      if (debug && debug.length > 0) start(game.mode, true);
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(raf);
      listeners.abort();
      release();
      renderer.dispose();
      audio.dispose();
    },
  };
}

export type Session = ReturnType<typeof attachTable>;
