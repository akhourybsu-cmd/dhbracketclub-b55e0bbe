import { describe, expect, it, vi } from 'vitest';
import { paintCampDetails, paintEntrance, paintKnownDetails, paintTrolley, RockCurtain } from '@/components/deepClaim/renderer/frontierScene';
import { paintWorker } from '@/components/deepClaim/renderer/pixelArt';
import type { DeepClaimTile } from '@/lib/deepClaim/types';

function scene() {
  const fills: [string, number, number, number, number][] = [];
  const brush = {
    fillStyle: '', drawImage: vi.fn(), save: vi.fn(), restore: vi.fn(), scale: vi.fn(), translate: vi.fn(),
    fillRect(x: number, y: number, w: number, h: number) { fills.push([brush.fillStyle, x, y, w, h]); },
  };
  return { c: brush as unknown as CanvasRenderingContext2D, fills, images: brush.drawImage };
}
const jade = '#61d89e';
const tile: DeepClaimTile = { x: 48, y: 6, terrain: 'excavated', material: null, remaining: 0, initial_amount: 0 };

describe('Deep Claim active camp and working face', () => {
  it('uses the same equipped finish in the settlement, entrance and excavated shaft', () => {
    const camp = scene(), entrance = scene(), shaft = scene(), emptyPlot = scene();
    paintCampDetails(camp.c, 'warehouse', 1, jade, { working: false, ready: false }, 0, false);
    paintEntrance(entrance.c, jade);
    paintKnownDetails(shaft.c, tile, jade, 0, true);
    paintCampDetails(emptyPlot.c, 'smeltery', 0, jade, { working: true, ready: true }, 0, true);
    for (const area of [camp, entrance, shaft]) expect(area.fills.some(([ink]) => ink === jade)).toBe(true);
    expect(emptyPlot.fills).toEqual([]);
  });

  it('reserves collection ticks for confirmed ready states and stops the trolley when inactive', () => {
    const idle = scene(), working = scene(), ready = scene(), stopped = scene(), moving = scene(), initial = scene();
    for (const [room, activity] of [[idle, { working: false, ready: false }], [working, { working: true, ready: false }], [ready, { working: false, ready: true }]] as const) {
      paintCampDetails(room.c, 'mine_shaft', 1, jade, activity, 2500, true);
    }
    expect(ready.fills.some(([ink]) => ink === '#c3f19b')).toBe(true);
    expect([...idle.fills, ...working.fills].some(([ink]) => ink === '#c3f19b')).toBe(false);
    paintTrolley(initial.c, jade, 0, false);
    paintTrolley(stopped.c, jade, 9000, false);
    paintTrolley(moving.c, jade, 9000, true);
    expect(stopped.fills).toEqual(initial.fills);
    expect(moving.fills).not.toEqual(initial.fills);
  });

  it('never glints depleted ore and freezes glints and swing frames for reduced animation', () => {
    const ore: DeepClaimTile = { ...tile, x: 49, terrain: 'stone', material: 'quartz', initial_amount: 10, remaining: 2 };
    const still = scene(), active = scene(), depleted = scene();
    for (let t = 0; t < 5000; t += 125) {
      paintKnownDetails(still.c, ore, jade, t, false);
      paintKnownDetails(active.c, ore, jade, t, true);
      paintKnownDetails(depleted.c, { ...ore, remaining: 0 }, jade, t, true);
    }
    expect(active.fills.length).toBeGreaterThan(0);
    expect([...still.fills, ...depleted.fills]).toEqual([]);
    const swing = (time: number, animate: boolean) => {
      const worker = scene();
      paintWorker(worker.c, 0, 0, 'miner', 'mine', time, 1, 0, animate);
      return worker.fills;
    };
    expect(swing(0, false)).toEqual(swing(550, false));
    expect(swing(0, true)).not.toEqual(swing(550, true));
  });

  it('reuses a bounded rock texture, crops at seams and rebuilds it only after invalidation', () => {
    const source = scene(), brush = scene(), fog = new RockCurtain();
    const context = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => source.c) as unknown as typeof HTMLCanvasElement.prototype.getContext);
    try {
      const bounds = { minX: 15, minY: 31, maxX: 16, maxY: 32 };
      fog.draw(brush.c, bounds);
      expect(brush.images.mock.calls.map(call => call.slice(5))).toEqual([[240,496,16,16], [256,496,16,16], [240,512,16,16], [256,512,16,16]]);
      fog.draw(brush.c, bounds);
      expect(context).toHaveBeenCalledOnce();
      fog.clear(); fog.draw(brush.c, bounds);
      expect(context).toHaveBeenCalledTimes(2);
    } finally { context.mockRestore(); }
  });
});
