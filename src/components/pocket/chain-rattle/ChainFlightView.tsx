import { useEffect, useRef, useState } from 'react';
import { STARTER_DISC, type ChainDisc } from '@/lib/arcade/chainDiscs';
import { ChainCourseView } from './ChainCourseView';
import type {
  ChainFlight,
  ChainFlightProfile,
  ChainHole,
  ChainRun,
  ChainShot,
} from '../../../../supabase/functions/_shared/arcade/chainRattle';

export interface ChainPlayback {
  hole: ChainHole;
  lie: { x: number; y: number };
  shot: ChainShot;
  flight: ChainFlight;
  owner?: string;
  leader?: boolean;
  before?: Pick<ChainRun, 'baskets' | 'throwsLeft'>;
  ace?: boolean;
}

export function ChainFlightView({
  playback,
  settled,
  reducedMotion,
  disc = STARTER_DISC,
  profile = 'standard',
  onLand,
  onEvent,
}: {
  playback: ChainPlayback;
  settled: boolean;
  reducedMotion: boolean;
  disc?: ChainDisc;
  profile?: ChainFlightProfile;
  onLand: () => void;
  onEvent: (kind: string) => void;
}) {
  const [frame, setFrame] = useState(0);
  const listener = useRef({ onLand, onEvent });
  listener.current = { onLand, onEvent };
  const { flight } = playback;
  useEffect(() => {
    if (settled) return;
    let id = 0;
    let elapsed = 0;
    let last: number | null = null;
    let eventIndex = 0;
    const tick = (time: number) => {
      if (last !== null && !document.hidden) elapsed += Math.min(time - last, 75);
      last = time;
      const next = Math.min(flight.frames.length - 1, Math.floor(elapsed * 0.06));
      while (eventIndex < flight.events.length && flight.events[eventIndex].tick <= next) {
        listener.current.onEvent(flight.events[eventIndex++].kind);
      }
      setFrame(next);
      if (next >= flight.frames.length - 1) listener.current.onLand();
      else id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [flight, settled]);
  return (
    <ChainCourseView
      hole={playback.hole}
      lie={playback.lie}
      disc={playback.leader ? STARTER_DISC : disc}
      profile={playback.leader ? 'standard' : profile}
      flight={flight}
      bend={playback.shot[2]}
      aimDegrees={playback.shot[0]}
      showAim={false}
      frame={settled ? flight.frames.length - 1 : frame}
      reducedMotion={reducedMotion}
      targetPulse={settled && flight.outcome === 'basket'}
    />
  );
}
