import {
  simulateChainShot,
  type ChainFlight,
  type ChainFlightProfile,
  type ChainHole,
  type ChainPoint,
  type ChainShot,
} from '../../../supabase/functions/_shared/arcade/chainRattle';

export const IDLE_GUIDE_POWER = 88;
export const OPEN_AIR_TEE: Readonly<ChainPoint> = Object.freeze({ x: 512, y: 512 });
const calm = { x: 0, y: 0 };
const reference: ChainHole = {
  index: 0,
  name: 'Open air',
  family: 'orchard',
  variant: 0,
  width: 1024,
  height: 1024,
  tee: OPEN_AIR_TEE,
  basket: { x: 2, y: 2 },
  wind: calm,
  obstacles: [],
  patches: [],
};

/** Neutral turf for flight comparisons. The actual simulator provides every
 * frame, including the grass skid; no course geometry or scoring enters here. */
export function simulateOpenAirShot(
  command: ChainShot,
  profile: ChainFlightProfile = 'standard',
  wind: ChainPoint = calm,
  flightModel?: ChainHole['flightModel'],
): ChainFlight {
  return simulateChainShot(
    { ...reference, wind, flightModel },
    OPEN_AIR_TEE,
    command,
    true,
    profile,
  );
}
