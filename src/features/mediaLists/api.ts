import { supabase } from '@/integrations/supabase/client';
import { memberData } from '@/lib/memberData';
import { mediaLink, type Category, type Entry, type Item } from './model';

export async function getEntries(clubId: string) {
  const entries: Entry[] = [];
  let cursor: string | null = null;
  for (;;) {
    const rows = await memberData(supabase.rpc('media_lists_entries_v2', {
      p_club_id: clubId, p_after: cursor,
    }), 'Everlist picks');
    // PostgREST exposes the checked category column as text.
    entries.push(...rows as Entry[]);
    if (rows.length < 250) return entries;
    const last = rows[rows.length - 1].entry_id;
    if (!last || last === cursor) throw Error('Could not load more picks');
    cursor = last;
  }
}

export async function searchCatalog(clubId: string, category: Category | 'all', query: string, signal: AbortSignal) {
  const link = mediaLink(query);
  const result = await memberData(supabase.functions.invoke<{ items: Item[]; partial?: boolean }>('media-lists', {
    body: link ? { action: 'resolve', club_id: clubId, category: 'all', query: link }
      : { action: 'search', club_id: clubId, category, query },
    signal, timeout: link ? 16000 : 11000,
  }), 'Everlist search', link ? 17000 : 12000);
  if (!Array.isArray(result?.items)) throw Error('Search unavailable');
  return { items: result.items, partial: result.partial === true };
}

export async function savePick(clubId: string, item: Item, score: number, review: string, isNew: boolean) {
  const { category, external_id } = item;
  if (isNew) {
    const result = await memberData(supabase.functions.invoke<{ ok: boolean }>('media-lists', {
      body: { action: 'verify', club_id: clubId, category, external_id }, timeout: 15000,
    }), 'Verify release', 16000);
    if (!result?.ok) throw Error('Verification failed');
  }
  await memberData(supabase.rpc('media_lists_rate', {
    p_club_id: clubId, p_category: category, p_external_id: external_id, p_score: score, p_review: review.trim(),
  }), 'Save pick');
}

export function removePick(clubId: string, item: Item) {
  return memberData(supabase.rpc('media_lists_remove', {
    p_club_id: clubId, p_category: item.category, p_external_id: item.external_id,
  }), 'Remove pick');
}
