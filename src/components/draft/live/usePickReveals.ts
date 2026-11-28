import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import { kioskSound } from '@/lib/draft/kioskSound';

export interface RevealablePick {
  id: string;
  user_id: string;
  pick_text: string;
  pick_number: number;
  round?: number | null;
}

export interface PickReveal {
  pick: RevealablePick;
  name: string;
  phase: 'landing';
}

interface UsePickRevealsOptions {
  picks: RevealablePick[];
  loading: boolean;
  announce: boolean;
  sound: boolean;
  muted: boolean;
  nameFor: (userId?: string | null) => string;
}

// The text holds long enough to read. A newer pick always takes its place immediately.
const READ_TIME_MS = 2200;

export function usePickReveals({ picks, loading, announce, sound, muted, nameFor }: UsePickRevealsOptions) {
  const [reveal, setReveal] = useState<PickReveal | null>(null);
  const seen = useRef<Set<string> | null>(null);
  const reduceMotion = useReducedMotion() === true;

  useEffect(() => {
    if (loading) {
      seen.current = null;
      setReveal(null);
      return;
    }
    if (!seen.current) {
      seen.current = new Set(picks.map(pick => pick.id));
      return;
    }
    let newest: RevealablePick | undefined;
    for (const pick of picks) {
      if (!seen.current.has(pick.id) && (!newest || pick.pick_number > newest.pick_number)) newest = pick;
      seen.current.add(pick.id);
    }
    if (document.hidden || !announce) setReveal(null);
    if (!newest || document.hidden) return;
    if (!muted && sound) kioskSound.pick();
    if (announce) setReveal({ pick: newest, name: nameFor(newest.user_id), phase: 'landing' });
  }, [picks, loading, announce, sound, muted, nameFor]);

  useEffect(() => {
    if (!reveal) return;
    const timer = window.setTimeout(() => setReveal(null), READ_TIME_MS);
    const onVisibility = () => { if (document.hidden) setReveal(null); };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [reveal]);

  // The board and turn clock can advance as soon as the persisted pick arrives.
  return { reveal: announce ? reveal : null, concealedPickId: null, reduceMotion };
}
