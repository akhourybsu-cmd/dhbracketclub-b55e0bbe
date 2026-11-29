import {
  FIELD_HEIGHT,
  FIELD_WIDTH,
  type ChainFlight,
  type ChainHole,
  type ChainPoint,
} from '../../../../supabase/functions/_shared/arcade/chainRattle';
import { PARK_METERS_PER_UNIT } from '@/lib/arcade/chainParkCourses';
import { displayAltitude, paintGround, type GroundWindow } from './coursePixels';

export const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value));
export function fieldSize(hole: ChainHole) {
  return { width: hole.width ?? FIELD_WIDTH, height: hole.height ?? FIELD_HEIGHT };
}
export function pinReading(from: ChainPoint, to: ChainPoint) {
  const dx = to.x - from.x,
    dy = to.y - from.y;
  const compass = [
    'east',
    'southeast',
    'south',
    'southwest',
    'west',
    'northwest',
    'north',
    'northeast',
  ];
  return {
    meters: Math.round(Math.hypot(dx, dy) * PARK_METERS_PER_UNIT),
    bearing: compass[(Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8],
  };
}

function framedOrigin(hole: ChainHole, ground: ChainPoint, airHeight: number) {
  const size = fieldSize(hole);
  const dx = hole.basket.x - ground.x,
    dy = hole.basket.y - ground.y,
    distance = Math.hypot(dx, dy);
  // Leave space in front of the lie. When the pin is close show both landmarks.
  const lookAhead = Math.min(0.42, 22 / Math.max(1, distance));
  return {
    x: Math.round(clamp(ground.x + dx * lookAhead - FIELD_WIDTH / 2, 0, size.width - FIELD_WIDTH)),
    y: Math.round(
      clamp(
        ground.y + dy * lookAhead - airHeight * 0.43 - FIELD_HEIGHT / 2,
        0,
        size.height - FIELD_HEIGHT,
      ),
    ),
  };
}

export function courseCamera(
  hole: ChainHole,
  lie: ChainPoint,
  flight: ChainFlight | null | undefined,
  frame: number,
  reduced: boolean,
): ChainPoint {
  const size = fieldSize(hole);
  if (size.width <= FIELD_WIDTH && size.height <= FIELD_HEIGHT) return { x: 0, y: 0 };
  const initial = framedOrigin(hole, lie, 0);
  if (!flight?.frames.length || frame <= 0) return initial;
  const at = Math.min(Math.floor(frame), flight.frames.length - 1);
  const pose = flight.frames[at];
  const height = displayAltitude(pose.z);
  if (reduced) {
    // Still map pages: no camera movement until the disc leaves a generous
    // central zone. The disc's full vertical arc stays visible between cuts.
    const stepX = FIELD_WIDTH - 56,
      stepY = FIELD_HEIGHT - 56;
    const pageX = Math.round((pose.x - initial.x - FIELD_WIDTH / 2) / stepX);
    const pageY = Math.round((pose.y - height * 0.5 - initial.y - FIELD_HEIGHT / 2) / stepY);
    return {
      x: clamp(initial.x + pageX * stepX, 0, Math.max(0, size.width - FIELD_WIDTH)),
      y: clamp(initial.y + pageY * stepY, 0, Math.max(0, size.height - FIELD_HEIGHT)),
    };
  }
  // A short, deterministic camera tail eases abrupt contact deflections.
  // Only samples already played can affect it. The settling frames absorb
  // the tail and bring the camera naturally to the next playable lie.
  const oldest = Math.max(0, at - 5);
  let x = 0,
    y = 0,
    weight = 0;
  for (let tick = oldest; tick <= at; tick++) {
    const w = tick - oldest + 1;
    x += flight.frames[tick].x * w;
    y += flight.frames[tick].y * w;
    weight += w;
  }
  return framedOrigin(
    hole,
    at === flight.frames.length - 1 ? pose : { x: x / weight, y: y / weight },
    height,
  );
}

export function offscreenPin(origin: ChainPoint, basket: ChainPoint) {
  const x = basket.x - origin.x,
    y = basket.y - origin.y;
  return x < 6 || x > FIELD_WIDTH - 7 || y < 16 || y > FIELD_HEIGHT - 3;
}

const CHUNK = 80;
export type GroundCache = {
  key: string;
  chunks: Map<string, HTMLCanvasElement>;
  overview?: HTMLCanvasElement;
};

function layer(hole: ChainHole, region: GroundWindow) {
  const image = document.createElement('canvas');
  image.width = region.width;
  image.height = region.height;
  const g = image.getContext('2d', { alpha: false });
  if (!g) return null;
  paintGround(g, hole, region);
  return image;
}

export function drawVisibleGround(
  g: CanvasRenderingContext2D,
  hole: ChainHole,
  camera: ChainPoint,
  cache: GroundCache,
) {
  const { width, height } = fieldSize(hole);
  const small = width === FIELD_WIDTH && height === FIELD_HEIGHT;
  if (width < FIELD_WIDTH || height < FIELD_HEIGHT) {
    g.fillStyle = '#293e35';
    g.fillRect(0, 0, FIELD_WIDTH, FIELD_HEIGHT);
  }
  // One native plate for legacy holes. Large parks allocate only the visible
  // tiles and a bounded fringe; a 2,000-unit fairway never needs a 2,000px texture.
  const tileW = small ? width : CHUNK,
    tileH = small ? height : CHUNK;
  for (
    let y = Math.floor(camera.y / tileH) * tileH;
    y < Math.min(height, camera.y + FIELD_HEIGHT);
    y += tileH
  ) {
    for (
      let x = Math.floor(camera.x / tileW) * tileW;
      x < Math.min(width, camera.x + FIELD_WIDTH);
      x += tileW
    ) {
      const key = x + ',' + y;
      let image = cache.chunks.get(key);
      if (!image) {
        image = layer(hole, {
          x,
          y,
          width: Math.min(tileW, width - x),
          height: Math.min(tileH, height - y),
        });
        if (!image) continue;
      }
      cache.chunks.delete(key);
      cache.chunks.set(key, image);
      if (cache.chunks.size > 16) cache.chunks.delete(cache.chunks.keys().next().value);
      g.drawImage(image, x - camera.x, y - camera.y);
    }
  }
}
