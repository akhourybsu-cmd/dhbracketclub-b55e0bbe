import { useCallback, useEffect, useRef, useState } from 'react';
import { getSoundSettings, type SoundCategory } from '@/hooks/useSoundSettings';

export type ChainCue =
  | 'navigate'
  | 'confirm'
  | 'power'
  | 'release'
  | 'rim'
  | 'scrape'
  | 'water'
  | 'land'
  | 'toss'
  | 'catch'
  | 'victory';
export interface ChainPreferences {
  sound: boolean;
  haptics: boolean;
  reducedMotion: boolean;
}
const storageKey = 'dh:chain-rattle:feedback:v1';
interface Note {
  frequency: number;
  end: number;
  time: number;
  length: number;
  wave: OscillatorType;
  volume: number;
}
const note = (
  frequency: number,
  end: number,
  length: number,
  volume: number,
  wave: OscillatorType = 'sine',
  time = 0,
): Note => ({ frequency, end, length, volume, wave, time });
// Brief detuned partials imitate steel links bumping successively, in contrast to
// the single hollow rim clang. Nothing in the audio engine advances a throw.
const links: Note[] = [
  note(1622, 1480, 0.115, 0.055, 'triangle'),
  note(2417, 1970, 0.097, 0.036, 'sine', 0.022),
  note(1255, 1080, 0.17, 0.047, 'triangle', 0.059),
  note(2200, 1880, 0.12, 0.029, 'sine', 0.12),
  note(1487, 1360, 0.18, 0.024, 'sine', 0.159),
];
const phrases: Record<ChainCue, Note[]> = {
  navigate: [note(720, 590, 0.045, 0.019, 'triangle')],
  confirm: [note(420, 580, 0.062, 0.033, 'triangle'), note(680, 780, 0.075, 0.025, 'sine', 0.04)],
  power: [note(360, 510, 0.065, 0.02, 'triangle')],
  release: [note(640, 240, 0.108, 0.042, 'triangle'), note(1110, 410, 0.063, 0.017, 'sine')],
  toss: [note(820, 420, 0.063, 0.032, 'triangle')],
  rim: [note(710, 588, 0.21, 0.045), note(1460, 1430, 0.14, 0.032, 'triangle')],
  scrape: [
    note(172, 90, 0.073, 0.065, 'triangle'),
    note(380, 160, 0.065, 0.028, 'sawtooth', 0.012),
  ],
  water: [
    note(105, 48, 0.19, 0.07),
    note(530, 730, 0.056, 0.033, 'sine', 0.051),
    note(680, 850, 0.046, 0.028, 'sine', 0.109),
  ],
  land: [note(124, 67, 0.07, 0.054, 'triangle')],
  catch: links,
  victory: [
    ...links,
    note(523, 523, 0.12, 0.045, 'triangle', 0.14),
    note(659, 659, 0.12, 0.038, 'triangle', 0.23),
    note(784, 784, 0.21, 0.044, 'triangle', 0.32),
  ],
};
const categories: Record<ChainCue, SoundCategory> = {
  navigate: 'ui',
  confirm: 'ui',
  power: 'ui',
  release: 'combat',
  toss: 'combat',
  rim: 'combat',
  scrape: 'combat',
  water: 'combat',
  land: 'combat',
  catch: 'rewards',
  victory: 'rewards',
};
const bumps: Partial<Record<ChainCue, number | number[]>> = {
  confirm: 7,
  release: 9,
  toss: 5,
  rim: [10, 18, 7],
  scrape: 12,
  water: 10,
  catch: [11, 14, 8],
  victory: [12, 18, 8, 18, 10],
};

function localOverrides(): Partial<ChainPreferences> {
  try {
    const parsed = JSON.parse(localStorage.getItem(storageKey) ?? '{}');
    const overrides: Partial<ChainPreferences> = {};
    for (const key of ['sound', 'haptics', 'reducedMotion'] as const)
      if (typeof parsed?.[key] === 'boolean') overrides[key] = parsed[key];
    return overrides;
  } catch {
    return {};
  }
}
function effective(local: Partial<ChainPreferences>, systemMotion: boolean): ChainPreferences {
  return {
    sound: local.sound ?? true,
    haptics: local.haptics ?? true,
    reducedMotion: systemMotion || !!local.reducedMotion,
  };
}

export function useChainFeedback() {
  const [saved, setSaved] = useState(localOverrides);
  const [systemMotion, setSystemMotion] = useState(
    () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false,
  );
  const prefs = effective(saved, systemMotion);
  const context = useRef<AudioContext | null>(null);
  const notes = useRef(new Set<OscillatorNode>());

  const hush = useCallback(() => {
    for (const voice of notes.current) {
      try {
        voice.stop();
      } catch {
        /* A short cue may just have finished. */
      }
    }
    notes.current.clear();
  }, []);
  useEffect(() => {
    const media = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const motionChange = () => setSystemMotion(!!media?.matches);
    const onStorage = (event: StorageEvent) => {
      if (event.key === storageKey || event.key === null) setSaved(localOverrides());
      if (!getSoundSettings().master) hush();
    };
    const onHidden = () => {
      if (document.hidden) hush();
    };
    media?.addEventListener('change', motionChange);
    window.addEventListener('storage', onStorage);
    document.addEventListener('visibilitychange', onHidden);
    return () => {
      media?.removeEventListener('change', motionChange);
      window.removeEventListener('storage', onStorage);
      document.removeEventListener('visibilitychange', onHidden);
      hush();
      if (context.current && context.current.state !== 'closed')
        void context.current.close().catch(() => {});
      context.current = null;
    };
  }, [hush]);

  const setPreference = useCallback(
    (key: keyof ChainPreferences, value: boolean) => {
      if (key === 'sound' && !value) hush();
      setSaved((current) => {
        const next = { ...current, [key]: value };
        try {
          localStorage.setItem(storageKey, JSON.stringify(next));
        } catch {
          /* This device can still apply preferences for the current session. */
        }
        return next;
      });
    },
    [hush],
  );

  const cue = useCallback(
    (kind: ChainCue) => {
      if (document.hidden) return;
      const club = getSoundSettings();
      const vibration = bumps[kind];
      if (
        vibration &&
        prefs.haptics &&
        club.master &&
        club.haptics &&
        typeof navigator.vibrate === 'function'
      ) {
        try {
          navigator.vibrate(vibration);
        } catch {
          /* Device policy may disable vibration. */
        }
      }
      if (!prefs.sound || !club.master || !club.categories[categories[kind]]) return;
      try {
        const Constructor =
          window.AudioContext ||
          (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Constructor) return;
        if (!context.current) {
          if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
          context.current = new Constructor();
        }
        const ctx = context.current;
        if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
        for (const tone of phrases[kind]) {
          if (notes.current.size >= 18) break;
          const voice = ctx.createOscillator(),
            volume = ctx.createGain();
          const at = ctx.currentTime + tone.time;
          voice.type = tone.wave;
          voice.frequency.setValueAtTime(tone.frequency, at);
          voice.frequency.exponentialRampToValueAtTime(tone.end, at + tone.length);
          volume.gain.setValueAtTime(0.0001, at);
          volume.gain.exponentialRampToValueAtTime(tone.volume, at + 0.006);
          volume.gain.exponentialRampToValueAtTime(0.0001, at + tone.length);
          voice.connect(volume);
          volume.connect(ctx.destination);
          notes.current.add(voice);
          voice.onended = () => {
            notes.current.delete(voice);
            voice.disconnect();
            volume.disconnect();
          };
          voice.start(at);
          voice.stop(at + tone.length + 0.005);
        }
      } catch {
        /* Web Audio is optional, including in muted or restricted mobile browsers. */
      }
    },
    [prefs.sound, prefs.haptics],
  );
  return { prefs, cue, setPreference };
}
