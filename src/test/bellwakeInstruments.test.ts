import { describe, expect, it } from 'vitest';
import { BellwakeEngine as E } from '../../supabase/functions/_shared/arcade/bellwake/engine.js';
import { equippedGear, pickupSeconds, upgradeDetail, watchObjective } from '@/games/bellwake/ledger.js';
import { gearStrip, loadoutPanel, upgradeReceipt } from '@/games/bellwake/instruments.js';

describe('Bellwake watch instruments', () => {
  it('keeps the two slot types separate, with acquisition order, ranks and evolution paths', () => {
    const s = E.newRun(52, 2);
    Object.assign(s.gear, { lens: 1, stone: 3, chime: 4, cord: 2, wick: 4 });
    s.evolved.wick = true;
    const frozen = JSON.stringify(s);
    const [weapons, charms] = equippedGear(s);
    expect(weapons.map(w => w.name)).toEqual(['Forklight', 'Sounding Stone', 'Copper Chimes']);
    expect(weapons[0]).toMatchObject({ evolved: true, ready: false, path: '' });
    expect(weapons[1]).toMatchObject({ rank: 3, ready: false, path: 'No slot for Hollow Core' });
    expect(weapons[2]).toMatchObject({ ready: true, path: 'Chest → Grand Carillon' });
    expect(charms.map(c => c.effect)).toEqual(['Forklight reach +16%', 'Wider areas +32% total']);
    const rack = gearStrip(s);
    expect(rack.querySelectorAll('[data-stage="ready"]')).toHaveLength(1);
    expect(rack.querySelectorAll('[data-stage="evolved"]')).toHaveLength(1);
    expect(rack.querySelectorAll('.bw-pips .on')).toHaveLength(14);
    expect(JSON.stringify(s)).toBe(frozen);
  });

  it.each([1, 2])('shows current effects separately from upgrade offers on revision %i', revision => {
    const s = E.newRun(12, revision);
    Object.assign(s.gear, { lens: 1, stitch: 1, seal: 2 });
    const [weapons, charms] = equippedGear(s);
    expect(weapons[1].effect).toContain(revision === 2 ? '3 damage' : '2 damage');
    expect(weapons[1].path).toContain('Rank 4');
    expect(charms[0].effect).toContain(revision === 2 ? '16%' : '22%');
    expect(upgradeDetail(s, 'lens').text).toContain(revision === 2 ? '32%' : '44%');
    expect(gearStrip(s).querySelectorAll('.bw-socket:empty')).toHaveLength(1);
  });

  it('reports actual healing, stacked glass time and shield status without listing instant effects as gear', () => {
    const s = E.newRun(69, 2);
    s.p.hp = 5;
    const use = (key: string) => {
      s.cards = [key];
      s.mode = 'choice';
      const before = s.p.hp;
      const card = upgradeDetail(s, key);
      expect(E.select(s, key)).toBe(true);
      return upgradeReceipt(s, key, card, before);
    };
    expect(use('mend')).toBe('Mend · +1 heart');
    expect(use('halo')).toContain('Shield ready');
    expect(use('sweep')).toContain('20s');
    expect(use('sweep')).toContain('40s');
    expect(use('burst')).toContain('repelled');
    const panel = () => loadoutPanel({ state: s, ticket: { runId: 'day' }, practice: { light: 'dawn' } });
    expect(panel().textContent).toContain('Keeper’s light');
    expect(panel().textContent).toContain('Blocks one hit');
    expect(panel().textContent).not.toContain('Burst');
    s.tick = s.p.lureUntil - 1;
    expect(pickupSeconds(s)).toBe(1);
    s.tick++;
    s.p.guard = 0;
    expect(pickupSeconds(s)).toBe(0);
    expect(panel().textContent).not.toMatch(/Blocks one hit|Double glass/);
  });

  it('guides the keeper to the nearest available bell and prioritizes a dropped chest, the boss and dawn', () => {
    const s = E.newRun(83, 2);
    expect(watchObjective(s).label).toBe('Gather glass');
    s.tick = 119 * E.HZ;
    expect(watchObjective(s).label).toContain('1s');
    s.tick = 400 * E.HZ;
    Object.assign(s.p, { x: 151, y: 300 });
    expect(watchObjective(s).label).toBe('Ring Dye Yard');
    s.postUsed[1] = true;
    expect(watchObjective(s).label).toBe('Ring Ferry Steps');
    s.relics.push({ x: 170, y: 310 });
    expect(watchObjective(s).label).toContain('Upgrade');
    Object.assign(s.gear, { wick: 4, lens: 1 });
    expect(watchObjective(s).label).toContain('Evolve');
    s.tick = 510 * E.HZ;
    s.foes[0].kind = 'boss';
    expect(watchObjective(s).note).toMatch(/outlast/i);
    s.tick = E.END - 7 * E.HZ;
    expect(watchObjective(s).label).toBe('Dawn in 7s');
  });
});
