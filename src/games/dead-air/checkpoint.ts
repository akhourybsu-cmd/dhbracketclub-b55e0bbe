import { readLocal } from '@/lib/riftwatch/preferences';
import { readChapter, type ChapterState } from './chapterOne';
import { opening, ending } from './opening';

export type Checkpoint = 'entrance' | 'mark' | 'booth';

export interface OpeningSave {
  version: 1;
  chapter: 'camera-two';
  room: 'studio-a';
  checkpoint: Checkpoint;
  story: { onCamera: boolean; raisedHand: boolean };
  introBeat: number | null;
  inspectingMonitor: boolean;
  replyBeat: number | null;
  filedCredits: string[];
  mementos: string[];
  chapterOne: ChapterState | null;
}

export const newOpening = (): OpeningSave => ({
  version: 1,
  chapter: 'camera-two',
  room: 'studio-a',
  checkpoint: 'entrance',
  story: { onCamera: false, raisedHand: false },
  introBeat: null,
  inspectingMonitor: false,
  replyBeat: null,
  filedCredits: [],
  mementos: [],
  chapterOne: null,
});

const sessionSaves = new Map<string, OpeningSave>();

function readBeat(value: unknown, length: number): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < length ? value : null;
}

function readIds(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : [];
}

export function readCheckpoint(key: string): OpeningSave | null {
  const value = sessionSaves.get(key) ?? readLocal<OpeningSave>(key);
  if (value?.version !== 1 || value.chapter !== 'camera-two' || value.room !== 'studio-a') return null;
  const checkpoint = value.checkpoint === 'mark' || value.checkpoint === 'booth' ? value.checkpoint : 'entrance';
  const filedCredits = readIds(value.filedCredits);
  const filed = filedCredits.includes('sign-off-master');
  const replyBeat = !filed && checkpoint === 'booth' ? readBeat(value.replyBeat, ending.length) : null;
  const introBeat = !filed && checkpoint === 'entrance' ? readBeat(value.introBeat, opening.length) : null;
  return {
    ...newOpening(), checkpoint, replyBeat, introBeat,
    inspectingMonitor: !filed && introBeat === null && replyBeat === null && value.inspectingMonitor === true,
    story: {
      onCamera: value.story?.onCamera === true,
      raisedHand: filed || (replyBeat !== null && replyBeat >= 2),
    },
    filedCredits,
    mementos: readIds(value.mementos),
    // Old saves have the reel but no continuity-room state. Keep the opening and collection intact.
    chapterOne: filed ? readChapter(value.chapterOne) : null,
  };
}

export function writeCheckpoint(key: string, value: OpeningSave) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    sessionSaves.delete(key);
  } catch {
    // Storage can become unavailable after a previously readable checkpoint.
    sessionSaves.set(key, value);
  }
}
