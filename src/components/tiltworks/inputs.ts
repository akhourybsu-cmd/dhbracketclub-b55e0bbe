import { HZ, type Controls } from "@/lib/tiltworks/types";

export const actions = ["left", "right", "plunger", "nudgeLeft", "nudgeRight"] as const;
export type Action = typeof actions[number];
export const keyboard: Record<string, Action> = {
  ShiftLeft: "left", KeyZ: "left", ShiftRight: "right", Slash: "right",
  Space: "plunger", KeyA: "nudgeLeft", KeyD: "nudgeRight",
};

// Use the switch edge, even when a busy main thread delivers it late.
// Old WebKit epochs, synthetic events and stale background events fall back
// to delivery time. Never rewind physics or collapse a short, late tap.
export function switchTime(event: Pick<Event, "timeStamp">, now = performance.now()) {
  const at = event.timeStamp;
  return at > 0 && at <= now && now - at <= 48 ? at : now;
}

// Keep timing on the same monotonic clock as pointer events. Render frequency
// only changes how many steps we consume at once, never the size of a step.
export class TickClock {
  private epoch = 0;
  private last = 0;
  private rate = 1;
  private base = 0;

  reset(at: number, tick: number, rate = 1) {
    this.last = this.epoch = at;
    this.base = tick;
    this.rate = rate;
  }

  beforeStart(ms: number) { return ms < this.epoch; }

  tickAt(ms: number) {
    return this.base + Math.floor(Math.max(0, ms - this.epoch) * this.rate * HZ / 1000 + 1e-8);
  }

  due(ms: number) {
    const suspended = ms - this.last > 400;
    this.last = ms;
    // At most 96 steps. Beyond that, pause instead of draining a hidden ball.
    return suspended ? null : this.tickAt(ms);
  }
}

export interface Edge {
  tick: number;
  at: number;
  action: Action;
  kind: "press" | "release" | "drag" | "cancel";
  power: number;
}

export const blankControls = (): Controls => ({ left: false, right: false, launch: 0, nudge: 0, charge: 0 });
export const chargeTicks = Math.round(HZ * 0.95);

// A pointer belongs to exactly one control until its release. Only the
// first press and the last release on each flipper become simulation edges.
export class Inputs {
  readonly owners = new Map<string, Action>();
  readonly state = blankControls();
  private events: Edge[] = [];
  private last: Partial<Record<Action, number>> = {};
  private chargingAt = 0;
  private consumedThrough = 0;
  private origin = 0;
  private drag = -1;

  constructor(private readonly clock: TickClock) {}

  private enqueue(at: number, action: Action, kind: Edge["kind"], power = 0) {
    // During the frozen resume cue, only the final hold matters. Replaying
    // canceled taps on the first live ticks could flip away a cradled ball.
    if ((action === "left" || action === "right") && this.clock.beforeStart(at)) {
      this.state[action] = kind === "press";
      return;
    }
    const previous = this.last[action] ?? -1;
    // Preserve even a sub-tick tap as a single tick of coil power. Pulses on
    // the other side remain independent, including simultaneous fork choices.
    const tick = Math.max(this.consumedThrough + 1, this.clock.tickAt(at) + 1, previous + (kind === "drag" ? 0 : 1));
    this.last[action] = tick;
    let index = this.events.length;
    while (index > 0 && this.events[index - 1].tick > tick) index--;
    this.events.splice(index, 0, { action, at, tick, kind, power });
  }

  get active() { return this.owners.size > 0 || this.events.length > 0; }

  held(action: Action) {
    for (const owned of this.owners.values()) if (owned === action) return true;
    return false;
  }

  press(id: string, action: Action, at: number, y = 0) {
    if (this.owners.has(id)) return false;
    const repeated = this.held(action);
    if (action === "plunger") {
      if (repeated || this.chargingAt || this.events.some(event => event.action === action)) return false;
      this.origin = y;
    }
    this.owners.set(id, action);
    if (!repeated || action === "nudgeLeft" || action === "nudgeRight") this.enqueue(at, action, "press");
    return true;
  }

  move(id: string, at: number, y: number, travel: number) {
    if (this.owners.get(id) !== "plunger") return;
    const dy = y - this.origin;
    if (Math.abs(dy) >= 5 || this.drag >= 0 || this.events.some(event => event.kind === "drag")) {
      this.enqueue(at, "plunger", "drag", Math.min(1, Math.max(0, dy / Math.max(travel, 1))));
    }
  }

  release(id: string, at: number, cancelled = false) {
    const action = this.owners.get(id);
    if (!action) return;
    this.owners.delete(id);
    if (cancelled && action === "plunger") {
      // Discard even an unconsumed press. Another finger may immediately
      // begin a fresh pull before the next simulation tick.
      this.events = this.events.filter(event => event.action !== "plunger");
      delete this.last.plunger;
      this.drag = -1;
      this.chargingAt = this.state.charge = 0;
      return;
    }
    if (!this.held(action) && action !== "nudgeLeft" && action !== "nudgeRight") {
      this.enqueue(at, action, cancelled ? "cancel" : "release");
    }
  }

  clear() {
    this.owners.clear();
    this.events.length = 0;
    this.consumedThrough = 0;
    this.last = {};
    this.chargingAt = 0;
    this.drag = -1;
    Object.assign(this.state, blankControls());
  }

  private power(tick: number) {
    if (!this.chargingAt) return 0;
    return this.drag >= 0 ? this.drag : Math.min(1, (tick - this.chargingAt) / chargeTicks);
  }

  consume(tick: number, observed?: (edge: Edge) => void) {
    this.consumedThrough = tick;
    const state = this.state;
    state.nudge = 0;
    state.launch = 0;
    while (this.events.length && this.events[0].tick <= tick) {
      const edge = this.events.shift()!;
      const { action, kind } = edge;
      if (action === "left" || action === "right") {
        state[action] = kind === "press";
      } else if (action === "plunger") {
        if (kind === "press") this.chargingAt = tick;
        else if (kind === "drag") this.drag = edge.power;
        else {
          if (kind === "release") state.launch = this.power(tick);
          this.chargingAt = 0;
          this.drag = -1;
        }
      } else {
        // Opposite nudges on one tick cancel as cabinet accelerations.
        state.nudge = (state.nudge + (action === "nudgeLeft" ? -1 : 1)) as Controls["nudge"];
      }
      observed?.(edge);
    }
    state.charge = this.power(tick);
    return state;
  }
}
