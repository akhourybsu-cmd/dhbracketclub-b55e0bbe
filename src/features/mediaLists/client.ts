import { useCallback } from 'react';
import { useClub } from '@/contexts/ClubContext';
import { searchCatalog } from './api';
import { categoryOf, toMedia, type Filter } from './model';

export function useCatalogSearch() {
  const clubId = useClub().club?.id;
  return useCallback(async (query: string, kind: Filter, signal: AbortSignal) => {
    if (!clubId) throw Error('Select a club');
    const term = query.trim();
    if (term.length < 2) return { items: [], partial: false };
    const category = kind === 'all' ? 'all' : categoryOf[kind];
    const result = await searchCatalog(clubId, category, term, signal);
    return { items: result.items.map(toMedia), partial: result.partial };
  }, [clubId]);
}
