import type { Ball, Track, Physics } from "./types.ts";
import { clamp, rollingGravity } from "./physics.ts";

export function section(t: Track, s: number) {
  let i = 0,
    j = t.points.length - 1;
  while (i < j - 1) {
    const m = (i + j) >> 1;
    if (t.points[m].s <= s) i = m;
    else j = m;
  }
  return i;
}
export function onRail(t: Track, b: Ball) {
  const i = section(t, b.distance),
    p = t.points[i],
    q = t.points[i + 1],
    ds = q.s - p.s;
  const a = clamp((b.distance - p.s) / ds, 0, 1);
  // A flared channel narrows to the width of the ball over the first 85 mm.
  const u = clamp(b.distance / 85, 0, 1),
    offset = 1 - u * u * (3 - 2 * u);
  b.x = p.x + (q.x - p.x) * a + b.entryX * offset;
  b.y = p.y + (q.y - p.y) * a + b.entryY * offset;
  b.z = p.z + (q.z - p.z) * a;
  b.vx = ((q.x - p.x) / ds) * b.speed;
  b.vy = ((q.y - p.y) / ds) * b.speed;
}
export function enter(t: Track, b: Ball, speed: number) {
  b.entryX = b.x - t.points[0].x;
  b.entryY = b.y - t.points[0].y;
  b.speed = speed;
  b.distance = 0;
  onRail(t, b);
}
// Gravitational work depends on both the cabinet slope and the rise of the wire.
// The final downhill chute has a progressive friction brake, like a brush gate.
export function roll(t: Track, b: Ball, p: Physics) {
  const i = section(t, b.distance),
    a = t.points[i],
    c = t.points[i + 1],
    ds = c.s - a.s;
  const force = (rollingGravity(p) * (c.y - a.y) - ((p.gravity * 5) / 7) * (c.z - a.z)) / ds;
  const brush = t.brake * clamp((b.distance - t.length + 220) / 100, 0, 1);
  b.spin *= 1 - 5 / p.hz;
  b.speed += (force - (0.42 + brush) * b.speed) / p.hz;
  b.distance += b.speed / p.hz;
  onRail(t, b);
}
