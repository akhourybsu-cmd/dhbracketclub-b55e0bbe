import { describe, expect, it } from 'vitest';
import { makeCompanion } from '@/lib/mesomon/battle';
import { createNewSave, createSession, getMap, getPhase } from '@/lib/mesomon/engine';
import { migrateSave, parseCloudSave, saveFingerprint } from '@/lib/mesomon/save';

function chapterOne() {
  const save = createNewSave(2, 73);
  const member = makeCompanion('rillik', 'rillik-first', 91);
  save.party = [member];
  save.collection[member.id] = { ...member };
  save.rifts['port-marche'] = 'sealed';
  save.player = { ...save.player, mapId: 'workshop', ...getMap('workshop').spawn };
  save.questFlags = {
    rillik_bonded: true, chapter_complete: true, page_found: true,
    response_tone: 'wry', rift_sealed: true, 'visited:inland-gate': true,
  };
  return save;
}

describe('Mesomon inland road saves', () => {
  it('preserves a previous harbor ending and does not count an old gate visit as arrival', () => {
    const original = chapterOne();
    const ending = migrateSave(JSON.parse(JSON.stringify(original)))!;
    expect(saveFingerprint(ending)).toBe(saveFingerprint(original));
    expect(getPhase(createSession(ending))).toBe('ending');
    ending.questFlags.ending_seen = true;
    const loaded = createSession(migrateSave(ending)!);
    expect(getPhase(loaded)).toBe('explore');
    expect(loaded.save.questFlags.road_arrived).toBeUndefined();
    expect(loaded.save.party).toEqual(original.party);
  });

  it.each(['road-arrived', 'road-complete'] as const)('keeps the exact %s scene and position in local and cloud saves', onFinish => {
    const game = chapterOne();
    game.player = { ...game.player, mapId: 'inland', ...getMap('inland').spawn };
    game.questFlags.ending_seen = true;
    if (onFinish === 'road-complete') Object.assign(game.questFlags, {
      road_arrived: true, road_carter: true, road_stone: true, road_rail: true,
      road_wheel_open: true, road_page: true,
    });
    game.dialogue = {
      id: onFinish, onFinish, index: 1, lines: [
        { speaker: 'Nia', text: 'There.' }, { speaker: 'Tavian', text: 'I see it.' },
      ],
    };
    const local = migrateSave(JSON.parse(JSON.stringify(game)))!;
    const cloud = parseCloudSave({ slot: game.slot, revision: 11, updated_at: game.savedAt, state: local })!;
    expect(saveFingerprint(cloud.state)).toBe(saveFingerprint(game));
    const resumed = createSession(cloud.state);
    expect(resumed.save.player).toEqual(game.player);
    expect(resumed.save.questFlags).toEqual(game.questFlags);
    expect(resumed.dialogue).toEqual(game.dialogue);
    expect(getPhase(resumed)).toBe('dialogue');
  });

  it('rejects out-of-bounds coordinates, unknown events and misfiled cloud slots', () => {
    const game = chapterOne();
    const map = getMap('inland');
    const at = (x: number, y: number) => ({ ...game, player: { ...game.player, mapId: map.id, x, y } });
    expect(migrateSave(at(map.width - 1, map.height - 1))).not.toBeNull();
    expect(migrateSave(at(map.width, 0))).toBeNull();
    expect(migrateSave(at(0, map.height))).toBeNull();
    const state = at(map.spawn.x, map.spawn.y);
    expect(migrateSave({ ...state, dialogue: { id: 'road', lines: [{ speaker: 'Nia', text: 'Wait.' }], index: 0, onFinish: 'road-unknown' } })).toBeNull();
    expect(parseCloudSave({ state, slot: 3, revision: 11, updated_at: game.savedAt })).toBeNull();
  });
});
