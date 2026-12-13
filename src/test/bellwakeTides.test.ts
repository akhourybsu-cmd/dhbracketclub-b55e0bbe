import { describe, expect, it } from 'vitest';
import { BellwakeEngine as E } from '../../supabase/functions/_shared/arcade/bellwake/engine.js';
import { flightAt, fronts, tideAt } from '../../supabase/functions/_shared/arcade/bellwake/tides.js';
import { simulateBatch } from '../../supabase/functions/_shared/arcade/bellwake/replay.js';
import { upgradeDetail } from '@/games/bellwake/ledger.js';

const idle = [0, 0];
function quiet() {
  const s = E.newRun(413, 2);
  s.timers.spawn = E.END;
  s.foes.length = 0;
  return s;
}

describe('Bellwake second watch', () => {
  it('builds pressure, leaves room for the boss and surges before dawn', () => {
    const interval = (sec: number) => tideAt(sec)[1];
    const budget = (sec: number) => tideAt(sec)[2];
    const ramp = [0, 60, 120, 200, 250, 300, 400, 450, 590];
    for (const [i, sec] of ramp.entries()) {
      if (i === 0) continue;
      expect(interval(sec)).toBeLessThan(interval(ramp[i - 1]));
      expect(budget(sec)).toBeGreaterThan(budget(ramp[i - 1]));
    }
    expect(interval(510)).toBeGreaterThan(interval(490));
    expect(interval(590)).toBeLessThan(interval(510));
    expect(fronts[0][0]).toBeLessThan(60);
    expect(fronts.at(-1)[0]).toBeGreaterThan(570);
  });

  it('stages staggered flocks beyond both camera apertures, including map corners', () => {
    for (const [x, y] of [[384,142], [16,16], [752,424]]) {
      const s = quiet();
      Object.assign(s.p, { x, y });
      const view = E.camera(s, E.VW, E.PORTRAIT_MAX_HEIGHT);
      for (const [sec, flights, pairs] of fronts) {
        for (let n = 0; n < flights; n++) {
          s.foes.length = 0;
          s.tick = sec * E.HZ + 54 * n - 1;
          expect(flightAt(s.tick)).toBe(0);
          E.step(s, idle);
          expect(flightAt(s.tick)).toBe(pairs);
          expect(s.foes.length).toBeGreaterThan(0);
          expect(s.foes.every(a => a.kind === 'moth' && E.free(a.x, a.y, a.r) &&
            (a.x < view.x || a.x > view.x + E.VW || a.y < view.y || a.y > view.y + E.PORTRAIT_MAX_HEIGHT))).toBe(true);
        }
      }
    }
  });

  it('bounds the final swarm and preserves exactly one boss spawn', () => {
    const s = quiet();
    s.tick = 510 * E.HZ - 1;
    E.step(s, idle);
    s.timers.spawn = 0;
    s.tick = 578 * E.HZ - 1;
    for (let i = 0; i < 6 * E.HZ; i++) E.step(s, idle);
    expect(s.foes.filter(f => f.kind === 'boss')).toHaveLength(1);
    expect(s.foes.length).toBeGreaterThan(45);
    expect(s.foes.length).toBeLessThanOrEqual(115);
    expect(s.gems.length).toBeLessThanOrEqual(100);
  });

  it('lets a full Forklight volley chain twice per spark without hitting one spirit twice', () => {
    const s = E.newRun(413, 2);
    s.gear.wick = 4;
    s.evolved.wick = true;
    s.timers.wick = 1;
    s.foes = Array.from({ length: 12 }, (_, id) => ({
      ...s.foes[0], id, x: s.p.x + 16 + id * 2, y: s.p.y, hp: 40,
    }));
    E.step(s, idle);
    expect(s.foes.filter(f => f.hp === 33)).toHaveLength(3);
    expect(s.foes.filter(f => f.hp === 35)).toHaveLength(6);
    expect(s.foes.filter(f => f.hp === 40)).toHaveLength(3);
    expect(upgradeDetail(s, 'lens').text).toContain('16%');
    expect(upgradeDetail(E.newRun(413), 'lens').text).toContain('22%');
  });

  it('keeps the early Afterglow flare independent of Tallow Seal and leaves its trail burning', () => {
    for (const seal of [0, 2]) {
      const s = quiet();
      Object.assign(s.gear, { stitch: 4, seal });
      s.evolved.stitch = true;
      E.step(s, [127, 0]);
      const ember = s.embers[0];
      const foe = { ...E.newRun(5).foes[0], hp: 40, x: ember.x, y: ember.y, stun: 200, burn: 200 };
      s.foes.push(foe);
      s.timers.wick = 200;
      s.tick = 36;
      E.step(s, idle);
      expect(foe.hp).toBe(32);
      expect(ember.end).toBeGreaterThan(s.tick);
      E.step(s, idle);
      expect(foe.hp).toBe(32);
    }
  });

  it('sweeps a wider front with Stone and covers the edge of the Chime sprite', () => {
    for (const key of ['stone', 'chime']) {
      const s = E.newRun(8, 2);
      s.gear[key] = 4;
      s.tick = 23;
      s.timers.wick = 200;
      const p = key === 'stone' ? { x: s.p.x + 1.9, y: s.p.y + 14 }
        : E.orbitPoints({ ...s, tick: 24 })[0];
      const foe = { ...s.foes[0], ...p, hp: 20, stun: 240 };
      if (key === 'chime') foe.x += 10;
      s.foes = [foe];
      E.step(s, idle);
      expect(foe.hp).toBe(key === 'stone' ? 9 : 14);
    }
  });

  it('replays through a swarm across a persisted batch, with old sessions still on their original curve', () => {
    const commands = [['m', 127, 0, 70]];
    const s = quiet();
    s.tick = 425 * E.HZ - 2;
    const checkpoint = simulateBatch(413, structuredClone(s), commands, 1);
    const resumed = simulateBatch(413, JSON.parse(JSON.stringify(checkpoint)), commands, 1);
    const whole = simulateBatch(413, s, [...commands, ...commands], 2);
    expect(resumed).toEqual(whole);
    expect(whole.foes.some(a => a.kind === 'moth')).toBe(true);
    const old = E.newRun(413);
    old.tick = 425 * E.HZ - 2;
    old.timers.formation = E.END;
    expect(simulateBatch(413, old, commands, 2).foes.some(a => a.kind === 'moth')).toBe(false);
  });
});
