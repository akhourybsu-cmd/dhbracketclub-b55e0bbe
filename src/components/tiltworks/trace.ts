import type { Controls, Game } from "@/lib/tiltworks/types";
import { skipBonus } from "@/lib/tiltworks/game";
import type { Edge, Inputs } from "./inputs";

interface Response {
  code: string;
  received: number;
  consumed: number;
  tick: number;
  changedTick?: number;
  drawn?: number;
  baseline?: number;
}

// Dev-only, opt-in via ?tiltdebug. Replay keeps the input stream, not ball
// positions. Ordinary games never allocate a history or collect instrumentation.
export class Trace {
  lines = true;
  slow = false;
  replaying = false;
  replayEnded = false;
  skipped = new Set<number>();
  readonly metrics = { frames: [] as number[], inputs: [] as Response[] };
  private frames: Controls[] = [];
  private pending: Response[] = [];
  private previous = 0;

  constructor(readonly inputs: Inputs) {}

  get length() { return this.frames.length; }

  start(replay: boolean) {
    this.replaying = replay;
    this.replayEnded = false;
    this.metrics.frames.length = this.metrics.inputs.length = 0;
    this.resetFrame();
    if (!replay) {
      this.frames.length = 0;
      this.skipped.clear();
    }
  }

  resetFrame() {
    this.previous = 0;
    this.pending.length = 0;
  }

  replayFrame(game: Game) {
    if (!this.replaying) return;
    if (this.skipped.has(game.tick)) skipBonus(game);
    return this.frames[game.tick];
  }

  consumed = (edge: Edge) => {
    if (edge.kind !== "press" || !(edge.action === "left" || edge.action === "right")) return;
    const response = { code: edge.action, received: edge.at, consumed: performance.now(), tick: edge.tick };
    this.pending.push(response);
    this.metrics.inputs.push(response);
  };

  beforeTick(game: Game, state: Controls) {
    if (!this.replaying) this.frames.push({ ...state });
    for (const response of this.pending) {
      response.baseline ??= game.bats.find(bat => bat.side === response.code)?.angle;
    }
  }

  afterTick(game: Game) {
    if (this.replaying && game.tick >= this.length) this.replayEnded = true;
    for (const response of this.pending) {
      if (response.baseline !== game.bats.find(bat => bat.side === response.code)?.angle)
        response.changedTick ??= game.tick;
    }
  }

  drawn(game: Game, at: number) {
    if (this.previous && this.metrics.frames.length < 18000) this.metrics.frames.push(at - this.previous);
    this.previous = at;
    for (let i = this.pending.length - 1; i >= 0; i--) {
      const response = this.pending[i];
      if (response.changedTick !== undefined &&
          response.baseline !== game.bats.find(bat => bat.side === response.code)?.angle) response.drawn = at;
      if (response.drawn || game.tick - response.tick > 24) this.pending.splice(i, 1);
    }
  }
}
