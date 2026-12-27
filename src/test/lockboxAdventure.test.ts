import { describe, it, expect, vi, afterEach } from 'vitest';
import { dailyIds, layers, LEVELS, kinds, prize, replay, stars, solved, tap } from '@/lib/lockbox/adventure';
import { plate, edition, nextHint } from '@/lib/lockbox/edition';
import { remember, resume, slotKey } from '@/lib/lockbox/service';
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
const day = '2026-12-15';
const campaign = Array.from({ length: LEVELS }, (_, i) => edition(i + 1, day));
const daily = Array.from({ length: 144 }, (_, i) => plate(1000 + i));
const all = [...campaign.flat(), ...daily];

describe('Lockbox • edition one', () => {
  it('publishes 246 distinct, unsolved locks with a complete three-star route', () => {
    expect(new Set(all.map((p) => JSON.stringify([p.kind, p.initial, p.target]))).size).toBe(246);
    expect(campaign.flat()).toHaveLength(102);
    for (const p of all) {
      expect(solved(p, p.initial)).toBe(false);
      expect(p.guide.length).toBe(p.par);
      expect(solved(p, replay(p, p.guide))).toBe(true);
      expect(solved(p, replay(p, p.guide.slice(0, -1)))).toBe(false);
      expect(tap(p, p.initial, -1)).toBe(p.initial);
      expect(tap(p, p.initial, 25)).toBe(p.initial);
    }
  });
  it('teaches all six families before the first triple vault', () => {
    expect(campaign.slice(0, 6).map((v) => v[0].kind)).toEqual(kinds);
    expect(layers(1)).toBe(1);
    expect(layers(5)).toBe(2);
    for (let i = 10; i <= 60; i += 10) expect(layers(i)).toBe(3);
  });
  it('has an actionable hint all the way through each lock', () => {
    for (const p of all) {
      let b = p.initial;
      for (let n = 0; n < 80 && !solved(p, b); n++) {
        const i = nextHint(p, b);
        expect(i).toBeGreaterThanOrEqual(0);
        const next = tap(p, b, i);
        expect(next).not.toBe(b);
        b = next;
      }
      expect(solved(p, b)).toBe(true);
    }
  });
  it('rotates three different families and a full set of relics without repeating a daily combination for 3,072 days', () => {
    const dates = Array.from({ length: 3072 }, (_, i) =>
      new Date(Date.UTC(2026, 11, 15 + i)).toISOString().slice(0, 10),
    );
    const draws = dates.map(dailyIds);
    expect(new Set(draws.map(String)).size).toBe(3072);
    expect(new Set(draws.flat()).size).toBe(144);
    expect(draws.every((ids) => new Set(ids.map((id) => daily[id - 1000].kind)).size === 3)).toBe(true);
    expect(new Set(dates.slice(0, 12).map((d) => prize(0, d))).size).toBe(12);
    expect(prize(1, day)).toBeNull();
    expect(prize(60, day)).toBe(11);
  });
  it('rewards finishing at any pace and uses move targets without a timer', () => {
    expect([8, 10, 11, 15, 16, 100].map((n) => stars(n, 10))).toEqual([3, 3, 2, 2, 1, 1]);
  });
  it('never wraps across the trail edges, jumps or reuses a visited tile', () => {
    const sample = { ...plate(2), size: 3, target: [1, 1, 2, 1, 1, 1, 1, 1, 3] };
    expect(tap(sample, [2], 3)).toEqual([2]);
    expect(tap(sample, [2], 0)).toEqual([2]);
    expect(tap(sample, [2, 5], 2)).toEqual([2, 5]);
    expect(tap(sample, [2, 5], 8)).toEqual([2, 5, 8]);
    expect(solved(sample, [2, 5, 8])).toBe(false);
  });
});
describe('Personal checkpoints', () => {
  afterEach(() => localStorage.clear());
  it('restores completed layers plus current moves, scoped to edition, club and member', () => {
    const vault = campaign[9],
      moves = [vault[0].guide, vault[1].guide.slice(0, 1)];
    const k = slotKey('a', 'b', 10);
    remember(k, 'campaign', moves);
    expect(resume(k, 'campaign', vault)).toEqual(moves);
    expect(resume(slotKey('c', 'b', 10), 'campaign', vault)).toEqual([[]]);
    expect(resume(slotKey('a', 'c', 10), 'campaign', vault)).toEqual([[]]);
    expect(resume(k, 'tomorrow', vault)).toEqual([[]]);
    remember(k, 'campaign', [[], [1]]);
    expect(resume(k, 'campaign', vault)).toEqual([[]]);
    localStorage.setItem(k, 'malformed');
    expect(resume(k, 'campaign', vault)).toEqual([[]]);
  });
  it('keeps a pending daily receipt across reload, discards it on confirmation or the next day', () => {
    const vault = edition(0, day),
      moves = vault.map((p) => p.guide),
      k = slotKey('a', 'b', 0);
    remember(k, day, moves);
    expect(resume(k, day, vault)).toEqual(moves);
    expect(resume(k, '2026-12-16', vault)).toEqual([[]]);
    remember(k, day, [[]]);
    expect(resume(k, day, vault)).toEqual([[]]);
  });
});
