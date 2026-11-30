import { describe, expect, it } from 'vitest';
import { BellwakeEngine as E } from '../../supabase/functions/_shared/arcade/bellwake/engine.js';
import { simulateBatch, validCommands } from '../../supabase/functions/_shared/arcade/bellwake/replay.js';
import { POCKET_CARTRIDGES } from '@/components/pocket/cartridges';
import { fitBellwakeCamera } from '@/games/bellwake/screen.js';

const idle = [0, 0];
describe('Bellwake cartridge and simulation', () => {
  it('fits the physical LCD to whole world pixels inside the offscreen spawn area', () => {
    expect(fitBellwakeCamera(800, 600)).toEqual({ width: 320, height: 240 });
    expect(fitBellwakeCamera(660, 330)).toEqual({ width: 320, height: 160 });
    expect(fitBellwakeCamera(360, 510)).toEqual({ width: 176, height: 249 });
    expect(fitBellwakeCamera(320, 640)).toEqual({ width: 140, height: 280 });
    expect(fitBellwakeCamera(0, 0)).toEqual({ width: E.VW, height: E.VH });
    for (const [w, h] of [[900, 750], [852, 393], [768, 720], [350, 478], [240, 458]]) {
      const camera = fitBellwakeCamera(w, h);
      expect(camera.width).toBeLessThanOrEqual(E.VW);
      expect(camera.height).toBeLessThanOrEqual(E.PORTRAIT_MAX_HEIGHT);
      expect(Math.abs(camera.height - camera.width * h / w)).toBeLessThan(1);
    }
  });
  it('opts into analog movement and leaves the other catalog defaults intact', () => {
    const game = POCKET_CARTRIDGES.find((g) => g.id === 'bellwake');
    expect(game).toMatchObject({
      movementControl: 'joystick',
      assetSlug: 'bellwake',
      arcade: { route: '/dh-pocket?game=bellwake', leaderboardPeriods: ['today'] },
    });
    expect(
      POCKET_CARTRIDGES.filter((g) => g.id !== 'bellwake').every(
        (g) => (g.movementControl ?? 'dpad') === 'dpad'
      )
    ).toBe(true);
  });
  it('caps diagonal speed and obeys partial analog magnitude', () => {
    const move = (x, y) => {
      const s = E.newRun(1),
        from = { ...s.p };
      E.step(s, E.packed(x, y));
      return Math.hypot(s.p.x - from.x, s.p.y - from.y);
    };
    expect(move(1, 1)).toBeCloseTo(move(1, 0), 6);
    expect(move(0.5, 0) / move(1, 0)).toBeCloseTo(0.5, 2);
    expect(move(0, 0)).toBe(0);
  });
  it('pauses every game clock for a draft and rejects unavailable choices', () => {
    const s = E.newRun(2);
    s.xp = s.needed;
    E.step(s, idle);
    const before = JSON.stringify(s);
    expect(s.mode).toBe('choice');
    expect(new Set(s.cards).size).toBe(3);
    expect(E.select(s, 'evolve-wick')).toBe(false);
    for (let i = 0; i < 60; i++) E.step(s, [127, 0]);
    expect(JSON.stringify(s)).toBe(before);
    expect(E.select(s, s.cards[0])).toBe(true);
    expect(s.mode).toBe('play');
  });
  it('evolves all four weapon recipes at an elite reliquary', () => {
    for (const key of ['wick', 'stone', 'stitch', 'chime']) {
      const s = E.newRun(3);
      s.gear[key] = 4;
      s.gear[E.BOOK[key].pair] = 1;
      s.relics.push({ x: s.p.x, y: s.p.y });
      E.step(s, idle);
      expect(s.choiceType).toBe('relic');
      expect(s.cards).toContain('evolve-' + key);
      E.select(s, 'evolve-' + key);
      expect(s.evolved[key]).toBe(true);
    }
  });
  it('pays each ward once and sweeps only real bellglass inside its marked lane', () => {
    const s = E.newRun(4),
      post = E.POSTS[0];
    s.tick = post.at * 60 - 1;
    s.p.x = post.x;
    s.p.y = post.y;
    s.gems = [
      { x: 580, y: 220, n: 6, magnet: false },
      { x: 580, y: 120, n: 3, magnet: false },
    ];
    E.step(s, idle);
    expect(s.postUsed[0]).toBe(true);
    expect(s.gems.map((g) => g.magnet)).toEqual([true, false]);
    expect(s.gems.reduce((n, g) => n + g.n, 0)).toBe(9);
    s.gems.push({ x: 555, y: 220, n: 2, magnet: false });
    E.step(s, idle);
    expect(s.gems[2].magnet).toBe(false);
  });
  it('schedules the three elites, the Bell Eater and an exact survival finish', () => {
    const s = E.newRun(5);
    for (const t of E.ELITES) {
      s.tick = t * 60 - 1;
      E.step(s, idle);
      expect(s.foes.some((a) => a.kind === 'elite')).toBe(true);
      s.foes = [];
    }
    s.tick = 510 * 60 - 1;
    E.step(s, idle);
    expect(s.foes.some((a) => a.kind === 'boss')).toBe(true);
    s.tick = E.END - 1;
    E.step(s, idle);
    expect(s.mode).toBe('won');
    expect(s.bossDead).toBe(false);
    E.step(s, idle);
    expect(s.tick).toBe(E.END);
    const fallen = E.newRun(6);
    fallen.p.hp = 0;
    fallen.tick = E.END - 1;
    E.step(fallen, idle);
    expect(fallen.mode).toBe('lost');
    expect(E.better(E.result(s), E.result(fallen))).toBe(true);
  });
  it('replays the same input across a JSON checkpoint and caps batch work', () => {
    const cmds = [
        ['m', 97, 33, 120],
        ['m', -89, 30, 128],
      ],
      first = simulateBatch('83', null, cmds);
    const tail = [['m', 0, -103, 80]];
    expect(simulateBatch('83', JSON.parse(JSON.stringify(first)), tail)).toEqual(
      simulateBatch('83', null, [...cmds, ...tail])
    );
    for (const bad of [[], [['m', 1, 0, 361]], [['m', -128, 0, 1]], [['m', 0, 0, 0]], [['c', 'arbitrary']]])
      expect(validCommands(bad)).toBe(false);
    expect(() => simulateBatch('83', null, [['c', 'evolve-wick']])).toThrow();
  });
});
