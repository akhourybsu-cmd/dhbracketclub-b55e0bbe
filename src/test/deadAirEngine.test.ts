import { describe, expect, it, vi } from 'vitest';
import { draw } from '@/games/dead-air/art.js';
import { interaction, jump, makeRoom, tick, tune } from '@/games/dead-air/engine.js';

function simulate(room: ReturnType<typeof makeRoom>, frames: number, direction: -1 | 0 | 1) {
  return Array.from({ length: frames }, () => tick(room, direction)).flat();
}

function launchPoint(x: number, feed = 'house') {
  const room = makeRoom('mark');
  room.x = x;
  if (feed === 'tape') tune(room);
  return room;
}

describe('Dead Air Camera Two', () => {
  it('can compare feeds on shared ground without changing position or support', () => {
    const room = makeRoom();
    const before = { ...room };
    expect(tune(room)).toBe('tape');
    expect(tune(room)).toBe('house');
    expect(room).toEqual(before);
  });

  it('crosses with a manual midair tune from multiple takeoff positions', () => {
    for (const x of [106, 110, 118, 121]) {
      for (const switchFrame of [3, 10, 19, 25, 32]) {
        const room = launchPoint(x);
        jump(room);
        simulate(room, switchFrame, 1);
        const { x: currentX, y, vy } = room;
        expect(tune(room)).toBe('tape');
        expect(room).toMatchObject({ x: currentX, y, vy });
        expect(simulate(room, 42 - switchFrame, 1)).toContain('camera');
        expect(room).toMatchObject({ feed: 'tape', grounded: true, y: 114 });
        jump(room);
        expect(simulate(room, 56, 1)).toContain('booth');
        expect(room.y).toBe(126);
        simulate(room, 27, 1);
        expect(interaction(room)).toBe('empty');
        tune(room);
        expect(interaction(room)).toBe('master');
      }
    }
  });

  it('requires both feeds even if the jump uses all of the ledge grace', () => {
    for (const [x, feed] of [[121, 'house'], [63, 'tape']] as const) {
      for (const delay of [0, 2, 4, 6]) {
        const room = launchPoint(x, feed);
        simulate(room, delay, 1);
        jump(room);
        const events = simulate(room, 95, 1);
        expect(events).toContain('fall');
        expect(events).not.toContain('camera');
        expect(events).not.toContain('booth');
      }
    }
  });

  it('drops Nell if she switches off the riser before jumping and resets at her safe mark', () => {
    const room = launchPoint(113);
    tune(room);
    jump(room);
    for (let frame = 0; frame < 60 && room.misses === 0; frame++) tick(room, 1);
    expect(room).toMatchObject({ x: 110, y: 126, misses: 1, checkpoint: 'mark', grounded: true, feed: 'house' });
  });

  it('refuses to tune into solid scenery and preserves momentum', () => {
    const room = Object.assign(launchPoint(171), { y: 118, grounded: false, vy: 70 });
    const before = { ...room };
    expect(tune(room)).toBe('blocked');
    expect(room).toEqual(before);
  });

  it('completes both jumps using one cue-assisted press on each platform', () => {
    for (const x of [105, 110, 117, 122]) {
      const room = launchPoint(x);
      jump(room, true);
      const first = simulate(room, 60, 0);
      expect(first).toContain('camera');
      expect(first).not.toContain('booth');
      jump(room, true);
      expect(simulate(room, 75, 0)).toContain('booth');
    }
  });

  it('resumes only at a grounded checkpoint and requires solid ground to inspect', () => {
    for (const [checkpoint, x] of [['entrance', 31], ['mark', 110], ['booth', 250]] as const) {
      expect(makeRoom(checkpoint)).toMatchObject({ x, y: 126, grounded: true, feed: 'house', checkpoint });
    }
    expect(makeRoom('unknown')).toEqual(makeRoom('entrance'));
    expect(makeRoom('constructor')).toEqual(makeRoom('entrance'));
    const room = makeRoom('booth');
    room.x = 270;
    expect(interaction(room)).toBe('master');
    room.grounded = false;
    expect(interaction(room)).toBe('none');
  });

  it('paints the title on both the original and reinserted cartridge canvas', () => {
    const layer = {
      fillRect: vi.fn(), fillText: vi.fn(), beginPath: vi.fn(),
      moveTo: vi.fn(), lineTo: vi.fn(), closePath: vi.fn(), fill: vi.fn(),
    } as unknown as CanvasRenderingContext2D;
    const context = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(layer);
    try {
      const original = { drawImage: vi.fn() };
      const reinserted = { drawImage: vi.fn() };
      const title = { mode: 'title', room: makeRoom(), reduced: true };
      draw(original, title, 0);
      draw(original, title, 1);
      draw(reinserted, title, 2);
      expect(original.drawImage).toHaveBeenCalledTimes(1);
      expect(reinserted.drawImage).toHaveBeenCalledTimes(1);
    } finally {
      context.mockRestore();
    }
  });

  it('redraws the crossing cues at the same checkpoint after a fall, even with motion reduced', () => {
    const layer = {
      fillRect: vi.fn(), fillText: vi.fn(), beginPath: vi.fn(), moveTo: vi.fn(),
      lineTo: vi.fn(), closePath: vi.fn(), fill: vi.fn(),
    } as unknown as CanvasRenderingContext2D;
    const context = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(layer);
    const picture = {
      drawImage: vi.fn(), fillRect: vi.fn(), save: vi.fn(), translate: vi.fn(),
      scale: vi.fn(), restore: vi.fn(),
    };
    const room = makeRoom('mark');
    const model = { mode: 'room', room, reduced: true };
    const nearTakeoff = ([x]: number[]) => x >= 104 && x < 122;
    const nearLanding = ([x]: number[]) => x >= 162 && x < 208;
    try {
      draw(picture, model, 0);
      expect(picture.fillRect.mock.calls.some(nearTakeoff)).toBe(false);
      room.misses = 1;
      draw(picture, model, 1);
      expect(picture.drawImage).toHaveBeenCalledTimes(2);
      expect(picture.fillRect.mock.calls.some(nearTakeoff)).toBe(true);
      expect(picture.fillRect.mock.calls.some(nearLanding)).toBe(true);
      draw(picture, model, 2);
      expect(picture.drawImage).toHaveBeenCalledTimes(2);
      picture.fillRect.mockClear();
      tune(room);
      draw(picture, model, 3);
      expect(picture.fillRect.mock.calls.some(nearTakeoff)).toBe(false);
      expect(picture.fillRect.mock.calls.some(nearLanding)).toBe(true);
    } finally {
      context.mockRestore();
    }
  });
});
