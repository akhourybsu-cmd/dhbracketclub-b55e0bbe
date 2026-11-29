import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { QUERY_TIMEOUT_MS, withTimeout } from '@/lib/asyncGuards';
import { getPracticeBest, type ChainOwner } from './chainRattleClient';
import { chainMoldProfile, type ChainFlightProfile, type ChainMoldId } from '../../../supabase/functions/_shared/arcade/chainRattle';

export type { ChainFlightProfile };
export type ChainDiscId = ChainMoldId;
export interface ChainDisc {
  id: ChainDiscId;
  name: string;
  stamp: 'chains' | 'apple' | 'swift' | 'lantern' | 'peak' | 'sunrise';
  rim: string;
  face: string;
  ink: string;
  profile: ChainFlightProfile;
  moldType: string;
  flightNote: string;
  unlockText: string;
}
export const CHAIN_DISCS: readonly ChainDisc[] = [
  { id: 'park-issue', name: 'Park Issue', stamp: 'chains', rim: '#386652', face: '#f2e8bc', ink: '#264c40',
    profile: chainMoldProfile('park-issue'), moldType: 'Midrange',
    flightNote: 'A gentle turn and a steady finish. Aim it down the middle.', unlockText: 'Your first disc' },
  { id: 'windfall', name: 'Windfall', stamp: 'apple', rim: '#74333d', face: '#f29578', ink: '#3b2933',
    profile: chainMoldProfile('windfall'), moldType: 'Putter',
    flightNote: 'Flies straight and settles early. Use it when the basket is close.', unlockText: 'Sink your first basket' },
  { id: 'tree-swallow', name: 'Tree Swallow', stamp: 'swift', rim: '#245f77', face: '#94d5d4', ink: '#183c51',
    profile: chainMoldProfile('tree-swallow'), moldType: 'Understable fairway driver',
    flightNote: 'Turns wide on a hard throw, then glides with little fade.', unlockText: 'Ace your first hole' },
  { id: 'lamplighter', name: 'Lamplighter', stamp: 'lantern', rim: '#994e30', face: '#ffd495', ink: '#4e342a',
    profile: chainMoldProfile('lamplighter'), moldType: 'Stable fairway driver',
    flightNote: 'Holds the line on a drive, then bends toward your finish side.', unlockText: 'Finish a verified Daily' },
  { id: 'quarry-line', name: 'Quarry Line', stamp: 'peak', rim: '#45496c', face: '#c6b9e3', ink: '#373549',
    profile: chainMoldProfile('quarry-line'), moldType: 'Overstable control driver',
    flightNote: 'A sharp late hook for getting around a corner.', unlockText: 'Clear 12 baskets in verified Daily runs' },
  { id: 'daybreak', name: 'Daybreak', stamp: 'sunrise', rim: '#a85545', face: '#f6d781', ink: '#6d4037',
    profile: chainMoldProfile('daybreak'), moldType: 'Distance driver',
    flightNote: 'Give it power for a long S-curve. On a soft throw it fades early.', unlockText: 'Finish 3 different Daily courses' },
];
export const STARTER_DISC = CHAIN_DISCS[0];
export const getChainDisc = (id?: string | null) => CHAIN_DISCS.find(disc => disc.id === id) ?? STARTER_DISC;

export interface ChainCollectionItem { disc: ChainDisc; current: number; goal: number; earned: boolean }
interface DailyTotals {
  dailyRuns: number;
  dailyBaskets: number;
  dailyAces: number;
  dailyDays: number;
  bestBaskets: number;
}
class CollectionAccessError extends Error {}
const zero: DailyTotals = { dailyRuns: 0, dailyBaskets: 0, dailyAces: 0, dailyDays: 0, bestBaskets: 0 };
const cacheVersion = 1;
const changeEvent = 'dh-chain-collection-change';
const temporary = new Map<string, string | null>();
const storageIssues = new Set<string>();
const prefix = ({ clubId, userId }: ChainOwner) =>
  `dh:chain-rattle:collection:v${cacheVersion}:${encodeURIComponent(clubId)}:${encodeURIComponent(userId)}:`;
const queryKey = (owner: ChainOwner) => ['arcade-collection', 'chain-rattle', cacheVersion, owner.clubId, owner.userId] as const;

function read(key: string): string | null {
  if (temporary.has(key)) return temporary.get(key) ?? null;
  try { return localStorage.getItem(key); }
  catch { return null; }
}
function write(owner: ChainOwner, field: string, value: string) {
  const group = prefix(owner), key = group + field;
  if (!temporary.has(key) && read(key) === value) return;
  try {
    localStorage.setItem(key, value);
    if (temporary.delete(key) && ![...temporary.keys()].some(item => item.startsWith(group))) {
      storageIssues.delete(group);
    }
  } catch {
    // Keep the current session playable if the browser cannot retain a preference.
    temporary.set(key, value);
    storageIssues.add(group);
  }
  window.dispatchEvent(new CustomEvent(changeEvent, { detail: group }));
}
function isTotals(value: unknown): value is DailyTotals {
  if (!value || typeof value !== 'object') return false;
  const stats = value as DailyTotals;
  return (Object.keys(zero) as (keyof DailyTotals)[]).every(key => Number.isSafeInteger(stats[key]) && stats[key] >= 0) &&
    stats.dailyAces <= stats.dailyBaskets && stats.bestBaskets <= stats.dailyBaskets &&
    stats.dailyDays <= stats.dailyRuns && (stats.dailyRuns !== 0 || stats.dailyBaskets === 0);
}
interface CachedTotals extends ChainOwner { at: number; totals: DailyTotals }
function readDaily(owner: ChainOwner): CachedTotals | null {
  try {
    const entry = JSON.parse(read(prefix(owner) + 'daily') ?? 'null') as CachedTotals | null;
    if (entry?.clubId === owner.clubId && entry.userId === owner.userId &&
        Number.isFinite(entry.at) && entry.at >= 0 && entry.at <= Date.now() + 2 && isTotals(entry.totals)) return entry;
  } catch { /* Unreadable caches are replaced on the next successful fetch. */ }
  return null;
}
function cacheDaily(owner: ChainOwner, at: number, totals: DailyTotals) {
  const current = readDaily(owner);
  // A late reply from an older request must not roll back another tab's newer record.
  if (current && current.at > at) return current.totals;
  write(owner, 'daily', JSON.stringify({ ...owner, at, totals } satisfies CachedTotals));
  return totals;
}

async function fetchVerifiedTotals(owner: ChainOwner, signal: AbortSignal): Promise<DailyTotals> {
  // Fractional milliseconds distinguish reads started in the same millisecond, including other tabs.
  const at = typeof performance.timeOrigin === 'number' ? performance.timeOrigin + performance.now() : Date.now();
  const request = supabase.rpc('arcade_chain_collection', { p_club_id: owner.clubId });
  // Lightweight offline/test transports may already return a Promise.
  const response = typeof request.abortSignal === 'function' ? request.abortSignal(signal) : request;
  const { data, error } = await withTimeout(response, QUERY_TIMEOUT_MS, 'Disc collection');
  if (signal.aborted) throw new DOMException('Collection request cancelled.', 'AbortError');
  if (error?.code === '42501') {
    cacheDaily(owner, at, zero);
    throw new CollectionAccessError('Daily records are unavailable for this club.');
  }
  if (error || !isTotals(data)) throw new Error('Daily records couldn’t sync. Your saved bag is available.');
  const sender = data as DailyTotals & Partial<ChainOwner>;
  if (sender.userId !== owner.userId || sender.clubId !== owner.clubId) {
    throw new CollectionAccessError('The signed-in club or member changed. Reopen your bag.');
  }
  const { dailyRuns, dailyBaskets, dailyAces, dailyDays, bestBaskets } = data;
  return cacheDaily(owner, at, { dailyRuns, dailyBaskets, dailyAces, dailyDays, bestBaskets });
}

interface Snapshot { basket: boolean; ace: boolean; equipped: string | null; daily: DailyTotals; storageIssue: boolean; offline: boolean }
function snapshot(owner: ChainOwner): Snapshot {
  const group = prefix(owner);
  const best = getPracticeBest(owner);
  return {
    basket: read(group + 'basket') === '1' || (best?.baskets ?? 0) > 0,
    ace: read(group + 'ace') === '1' || (best?.aces ?? 0) > 0,
    equipped: read(group + 'equipped'), daily: readDaily(owner)?.totals ?? zero,
    storageIssue: storageIssues.has(group), offline: navigator.onLine === false,
  };
}
function itemsFor(state: Snapshot): ChainCollectionItem[] {
  const { daily } = state;
  const progress: Record<ChainDiscId, readonly [number, number]> = {
    'park-issue': [1, 1],
    windfall: [Math.max(Number(state.basket), daily.dailyBaskets), 1],
    'tree-swallow': [Math.max(Number(state.ace), daily.dailyAces), 1],
    lamplighter: [daily.dailyRuns, 1],
    'quarry-line': [daily.dailyBaskets, 12],
    daybreak: [daily.dailyDays, 3],
  };
  return CHAIN_DISCS.map(disc => {
    const [count, goal] = progress[disc.id];
    return { disc, current: Math.min(count, goal), goal, earned: count >= goal };
  });
}

/** Local firsts use independent, write-once markers, so reloads and replays never add credit twice. */
export function recordChainPractice(owner: ChainOwner, baskets: number, aces: number): ChainDisc[] {
  if (!Number.isSafeInteger(baskets) || !Number.isSafeInteger(aces) || baskets < aces || aces < 0) return [];
  const before = itemsFor(snapshot(owner));
  const old = getPracticeBest(owner);
  if (baskets > 0 || old?.baskets > 0) write(owner, 'basket', '1');
  if (aces > 0 || old?.aces > 0) write(owner, 'ace', '1');
  const known = new Set(before.filter(item => item.earned).map(item => item.disc.id));
  return itemsFor(snapshot(owner)).filter(item => item.earned && !known.has(item.disc.id)).map(item => item.disc);
}

export function useChainCollection(owner: ChainOwner) {
  const { clubId, userId } = owner;
  const scoped = useMemo(() => ({ clubId, userId }), [clubId, userId]);
  useEffect(() => {
    // Preserve firsts from older best scores before a later, higher-basket round replaces that score.
    recordChainPractice(scoped, 0, 0);
  }, [scoped]);
  // Charging and aim redraw frequently. Read device storage only when it actually changes.
  const store = useMemo(() => {
    let current = snapshot(scoped);
    let signature = JSON.stringify(current);
    const group = prefix(scoped);
    return {
      getSnapshot: () => current,
      subscribe: (notify: () => void) => {
        const update = () => {
          const next = snapshot(scoped);
          const serialized = JSON.stringify(next);
          if (serialized !== signature) {
            current = next;
            signature = serialized;
            notify();
          }
        };
        const local = (event: CustomEvent<string>) => { if (event.detail === group) update(); };
        const storage = (event: StorageEvent) => {
          if (event.key === null || event.key.startsWith(group) || event.key.endsWith(':practice:best')) update();
        };
        window.addEventListener(changeEvent, local);
        window.addEventListener('storage', storage);
        window.addEventListener('online', update);
        window.addEventListener('offline', update);
        update();
        return () => {
          window.removeEventListener(changeEvent, local);
          window.removeEventListener('storage', storage);
          window.removeEventListener('online', update);
          window.removeEventListener('offline', update);
        };
      },
    };
  }, [scoped]);
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  const items = useMemo(() => itemsFor(state), [state]);
  const equipped = items.find(item => item.earned && item.disc.id === state.equipped)?.disc ?? STARTER_DISC;
  const client = useQueryClient();
  const options = useMemo(() => ({
    queryKey: queryKey(scoped), queryFn: ({ signal }: { signal: AbortSignal }) => fetchVerifiedTotals(scoped, signal), staleTime: 30000, retry: false,
  }), [scoped]);
  const query = useQuery({ ...options, enabled: !!clubId && !!userId });
  const refresh = useCallback(async () => {
    if (navigator.onLine === false) throw new Error('Connect to sync Daily records.');
    // A verified finish needs a request issued after settlement, even if a cold-open read is pending.
    await client.cancelQueries({ queryKey: options.queryKey, exact: true });
    await client.fetchQuery({ ...options, staleTime: 0 });
    return itemsFor(snapshot(scoped));
  }, [client, options, scoped]);
  const equip = useCallback((id: string) => {
    if (itemsFor(snapshot(scoped)).some(item => item.earned && item.disc.id === id)) write(scoped, 'equipped', id);
  }, [scoped]);
  const recordPractice = useCallback((baskets: number, aces: number) => recordChainPractice(scoped, baskets, aces), [scoped]);
  const syncError = state.storageIssue ? 'Device storage is full or unavailable. Bag changes last for this session.' :
    state.offline || query.fetchStatus === 'paused' ? 'Offline · showing saved disc progress.' :
    query.error instanceof CollectionAccessError ? query.error.message :
    query.isError ? 'Daily records couldn’t sync. Your saved bag is available.' : null;
  return { items, equipped, equip, recordPractice, refresh, loading: query.isLoading, syncError };
}
