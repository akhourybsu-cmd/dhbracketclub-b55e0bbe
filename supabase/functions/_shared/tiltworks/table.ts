import type { Cabinet, Rail, Sensor, Post, Point, Surface, Track, BatSpec } from "./types.ts";
import { HZ } from "./types.ts";
import { magnitude, simCos, simSin } from "./physics.ts";
import { CABINETS } from "./registry.ts";
const rails: Rail[] = [],
  posts: Post[] = [],
  sensors: Sensor[] = [];
const point = (x: number, y: number): Point => ({ x, y });
function bar(id: string, kind: Surface, r: number, x1: number, y1: number, x2: number, y2: number) {
  rails.push({ id, kind, r, a: point(x1, y1), b: point(x2, y2) });
}
function cut(id: string, x1: number, y1: number, x2: number, y2: number) {
  sensors.push({ id, a: point(x1, y1), b: point(x2, y2) });
}
function track(id: string, nodes: [number, number, number][]): Track {
  const points: Track["points"] = [];
  let length = 0;
  for (let i = 0; i < nodes.length; i++) {
    const [x, y, z] = nodes[i],
      last = points[i - 1];
    if (i) length += magnitude(x - last.x, y - last.y, z - last.z);
    points.push({ x, y, z, s: length });
  }
  return { id, points, length, brake: id === "ramp" ? 0 : 14 };
}
const bats: BatSpec[] = [];
for (const side of ["left", "right"] as const) {
  const x = (v: number) => (side === "left" ? v : 500 - v);
  const a = (v: number) => (side === "left" ? v : Math.PI - v);
  bats.push({ side, x: x(150), y: 890, length: 81, heel: 13, tip: 8, rest: a(0.5), raised: a(-0.32) });
  const line = (id: string, kind: Surface, r: number, u: number, y: number, v: number, z: number) =>
    bar(side + "-" + id, kind, r, x(u), y, x(v), z);
  line("wall", "rail", 3, 4, 182, 4, 874);
  line("drain", "rail", 4, 4, 874, 178, 992);
  line("lane", "rail", 5, 44, 712, 44, 810);
  line("feed", "rail", 9, 48, 810, 150, 890);
  line("sling", "sling", 5, 102, 692, 147, 811);
  line("slingBack", "rubber", 4, 102, 692, 87, 766);
  line("slingBase", "rubber", 4, 87, 766, 147, 811);
  for (const [x0, y, r] of [
    [44, 712, 6],
    [102, 692, 8],
    [87, 766, 7],
    [147, 811, 7],
  ])
    posts.push({ id: side + "-" + y, kind: "post", x: x(x0), y, r });
}
bar("shooter", "rail", 3, 536, 107, 536, 950);
bar("lip", "rail", 3, 483, 146, 496, 182);
bar("plunger", "rubber", 4, 496, 950, 536, 950);
bar("check", "gate", 4, 483, 146, 535, 136);
cut("launch", 484, 61, 484, 152);
cut("drain", 0, 984, 500, 984);
// Cubic centrelines tessellated once. s includes elevation.
type Node3 = [number, number, number];
function curve(id: string, start: Node3, ...curves: [Node3, Node3, Node3][]) {
  const nodes = [start];
  for (const [u, v, end] of curves) {
    for (let j = 1; j <= 32; j++) {
      const t = j / 32,
        d = 1 - t;
      nodes.push(
        start.map(
          (p, i) => d * d * d * p + 3 * d * d * t * u[i] + 3 * d * t * t * v[i] + t * t * t * end[i],
        ) as Node3,
      );
    }
    start = end;
  }
  return track(id, nodes);
}
const paths = {
  ramp: curve(
    "ramp",
    [105, 448, 0],
    [
      [73, 357, 0],
      [51, 261, 50],
      [120, 236, 63],
    ],
  ),
  left: curve(
    "left",
    [120, 236, 63],
    [
      [174, 216, 60],
      [43, 329, 52],
      [43, 452, 50],
    ],
    [
      [43, 567, 48],
      [68, 631, 37],
      [68, 729, 0],
    ],
  ),
  right: curve(
    "right",
    [120, 236, 63],
    [
      [220, 199, 62],
      [457, 228, 54],
      [457, 417, 50],
    ],
    [
      [457, 554, 46],
      [432, 607, 39],
      [432, 729, 0],
    ],
  ),
  orbit: curve(
    "orbit",
    [395, 448, 0],
    [
      [441, 317, 18],
      [524, 20, 32],
      [250, 20, 32],
    ],
    [
      [18, 20, 32],
      [19, 143, 33],
      [31, 317, 32],
    ],
    [
      [42, 490, 31],
      [68, 610, 30],
      [68, 729, 0],
    ],
  ),
};
for (let i = 0; i < 20; i++) {
  const step = Math.PI / 40,
    a = -i * step,
    b = a - step;
  bar(
    "arch",
    "rail",
    3,
    413 + 123 * simCos(a),
    182 + 123 * simSin(a),
    413 + 123 * simCos(b),
    182 + 123 * simSin(b),
  );
}
bar("roof", "rail", 3, 413, 59, 80, 59);
bar("roof-left", "rail", 3, 80, 59, 4, 182);
bar("backstop", "rubber", 4, 370, 153, 483, 146);
bar("backstop-left", "rubber", 4, 4, 108, 130, 153);
for (const x of [130, 210, 290, 370]) bar("divider-" + x, "rail", 4, x, 153, x, 200);
for (const x of [170, 250, 330]) cut("lane-" + x, x - 40, 185, x + 40, 185);
const pops = [
  [190, 275],
  [310, 275],
  [250, 338],
];
for (const [x, y] of pops) posts.push({ id: "pop-" + x, kind: "pop", x, y, r: 27 });
for (const side of ["left", "right"] as const) {
  const x = (v: number) => (side === "left" ? v : 500 - v);
  bar(side + "-outer", "rubber", 5, x(4), 343, x(54), 448);
  bar(side + "-inner", "rubber", 5, x(145), 403, x(156), 448);
  bar(side === "left" ? "D" : "H", "target", 5, x(142), 463, x(174), 490);
  bar(side + "-guard", "rail", 4, x(156), 448, x(154), 474);
}
cut("ramp", 156, 448, 54, 448);
cut("orbit", 446, 448, 344, 448);
bar("station-back", "rubber", 5, 211, 383, 280, 383);
bar("station-l", "rail", 4, 211, 383, 217, 434);
bar("station-r", "rail", 4, 280, 383, 286, 434);
cut("station", 285, 415, 214, 415);
export const cabinet: Cabinet = {
  ...CABINETS[0],
  width: 540,
  height: 1000,
  bats,
  rails,
  posts,
  sensors,
  tracks: paths,
  // Express trips its exit switch only after crossing the crown and
  // descending behind the upper left shoulder. The rest is return chute.
  orbitExit: paths.orbit.points[64].s,
  spring: [930, 565],
  station: point(248, 406),
  shooter: point(516, 932.5),
  lanes: [point(170, 185), point(250, 185), point(330, 185)],
  drainY: 984,
  physics: {
    hz: HZ,
    radius: 13.5,
    mass: 0.081,
    pitch: 6.5,
    gravity: 9810,
    rollingLoss: 0.11,
    inertia: 735,
    drive: 2240000,
    spring: 390000,
    damping: 18,
  },
};
