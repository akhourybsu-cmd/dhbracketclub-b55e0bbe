import {
  HZ,
  type Ball,
  type Game,
  type Mode,
  type Location,
  type Cue,
  type Controls,
  type Side,
  type Surface,
  type Contact,
} from "./types.ts";
import { cabinet } from "./table.ts";
import { clamp, integrate, magnitude, newBall, type Devices } from "./physics.ts";
import { enter, onRail, roll } from "./tracks.ts";
import { awards as A, timing as T } from "./rules.ts";
export { cabinet };
export { objective, rules } from "./rules.ts";

const seconds = (s: number) => Math.round(s * HZ);
const bit = (s: string) => (s === "ramp" || s === "left" || s === "D" ? 1 : 2);
const occupied = (b: Ball) => b.where !== "trough";
function log(g: Game, b: Ball, type: Cue, value = 0, id = "") {
  g.events.push({ type, id, value, x: b.x, y: b.y, tick: g.tick, seq: ++g.seq, ball: b.id });
}
function pay(g: Game, b: Ball, type: Cue, value: number, id = "") {
  if (!g.tilted) {
    g.score += value;
    log(g, b, type, value, id);
  }
}
function place(g: Game, b: Ball, where: Location) {
  b.where = where;
  b.since = b.lastMove = g.tick;
  b.z = 0;
  b.lastX = b.x;
  b.lastY = b.y;
  b.search = 0;
}
function feed(g: Game, b: Ball, side: Side) {
  Object.assign(b, { x: side === "left" ? 68 : 432, y: 729, vx: 0, vy: 210, spin: 0, launched: true });
  place(g, b, "field");
}
function shoot(g: Game, b: Ball, power: number, auto: boolean) {
  place(g, b, "field");
  b.auto = auto;
  b.vy = -(g.table.spring[0] + g.table.spring[1] * clamp(power, 0, 1));
  g.charge = 0;
  g.phase = "play";
  log(g, b, "plunge", power);
}
function serve(g: Game, b: Ball, reason: Game["serveReason"] | "auto") {
  Object.assign(b, newBall(b.id), g.table.shooter);
  place(g, b, "shooter");
  if (reason === "auto") shoot(g, b, 0.92, true);
  else {
    g.serveReason = reason;
    g.phase = "ready";
  }
}
function next(g: Game) {
  g.turn++;
  g.tilted = false;
  g.tilt = 0;
  g.targets = 0;
  g.multiplier = 1;
  g.routes = 0;
  g.firstExit = false;
  g.skillOpen = true;
  g.skill = (g.turn + 1) % 3;
  g.saveUntil = 0;
  g.nextAt = 0;
  g.bonus = 0;
  g.endBonus = 0;
  g.spinnerSpeed = 0;
  g.spinnerCredit = 0;
  serve(g, g.balls[0], "new");
}
export function createGame(mode: Mode = "standard"): Game {
  const g: Game = {
    table: cabinet,
    mode,
    phase: "attract",
    tick: 0,
    turn: 0,
    score: 0,
    tilted: false,
    tilt: 0,
    multiball: false,
    saveUntil: 0,
    digits: 0,
    jackpots: 0,
    bonus: 0,
    multiplier: 1,
    combos: 0,
    highestJackpot: 0,
    ramps: 0,
    orbits: 0,
    recovered: false,
    skill: 0,
    events: [],
    seq: 0,
    targets: 0,
    spinner: 0,
    spinnerSpeed: 0,
    forkSide: "left",
    forkUntil: 0,
    forkBall: -1,
    nextAt: 0,
    charge: 0,
    serveReason: "new",
    firstExit: false,
    skillOpen: false,
    routes: 0,
    starting: false,
    nudgeAt: -100,
    nudgeSign: 0,
    spinnerCredit: 0,
    endBonus: 0,
    diagnostics: false,
    ax: 0,
    ay: 0,
    contacts: [],
    balls: [newBall(0), newBall(1)],
    bats: cabinet.bats.map((b) => ({ ...b, angle: b.rest, omega: 0, held: false })),
  };
  if (mode === "attract") return g;
  next(g);
  if (mode === "left" || mode === "right" || mode === "multi") {
    g.phase = "play";
    g.firstExit = true;
    g.skillOpen = false;
    feed(g, g.balls[0], mode === "multi" ? "left" : mode);
    if (mode === "multi") {
      feed(g, g.balls[1], "right");
      g.multiball = true;
      g.saveUntil = g.tick + seconds(T.rescue);
    }
  }
  return g;
}
function route(g: Game, b: Ball, name: "ramp" | "orbit") {
  if (g.tilted) return;
  const flag = bit(name);
  pay(g, b, name, A.route);
  if (name === "ramp") g.ramps++;
  else g.orbits++;
  g.routes++;
  if (b.combo && b.combo !== flag && g.tick < b.comboUntil) {
    g.combos++;
    pay(g, b, "combo", A.combo);
  }
  b.combo = 0;
  b.comboUntil = 0;
  if (g.multiball) {
    if (!(g.jackpots & flag)) {
      pay(g, b, "jackpot", A.jackpot, name);
      g.highestJackpot = Math.max(A.jackpot, g.highestJackpot);
      g.jackpots |= flag;
    }
  } else if (!g.starting) {
    const old = g.digits;
    g.digits |= flag;
    if (old !== g.digits) log(g, b, "plate", 0, name);
    if (old !== 3 && g.digits === 3) log(g, b, "lit");
  }
}
function hit(g: Game, b: Ball, kind: Surface, c: Contact) {
  if (kind === "pop" || kind === "sling" || kind === "target") {
    if (b.armed.has(c.id) || g.tilted || c.speed < (kind === "sling" ? 110 : 10)) return;
    b.armed.add(c.id);
    pay(g, b, kind, A[kind], c.id);
    if (kind === "target") {
      g.targets |= bit(c.id);
      if (g.targets === 3) {
        g.targets = 0;
        g.multiplier = Math.min(5, g.multiplier + 1);
      }
    } else {
      // The coil has a fixed amount of work per strike. Add it to the
      // rebound's normal kinetic energy, leaving tangential motion alone.
      const kickSpeed = kind === "pop" ? 1030 : 880;
      const rebound = Math.max(0, c.nx * b.vx + c.ny * b.vy);
      const impulse = magnitude(rebound, kickSpeed) - rebound;
      b.vx += c.nx * impulse;
      b.vy += c.ny * impulse;
    }
  } else if (c.id === "plunger" && !b.launched && !b.auto && !g.tilted) {
    serve(g, b, "short");
  } else if (c.speed > 140) log(g, b, "hit", c.speed, c.id);
}
function rearm(g: Game, b: Ball) {
  for (const id of b.armed) {
    const post = g.table.posts.find((p) => p.id === id);
    if (post) {
      if (magnitude(post.x - b.x, post.y - b.y) > post.r + 24) b.armed.delete(id);
    } else {
      const l = g.table.rails.find((p) => p.id === id);
      if (!l) {
        b.armed.delete(id);
        continue;
      }
      const x = l.b.x - l.a.x,
        y = l.b.y - l.a.y;
      const t = clamp(((b.x - l.a.x) * x + (b.y - l.a.y) * y) / (x * x + y * y), 0, 1);
      if (magnitude(l.a.x + t * x - b.x, l.a.y + t * y - b.y) > l.r + 25) b.armed.delete(id);
    }
  }
}
function kick(g: Game, b: Ball) {
  place(g, b, "field");
  b.x = g.table.station.x;
  b.y = 419;
  b.vx = -130;
  b.vy = 440;
  b.spin = 0;
  log(g, b, "kick");
}
function capture(g: Game, b: Ball) {
  if (g.balls.some((a) => a.where === "station")) return;
  place(g, b, "station");
  b.x = g.table.station.x;
  b.y = g.table.station.y;
  b.vx = b.vy = 0;
  b.until = g.tick + seconds(T.kick);
  if (g.multiball && g.jackpots === 3) {
    g.highestJackpot = A.super;
    pay(g, b, "super", A.super);
    g.jackpots = 0;
  } else if (!g.multiball && g.digits === 3) {
    g.digits = 0;
    g.starting = true;
    g.saveUntil = 0;
    pay(g, b, "station", A.lit);
    b.until = g.tick + seconds(T.failed);
    const extra = g.balls.find((a) => !occupied(a));
    if (extra) {
      place(g, extra, "pending");
      extra.launched = false; // Require a fresh gate crossing, even on the second multiball.
      extra.until = g.tick + seconds(0.32);
    }
  } else pay(g, b, "station", A.station);
}
function sense(g: Game, b: Ball, id: string) {
  if (id === "drain") {
    place(g, b, "trough");
    b.combo = 0;
    log(g, b, "drain");
    if (!g.tilted && g.tick < g.saveUntil) {
      g.saveUntil = 0;
      place(g, b, "pending");
      b.until = g.tick + seconds(0.5);
      log(g, b, "save");
    }
    return;
  }
  if (id === "launch" && !b.launched) {
    b.launched = true;
    log(g, b, "gate");
    if (!g.firstExit && !g.tilted) {
      g.firstExit = true;
      g.saveUntil = g.tick + seconds(T.save);
    }
    if (g.starting) {
      const held = g.balls.find((a) => a.where === "station");
      if (held) held.until = g.tick + seconds(0.24);
    }
    return;
  }
  if (g.tilted) return;
  if (id.startsWith("lane-") && g.skillOpen && b.launched) {
    g.skillOpen = false;
    if (id === "lane-" + g.table.lanes[g.skill].x) pay(g, b, "skill", A.skill, id);
  }
  if (id === "station") capture(g, b);
  if ((id === "ramp" || id === "orbit") && g.tick >= b.cooldown) {
    const path = g.table.tracks[id],
      p = path.points[1],
      q = path.points[0];
    const speed = (b.vx * (p.x - q.x) + b.vy * (p.y - q.y)) / p.s;
    if (speed <= 0) return;
    if (g.balls.some((a) => a !== b && a.where === id && a.distance < 28)) {
      b.vy = Math.abs(b.vy) * 0.6;
      return;
    }
    place(g, b, id);
    b.archPassed = false;
    b.armed.clear();
    enter(path, b, speed * 0.94);
    if (id === "orbit") {
      g.spinnerSpeed = Math.min(115, g.spinnerSpeed + speed * 0.035);
      log(g, b, "spinner", speed, "entry");
    }
  }
}
function fork(g: Game, b: Ball) {
  place(g, b, "fork");
  b.z = g.table.tracks.ramp.points[g.table.tracks.ramp.points.length - 1].z;
  b.speed = b.vx = b.vy = 0;
  g.forkBall = b.id;
  g.forkSide = "left";
  g.forkUntil = g.tick + seconds(T.choice);
  route(g, b, "ramp");
  log(g, b, "fork");
}
function travel(g: Game, b: Ball) {
  const loc = b.where;
  if (loc === "fork") {
    if (g.tick >= g.forkUntil + seconds(T.lock) || g.tilted) {
      place(g, b, g.forkSide);
      enter(g.table.tracks[g.forkSide], b, 205);
      log(g, b, "switch", 0, g.forkSide);
    }
    return;
  }
  if (loc !== "ramp" && loc !== "left" && loc !== "right" && loc !== "orbit") return;
  const path = g.table.tracks[loc],
    wire = loc === "left" || loc === "right";
  const stop = path.length - 29;
  if (b.queued) {
    if (g.forkBall >= 0) return;
    // Release the escapement with the incoming momentum stored by its spring.
    b.speed = b.queued;
    b.queued = 0;
  }
  roll(path, b, g.table.physics);
  const other = g.balls[1 - b.id];
  if (other.where === loc && other.distance > b.distance && other.distance - b.distance < 27) {
    if (b.speed > other.speed) {
      const change = (b.speed - other.speed) * 0.93;
      b.speed -= change;
      other.speed += change;
    }
    b.distance = other.distance - 27;
    onRail(path, b);
  }
  if (loc === "ramp" && g.forkBall >= 0 && b.distance > stop && b.speed > 0) {
    b.queued = b.speed;
    b.distance = stop;
    b.speed = 0;
    onRail(path, b);
    return;
  }
  if (b.distance <= 0 && b.speed <= 0) {
    b.distance = 0;
    onRail(path, b);
    place(g, b, "field");
    b.cooldown = g.tick + 12;
    return;
  }
  if (loc === "orbit" && !b.archPassed && b.distance >= g.table.orbitExit) {
    b.archPassed = true;
    route(g, b, "orbit");
  }
  if (b.distance < path.length) return;
  b.distance = path.length;
  onRail(path, b);
  if (loc === "ramp") {
    fork(g, b);
    return;
  }
  if (wire) g.forkBall = -1;
  place(g, b, "field");
  b.combo = wire ? 1 : 2;
  b.comboUntil = g.tick + seconds(T.combo);
  log(g, b, "return", b.speed, wire ? loc : "orbit");
}
function recover(g: Game, b: Ball) {
  g.recovered = true;
  g.saveUntil = 0;
  log(g, b, "search", 2);
  if (b.id === g.forkBall) g.forkBall = -1;
  if (g.tilted) {
    place(g, b, "trough");
    return;
  }
  serve(g, b, g.multiball ? "auto" : "recovery");
}
function search(g: Game, b: Ball) {
  const moved = magnitude(b.x - b.lastX, b.y - b.lastY) > 12;
  const held = g.bats.some((f) => f.held && Math.abs(b.x - f.x) < 92 && b.y < f.y && b.y > f.y - 72);
  if (moved || held) {
    b.lastMove = g.tick;
    b.lastX = b.x;
    b.lastY = b.y;
    b.search = 0;
    return;
  }
  if (g.tick - b.lastMove < seconds(T.search)) return;
  if (b.search >= 2) {
    recover(g, b);
    return;
  }
  b.search++;
  b.lastMove = g.tick;
  log(g, b, "search", 1);
  b.vx += b.x > 250 ? -310 : 310;
  b.vy -= 420;
}
function end(g: Game) {
  if (g.multiball && g.balls.filter(occupied).length < 2) {
    g.multiball = false;
    g.jackpots = 0;
    g.saveUntil = 0;
  }
  if (g.balls.some(occupied)) return;
  g.phase = "bonus";
  g.starting = false;
  g.nextAt = g.tick + seconds(T.bonus);
  g.bonus = g.tilted ? 0 : g.routes * A.bonus;
  g.endBonus = g.bonus * g.multiplier;
  pay(g, g.balls[0], "bonus", g.endBonus);
}
export function skipBonus(g: Game) {
  if (g.phase !== "bonus") return;
  if (g.turn === 3 || g.mode !== "standard") {
    g.phase = "results";
    log(g, g.balls[0], "results", g.score);
  } else next(g);
}
function nudge(g: Game, n: -1 | 1) {
  g.nudgeAt = g.tick;
  g.nudgeSign = n;
  g.tilt += 1;
  log(g, g.balls[0], "nudge", n);
  if (g.tilt < 2.65) return;
  g.tilted = true;
  g.tilt = 3;
  g.saveUntil = 0;
  g.starting = false;
  g.multiball = false;
  g.jackpots = 0;
  g.forkUntil = g.tick;
  log(g, g.balls[0], "tilt");
  for (const b of g.balls) {
    if (b.where === "station") kick(g, b);
    if (b.where === "pending" || (b.where === "field" && !b.launched)) place(g, b, "trough");
  }
}
const devices = new WeakMap<Game, Devices>();
export function tickGame(g: Game, c: Controls) {
  if (g.phase === "results") return;
  g.tick++;
  while (g.events.length && g.events[0].tick < g.tick - HZ) g.events.shift();
  if (g.phase === "attract") return;
  if (g.phase === "bonus") {
    if (g.tick >= g.nextAt) skipBonus(g);
    return;
  }
  g.charge = c.charge;
  if (!g.tilted) g.tilt = Math.max(0, g.tilt - 0.21 / HZ);
  if (c.nudge && g.phase === "play" && !g.tilted) nudge(g, c.nudge);
  const elapsed = g.tick - g.nudgeAt;
  g.ax = g.nudgeSign * (elapsed < 5 ? 9000 : elapsed < 20 ? -1870 : 0);
  g.ay = elapsed < 5 ? -3800 : 0;
  const left = c.left && !g.bats[0].held,
    right = c.right && !g.bats[1].held;
  for (const f of g.bats) {
    const press = c[f.side] && !g.tilted;
    if (press !== f.held) log(g, g.balls[0], press ? "flip" : "release", 0, f.side);
    f.held = press;
  }
  if (!g.tilted && g.forkBall >= 0 && g.tick < g.forkUntil && left !== right) {
    g.forkSide = left ? "left" : "right";
    log(g, g.balls[g.forkBall], "switch", 0, g.forkSide);
  }
  if (g.phase === "ready" && c.launch > 0) {
    const b = g.balls.find((b) => b.where === "shooter");
    if (b) shoot(g, b, c.launch, false);
  }
  if (g.spinnerSpeed > 0) {
    const a = g.spinnerSpeed / HZ;
    g.spinner = (g.spinner + a) % (2 * Math.PI);
    g.spinnerSpeed = Math.max(0, g.spinnerSpeed - 57 / HZ);
    g.spinnerCredit += a;
    if (g.spinnerCredit >= 2 * Math.PI) {
      g.spinnerCredit -= 2 * Math.PI;
      pay(g, g.balls[0], "spinner", A.spinner);
    }
  }
  for (const b of g.balls) {
    if (b.where === "pending" && g.tick >= b.until) serve(g, b, g.starting || g.multiball ? "auto" : "saved");
    if (b.where === "station" && g.tick >= b.until) {
      if (g.starting) {
        g.starting = false;
        const second = g.balls[1 - b.id];
        if (!second.launched || !occupied(second)) {
          // No gate evidence. Relaunch failure cannot leave a missing ball.
          place(g, second, "trough");
          g.digits = 3;
          g.recovered = true;
          log(g, b, "search", 2);
        } else {
          g.multiball = true;
          g.saveUntil = g.tick + seconds(T.rescue);
          log(g, b, "multiball");
        }
      }
      kick(g, b);
    }
    travel(g, b);
    if (b.where === "field") {
      if (b.armed.size) rearm(g, b);
      if (!b.launched && b.auto && g.tick - b.since >= seconds(T.failed) && !g.starting) recover(g, b);
      if (b.launched && b.y > 255) g.skillOpen = false;
      if (b.launched) search(g, b);
    } else if (
      (b.where === "left" ||
        b.where === "right" ||
        b.where === "ramp" ||
        b.where === "orbit" ||
        b.where === "fork") &&
      g.tick - b.since > HZ * 8
    )
      recover(g, b);
  }
  let dev = devices.get(g);
  if (!dev) {
    dev = { hit: (b, k, c) => hit(g, b, k, c), sense: (b, id) => sense(g, b, id) };
    devices.set(g, dev);
  }
  integrate(g, dev);
  if (g.phase === "play") end(g);
}
