import { describe, expect, it } from "vitest";
import { createGame, objective, skipBonus, tickGame } from "@/lib/tiltworks/game";
import { rollingGravity } from "@/lib/tiltworks/physics";
import { awards } from "@/lib/tiltworks/rules";
import { enter } from "@/lib/tiltworks/tracks";
import { HZ, type Ball, type Controls, type Game, type Side } from "@/lib/tiltworks/types";

const blank: Controls = { left: false, right: false, launch: 0, nudge: 0, charge: 0 };
function step(g: Game, n = 1, keys: Partial<Controls> = {}) {
  const c = { ...blank, ...keys };
  for (let i = 0; i < n; i++) tickGame(g, c);
}
function until(g: Game, test: () => boolean, n = 1200, c: Partial<Controls> = {}) {
  while (!test() && n-- > 0) step(g, 1, c);
  expect(test(), JSON.stringify([g.tick, g.phase, g.score, g.balls[0].where, objective(g)])).toBe(true);
}
function field(b: Ball, x: number, y: number, vx = 0, vy = 0) {
  Object.assign(b, {
    where: "field",
    x,
    y,
    vx,
    vy,
    spin: 0,
    z: 0,
    launched: true,
    cooldown: 0,
    lastX: x,
    lastY: y,
  });
}
function drain(b: Ball, x = 250) {
  field(b, x, 982, 0, 840);
}
function atFork() {
  const g = createGame("right");
  step(g, 1200, { right: true });
  step(g, 208);
  until(g, () => g.forkBall >= 0, 120, { right: true });
  return g;
}
function replay(rate: number, drops = false) {
  const g = createGame("right");
  const changes = [
    [0, 0, 1],
    [1200, 0, 0],
    [1408, 0, 1],
    [1540, 1, 1],
    [2755, 0, 1],
    [2963, 1, 1],
    [4303, 0, 1],
    [4463, 1, 1],
  ];
  const events = [],
    samples = [];
  let frame = 0,
    prev = 0,
    next = 0;
  const c = { ...blank };
  while (g.tick < 4890) {
    frame++;
    if (drops && frame % 11 === 0) continue;
    const target = Math.min(4890, Math.floor((frame * HZ) / rate));
    while (g.tick < target) {
      if (changes[next]?.[0] === g.tick) {
        const [, l, r] = changes[next++];
        c.left = !!l;
        c.right = !!r;
      }
      tickGame(g, c);
      for (const e of g.events)
        if (e.seq > prev) {
          events.push(e);
          prev = e.seq;
        }
      if (g.tick % 120 === 0)
        samples.push([
          g.tick,
          g.score,
          g.digits,
          g.phase,
          ...g.balls.flatMap((b) => [b.where, b.x, b.y, b.vx, b.vy, b.spin]),
        ]);
    }
  }
  return { events, samples, score: g.score, turn: g.turn, multi: g.multiball, combos: g.combos };
}
describe("Switchyard 13 · legal shots and timing", () => {
  it("repeats right cradle, Trestle, fresh left choice, left cradle, Express, Station and Midnight using only controls", () => {
    const r = replay(60);
    expect(
      r.events
        .filter((e) =>
          ["ramp", "return", "orbit", "combo", "station", "gate", "multiball", "search"].includes(e.type),
        )
        .map((e) => e.type),
    ).toEqual(["ramp", "return", "orbit", "combo", "return", "station", "gate", "multiball"]);
    expect(r.events.filter((e) => e.type === "plate").map((e) => e.id)).toEqual(["ramp", "orbit"]);
    expect(r.combos).toBe(1);
    expect(r.multi).toBe(true);
    expect(r.turn).toBe(1);
    expect(r.score).toBe(110900);
    for (const hz of [30, 60, 90, 120]) expect(replay(hz, true)).toEqual(r);
  }, 30000);
  it.each(["left", "right"] as const)(
    "holds a settled %s cradle for ten seconds, with honest early and late misses",
    (side) => {
      const g = createGame(side);
      const c = { [side]: true };
      step(g, 1200, c);
      const b = g.balls[0],
        { x, y } = b;
      let shift = 0;
      for (let i = 0; i < 10 * HZ; i++) {
        step(g, 1, c);
        shift = Math.max(shift, Math.hypot(b.x - x, b.y - y));
      }
      expect(shift).toBeLessThan(0.1);
      expect(g.recovered).toBe(false);
      expect(g.seq).toBeLessThan(12);
      const trial = (delay: number) => {
        const w = { ...g, balls: structuredClone(g.balls), bats: structuredClone(g.bats), events: [] };
        step(w, delay);
        step(w, 68, c);
        return w.balls[0].where;
      };
      expect(trial(160)).toBe("station");
      expect(trial(198)).toBe("field");
      for (let i = 206; i < 211; i++) expect(trial(i)).toBe(side === "left" ? "orbit" : "ramp");
      expect(trial(218)).toBe("field");
    },
  );
  it.each(["left", "right"] as const)("throws %s on the first input tick with a seven-tick free stroke", (side) => {
    const g = createGame();
    const f = g.bats[side === "left" ? 0 : 1];
    const hold = { [side]: true };
    step(g, 1, hold);
    expect(Math.abs(f.angle - f.rest) * f.length).toBeGreaterThan(2);
    step(g, 3, hold);
    expect(Math.abs(f.angle - f.rest) * f.length).toBeGreaterThan(28);
    step(g, 2, hold);
    expect(f.angle).not.toBe(f.raised);
    step(g, 1, hold);
    expect([f.angle, f.omega]).toEqual([f.raised, 0]);
    step(g);
    expect(f.angle).not.toBe(f.raised);
  });
  it.each(["left", "right"] as const)("keeps each %s moving shot open across consecutive release ticks", (side) => {
    for (const delay of [203, 204, 205, 206, 207, 229, 230, 231, 232, 233]) {
      const g = createGame(side);
      step(g, delay);
      const station = delay < 220;
      until(g, () => station ? g.balls[0].where === "station" : !!(g.ramps + g.orbits), 300, { [side]: true });
      expect([g.ramps, g.orbits]).toEqual(station ? [0, 0] : side === "left" ? [0, 1] : [1, 0]);
    }
  });
  it("distinguishes a returning tap, full stroke and immediate re-fire with a loaded bat", () => {
    const g = createGame();
    const f = g.bats[0];
    step(g, 2, { left: true });
    step(g, 4);
    expect(f.angle).toBeGreaterThan(f.raised);
    expect(f.angle).toBeLessThan(f.rest);
    step(g, 5);
    expect(f.omega).toBeGreaterThan(0);
    step(g, 12, { left: true });
    expect(f.angle).toBeCloseTo(f.raised, 5);
    const k = createGame("left");
    field(k.balls[0], 205, 885, 0, 100);
    step(k, 5, { left: true });
    const free = createGame();
    step(free, 5, { left: true });
    expect(k.bats[0].angle).toBeGreaterThan(free.bats[0].angle);
  });
  it("dead-bounces a fast feed across and softens it only in a narrow drop catch window", () => {
    function drop(delay: number) {
      const g = createGame("left");
      g.diagnostics = true;
      const b = g.balls[0];
      field(b, 182, 586, 0, 850);
      step(g, delay, { left: true });
      until(g, () => g.contacts.some((c) => c.id === "left"));
      const speed = Math.hypot(b.vx, b.vy);
      step(g, 200);
      return { speed, x: b.x };
    }
    expect(drop(0).x).toBeGreaterThan(290);
    expect(drop(61).speed).toBeGreaterThan(200);
    expect(drop(64).speed).toBeLessThan(120);
    expect(drop(67).speed).toBeGreaterThan(200);
  });
  it.each([
    [0, 1],
    [1, 0.75],
    [2, 0.5],
    [2, 0.58],
  ])("lights lane %i by plunge power alone and pays once", (lane, power) => {
    const g = createGame();
    g.skill = lane;
    step(g, 1, { launch: power });
    until(g, () => g.firstExit);
    const save = g.saveUntil;
    expect(save - g.tick).toBe(HZ * 8);
    until(g, () => !g.skillOpen);
    expect(g.score).toBe(25000);
    drain(g.balls[0]);
    step(g);
    expect(objective(g)).toMatch(/Ball saved/);
    until(g, () => g.phase === "ready");
    expect(objective(g)).toBe("Ball saved · launch again");
    step(g, 1, { launch: power });
    until(g, () => g.balls[0].launched);
    expect(g.saveUntil).toBe(0);
    expect(g.skillOpen).toBe(false);
  });
  it.each([22, 250, 478])(
    "drains a straight center or outlane miss from x=%i through the real trough once",
    (x) => {
      const g = createGame("right"),
        b = g.balls[0];
      field(b, x, 660, 0, 200);
      until(g, () => g.phase === "bonus", 360);
      expect(b.y).toBeCloseTo(g.table.drainY);
      expect(b.where).toBe("trough");
      expect(g.events.filter((e) => e.type === "drain")).toHaveLength(1);
      expect(g.score).toBe(0);
    },
  );
  it.each([
    [20.5, 290],
    [479.5, 290],
    [488, 110],
  ])("sheds slow balls at x=%f from the shoulder or shooter gate without search", (x, y) => {
    const g = createGame("right"),
      b = g.balls[0];
    field(b, x, y, 0, 200);
    // Clear the guide itself. The pop bumpers below may keep the ball live.
    until(g, () => b.y >= (y < 182 ? 182 : 448), HZ * 4);
    expect(b.search).toBe(0);
  });
  it("returns an under-plunge and rolls a weak ramp and orbit back without credit", () => {
    const g = createGame();
    step(g, 1, { launch: 0.15 });
    until(g, () => g.phase === "ready");
    expect([g.turn, g.score, g.firstExit, g.saveUntil]).toEqual([1, 0, false, 0]);
    expect(objective(g)).toBe("Too soft · hold to 50%");
    step(g, 1, { launch: 0.5 });
    expect(objective(g)).toBe("Aim for the right lane");
    until(g, () => !g.skillOpen);
    expect(g.score).toBe(awards.skill);
    for (const shot of ["ramp", "orbit"] as const) {
      const w = createGame("left"),
        b = w.balls[0];
      field(b, shot === "ramp" ? 105 : 395, 449, 0, -410);
      step(w);
      expect(b.where).toBe(shot);
      until(w, () => b.where === "field");
      expect(b.vy).toBeGreaterThan(0);
      expect(w.digits).toBe(0);
    }
  });
});
describe("Switchyard 13 · device and award boundaries", () => {
  it.each(["left", "right"] as const)(
    "locks the %s rail and does not throw the switch under a ball",
    (side: Side) => {
      const g = atFork();
      expect(g.forkSide).toBe("left");
      step(g, 4, { right: true });
      expect(g.forkSide).toBe("left");
      step(g);
      step(g, 1, { left: true, right: true });
      expect(g.forkSide).toBe("left");
      step(g);
      step(g, 1, { right: true });
      expect(g.forkSide).toBe("right");
      step(g);
      step(g, 1, { [side]: true });
      step(g, g.forkUntil - g.tick - 1);
      step(g, 1, { [side === "left" ? "right" : "left"]: true });
      expect(g.forkSide).toBe(side);
      step(g, 30);
      expect(g.balls[0].where).toBe(side);
      until(g, () => g.forkBall === -1);
      expect(g.balls[0].x).toBeCloseTo(side === "left" ? 68 : 432, 0);
      expect(g.ramps).toBe(1);
    },
  );
  it.each([650, 2900])("limits bumper and sling work even on a %i mm/s strike", (speed) => {
    for (const kind of ["pop", "sling"] as const) {
      const g = createGame("left");
      const p = g.table.physics;
      const b = g.balls[0];
      const unit = Math.hypot(119, 45);
      const [nx, ny] = kind === "pop" ? [0, 1] : [119 / unit, -45 / unit];
      // Approach the lower edge of the pop or the middle of the sling rubber.
      const [x, y] = kind === "pop" ? [190, 316] : [124.5 + 19 * nx, 751.5 + 19 * ny];
      field(b, x, y, -speed * nx, -speed * ny);
      const incoming = speed * (1 - p.rollingLoss / HZ) - ny * rollingGravity(p) / HZ;
      step(g);
      const rebound = incoming * (kind === "pop" ? 0.55 : 0.65);
      const outgoing = b.vx * nx + b.vy * ny;
      expect(outgoing).toBeCloseTo(Math.hypot(rebound, kind === "pop" ? 1030 : 880), 6);
      expect(g.events.filter((e) => e.type === kind)).toHaveLength(1);
      expect(g.score).toBe(awards[kind]);
    }
  });
  it("holds a second arrival until the first rail clears, with only one jackpot per cycle", () => {
    const g = atFork();
    g.multiball = true;
    const b = g.balls[1];
    field(b, 105, 449, 0, -2100);
    step(g, 140, { right: true });
    expect(b.where).toBe("ramp");
    expect(g.forkBall).toBe(0);
    until(g, () => g.forkBall === 1);
    expect(g.balls[0].where).toBe("field");
    expect(g.jackpots).toBe(1);
    expect(g.ramps).toBe(2);
    expect(g.highestJackpot).toBe(75000);
  });
  it("handles the reverse order, failed and unlit scoops, D/H, repeated routes and a super cycle", () => {
    const g = createGame("right"),
      b = g.balls[0];
    function crest(shot: "ramp" | "orbit") {
      const path = g.table.tracks[shot];
      b.where = shot;
      b.archPassed = false;
      enter(path, b, 1000);
      b.distance = (shot === "ramp" ? path.length : g.table.orbitExit) - 1;
      step(g);
      if (g.forkBall !== -1) until(g, () => g.forkBall === -1);
    }
    field(b, 295, 442, 0, -1250);
    step(g, 6);
    expect(g.score).toBe(0);
    field(b, 247, 417, 0, -1250);
    step(g);
    expect(g.score).toBe(5000);
    until(g, () => b.where === "field");
    for (const x of [155, 345]) {
      field(b, x, 492, 0, -1200);
      step(g, 5);
    }
    expect(g.multiplier).toBe(2);
    expect(g.targets).toBe(0);
    crest("orbit");
    expect(g.digits).toBe(2);
    crest("orbit");
    expect(g.events.filter((e) => e.type === "plate")).toHaveLength(1);
    crest("ramp");
    expect(g.digits).toBe(3);
    g.multiball = true;
    g.digits = 0;
    field(g.balls[1], 68, 729);
    crest("orbit");
    const score = g.score;
    crest("orbit");
    expect(g.score - score).toBe(awards.route);
    g.jackpots = 3;
    field(b, 248, 416, 0, -1300);
    step(g);
    expect(g.highestJackpot).toBe(250000);
    expect(g.jackpots).toBe(0);
  });
  it("recovers a failed automatic delivery without granting a multiball or an eligible record", () => {
    const g = createGame("left");
    g.digits = 3;
    g.balls[1].launched = true; // Previously served and drained.
    field(g.balls[0], 247, 416, 0, -900);
    step(g);
    expect(g.starting).toBe(true);
    g.balls[1].until = 9999;
    step(g, HZ * 3);
    expect(g.starting).toBe(false);
    expect(g.recovered).toBe(true);
    expect(g.digits).toBe(3);
    expect(g.multiball).toBe(false);
  });
  it("settles search and forced recovery without advancing the turn or score", () => {
    const g = createGame("left"),
      b = g.balls[0];
    for (let i = 0; i < 3; i++) {
      field(b, 200, 595);
      b.lastMove = -9999;
      step(g);
    }
    expect(g.events.filter((e) => e.type === "search")).toHaveLength(3);
    expect([g.turn, g.score, g.recovered, g.phase]).toEqual([1, 0, true, "ready"]);
    expect(objective(g)).toMatch(/recovered/);
  });
  it("saves once up to the exclusive deadline, including simultaneous multiball drains", () => {
    for (const n of [1, 2]) {
      const g = createGame("multi");
      g.saveUntil = g.tick + n;
      drain(g.balls[0], 220);
      drain(g.balls[1], 290);
      step(g);
      expect(g.saveUntil).toBe(0);
      expect(g.multiball).toBe(false);
      expect(g.phase).toBe(n === 2 ? "play" : "bonus");
      if (n === 2) {
        until(g, () => g.phase === "ready");
        expect(g.turn).toBe(1);
      }
    }
    const g = createGame("multi");
    drain(g.balls[0]);
    step(g);
    expect(g.multiball).toBe(true);
    until(g, () => g.balls[0].launched && g.balls[0].where === "field");
    expect(g.saveUntil).toBe(0);
  });
  it.each(["left", "right", "plunge", "multi"] as const)(
    "ends the %s drill at its first settlement",
    (mode) => {
      const g = createGame(mode);
      g.phase = "play";
      g.saveUntil = 0;
      drain(g.balls[0], 220);
      if (mode === "multi") drain(g.balls[1], 280);
      step(g);
      skipBonus(g);
      expect(g.phase).toBe("results");
      expect(g.turn).toBe(1);
    },
  );
  it("tilts during multiball, forfeits bonus, then resets and pays each ordinary bonus exactly once", () => {
    const g = createGame("multi");
    g.mode = "standard";
    g.routes = 3;
    step(g, 3, { nudge: 1, left: true });
    expect(g.tilted).toBe(true);
    expect(g.bats[0].held).toBe(false);
    drain(g.balls[0], 220);
    drain(g.balls[1], 280);
    step(g);
    expect(g.phase).toBe("bonus");
    expect(g.score).toBe(0);
    skipBonus(g);
    skipBonus(g);
    expect(g.turn).toBe(2);
    expect(g.tilted).toBe(false);
    for (const turn of [2, 3]) {
      g.phase = "play";
      g.routes = 3;
      g.multiplier = 4;
      g.digits = 1;
      drain(g.balls[0]);
      step(g, 10);
      expect(g.score).toBe((turn - 1) * 60000);
      skipBonus(g);
      expect(g.digits).toBe(1);
    }
    expect(g.phase).toBe("results");
    expect(createGame().score).toBe(0);
  });
});
