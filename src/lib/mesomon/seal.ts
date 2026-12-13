/** Chapter I's three pulses. Only the original moment of alignment and the
 * width of the timing window control scoring. Pausing carries the phase. */
export const SEAL_PERIOD_MS = 1800;
export const SEAL_TARGET = 0.72;
export const SEAL_PASS = 0.72;

export function sealPhase(elapsedMs: number) {
  return (Math.max(0, elapsedMs) % SEAL_PERIOD_MS) / SEAL_PERIOD_MS;
}

export function pulseAccuracy(progress: number) {
  return Math.max(0, 1 - Math.abs(progress - SEAL_TARGET) / 0.3);
}
