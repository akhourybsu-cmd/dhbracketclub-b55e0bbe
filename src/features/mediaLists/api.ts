import { supabase } from '@/integrations/supabase/client';
import { memberData } from '@/lib/memberData';
import type { Category, Entry, Item } from './model';

type Club = { p_club_id: string };
type Release = Club & { p_external_id: string; p_category: Category };
type Result<T> = PromiseLike<{ data: T; error: { message: string; code: string } | null }>;
// These RPCs are newer than the generated schema snapshot. Keep the adapter local.
const db = supabase as unknown as {
  rpc(name: 'media_lists_entries', args: Club & { p_after: string | null }): Result<Entry[]>;
  rpc(name: 'media_lists_rate', args: Release & { p_score: number; p_review: string }): Result<void>;
  rpc(name: 'media_lists_remove', args: Release): Result<void>;
};

export async function getEntries(clubId: string) {
  const entries: Entry[] = [];
  let cursor: string | null = null;
  for (;;) {
    const rows = await memberData(db.rpc('media_lists_entries', {
      p_club_id: clubId, p_after: cursor,
    }), 'Everlist picks');
    entries.push(...rows);
    if (rows.length < 250) return entries;
    const last = rows[rows.length - 1].entry_id;
    if (!last || last === cursor) throw Error('Could not load more picks');
    cursor = last;
  }
}

export async function search(clubId: string, category: Category, query: string, signal: AbortSignal) {
  const result = await memberData(supabase.functions.invoke<{ items: Item[] }>('media-lists', {
    body: { action: 'search', club_id: clubId, category, query }, signal, timeout: 11000,
  }), 'Everlist search');
  if (!result?.items) throw Error('Search unavailable');
  return result.items;
}

export async function savePick(clubId: string, item: Item, score: number, review: string, isNew: boolean) {
  const { category, external_id } = item;
  if (isNew) {
    const result = await memberData(supabase.functions.invoke<{ ok: boolean }>('media-lists', {
      body: { action: 'verify', club_id: clubId, category, external_id }, timeout: 15000,
    }), 'Verify release', 16000);
    if (!result?.ok) throw Error('Verification failed');
  }
  await memberData(db.rpc('media_lists_rate', {
    p_club_id: clubId, p_category: category, p_external_id: external_id, p_score: score, p_review: review.trim(),
  }), 'Save pick');
}

export function removePick(clubId: string, item: Item) {
  return memberData(db.rpc('media_lists_remove', {
    p_club_id: clubId, p_category: item.category, p_external_id: item.external_id,
  }), 'Remove pick');
}
