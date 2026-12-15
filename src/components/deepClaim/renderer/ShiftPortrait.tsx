import type { DeepClaimSpecialty } from '@/lib/deepClaim/types';
import { SPECIALTY_ART, workerAppearanceVariant } from './artManifest';
import { SHIFT_ART, shiftProfile, veteranStripes, type RuthPose } from './shiftArt';

export interface ShiftPortraitProps {
  name: string;
  label?: string;
  id?: string;
  specialty?: DeepClaimSpecialty;
  level?: number;
  decorative?: boolean;
  pose?: RuthPose;
  className?: string;
}

/** Pixel cutouts work before the map or any external atlas has loaded. */
export function ShiftPortrait({ name, label = name, id, specialty = 'miner', level = 1, decorative = false, pose = 'listening', className = '' }: ShiftPortraitProps) {
  const art = SPECIALTY_ART[specialty];
  const skin = ['#c79c75', '#a87c5c', '#e0b48b', '#80604d'][workerAppearanceVariant(id ?? specialty)];
  const ruth = /^ruth(?:\s|$)/i.test(name.trim());
  const who = ruth ? 'ruth:' + pose : shiftProfile(name);
  const stripes = ruth ? 0 : veteranStripes(level);
  return <svg viewBox="0 0 48 48" className={`dc-worker-portrait ${className}`} shapeRendering="crispEdges" role={decorative ? undefined : 'img'} aria-label={decorative ? undefined : label} aria-hidden={decorative || undefined} data-dc-profile={who ?? specialty} data-dc-stripes={stripes} focusable="false">
    {who ? SHIFT_ART['face:' + who].blocks.map(([fill, x, y, width, height], i) => <rect key={i} {...{ fill, x, y, width, height }} />)
      : <g><path d="M0 0H48V48H0Z" fill="#323b35" /><path d="M3 4H45V44H3Z" fill="#56624b" /><path d="M7 38H41V48H7Z" fill="#24302c" /><path d="M13 31H36V48H13Z" fill={art.coat} /><path d="M15 19H33V33H15Z" fill="#493b2e" /><path d="M17 17H34V29H30V34H20V29H17Z" fill={skin} /><path d="M12 13H37V20H12Z" fill="#665238" /><path d="M15 7H33V15H15Z" fill={art.helmet} /><path d="M17 7H28V9H17Z" fill="#ecdb9f" /><path d="M12 16H37V20H12Z" fill={art.helmet} /><path d="M31 17H38V23H31Z" fill="#343c33" /><path d="M34 18H38V21H34Z" fill="#eed48e" /><path d="M26 24H29V26H26Z" fill="#34302a" /><path d="M19 29H29V31H19Z" fill="#77543b" /><path d="M17 35H21V48H17ZM30 35H33V48H30Z" fill="#b79b62" /><path d="M20 42H30V45H20Z" fill="#594a35" /></g>}
    {stripes > 0 && <g aria-hidden="true"><path fill="#272d29" d="M2 3H14V16H2Z" /><path fill="#ffda85" d="M3 5H6V7H10V5H13V9H10V11H6V9H3Z" />{stripes === 2 && <path fill="#f4eac9" d="M3 10H6V12H10V10H13V13H10V15H6V13H3Z" />}</g>}
  </svg>;
}
