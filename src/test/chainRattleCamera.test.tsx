import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  authoredChainHole,
  simulateChainShot,
  type ChainHole,
} from '../../supabase/functions/_shared/arcade/chainRattle';
import { ChainCourseView } from '@/components/pocket/chain-rattle/ChainCourseView';
import {
  courseCamera,
  drawVisibleGround,
  pinReading,
  type GroundCache,
} from '@/components/pocket/chain-rattle/courseCamera';
import { mapProjection } from '@/components/pocket/chain-rattle/parkMapPixels';
import * as pixels from '@/components/pocket/chain-rattle/coursePixels';

const hole: ChainHole = {
  ...authoredChainHole('mill-pond', 0, 0),
  name: 'Millrace Crossing',
  width: 410,
  height: 200,
  flightModel: 'park-v2',
  tee: { x: 27, y: 141 },
  basket: { x: 380, y: 56 },
  wind: { x: 0, y: 0 },
  obstacles: [],
  patches: [
    {
      surface: 'water',
      points: [
        { x: 170, y: 5 },
        { x: 226, y: 5 },
        { x: 226, y: 90 },
        { x: 170, y: 90 },
      ],
    },
  ],
};
const brush = () =>
  ({
    createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: vi.fn(),
    drawImage: vi.fn(),
    fillRect: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    rotate: vi.fn(),
    translate: vi.fn(),
  }) as unknown as CanvasRenderingContext2D;
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('fixed park camera and cartography', () => {
  it('follows a real throw into a new part of the park at native scale and frames the resulting lie', () => {
    const lie = { x: 131, y: 128 };
    const flight = simulateChainShot(hole, lie, [350, 89, 1], true);
    const cameraOrigins = new Set<string>();
    const reducedOrigins = new Set<string>();
    for (let t = 0; t < flight.frames.length; t++) {
      const pose = flight.frames[t],
        camera = courseCamera(hole, lie, flight, t, false),
        reduced = courseCamera(hole, lie, flight, t, true);
      cameraOrigins.add(camera.x + ',' + camera.y);
      reducedOrigins.add(reduced.x + ',' + reduced.y);
      for (const view of [camera, reduced]) {
        expect(pose.x - view.x).toBeGreaterThan(0);
        expect(pose.x - view.x).toBeLessThan(160);
        expect(pose.y - view.y).toBeGreaterThan(0);
        expect(pose.y - view.y).toBeLessThan(128);
        expect(pose.y - pixels.displayAltitude(pose.z) - view.y).toBeGreaterThan(0);
      }
    }
    const last = flight.frames.length - 1;
    expect(flight.landing.x).toBeGreaterThan(220);
    expect(cameraOrigins.size).toBeGreaterThan(25);
    expect(reducedOrigins.size).toBeLessThan(5);
    expect(courseCamera(hole, lie, flight, last, false)).toEqual(
      courseCamera(hole, flight.landing, null, 0, false),
    );
    expect(courseCamera(authoredChainHole('orchard', 0, 0), lie, flight, last, false)).toEqual({
      x: 0,
      y: 0,
    });
  });

  it('keeps all hazards within the overview, discloses the pin distance and returns to the same lie', () => {
    const ctx = brush();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx);
    const lie = { x: 195, y: 145 },
      props = { hole, lie, reducedMotion: true };
    const view = render(<ChainCourseView {...props} />);
    const canvas = view.getByRole('img'),
      distance = pinReading(lie, hole.basket).meters;
    expect(canvas).toHaveAttribute('data-course-view', 'follow');
    expect(canvas).toHaveAttribute('data-pin-offscreen', 'true');
    expect(canvas).toHaveAccessibleName(new RegExp('Pin ' + distance + ' meters'));
    expect(canvas).toHaveAccessibleName(/water/i);
    const origin = canvas.getAttribute('data-camera-x');
    expect(Number(origin)).toBeGreaterThan(100);
    view.rerender(<ChainCourseView {...props} overview />);
    expect(canvas).toHaveAccessibleName(/whole-hole map/i);
    expect(canvas).toHaveAttribute('data-focus-x', '195');
    expect(canvas).toHaveAttribute('data-camera-x', '0');
    expect(canvas).toHaveAttribute('width', '160');
    const map = mapProjection(hole);
    for (const point of [hole.tee, hole.basket, lie, ...hole.patches[0].points]) {
      const p = map.project(point);
      expect(p.x).toBeGreaterThan(0);
      expect(p.x).toBeLessThan(160);
      expect(p.y).toBeGreaterThan(0);
      expect(p.y).toBeLessThan(116);
    }
    view.rerender(<ChainCourseView {...props} />);
    expect(canvas).toHaveAttribute('data-camera-x', origin);
    view.rerender(
      <ChainCourseView {...props} lie={{ x: hole.basket.x - 7, y: hole.basket.y + 5 }} />,
    );
    expect(canvas).toHaveAttribute('data-pin-offscreen', 'false');
  });

  it('caches a bounded set of native chunks and invalidates reused family/variant geometry', () => {
    const ctx = brush();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx);
    const terrain = vi.spyOn(pixels, 'paintGround');
    const cache: GroundCache = { key: 'long', chunks: new Map() };
    const large = { ...hole, width: 1640 };
    drawVisibleGround(ctx, large, { x: 40, y: 40 }, cache);
    const first = terrain.mock.calls.length;
    drawVisibleGround(ctx, large, { x: 41, y: 41 }, cache);
    expect(terrain).toHaveBeenCalledTimes(first);
    for (let x = 160; x < 1400; x += 160) drawVisibleGround(ctx, large, { x, y: 40 }, cache);
    expect(cache.chunks.size).toBeLessThanOrEqual(16);
    for (const image of cache.chunks.values()) {
      expect(image.width).toBeLessThanOrEqual(80);
      expect(image.height).toBeLessThanOrEqual(80);
    }
    const view = render(<ChainCourseView hole={hole} lie={hole.tee} />);
    const painted = terrain.mock.calls.length;
    view.rerender(<ChainCourseView hole={{ ...hole, patches: [] }} lie={hole.tee} />);
    expect(terrain.mock.calls.length).toBeGreaterThan(painted);
  });

  it('paints world-space texture and a cross-chunk shoreline identically along an interior seam', () => {
    const ctx = brush();
    const pixelsAt = (x: number, y: number, width: number, height: number) => {
      pixels.paintGround(ctx, hole, { x, y, width, height });
      return vi.mocked(ctx.putImageData).mock.lastCall![0].data;
    };
    const full = pixelsAt(145, 3, 95, 100),
      part = pixelsAt(161, 32, 38, 40);
    for (let y = 0; y < 40; y++)
      for (let x = 0; x < 38; x++) {
        const big = ((29 + y) * 95 + 16 + x) * 4,
          small = (y * 38 + x) * 4;
        for (let c = 0; c < 4; c++)
          if (part[small + c] !== full[big + c]) throw Error('Texture seam at ' + x + ',' + y);
      }
  });
});
