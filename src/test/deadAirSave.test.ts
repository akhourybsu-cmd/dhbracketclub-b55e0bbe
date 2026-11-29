import { afterEach, describe, expect, it, vi } from 'vitest';
import { newChapter, chapterStep, type ChapterCommand, type ChapterState } from '@/games/dead-air/chapterOne';
import { newOpening, readCheckpoint, writeCheckpoint } from '@/games/dead-air/checkpoint';
import { ending, opening } from '@/games/dead-air/opening';

const key = 'dh:dead-air:save:v1:bellwether:nell';
const legacy = {
  version: 1, chapter: 'camera-two', room: 'studio-a', checkpoint: 'booth',
  story: { onCamera: true, raisedHand: true }, replyBeat: null,
  filedCredits: ['sign-off-master'], mementos: ['old-call-sheet'],
};

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('Dead Air cartridge saves', () => {
  it('migrates an opening-release reel on read and preserves the original record until play resumes', () => {
    const original = JSON.stringify(legacy);
    localStorage.setItem(key, original);
    expect(readCheckpoint(key)).toEqual({
      ...legacy, introBeat: null, inspectingMonitor: false, chapterOne: newChapter(),
    });
    expect(localStorage.getItem(key)).toBe(original);
  });

  it.each(['entrance', 'mark', 'booth'])('keeps an unfinished legacy opening at %s', checkpoint => {
    localStorage.setItem(key, JSON.stringify({ ...legacy, checkpoint, filedCredits: [] }));
    expect(readCheckpoint(key)).toMatchObject({ checkpoint, introBeat: null, replyBeat: null, chapterOne: null });
  });

  it.each(ending.map((_, i) => i))('restores line %i of Ruth’s reply from an opening-release save', replyBeat => {
    localStorage.setItem(key, JSON.stringify({ ...legacy, filedCredits: [], replyBeat }));
    expect(readCheckpoint(key)).toMatchObject({ checkpoint: 'booth', replyBeat, chapterOne: null,
      story: { raisedHand: replyBeat >= 2 } });
  });

  it.each(opening.map((_, i) => i))('restores line %i of the introductory film', introBeat => {
    writeCheckpoint(key, { ...newOpening(), introBeat });
    expect(readCheckpoint(key)).toMatchObject({ introBeat, inspectingMonitor: false, chapterOne: null });
  });

  it('remembers a still-frame inspection without overwriting the safe platform checkpoint', () => {
    writeCheckpoint(key, { ...newOpening(), inspectingMonitor: true, checkpoint: 'mark' });
    expect(readCheckpoint(key)).toMatchObject({ checkpoint: 'mark', inspectingMonitor: true });
  });

  it('continues from behind the Garden flat and the first panel cue, then collects the receipt after the credit', () => {
    localStorage.setItem(key, JSON.stringify(legacy));
    const resumeAfter = (...commands: ChapterCommand[]) => {
      const save = readCheckpoint(key)!;
      const chapterOne = commands.reduce<ChapterState>(chapterStep, save.chapterOne!);
      writeCheckpoint(key, { ...save, chapterOne });
      return readCheckpoint(key)!.chapterOne;
    };
    expect(resumeAfter('next', 'tune', 'inspect', 'inspect')).toMatchObject({
      section: 'continuity', door: 1, behind: true, feed: 'tape',
    });
    expect(resumeAfter('tune', 'inspect', 'inspect', 'next', 'inspect')).toMatchObject({
      section: 'stand-by', feed: 'house', panelStep: 1, panelKey: 1,
    });
    expect(resumeAfter('next', 'inspect', 'inspect')).toMatchObject({ panelStep: 2, receipt: false, notice: 'credit' });
    expect(resumeAfter('side')).toMatchObject({ panelStep: 2, receipt: true, notice: 'receipt' });
  });

  it('keeps progress private to the selected member and club', () => {
    writeCheckpoint(key, { ...newOpening(), filedCredits: ['sign-off-master'], chapterOne: newChapter() });
    expect(readCheckpoint('dh:dead-air:save:v1:bellwether:ruth')).toBeNull();
    expect(readCheckpoint('dh:dead-air:save:v1:other-station:nell')).toBeNull();
    expect(readCheckpoint(key)?.chapterOne).toEqual(newChapter());
  });

  it('recovers a safe opening checkpoint if dialogue fields are invalid and keeps other collected IDs', () => {
    localStorage.setItem(key, JSON.stringify({
      ...legacy, checkpoint: 'mark', filedCredits: ['other-credit'], replyBeat: 99, introBeat: 1.5,
      chapterOne: newChapter(),
    }));
    expect(readCheckpoint(key)).toMatchObject({
      checkpoint: 'mark', filedCredits: ['other-credit'], mementos: legacy.mementos,
      introBeat: null, replyBeat: null, chapterOne: null,
    });
  });

  it('uses the latest in-session save while storage is unavailable and writes normally once it returns', () => {
    const progress = { ...newOpening(), introBeat: 1 };
    writeCheckpoint(key, progress);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Storage unavailable'); });
    writeCheckpoint(key, { ...progress, introBeat: 2 });
    expect(readCheckpoint(key)?.introBeat).toBe(2);
    expect(readCheckpoint(key + ':different-member')).toBeNull();
    vi.restoreAllMocks();
    writeCheckpoint(key, { ...progress, introBeat: 3 });
    expect(JSON.parse(localStorage.getItem(key)!).introBeat).toBe(3);
    expect(readCheckpoint(key)?.introBeat).toBe(3);
  });
});
