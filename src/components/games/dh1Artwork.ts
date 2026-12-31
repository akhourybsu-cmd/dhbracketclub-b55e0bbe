import mine from '@/assets/club/deep-claim.png';
import prism from '@/assets/club/dh-showdown.svg';
import flamingo from '@/assets/club/narrative-rpg.webp';
import masks from '@/assets/club/readshift.svg';
import journey from '@/assets/club/splendid-journey.svg';
import clubhouse from '@/assets/home-clubhouse.webp';
import { MODERN_GAMES } from '@/lib/gameLibraries';

// Reuse each game's own edition art first. Object positions account for both
// the circular trim and the clear hub.
const labels = new Map<string, [position: string, accent: string, image?: string]>([
  ['call-sheet-football', ['82% 50%', '#ffb564']],
  ['nexus-defense', ['50% 50%', '#54e7ff', '/games/dh1/nexus-defense.svg']],
  ['rune-delve', ['100% 50%', '#6fffee', '/images/rune-delve/sanctum.webp']],
  ['deep-claim', ['73% 50%', '#ffd06b', mine]],
  ['vacancy', ['100% 50%', '#ff7555']],
  ['landfall', ['40% 50%', '#6ce2b2']],
  ['dh-showdown', ['46% 50%', '#b79cff', prism]],
  ['lockbox', ['50% 50%', '#79f7cd']],
  ['readshift', ['50% 50%', '#ff78be', masks]],
  ['narrative-rpg', ['50% 50%', '#ff7791', flamingo]],
  ['splendid-journey', ['48% 50%', '#ff9696', journey]],
  ['dh-pinball', ['50% 50%', '#ffd583']],
]);

export function discArtwork(slug: string): { image: string; position: string; accent: string } {
  const [position, accent, illustration] = labels.get(slug) ?? ['50% 50%', '#ff935e'];
  const image = MODERN_GAMES.find(game => game.slug === slug)?.art ?? illustration ?? clubhouse;
  return { image, position, accent };
}

export const twoDigits = (number: number) => String(number).padStart(2, '0');
