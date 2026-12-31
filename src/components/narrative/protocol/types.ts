import type { Command } from '../../../../supabase/functions/flamingo-director/engine.ts';
import type { View } from '../../../../supabase/functions/flamingo-director/director.ts';
export type { View };
export type {
  Command,
  Scene,
  Seed,
  Card,
  Chapter,
} from '../../../../supabase/functions/flamingo-director/engine.ts';
export type Line = View['threads'][number];
export type Props = { v: View; busy: boolean; act: (c: Command) => Promise<boolean> };
export function name(v: View, id: string) {
  return v.parts.find((p) => p.id === id)?.name ?? 'Cast member';
}
export const number = (i: number) => String(i).padStart(2, '0');
export const statuses = { hold: 'Hidden', ready: 'When it fits', next: 'Next beat', seen: 'Introduced' };
