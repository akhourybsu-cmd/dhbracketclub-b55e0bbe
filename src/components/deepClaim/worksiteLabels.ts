import { RESOURCE_BY_ID } from '@/lib/deepClaim/catalog';
import type { DeepClaimMode, DeepClaimPoint, DeepClaimTile } from '@/lib/deepClaim/types';
const keyOf = (point: DeepClaimPoint) => `${point.x}:${point.y}`;

// The shallow-strata generator favors these layers in every world. A seam
// can be interrupted by local geology. Never infer the actual tile or yield.
export function coalLayer({ x, y }: DeepClaimPoint): boolean {
  return x !== 48 && y < 160 && (y % 20 === 8 || y % 20 === 9);
}

/** Display labels use public terrain only. Exact coordinates remain internal IDs. */
export function worksiteName(point: DeepClaimPoint, mode: DeepClaimMode, tiles: ReadonlyMap<string, DeepClaimTile>): string {
  const tile = tiles.get(keyOf(point));
  if (tile?.remaining === 0 && mode === 'survey') return 'Scout from here';
  if (tile?.remaining === 0 && mode === 'infrastructure') return 'Build here';
  if (tile?.material && tile.remaining > 0) return RESOURCE_BY_ID[tile.material].name;
  if (tile?.remaining === 0) return 'Connected passage';
  if (!tile && mode === 'explore' && coalLayer(point)) return 'Possible coal';
  return mode === 'explore' ? 'New frontier' : 'Unknown ground';
}

export function worksiteBranch(point: DeepClaimPoint): string {
  return point.x === 48 ? 'Main shaft' : `${point.x < 48 ? 'West' : 'East'} ${Math.abs(point.x - 48)}m`;
}

