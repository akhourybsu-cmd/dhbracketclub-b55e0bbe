import { useCallback, useEffect, useRef, useState } from 'react';
import type { PocketDirection } from '@/components/pocket/PocketHandheld';
import type { ChainShot } from '../../../../supabase/functions/_shared/arcade/chainRattle';

const chargeMs = 1000;
const strength = (elapsed: number) =>
  Math.max(1, Math.min(100, Math.round((elapsed * 100) / chargeMs)));
const wrap = (angle: number) => ((Math.round(angle) % 360) + 360) % 360;

export function useChainThrowControls(
  enabled: boolean,
  tapMode: boolean,
  commit: (shot: ChainShot) => void,
) {
  const [aim, setAim] = useState(0);
  const [bend, setBend] = useState<-1 | 1>(1);
  const [power, setPower] = useState<number | null>(null);
  const [held, setHeld] = useState<PocketDirection | null>(null);
  const current = useRef({ enabled, tapMode, commit });
  current.current = { enabled, tapMode, commit };
  const aimRef = useRef(0);
  const bendRef = useRef<-1 | 1>(1);
  const chargedAt = useRef<number | null>(null);
  const chargeFrame = useRef(0);
  const rotation = useRef<{ dir: PocketDirection; start: number; last: number } | null>(null);
  const rotateFrame = useRef(0);

  const orient = useCallback((degrees: number) => {
    aimRef.current = wrap(degrees);
    setAim(aimRef.current);
  }, []);
  const cancelCharge = useCallback(() => {
    cancelAnimationFrame(chargeFrame.current);
    chargedAt.current = null;
    setPower(null);
  }, []);
  const stopAim = useCallback((dir?: PocketDirection) => {
    if (dir && rotation.current?.dir !== dir) return;
    cancelAnimationFrame(rotateFrame.current);
    rotation.current = null;
    setHeld(null);
  }, []);
  const cancelAll = useCallback(() => {
    stopAim();
    cancelCharge();
  }, [stopAim, cancelCharge]);
  const begin = useCallback(() => {
    if (!current.current.enabled || chargedAt.current !== null || document.hidden) return;
    stopAim();
    chargedAt.current = performance.now();
    setPower(1);
    function tick(now: number) {
      if (chargedAt.current === null) return;
      const value = strength(now - chargedAt.current);
      setPower(value);
      if (value < 100) chargeFrame.current = requestAnimationFrame(tick);
    }
    chargeFrame.current = requestAnimationFrame(tick);
  }, [stopAim]);
  const release = useCallback(() => {
    const start = chargedAt.current;
    cancelCharge();
    if (start !== null && current.current.enabled && !document.hidden)
      current.current.commit([
        aimRef.current,
        strength(performance.now() - start),
        bendRef.current,
      ]);
  }, [cancelCharge]);
  const toggleCharge = useCallback(() => {
    if (chargedAt.current === null) begin();
    else release();
  }, [begin, release]);
  const pressA = useCallback(() => {
    if (current.current.tapMode) toggleCharge();
    else begin();
  }, [begin, toggleCharge]);
  const liftA = useCallback(() => {
    if (!current.current.tapMode) release();
  }, [release]);
  const flip = useCallback(() => {
    if (!current.current.enabled) return;
    if (chargedAt.current !== null) {
      cancelCharge();
      return;
    }
    bendRef.current = bendRef.current === 1 ? -1 : 1;
    setBend(bendRef.current);
  }, [cancelCharge]);
  const nudge = useCallback(
    (dir: PocketDirection) => {
      if (
        !current.current.enabled ||
        chargedAt.current !== null ||
        (dir !== 'left' && dir !== 'right')
      )
        return;
      orient(aimRef.current + (dir === 'left' ? -1 : 1));
    },
    [orient],
  );
  const startAim = useCallback(
    (dir: PocketDirection) => {
      if (rotation.current?.dir === dir) return;
      stopAim();
      if (
        !current.current.enabled ||
        chargedAt.current !== null ||
        (dir !== 'left' && dir !== 'right')
      )
        return;
      nudge(dir);
      const start = performance.now();
      rotation.current = { dir, start, last: start + 230 };
      setHeld(dir);
      function rotate(now: number) {
        const r = rotation.current;
        if (!r) return;
        const interval = Math.max(27, 87 - (now - r.start) / 20);
        if (now >= r.last + interval) {
          nudge(r.dir);
          r.last = now;
        }
        rotateFrame.current = requestAnimationFrame(rotate);
      }
      rotateFrame.current = requestAnimationFrame(rotate);
    },
    [nudge, stopAim],
  );
  useEffect(() => {
    if (!enabled) cancelAll();
    const hidden = () => {
      if (document.hidden) cancelAll();
    };
    window.addEventListener('blur', cancelAll);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      window.removeEventListener('blur', cancelAll);
      document.removeEventListener('visibilitychange', hidden);
      cancelAll();
    };
  }, [enabled, cancelAll]);
  return {
    aim,
    orient,
    bend,
    power,
    held,
    cancelAll,
    cancelCharge,
    flip,
    toggleCharge,
    pressA,
    liftA,
    startAim,
    stopAim,
    nudge,
  };
}
