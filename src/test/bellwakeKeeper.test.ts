import { afterEach, describe, expect, it } from 'vitest';
import { createJournal } from '@/games/bellwake/journal.js';
import { advanceWatch, earnedSparks, lightFor, startPractice, takeUpgrade } from '@/games/bellwake/keeper.js';
import { loadout, nextGoal, readyToEvolve, upgradeDetail } from '@/games/bellwake/ledger.js';
import { BellwakeEngine as E } from '../../supabase/functions/_shared/arcade/bellwake/engine.js';
import { simulateBatch } from '../../supabase/functions/_shared/arcade/bellwake/replay.js';

function practice(equipped = 'plain') {
  const state = E.newRun(68);
  return { state, seed: 68, watchId: 'watch-a', practice: startPractice(state, { equipped, sparks: 150 }) };
}
function missedGlass(version = 1) {
  const s = E.newRun(68, version);
  s.tick = 7 * E.HZ;
  s.timers.wick = 10 * E.HZ; // Isolate the staged shard from drops on the opening volley.
  s.gems.push({ x: s.p.x + 29, y: s.p.y, n: 1, magnet: false, swept: false });
  return s;
}
const idle = [0, 0];
const right = [127, 0];

describe('Bellwake pacing', () => {
  it.each([1, 2])('preserves the opening and carries leftover XP at the revision %i cost', version => {
    const watch = version === 1 ? { state: E.newRun(68), practice: { version, light: 'plain' } } : practice();
    const s = watch.state;
    expect(s.needed).toBe(8);
    for (let level = 2; level <= 18; level++) {
      s.xp = s.needed + 1;
      advanceWatch(watch, idle);
      const original = 6 + 2 * (level - 1) + Math.floor((level - 1) ** 1.45);
      expect(s).toMatchObject({ level, mode: 'choice', xp: 1 });
      if (level <= 6) expect(s.needed).toBe(original);
      if (level > 6) expect(s.needed).toBeGreaterThan(original);
      if (version === 1 && level >= 14) expect(s.needed).toBe(Math.round(original * 1.52));
      if (version === 2 && level >= 17) expect(s.needed).toBe(Math.round(original * 2.4));
      expect(takeUpgrade(watch, s.cards[0])).toBe(true);
    }
  });

  it('helps moving keepers after a dry spell and resets the reach on pickup', () => {
    const watch = { ...practice(), state: missedGlass(2) };
    const s = watch.state;
    advanceWatch(watch, idle);
    advanceWatch(watch, idle);
    expect(s.gems[0].magnet).toBe(false);
    advanceWatch(watch, right);
    expect(s.gems[0].magnet).toBe(true);
    for (let i = 0; i < 16; i++) advanceWatch(watch, right);
    expect(s.xp).toBe(1);
    s.gems.push({ ...missedGlass().gems[0], x: s.p.x + 29 });
    advanceWatch(watch, right);
    expect(s.gems[0].magnet).toBe(false);
  });

  it('keeps Daily and pre-update saves identical to server replay even with practice settings on a ticket', () => {
    for (const config of [{}, { ticket: { runId: 'daily' }, practice: { version: 1, light: 'tide' } }]) {
      const watch = { ...config, state: missedGlass() };
      const s = watch.state;
      s.level = 9;
      s.xp = s.needed;
      const expected = simulateBatch(68, structuredClone(s), [['m', 127, 0, 1]]);
      advanceWatch(watch, right);
      expect({ ...s, sound: [], fx: [] }).toEqual(expected);
      expect(s.gems[0].magnet).toBe(false);
      expect(s.p.lureUntil).toBe(0);
      const card = s.cards[0];
      takeUpgrade(watch, card);
      expect({ ...s, sound: [], fx: [] }).toEqual(simulateBatch(68, expected, [['c', card]]));
    }
  });

  it('shows matching equipment and upgrades on the next chest only after rank four', () => {
    const watch = practice('dawn');
    const s = watch.state;
    expect(upgradeDetail(s, 'wick')).toMatchObject({ rank: 1, max: 4, link: 'Pair with Split Lens' });
    Object.assign(s.gear, { wick: 3, lens: 1, cord: 1, chime: 4 });
    expect(loadout(s)).toBe('2/3 weapons · 2/2 charms');
    expect(upgradeDetail(s, 'stone').link).toBe('Charms full · No evolution');
    expect(upgradeDetail(s, 'wick').link).toBe('Open a chest to evolve');
    expect(readyToEvolve(s, 'wick')).toBe(false);
    s.gear.wick = 4;
    s.p.hp = 3;
    for (const key of ['wick', 'chime']) {
      s.relics.push({ x: s.p.x, y: s.p.y });
      expect(nextGoal(s)).toContain('evolve');
      advanceWatch(watch, idle);
      expect(takeUpgrade(watch, 'invalid')).toBe(false);
      expect(takeUpgrade(watch, 'evolve-' + key)).toBe(true);
      expect(readyToEvolve(s, key)).toBe(false);
      expect(s.p.max).toBe(8);
    }
    expect(s.p.hp).toBe(7);
    expect(earnedSparks(s)).toBe(4);
  });

  it('applies each chosen light only at its trigger', () => {
    expect(practice('harbor').state.p.guard).toBe(1);
    const tide = practice('tide');
    tide.state.xp = 8;
    advanceWatch(tide, idle);
    expect(tide.state.p.lureUntil).toBe(1 + 6 * E.HZ);
    expect(tide.state.p.guard).toBe(0);
    const chapel = practice('chapel');
    const s = chapel.state;
    const { x, y, at } = E.POSTS[0];
    Object.assign(s.p, { x, y, hp: 3 });
    s.tick = at * E.HZ - 1;
    advanceWatch(chapel, idle);
    advanceWatch(chapel, idle);
    expect(s.p.hp).toBe(4);
    expect(earnedSparks(s)).toBe(2);
  });
});

describe('Local lantern shelf', () => {
  const journal = (suffix = 'club:keeper') => createJournal('dh:bellwake:v1:' + suffix, null, () => {});
  afterEach(() => localStorage.clear());

  it('banks a watch once across saves, retries and resume, with separate slots per member and club', () => {
    const book = journal();
    const watch = practice();
    watch.state.level = 6;
    expect(book.equip('harbor')).toBe(false);
    expect(lightFor({ sparks: 4, equipped: 'harbor' }).id).toBe('plain');
    book.persist(watch);
    book.persist(watch);
    expect(journal().keeper().sparks).toBe(5);
    expect(book.equip('harbor')).toBe(true);
    const resumed = journal().read();
    expect(resumed.practice.light).toBe('plain');
    resumed.state.level++;
    book.persist(resumed);
    book.clear();
    expect(journal().keeper()).toMatchObject({ sparks: 6, equipped: 'harbor' });
    expect(journal('another:keeper').keeper().sparks).toBe(0);
    expect(journal('club:other').keeper().sparks).toBe(0);
    const daily = { ...practice(), ticket: { runId: 'daily-1' } };
    Object.assign(daily.state, { bossDead: true, mode: 'won' });
    book.persist(daily);
    book.persist(daily);
    expect(book.keeper().sparks).toBe(13);
    book.bestSave(daily, { ticks: 400 });
    book.bestSave(watch, { ticks: 600 });
    expect(book.best(daily).ticks).toBe(400);
    expect(book.best(watch).ticks).toBe(600);
  });
});
