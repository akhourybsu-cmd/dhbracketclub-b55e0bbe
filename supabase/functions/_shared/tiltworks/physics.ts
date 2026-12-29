import type { Ball, Bat, Contact, Physics, Rail, Surface, Table, World } from "./types.ts";

export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
// Replay must agree across browser engines and the score verifier. Native trig
// and hypot can differ in the last bit, enough to change a later bank shot.
// All distances here are table-scale, safely within the range of x*x.
export const magnitude = (x: number, y: number, z = 0) => Math.sqrt(x * x + y * y + z * z);
const halfPi = Math.PI / 2;
export function simSin(angle: number) {
  // Reduce the playfield's angles to [-pi/2, pi/2] before evaluating the
  // degree-19 sine polynomial. The omitted term is below 3e-16.
  let x = angle;
  if (x > Math.PI || x < -Math.PI) x -= Math.round(x / (2 * Math.PI)) * (2 * Math.PI);
  if (x > halfPi) x = Math.PI - x;
  if (x < -halfPi) x = -Math.PI - x;
  const q = -x * x;
  let k = 1 / 121645100408832000;
  k = 1 / 355687428096000 + q * k;
  k = 1 / 1307674368000 + q * k;
  k = 1 / 6227020800 + q * k;
  k = 1 / 39916800 + q * k;
  k = 1 / 362880 + q * k;
  k = 1 / 5040 + q * k;
  k = 1 / 120 + q * k;
  k = 1 / 6 + q * k;
  return x * (1 + q * k);
}
export const simCos = (angle: number) => simSin(halfPi - angle);
export const rollingGravity = (p: Physics) => (5 / 7) * p.gravity * simSin((p.pitch * Math.PI) / 180);

export function newBall(id: number): Ball {
  return {
    id,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    spin: 0,
    where: "trough",
    lastSensor: "",
    queued: 0,
    entryX: 0,
    entryY: 0,
    distance: 0,
    speed: 0,
    until: 0,
    since: 0,
    lastMove: 0,
    lastX: 0,
    lastY: 0,
    auto: false,
    launched: false,
    archPassed: false,
    combo: 0,
    comboUntil: 0,
    cooldown: 0,
    armed: new Set(),
    search: 0,
  };
}
export interface Devices {
  hit(ball: Ball, kind: Surface, contact: Contact): void;
  sense(ball: Ball, id: string): void;
}
interface Impact extends Contact {
  t: number;
  kind: Surface | "ball" | "bat" | "sensor";
  a: Ball;
  b?: Ball;
  bat?: Bat;
  depth: number;
}
const EPS = 1e-7;
const material: Record<Surface | "bat" | "ball", [number, number]> = {
  rail: [0.52, 0.11],
  rubber: [0.67, 0.28],
  post: [0.54, 0.17],
  sling: [0.65, 0.18],
  pop: [0.55, 0.15],
  target: [0.49, 0.16],
  gate: [0.22, 0.12],
  bat: [0.57, 0.27],
  ball: [0.91, 0.04],
};

// One scratch result per world. Ignore separating contacts unless a correction
// is needed. Normals point from the other surface toward the moving sphere.
function put(
  h: Impact,
  t: number,
  b: Ball,
  id: string,
  kind: Impact["kind"],
  nx: number,
  ny: number,
  depth = 0,
  bat?: Bat,
  other?: Ball,
  offset = 0,
) {
  h.t = t;
  h.a = b;
  h.ball = b.id;
  h.b = other;
  h.bat = bat;
  h.id = id;
  h.kind = kind;
  h.nx = nx;
  h.ny = ny;
  h.depth = depth;
  h.offset = offset;
}
function circle(
  h: Impact,
  b: Ball,
  id: string,
  kind: Impact["kind"],
  x: number,
  y: number,
  r: number,
  other?: Ball,
) {
  const dx = b.x - x,
    dy = b.y - y,
    vx = b.vx - (other?.vx ?? 0),
    vy = b.vy - (other?.vy ?? 0);
  const c = dx * dx + dy * dy - r * r,
    dot = dx * vx + dy * vy;
  if (c >= -EPS && dot >= -EPS) return;
  const disc = dot * dot - (vx * vx + vy * vy) * c;
  if (disc < 0) return;
  const t = c <= 0 ? 0 : c / (-dot + Math.sqrt(disc));
  if (t > h.t) return;
  const xx = dx + vx * t,
    yy = dy + vy * t,
    dist = magnitude(xx, yy);
  put(
    h,
    t,
    b,
    id,
    kind,
    dist ? xx / dist : 1,
    dist ? yy / dist : 0,
    Math.max(0, r - dist),
    undefined,
    other,
  );
}
function rail(h: Impact, b: Ball, line: Rail, radius: number) {
  const { a, b: end, r, id, kind } = line,
    R = radius + r;
  if (kind === "gate" && (b.vy < 0 || b.y > a.y + ((b.x - a.x) * (end.y - a.y)) / (end.x - a.x))) return;
  const dx = end.x - a.x,
    dy = end.y - a.y,
    distance = Math.sqrt(dx * dx + dy * dy);
  const ux = dx / distance,
    uy = dy / distance;
  const side = ux * (b.y - a.y) - uy * (b.x - a.x);
  const sign = side < 0 ? -1 : 1,
    nx = -uy * sign,
    ny = ux * sign;
  const vn = b.vx * nx + b.vy * ny,
    sep = Math.abs(side) - R;
  if (sep > 0 && (vn >= 0 || sep > -vn * h.t)) return;
  if (vn < -EPS || sep < -EPS) {
    const t = sep <= 0 ? 0 : -sep / vn;
    const d = (b.x + b.vx * t - a.x) * ux + (b.y + b.vy * t - a.y) * uy;
    if (d >= 0 && d <= distance) put(h, t, b, id, kind, nx, ny, Math.max(0, -sep));
  }
  if ((b.x - a.x) * ux + (b.y - a.y) * uy + Math.min(0, (b.vx * ux + b.vy * uy) * h.t) < 0)
    circle(h, b, id, kind, a.x, a.y, R);
  if ((b.x - end.x) * ux + (b.y - end.y) * uy + Math.max(0, (b.vx * ux + b.vy * uy) * h.t) > 0)
    circle(h, b, id, kind, end.x, end.y, R);
}

// Conservative advancement against the *moving* convex hull of two disks.
// Minimize |p - u*s| - (heel - slope*s) over the finite spine. This yields
// the true tangent point on tapered rubber, including the rounded end caps.
function batSweep(h: Impact, b: Ball, f: Bat, R: number) {
  const px = b.x - f.x,
    py = b.y - f.y;
  const bound = magnitude(b.vx, b.vy) + Math.abs(f.omega) * f.length;
  const reach = f.length + f.heel + R + bound * h.t;
  if (px * px + py * py > reach * reach) return;
  const slope = (f.heel - f.tip) / f.length,
    k = slope / Math.sqrt(1 - slope * slope);
  let t = 0;
  for (let j = 0; j < 28 && t <= h.t; j++) {
    const angle = f.angle + f.omega * t,
      ux = simCos(angle),
      uy = simSin(angle);
    const x = px + b.vx * t,
      y = py + b.vy * t;
    const s = clamp(ux * x + uy * y - k * Math.abs(ux * y - uy * x), 0, f.length);
    const dx = x - ux * s,
      dy = y - uy * s,
      d = magnitude(dx, dy);
    const gap = d - R - f.heel + s * slope;
    if (gap > bound * (h.t - t) + EPS) return;
    const nx = d ? dx / d : uy,
      ny = d ? dy / d : -ux;
    const vn = (b.vx + f.omega * y) * nx + (b.vy - f.omega * x) * ny;
    if (gap < 0.00001) {
      if (vn < -EPS || gap < -EPS) put(h, t, b, f.side, "bat", nx, ny, Math.max(0, -gap), f, undefined, s);
      return;
    }
    // Project onto the current supporting plane. The furthest point can
    // move toward it at most length*|omega| plus ball approach speed.
    const approach = Math.abs(f.omega) * f.length - b.vx * nx - b.vy * ny;
    if (approach <= 0) return;
    t += gap / Math.min(bound, approach);
  }
}
function advance(w: World, dt: number) {
  for (const b of w.balls)
    if (b.where === "field") {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
    }
  for (const f of w.bats) f.angle += f.omega * dt;
}
function motor(f: Bat, p: Physics, dt: number) {
  const sign = Math.sign(f.raised - f.rest);
  const stroke = (f.angle - f.rest) / (f.raised - f.rest);
  // Strong pull at the heel, tapering to the hold winding near the stop.
  // A player can still interrupt the throw or re-fire against the spring.
  const square = stroke * stroke;
  const torque = (f.held ? p.drive * (1 - 0.68 * square) : 0) - p.spring * (0.68 + 0.32 * stroke);
  f.omega += ((sign * torque) / p.inertia - f.omega * p.damping) * dt;
  // End stop is inelastic. Use the real speed up to contact with the stop.
  if ((stroke >= 1 - EPS && f.omega * sign > 0) || (stroke <= EPS && f.omega * sign < 0)) f.omega = 0;
}
function resolve(w: World, hit: Impact, devices: Devices) {
  const { a, b, bat: f, nx, ny, depth, kind } = hit;
  if (kind === "sensor") {
    a.lastSensor = hit.id;
    devices.sense(a, hit.id);
    return;
  }
  const { mass: m, inertia: I, radius: R } = w.table.physics;
  const rx = a.x - nx * R,
    ry = a.y - ny * R;
  const dx = rx - (f?.x ?? rx),
    dy = ry - (f?.y ?? ry);
  const vx = a.vx - (b?.vx ?? 0) + (f?.omega ?? 0) * dy,
    vy = a.vy - (b?.vy ?? 0) - (f?.omega ?? 0) * dx;
  const vn = vx * nx + vy * ny,
    arm = dx * ny - dy * nx;
  const shift = (depth + 0.0002) / (b ? 2 : 1);
  a.x += nx * shift;
  a.y += ny * shift;
  if (b) {
    b.x -= nx * shift;
    b.y -= ny * shift;
  }
  if (vn >= 0) return;
  const [bounce, grip] = material[kind];
  const J = (-(1 + bounce * clamp((-vn - 90) / 330, 0, 1)) * vn) / ((b ? 2 : 1) / m + (arm * arm) / I);
  a.vx += (nx * J) / m;
  a.vy += (ny * J) / m;
  if (b) {
    b.vx -= (nx * J) / m;
    b.vy -= (ny * J) / m;
  }
  if (f) f.omega -= (J * arm) / I;
  // Apply friction after the normal impulse. Solid sphere inertia is .4mR².
  const tArm = dx * nx + dy * ny;
  const vt =
    -(a.vx - (b?.vx ?? 0)) * ny +
    (a.vy - (b?.vy ?? 0)) * nx -
    (f?.omega ?? 0) * tArm -
    (a.spin + (b?.spin ?? 0)) * R;
  const jt = clamp(-vt / ((b ? 7 : 3.5) / m + (tArm * tArm) / I), -grip * J, grip * J);
  a.vx -= (ny * jt) / m;
  a.vy += (nx * jt) / m;
  a.spin -= jt / (0.4 * m * R);
  if (b) {
    b.vx += (ny * jt) / m;
    b.vy -= (nx * jt) / m;
    b.spin -= jt / (0.4 * m * R);
  }
  if (f) f.omega -= (jt * tArm) / I;
  hit.speed = -vn;
  hit.tick = w.tick;
  hit.x = rx;
  hit.y = ry;
  if (w.diagnostics && hit.speed > 10) {
    w.contacts.push({
      x: rx,
      y: ry,
      tick: w.tick,
      id: hit.id,
      ball: a.id,
      nx,
      ny,
      speed: -vn,
      offset: hit.offset,
    });
    if (w.contacts.length > 48) w.contacts.shift();
  }
  if (kind !== "bat" && kind !== "ball") devices.hit(a, kind, hit);
}
// Keep the collider order (including ties) identical to a full table scan.
// A ball at an ordinary speed can only touch rails near its current row.
// Unusual speeds and custom playfields still get the full sweep.
const ROW = 64;
const MARGIN = 32;
const railIndex = new WeakMap<Table, Rail[][]>();
function indexRails(table: Table) {
  const rows = Array.from({ length: Math.ceil(table.height / ROW) }, (_, i) =>
    table.rails.filter((l) =>
      Math.max(l.a.y, l.b.y) + l.r + MARGIN >= i * ROW &&
      Math.min(l.a.y, l.b.y) - l.r - MARGIN <= (i + 1) * ROW
    ),
  );
  railIndex.set(table, rows);
  return rows;
}
const scratch = new WeakMap<World, Impact>();
export function integrate(w: World, devices: Devices) {
  const p = w.table.physics,
    dt = 1 / p.hz;
  let h = scratch.get(w);
  if (!h) {
    h = {} as Impact;
    scratch.set(w, h);
  }
  for (const b of w.balls)
    if (b.where === "field") {
      const loss = 1 - dt * p.rollingLoss;
      b.vx = b.vx * loss + w.ax * dt;
      b.vy = b.vy * loss + (rollingGravity(p) + w.ay) * dt;
      b.spin *= 1 - dt * 1.8;
    }
  const rows = railIndex.get(w.table) ?? indexRails(w.table);
  // Resolve the moving coil and loaded bat at 960 Hz within the public
  // 240 Hz clock. A coarse step used to produce a hole in the moving shot
  // window where two good releases bracketed an otherwise identical miss.
  const slices = w.bats.some((f) => f.angle !== (f.held ? f.raised : f.rest)) ? 4 : 1;
  for (let i = 0; i < slices; i++) sweep(w, devices, h, dt / slices, rows);
}
function sweep(w: World, devices: Devices, h: Impact, dt: number, rows: Rail[][]) {
  const p = w.table.physics,
    R = p.radius;
  for (const f of w.bats) motor(f, p, dt);
  let remain = dt;
  // Split the sweep at bat stops as well as contacts. On a pathological
  // pinch discard residual time instead of advancing through a collider.
  for (let pass = 0; pass < 24 && remain > EPS; pass++) {
    h.t = remain;
    h.id = "";
    let stop: Bat | undefined,
      limit = 0;
    for (const f of w.bats)
      if (f.omega) {
        const end = f.omega * (f.raised - f.rest) > 0 ? f.raised : f.rest;
        const t = (end - f.angle) / f.omega;
        if (t <= h.t) {
          h.t = Math.max(0, t);
          stop = f;
          limit = end;
        }
      }
    for (const b of w.balls)
      if (b.where === "field") {
        const reach = R + Math.max(Math.abs(b.vx), Math.abs(b.vy)) * h.t;
        const lines = reach <= MARGIN ? rows[Math.floor(b.y / ROW)] : undefined;
        for (const l of lines ?? w.table.rails) {
          if (
            b.x < Math.min(l.a.x, l.b.x) - l.r - reach ||
            b.x > Math.max(l.a.x, l.b.x) + l.r + reach ||
            b.y < Math.min(l.a.y, l.b.y) - l.r - reach ||
            b.y > Math.max(l.a.y, l.b.y) + l.r + reach
          )
            continue;
          rail(h, b, l, R);
        }
        for (const o of w.table.posts)
          if (Math.abs(b.x - o.x) <= reach + o.r && Math.abs(b.y - o.y) <= reach + o.r)
            circle(h, b, o.id, o.kind, o.x, o.y, o.r + R);
        for (const f of w.bats) batSweep(h, b, f, R);
        for (const other of w.balls)
          if (other.id > b.id && other.where === "field")
            circle(h, b, "pair", "ball", other.x, other.y, 2 * R, other);
        // Directed crossing: from the right of A->B to its left (y down).
        for (const l of w.table.sensors) {
          const dx = l.b.x - l.a.x,
            dy = l.b.y - l.a.y;
          const v = dx * b.vy - dy * b.vx;
          if (v <= 0) continue;
          const dist = dy * (b.x - l.a.x) - dx * (b.y - l.a.y);
          // Another contact may already have advanced this ball *onto* its
          // sensor at exactly the same TOI. Consume each crossing once.
          if (dist < -EPS || dist > v * h.t || (dist <= EPS && b.lastSensor === l.id)) continue;
          const t = Math.max(0, dist / v),
            along = (b.x + b.vx * t - l.a.x) * dx + (b.y + b.vy * t - l.a.y) * dy;
          if (along >= 0 && along <= dx * dx + dy * dy) put(h, t, b, l.id, "sensor", 0, 0);
        }
      }
    advance(w, h.t);
    remain -= h.t;
    if (h.id) resolve(w, h, devices);
    else if (stop) {
      stop.angle = limit;
      stop.omega = 0;
    } else break;
  }
}
