import { readLocal } from '@/lib/riftwatch/preferences';

export type Checkpoint = 'entrance' | 'mark' | 'booth';

export interface OpeningSave {
  version: 1;
  chapter: 'camera-two';
  room: 'studio-a';
  checkpoint: Checkpoint;
  story: { onCamera: boolean; raisedHand: boolean };
  replyBeat: number | null;
  filedCredits: Array<'sign-off-master'>;
  mementos: string[];
}

export const newOpening = (): OpeningSave => ({
  version: 1,
  chapter: 'camera-two',
  room: 'studio-a',
  checkpoint: 'entrance',
  story: { onCamera: false, raisedHand: false },
  replyBeat: null,
  filedCredits: [],
  mementos: [],
});

const sessionSaves = new Map<string, OpeningSave>();

export function readCheckpoint(key: string): OpeningSave | null {
  const value = sessionSaves.get(key) ?? readLocal<OpeningSave>(key);
  if (value?.version !== 1 || value.chapter !== 'camera-two' || value.room !== 'studio-a') return null;
  const checkpoint = value.checkpoint === 'mark' || value.checkpoint === 'booth' ? value.checkpoint : 'entrance';
  const filed = Array.isArray(value.filedCredits) && value.filedCredits.includes('sign-off-master');
  const replyBeat = !filed && checkpoint === 'booth' && Number.isInteger(value.replyBeat) &&
    value.replyBeat >= 0 && value.replyBeat <= 3 ? value.replyBeat : null;
  return {
    ...newOpening(), checkpoint, replyBeat,
    story: {
      onCamera: value.story?.onCamera === true,
      raisedHand: filed || (replyBeat !== null && replyBeat >= 2),
    },
    filedCredits: filed ? ['sign-off-master'] : [],
    mementos: Array.isArray(value.mementos) ? value.mementos.filter(item => typeof item === 'string') : [],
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
