import { describe, expect, it } from 'vitest';
import { getPlayoffField, playoffFormat } from '@/lib/draft/playoffField';

describe('playoff bracket presentation', () => {
  it.each([
    { size: 2, playIn: false, semifinals: [], bronzeMatch: false },
    { size: 3, playIn: false, semifinals: [2], bronzeMatch: false },
    { size: 4, playIn: false, semifinals: [1, 2], bronzeMatch: true },
    { size: 5, playIn: true, semifinals: [1, 2], bronzeMatch: true },
  ])('shows only the bracket played by a $size-member field', expected => {
    const standings = Array.from({ length: expected.size }, (_, i) => ({ playoff_seed: i + 1 }));
    expect(getPlayoffField(standings, [])).toEqual(expected);
    expect(playoffFormat(expected.size).length).toBeGreaterThan(10);
  });
  it('preserves the locked field when provisional members are unseeded', () => {
    const standings = [1, 2, 3, null, null, null].map(playoff_seed => ({ playoff_seed }));
    expect(getPlayoffField(standings, []).size).toBe(3);
  });
  it('shows persisted match seeds when the standings have not loaded', () => {
    expect(getPlayoffField([], [{ seed_a: 4, seed_b: 5 }]).playIn).toBe(true);
  });
  it('projects up to five qualifiers from unseeded regular-season standings', () => {
    expect(getPlayoffField(Array.from({ length: 7 }, () => ({ playoff_seed: null })), []).size).toBe(5);
    expect(getPlayoffField([], []).size).toBe(0);
  });
});
