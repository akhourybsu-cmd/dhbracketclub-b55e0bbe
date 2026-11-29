import type {
  ChainFlightProfile,
  ChainHole,
  ChainPoint,
} from '../../../../supabase/functions/_shared/arcade/chainRattle';

import { IDLE_GUIDE_POWER, OPEN_AIR_TEE, simulateOpenAirShot } from '@/lib/arcade/chainOpenAir';

type XY = [number, number];
type Segment = [XY, XY];

/** A miniature plan view of the airborne line. The first dashes give the
 * launch bearing. The sampled line is compressed to a fixed-size footprint;
 * no feature of the player's lie, targets, surfaces or obstacles enters the
 * reference flight. A long drive and a short putt cannot reveal a landing. */
export function aimGuide(
  lie: ChainPoint,
  degrees: number,
  bend: -1 | 1,
  profile: ChainFlightProfile = 'standard',
  power: number | null = null,
  wind?: ChainPoint,
  flightModel?: ChainHole['flightModel'],
) {
  const heading = ((Math.round(degrees) % 360) + 360) % 360;
  const charge = Math.max(1, Math.min(100, Math.round(power ?? IDLE_GUIDE_POWER)));
  const flight = simulateOpenAirShot([heading, charge, bend], profile, wind, flightModel);
  const ground = flight.events.find((event) => event.kind === 'land' || event.kind === 'skip');
  const lastAir = Math.max(
    1,
    Math.min(ground?.tick ?? flight.frames.length - 1, flight.frames.length - 1),
  );
  const radians = (heading * Math.PI) / 180,
    cos = Math.cos(radians),
    sin = Math.sin(radians);
  const point = (ahead: number, side = 0): XY => [
    lie.x + ahead * cos - side * sin,
    lie.y + ahead * sin + side * cos,
  ];
  let length = 0;
  for (let tick = 1; tick <= lastAir; tick++) {
    const next = flight.frames[tick],
      previous = flight.frames[tick - 1];
    length += Math.hypot(next.x - previous.x, next.y - previous.y);
  }
  // Spread the transverse axis so turn and recovery survive the native LCD
  // pixel grid. The same aspect ratio applies to every mold and both bends.
  const span = 8 + 11 * Math.sqrt(charge / 100);
  const scale = span / Math.max(1, length);
  function trackDirection(start: number, end: number) {
    const a = flight.frames[Math.round(lastAir * start)],
      b = flight.frames[Math.round(lastAir * end)];
    const dx = b.x - a.x,
      dy = b.y - a.y;
    const side = (-dx * sin + dy * cos) / Math.max(0.001, Math.hypot(dx, dy));
    // Under seven degrees reads as straight at this resolution. Describe the
    // true ground heading before the visual lateral emphasis is applied.
    return Math.abs(side) < 0.12 ? 'straight' : side < 0 ? 'left' : 'right';
  }
  const stamp = (tick: number): XY => {
    const frame = flight.frames[Math.round(tick)],
      dx = frame.x - OPEN_AIR_TEE.x,
      dy = frame.y - OPEN_AIR_TEE.y;
    const forward = (dx * cos + dy * sin) * scale,
      lateral = (-dx * sin + dy * cos) * scale * 2.75;
    return point(12.5 + forward, lateral);
  };
  const trail = Array.from({ length: 9 }, (_, i) => stamp((lastAir * i) / 8));
  const tip = trail[trail.length - 1];
  const previous = stamp(lastAir - Math.max(1, Math.round(lastAir * 0.1)));
  const dx = tip[0] - previous[0],
    dy = tip[1] - previous[1];
  const mag = Math.hypot(dx, dy);
  const ux = mag > 1e-6 ? dx / mag : cos,
    uy = mag > 1e-6 ? dy / mag : sin;
  const wings: XY[] = [-1, 1].map((side) => [
    tip[0] - 3.4 * ux - side * 2.3 * uy,
    tip[1] - 3.4 * uy + side * 2.3 * ux,
  ]);
  return {
    dashes: [
      [point(6), point(7.5)],
      [point(9), point(10.5)],
    ] as Segment[],
    trail,
    tip,
    wings,
    charge,
    midDirection: trackDirection(0.25, 0.5),
    finishDirection: trackDirection(0.9, 1),
  };
}
export type AimGuide = ReturnType<typeof aimGuide>;
