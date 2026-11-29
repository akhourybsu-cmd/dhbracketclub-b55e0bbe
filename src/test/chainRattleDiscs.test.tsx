import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CHAIN_DISCS, STARTER_DISC, getChainDisc, recordChainPractice, useChainCollection,
} from '@/lib/arcade/chainDiscs';
import { recordPracticeBest, type ChainOwner } from '@/lib/arcade/chainRattleClient';

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc } }));
const owner: ChainOwner = { clubId: 'orchard', userId: 'member' };
const empty = { ...owner, dailyRuns: 0, dailyBaskets: 0, dailyAces: 0, dailyDays: 0, bestBaskets: 0 };
const veteran = { ...owner, dailyRuns: 4, dailyBaskets: 14, dailyAces: 1, dailyDays: 3, bestBaskets: 8 };
let client: QueryClient;
function Provider({children}: {children:ReactNode}) {
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
function bag(initial = owner) {
  return renderHook((who: ChainOwner) => useChainCollection(who), { wrapper: Provider, initialProps: initial });
}
beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  rpc.mockResolvedValue({ data: empty, error: null });
  client = new QueryClient();
});
afterEach(() => { cleanup(); client.clear(); vi.restoreAllMocks(); });

describe('Chain Rattle disc bag', () => {
  it('offers six distinct original stamps, recognizable palettes and explicit unlock goals', () => {
    expect(new Set(CHAIN_DISCS.map(d => d.stamp)).size).toBe(6);
    expect(new Set(CHAIN_DISCS.map(d => d.id)).size).toBe(6);
    expect(new Set(CHAIN_DISCS.map(d => d.face)).size).toBe(6);
    expect(CHAIN_DISCS.every(d => [d.rim,d.ink,d.face].every(c => /^#[a-f0-9]{6}$/i.test(c)) && d.unlockText.length > 4)).toBe(true);
    expect(getChainDisc('withdrawn-skin')).toBe(STARTER_DISC);
    expect(getChainDisc(null).id).toBe('park-issue');
    expect(getChainDisc('tree-swallow').profile).toBe('mold-v1:tree-swallow');
  });

  it('awards firsts from cumulative Practice stats once, without granting any Daily rewards', async () => {
    const { result } = bag();
    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() => {
      expect(result.current.recordPractice(0, 1)).toEqual([]);
      expect(result.current.recordPractice(1, 0).map(d => d.id)).toEqual(['windfall']);
      expect(result.current.recordPractice(1, 0)).toEqual([]);
      expect(result.current.recordPractice(2, 1).map(d => d.id)).toEqual(['tree-swallow']);
      expect(result.current.recordPractice(50, 42)).toEqual([]);
    });
    expect(result.current.items.filter(item => item.earned).map(item => item.disc.id)).toEqual(['park-issue','windfall','tree-swallow']);
    expect(result.current.items.find(item => item.disc.id === 'quarry-line')).toMatchObject({current:0, goal:12});
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith('arcade_chain_collection', {p_club_id:'orchard'});
  });

  it('imports an earlier Practice best and remembers its first ace when a later best replaces it', async () => {
    recordPracticeBest(owner, 2, 1);
    const first = bag();
    await waitFor(() => expect(first.result.current.loading).toBe(false));
    expect(first.result.current.items[2].earned).toBe(true);
    first.unmount();
    recordPracticeBest(owner, 6, 0);
    const later = bag();
    expect(later.result.current.items[2].earned).toBe(true);
    expect(recordChainPractice(owner, 1, 1)).toEqual([]);
  });

  it('derives Daily rewards only from authenticated totals and revises a cached bag after a correction', async () => {
    const { result } = bag();
    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() => result.current.equip('daybreak'));
    expect(result.current.equipped).toBe(STARTER_DISC);
    rpc.mockResolvedValueOnce({ data: veteran, error: null });
    await act(async () => {
      expect((await result.current.refresh()).filter(item => item.earned)).toHaveLength(6);
    });
    act(() => result.current.equip('daybreak'));
    expect(result.current.equipped.id).toBe('daybreak');
    await act(async () => { await result.current.refresh(); });
    expect(result.current.items[5].earned).toBe(false);
    expect(result.current.equipped.id).toBe('park-issue');
  });

  it('keeps collection data and equipment scoped to each club and member, including external-tab changes', async () => {
    const { result, rerender } = bag();
    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() => { result.current.recordPractice(1, 0); result.current.equip('windfall'); });
    expect(result.current.equipped.id).toBe('windfall');
    const key = Object.keys(localStorage).find(k => k.endsWith(':equipped'))!;
    act(() => {
      localStorage.setItem(key, 'park-issue');
      window.dispatchEvent(new StorageEvent('storage', { key }));
    });
    expect(result.current.equipped.id).toBe('park-issue');
    rerender({clubId:'another',userId:'member'});
    expect(result.current.items[1].earned).toBe(false);
    rerender({clubId:'orchard',userId:'another'});
    expect(result.current.items[1].earned).toBe(false);
    rerender(owner);
    expect(result.current.items[1].earned).toBe(true);
  });

  it('continues from the last verified totals when disconnected but clears them when membership is denied', async () => {
    rpc.mockResolvedValueOnce({ data: veteran, error: null });
    const page = bag();
    await waitFor(() => expect(page.result.current.items[5].earned).toBe(true));
    page.unmount(); client.clear();
    rpc.mockResolvedValueOnce({ data: null, error: { code: 'unavailable' }});
    const { result } = bag();
    expect(result.current.items[5].earned).toBe(true);
    await waitFor(() => expect(result.current.syncError).toMatch(/sync/));
    rpc.mockResolvedValueOnce({ data: null, error: {code:'42501'}});
    await act(async () => { await expect(result.current.refresh()).rejects.toThrow(/unavailable for this club/); });
    expect(result.current.items[5].earned).toBe(false);
    expect(result.current.syncError).toMatch(/unavailable for this club/);
  });

  it('ignores invalid totals and cached records copied from another account', async () => {
    rpc.mockResolvedValueOnce({ data: veteran, error: null });
    const page = bag();
    await waitFor(() => expect(page.result.current.items[5].earned).toBe(true));
    page.unmount(); client.clear();
    const key = Object.keys(localStorage).find(k => k.endsWith(':daily'))!;
    const data = JSON.parse(localStorage.getItem(key)!);
    localStorage.setItem(key, JSON.stringify({ ...data, userId: 'intruder' }));
    rpc.mockResolvedValueOnce({ data: { ...empty, dailyAces: 20 }, error: null });
    const later = bag();
    await waitFor(() => expect(later.result.current.syncError).toMatch(/sync/));
    expect(later.result.current.items.filter(i => i.earned)).toHaveLength(1);
  });

  it('never stores another authenticated member’s RPC result under the rendered account', async () => {
    rpc.mockResolvedValueOnce({data:{...veteran, userId: 'next-member'}, error:null});
    const { result } = bag();
    await waitFor(() => expect(result.current.syncError).toMatch(/member changed/));
    expect(result.current.items.filter(i => i.earned)).toHaveLength(1);
    expect(Object.keys(localStorage).some(k => k.endsWith(':daily'))).toBe(false);
  });

  it('keeps Practice playable when device storage is full and retries saving after space is freed', async () => {
    const who = { clubId: 'park-quota', userId: 'member' };
    rpc.mockResolvedValueOnce({data:{...empty,...who},error:null});
    const { result } = bag(who);
    await waitFor(() => expect(result.current.loading).toBe(false));
    const failing = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw Error('quota'); });
    act(() => result.current.recordPractice(1, 0));
    expect(result.current.items[1].earned).toBe(true);
    expect(result.current.syncError).toMatch(/this session/);
    failing.mockRestore();
    act(() => { expect(result.current.recordPractice(1, 0)).toEqual([]); });
    expect(result.current.syncError).toBeNull();
  });

  it('keeps a new verified result when the older cold-open request completes later', async () => {
    let release: (response: unknown) => void;
    rpc.mockImplementationOnce(() => new Promise(resolve => {release = resolve;}));
    const { result } = bag();
    await waitFor(() => expect(rpc).toHaveBeenCalledTimes(1));
    rpc.mockResolvedValueOnce({ data: veteran, error: null });
    await act(async () => { await result.current.refresh(); });
    await act(async () => { release({data:empty,error:null}); await Promise.resolve(); });
    expect(result.current.items[5].earned).toBe(true);
  });
});
