import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { drawRiftwatch } from '@/lib/riftwatch/render';
import { print } from '@/lib/riftwatch/pixels';
import { createRun } from '../../supabase/functions/_shared/arcade/riftwatch';
import { beginWave } from '../../supabase/functions/_shared/arcade/formations';
import { MAX_TICKS, TICK_RATE } from '../../supabase/functions/_shared/arcade/rules';

vi.mock('@/lib/riftwatch/pixels', () => ({ print: vi.fn(), sprite: vi.fn() }));
const options = { highScore: 0, highContrast: false, reducedMotion: true };
const paint = vi.fn();
const pen = {
  fillRect: paint, drawImage: vi.fn(), save: vi.fn(), restore: vi.fn(),
  beginPath: vi.fn(), rect: vi.fn(), clip: vi.fn(), translate: vi.fn(),
} as unknown as CanvasRenderingContext2D;

describe('Riftwatch in-flight information', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(pen);
  });
  afterEach(() => vi.restoreAllMocks());
  it('warns when a formation nears the defense line, excluding a diver which will return', () => {
    const state = createRun('defense-line');
    const enemy = state.enemies[0];
    enemy.kind = 'diver';
    enemy.y = 124;
    enemy.diveStart = 0;
    const labels = () => vi.mocked(print).mock.calls.map(call => call[1]);
    drawRiftwatch(pen, state, options);
    expect(labels()).not.toContain('DEFENSE LINE');
    enemy.diveStart = -1;
    drawRiftwatch(pen, state, options);
    expect(labels()).toContain('DEFENSE LINE');
  });
  it('still signals final descent if the run ceiling arrives early in a new wave', () => {
    const state = createRun('ceiling');
    state.tick = MAX_TICKS - 2 * TICK_RATE;
    drawRiftwatch(pen, state, options);
    expect(vi.mocked(print).mock.calls.map(call => call[1])).toContain('FINAL DESCENT');
  });
  it('shows the exposed anchor core taking damage after the last socket opens', () => {
    const state = createRun('anchor');
    state.wave = 4;
    beginWave(state);
    const anchor = state.enemies.find(enemy => enemy.kind === 'anchor')!;
    anchor.hp = 1;
    const bar = [anchor.x - 9, anchor.y - 9, Math.ceil(18 / anchor.maxHp), 2];
    drawRiftwatch(pen, state, options);
    expect(paint).not.toHaveBeenCalledWith(...bar);
    anchor.nodes = [0, 0];
    drawRiftwatch(pen, state, options);
    expect(paint).toHaveBeenCalledWith(...bar);
  });
});
