import { describe, expect, it } from "vitest";
import { integrate, newBall, rollingGravity, simCos, simSin } from "@/lib/tiltworks/physics";
import { cabinet } from "@/lib/tiltworks/table";
import type { Ball, BatSpec, World, Table, Rail } from "@/lib/tiltworks/types";
import { HZ } from "@/lib/tiltworks/types";

const empty = { sense() {}, hit() {} };
function level(): Table {
  return {
    width: 680,
    height: 900,
    bats: [],
    posts: [],
    rails: [],
    sensors: [],
    physics: { ...cabinet.physics, pitch: 0, rollingLoss: 0, spring: 0, drive: 0, damping: 0 },
  };
}
function scene(table: Table): World {
  return {
    table,
    tick: 0,
    diagnostics: true,
    contacts: [],
    ax: 0,
    ay: 0,
    balls: [],
    bats: table.bats.map((f) => ({ ...f, angle: f.rest, held: false, omega: 0 })),
  };
}
function add(w: World, x: number, y: number, vx: number, vy: number) {
  const b = newBall(w.balls.length);
  Object.assign(b, { where: "field", x, y, vx, vy });
  w.balls.push(b);
  return b;
}
function energy(w: World) {
  const p = w.table.physics;
  return (
    w.balls.reduce(
      (total, b) => total + p.mass * (b.vx ** 2 + b.vy ** 2 + 0.4 * (p.radius * b.spin) ** 2),
      0,
    ) + w.bats.reduce((sum, b) => sum + p.inertia * b.omega ** 2, 0)
  );
}
function wall(y: number, x = 0, to = 300): Rail {
  return { id: "guide", a: { x, y }, b: { x: to, y }, kind: "rail", r: 0.25 };
}
const bat: BatSpec = { x: 70, y: 140, length: 76, rest: 0.2, raised: -0.5, heel: 13, tip: 7, side: "left" };
describe("Tiltworks whitewood", () => {
  it("tracks the tapered flipper and launch arch to machine precision using portable trig", () => {
    let error = 0;
    for (let i = -2048; i <= 2048; i++) {
      const angle = (i * Math.PI) / 1024;
      error = Math.max(error, Math.abs(simSin(angle) - Math.sin(angle)), Math.abs(simCos(angle) - Math.cos(angle)));
    }
    expect(error).toBeLessThan(2e-15);
  });
  it("does not skip a rail on a row boundary or at speeds outside the fast path", () => {
    for (const speed of [400, 23000]) {
      const t = level();
      t.rails = [wall(64), wall(192)];
      const w = scene(t);
      const b = add(w, 120, speed === 400 ? 177 : 100, 0, speed);
      integrate(w, empty);
      expect(b.vy).toBeLessThan(0);
      expect(b.y).toBeLessThan(192 - t.physics.radius);
      expect(w.contacts.map((c) => c.id)).toEqual(["guide"]);
    }
  });
  it("uses one sphere rolling model and changes neither time nor gravity with frame size", () => {
    const t = level();
    t.physics.pitch = 6.5;
    expect(rollingGravity(t.physics)).toBeCloseTo((5 / 7) * 9810 * Math.sin((6.5 * Math.PI) / 180), 6);
    const w = scene(t),
      b = add(w, 0, 0, 0, 0);
    for (let i = 0; i < HZ; i++) integrate(w, empty);
    expect(b.vy).toBeCloseTo(rollingGravity(t.physics), 6);
  });
  it("runs a wide, three-bat switch test cabinet with its own rules and no yard hooks", () => {
    const t = level();
    t.bats = [bat, { ...bat, x: 235 }, { ...bat, x: 580 }];
    t.sensors = [{ id: "gong", a: { x: 450, y: 600 }, b: { x: 610, y: 600 } }];
    const w = scene(t);
    add(w, 511, 599, 0, 5000);
    let score = 0;
    for (let i = 0; i < 3; i++)
      integrate(w, {
        ...empty,
        sense(_, id) {
          if (id === "gong") score += 7;
        },
      });
    expect(w.bats.length).toBe(3);
    expect(score).toBe(7);
  });
  it("sweeps rotating rubber even if both end poses clear a stationary ball", () => {
    const t = level();
    t.bats = [{ ...bat, rest: 0.6, raised: -0.6 }];
    const w = scene(t);
    w.bats[0].omega = -1.2 * HZ;
    const b = add(w, 145, 140, 0, 0),
      before = energy(w);
    integrate(w, empty);
    expect(b.vy).toBeLessThan(-1000);
    expect(w.bats[0].omega).toBeGreaterThan(-1.2 * HZ);
    expect(energy(w)).toBeLessThanOrEqual(before + 0.01);
  });
  it("replays 10,000 seeded high-speed contacts, pinches and switch crossings without a missed hit or added energy", () => {
    for (let seed = 1; seed <= 10000; seed++) {
      let x = seed;
      const sample = () => {
        x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
        return x / 4294967296;
      };
      const t = level(),
        test = seed % 10;
      if (test === 4 || test === 5 || test === 6) t.bats = [bat];
      const w = scene(t),
        speed = 6400 + sample() * 6500;
      let b: Ball,
        verify: () => boolean,
        hits = 0;
      switch (test) {
        case 0:
        case 1: {
          t.rails = test ? [wall(100, 0, 150), wall(100, 150, 300)] : [wall(100)];
          b = add(w, 150 + sample() - 0.5, 69, sample() * 500 - 250, speed);
          verify = () => b.y <= 86.251 && b.vy < 0;
          break;
        }
        case 2: {
          t.posts = [{ id: "nail", x: 150, y: 100, r: 3, kind: "post" }];
          b = add(w, 150 + 16.5 - sample() * 2 - 0.01, 80, 0, speed);
          verify = () => b.vx > 0 && Math.hypot(b.x - 150, b.y - 100) >= 16.49;
          break;
        }
        case 3: {
          b = add(w, 120, 100, speed, 0);
          const other = add(w, 171, 100 + sample() * 8, -speed, 0);
          verify = () => other.x > b.x && Math.hypot(other.x - b.x, other.y - b.y) >= 26.99 && b.vx < 0;
          break;
        }
        case 4:
        case 5:
        case 6: {
          const f = w.bats[0];
          f.omega = test === 6 ? 0 : -10 - sample() * 24;
          const distance = test === 4 ? 75 + sample() * 3 : test === 5 ? 24 + sample() * 34 : sample() * 4;
          b = add(w, 70 + distance, 140 + Math.sin(0.2) * distance - 37, 0, speed);
          verify = () =>
            w.contacts.some((c) => c.id === "left") && b.y < 137 + Math.sin(f.angle) * distance;
          break;
        }
        case 7: {
          t.rails = [{ ...wall(100), kind: "gate" }];
          b = add(w, 130, 65, 0, speed + 2500);
          const rising = add(w, 214, 130, 0, -speed - 3000);
          verify = () => b.y < 87 && rising.y < 100 && rising.vy < 0;
          break;
        }
        case 8: {
          t.rails = [wall(100), wall(128 + sample() * 0.5)];
          b = add(w, 150, 114, 0, speed);
          verify = () => b.y >= 113.749 && b.y <= t.rails[1].a.y - 13.749;
          break;
        }
        default: {
          t.sensors = [{ id: "crest", a: { x: 160, y: 100 }, b: { x: 115, y: 100 } }];
          b = add(w, 133, 118, 0, -speed);
          verify = () => hits === 1 && b.y < 100;
          break;
        }
      }
      const before = energy(w);
      integrate(w, {
        ...empty,
        sense() {
          hits++;
        },
      });
      if (
        !verify() ||
        !Number.isFinite(energy(w)) ||
        energy(w) > before + 1e-4 ||
        w.balls.some((q) => !(q.x >= 0 && q.x < t.width && q.y >= 0 && q.y < t.height))
      ) {
        throw Error(
          "Replay seed " + seed + " energy " + before + " -> " + energy(w) + " " + JSON.stringify(w.balls),
        );
      }
    }
  }, 30000);
});
