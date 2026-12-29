// The client records only controls. Every point, drain and lamp is recomputed
// from a fresh standard cabinet by the server. The simulation stays at 240 Hz.
import { cabinet, createGame, skipBonus, tickGame } from "./game.ts";
import { awards } from "./rules.ts";
import { HZ, type Controls, type Game } from "./types.ts";

export const GAME_KEY = "tiltworks-" + cabinet.id;
export const RULESET = cabinet.id + "-v" + cabinet.version;
export const MAX_TICKS = 30 * 60 * HZ;
// Keep even a worst-case run inside the arcade's 128 KiB request limit.
export const MAX_EVENTS = 6000;
const SCALE = 1_000_000;
const SKIP = -1;
type Input = [number, number];
type Summary = { score: number; simulationTicks: number; wave: number; kills: number };

export interface Recording {
  events: Input[];
  summary: Summary;
}

function result(g: Game): Summary {
  // A cabinet has no wave tiebreaker. The second arcade stat carries the
  // verified Super Jackpot flag, never a bonus to the points or rank.
  return { score: g.score, simulationTicks: g.tick, wave: 0, kills: Number(g.highestJackpot === awards.super) };
}

export class CabinetTape {
  private events: Input[] = [];
  private held = 0;

  // Call just before the tick, including resumed holds. Charge is purely
  // presentational. Release strength is quantized identically on both ends.
  record(tick: number, c: Controls) {
    const mask = Number(c.left) + 2 * Number(c.right);
    if (this.held === mask && !c.nudge && !c.launch) return;
    this.held = mask;
    const power = Math.round(c.launch * SCALE);
    c.launch = power / SCALE;
    if (this.events.length <= MAX_EVENTS)
      this.events.push([tick, mask + (c.nudge === -1 ? 4 : c.nudge === 1 ? 8 : 0) + power * 16]);
  }

  skip(tick: number) {
    if (this.events.length <= MAX_EVENTS) this.events.push([tick, SKIP]);
  }

  finish(g: Game): Recording | null {
    if (g.phase !== "results" || g.turn !== 3 || g.recovered || g.diagnostics || g.mode !== "standard" ||
        g.tick > MAX_TICKS || this.events.length > MAX_EVENTS) return null;
    return { events: this.events, summary: result(g) };
  }
}

function invalid(): never { throw new Error("Invalid cabinet replay"); }

export function verifyCabinet(_seed: string, input: unknown, expected: Summary): Summary {
  // An electromechanical table has the same setup for every player. Tickets
  // authenticate attempts and constrain elapsed time, never vary the physics.
  const ticks = expected.simulationTicks;
  if (!Number.isSafeInteger(ticks) || ticks < 1 || ticks > MAX_TICKS ||
      !Array.isArray(input) || input.length < 3 || input.length > MAX_EVENTS) invalid();
  let last = 0, skipped = false;
  for (const pair of input) {
    if (!Array.isArray(pair) || pair.length !== 2 || !pair.every(Number.isSafeInteger)) invalid();
    const [tick, code] = pair;
    if (tick < 1 || tick > ticks || tick < last || (tick === last && (skipped || code !== SKIP)) ||
        code < SKIP || code > SCALE * 16 + 3 || (code !== SKIP && (code & 12) === 12)) invalid();
    last = tick;
    skipped = code === SKIP;
  }
  const g = createGame("standard");
  const c: Controls = { left: false, right: false, launch: 0, charge: 0, nudge: 0 };
  let index = 0;
  for (let tick = 1; tick <= ticks; tick++) {
    if (g.phase === "results" || g.recovered) invalid();
    c.launch = c.nudge = 0;
    if (input[index]?.[0] === tick && input[index][1] !== SKIP) {
      const code = input[index++][1];
      c.left = !!(code & 1);
      c.right = !!(code & 2);
      c.nudge = code & 4 ? -1 : code & 8 ? 1 : 0;
      c.launch = (code >>> 4) / SCALE;
      if ((c.launch && g.phase !== "ready") || (c.nudge && (g.phase !== "play" || g.tilted))) invalid();
    }
    tickGame(g, c);
    if (input[index]?.[0] === tick) {
      if (g.phase !== "bonus" || input[index++][1] !== SKIP) invalid();
      skipBonus(g);
    }
  }
  const actual = result(g);
  if (g.phase !== "results" || g.turn !== 3 || g.recovered || index !== input.length ||
      expected.score !== actual.score || expected.kills !== actual.kills || expected.wave !== 0) invalid();
  return actual;
}
