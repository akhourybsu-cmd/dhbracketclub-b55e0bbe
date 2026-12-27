import { VAULTBOUND } from '@/lib/lockbox/brand';
import { supabase } from '@/integrations/supabase/client';
import { QUERY_TIMEOUT_MS, withTimeout } from '@/lib/asyncGuards';
import { LEVELS, MAX_MOVES, solved, tap, type Plate, type RecordBook } from './adventure';

export type Receipt = RecordBook & { score: number | null; award: number | null; synced: number };
export async function readBook(
  club: string,
  member: string,
  run?: { level: number; day: string; moves: number[][] },
): Promise<Receipt> {
  const { data, error } = await withTimeout<{ data: Receipt | null; error: { message: string } | null }>(
    (
      supabase as unknown as {
        rpc: (
          name: string,
          params: object,
        ) => PromiseLike<{ data: Receipt | null; error: { message: string } | null }>;
      }
    ).rpc('lockbox_adventure_v1', {
      p_club: club,
      p_member: member,
      ...(run ? { p_level: run.level, p_day: run.day, p_moves: run.moves } : {}),
    }),
    QUERY_TIMEOUT_MS,
    `Opening ${VAULTBOUND.name}`,
  );
  if (
    error ||
    !data ||
    !Array.isArray(data.best) ||
    data.best.length > LEVELS ||
    !Array.isArray(data.relics) ||
    data.relics.length !== 12 ||
    !/^\d{4}-\d\d-\d\d$/.test(data.day) ||
    !Number.isFinite(data.remaining) ||
    (run && !(data.score >= 1 && data.score <= 3))
  ) {
    if (error?.message.includes('new daily'))
      throw new Error('The daily vault changed at midnight. Return to the map for today’s lock.');
    throw new Error('We couldn’t reach the vault. Check your connection and try again.');
  }
  return { ...data, synced: performance.now() };
}
export const slotKey = (club: string, member: string, level: number) =>
  `dh:lockbox:v1:${club}:${member}:${level}`;

/** Stay on the current layer on refresh, including a solved but unacknowledged
 * submission. Only a verified receipt can unlock progression. */
export function resume(key: string, stamp: string, plates: Plate[]): number[][] {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (
      saved?.stamp !== stamp ||
      !Array.isArray(saved.actions) ||
      !saved.actions.length ||
      saved.actions.length > plates.length
    )
      return [[]];
    for (let index = 0; index < saved.actions.length; index++) {
      const p = plates[index],
        moves = saved.actions[index];
      if (!Array.isArray(moves) || moves.length > MAX_MOVES) return [[]];
      let board = p.initial;
      for (const i of moves) {
        if (solved(p, board)) return [[]];
        const next = tap(p, board, i);
        if (next === board) return [[]];
        board = next;
      }
      if (index + 1 < saved.actions.length && !solved(p, board)) return [[]];
    }
    return saved.actions;
  } catch {
    return [[]];
  }
}
export function remember(key: string, stamp: string, actions: number[][]) {
  try {
    if (!actions.flat().length) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify({ stamp, actions }));
    return true;
  } catch {
    return false;
  }
}
