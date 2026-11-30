import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { notifyDraftSeasonChanged } from '@/lib/draft/seasonUpdates';
import { advancePlayoffs, useCurrentSeason } from '@/hooks/useDraftSeasons';

const backend = vi.hoisted(() => ({ userId: 'commissioner', clubId: 'club-a', fetch: vi.fn(), rpc: vi.fn(), subscribe: vi.fn(), close: vi.fn() }));
vi.mock('@/contexts/ClubContext', () => ({ useClub: () => ({ club: { id: backend.clubId } }) }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: backend.userId } }) }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: {
  rpc: backend.rpc,
  channel: () => {
    const channel = { on: () => channel, subscribe: () => { backend.subscribe(); return channel; } };
    return channel;
  },
  removeChannel: backend.close,
  from: () => {
    let seasonId = '';
    const query = {
      select: () => query,
      eq: (_key: string, value: string) => { seasonId = value; return query; },
      maybeSingle: () => backend.fetch(seasonId),
    };
    return query;
  },
} }));
const season = (id: string) => ({ id, name: id, commissioner_user_id: 'commissioner' });
beforeEach(() => { backend.userId = 'commissioner'; backend.clubId = 'club-a'; backend.fetch.mockReset(); });

describe('Selected commissioner season', () => {
  it('reads the saved advancement outcome and rejects unconfirmed bracket updates', async () => {
    backend.rpc.mockResolvedValueOnce({ data: { status: 'waiting', completed: 3, target: 5 }, error: null })
      .mockResolvedValueOnce({ data: { status: 'ok', log: ['Final is ready'] }, error: null })
      .mockResolvedValueOnce({ data: {}, error: null });
    await expect(advancePlayoffs('season-a')).resolves.toEqual({ status: 'waiting', reason: '3 of 5 regular-season drafts are complete.' });
    expect(backend.rpc).toHaveBeenCalledWith('draft_advance_playoffs', { p_season_id: 'season-a' });
    await expect(advancePlayoffs('season-a')).resolves.toEqual({ status: 'ok', log: ['Final is ready'] });
    await expect(advancePlayoffs('season-a')).rejects.toThrow('verify the bracket');
  });
  it('cannot regain access from a late response for another selected season', async () => {
    let resolveOld!: (value: unknown) => void;
    backend.fetch.mockImplementationOnce(() => new Promise(resolve => { resolveOld = resolve; }))
      .mockResolvedValue({ data: season('season-b'), error: null });
    const { result, rerender } = renderHook(({ id }) => useCurrentSeason(id), { initialProps: { id: 'season-a' } });
    await waitFor(() => expect(backend.fetch).toHaveBeenCalledWith('season-a'));
    rerender({ id: 'season-b' });
    expect(result.current.season).toBeNull();
    await waitFor(() => expect(result.current.season?.id).toBe('season-b'));
    await act(async () => resolveOld({ data: season('season-a'), error: null }));
    expect(result.current.season?.id).toBe('season-b');
  });
  it('retires a season when the same member moves to another active club', async () => {
    backend.fetch.mockResolvedValueOnce({ data: season('season-a'), error: null });
    const { result, rerender } = renderHook(() => useCurrentSeason('season-a'));
    await waitFor(() => expect(result.current.season?.id).toBe('season-a'));
    backend.clubId = 'club-b';
    backend.fetch.mockResolvedValueOnce({ data: null, error: null });
    rerender();
    expect(result.current.season).toBeNull();
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.season).toBeNull();
  });
  it('keeps the mounted workspace visible during a same-season refresh', async () => {
    backend.fetch.mockResolvedValueOnce({ data: season('season-a'), error: null });
    const { result } = renderHook(() => useCurrentSeason('season-a'));
    await waitFor(() => expect(result.current.season?.id).toBe('season-a'));
    let finish!: (value: unknown) => void;
    backend.fetch.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    let refresh!: Promise<void>;
    act(() => { refresh = result.current.refetch(); });
    expect(result.current.loading).toBe(false);
    expect(result.current.season?.id).toBe('season-a');
    await act(async () => { finish({ data: null, error: { message: 'Temporary network failure' } }); await refresh; });
    expect(result.current.season?.id).toBe('season-a');
  });
  it('clears a previous account’s season while the new account is checked', async () => {
    backend.fetch.mockResolvedValueOnce({ data: season('season-a'), error: null });
    const { result, rerender } = renderHook(() => useCurrentSeason('season-a'));
    await waitFor(() => expect(result.current.season?.id).toBe('season-a'));
    backend.userId = 'ordinary-member';
    backend.fetch.mockResolvedValueOnce({ data: null, error: { message: 'Denied' } });
    rerender();
    expect(result.current.season).toBeNull();
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.season).toBeNull();
  });
  it('shares one handoff subscription across open entry points and skips a closed drawer', async () => {
    backend.fetch.mockResolvedValue({ data: season('season-a'), error: null });
    backend.subscribe.mockClear(); backend.close.mockClear();
    const lobby = renderHook(() => useCurrentSeason('season-a'));
    const drawer = renderHook(({open}) => useCurrentSeason('season-a',open), {initialProps:{open:false}});
    await waitFor(() => expect(lobby.result.current.season?.id).toBe('season-a'));
    expect(drawer.result.current.loading).toBe(false);
    expect(backend.fetch).toHaveBeenCalledTimes(1);
    drawer.rerender({open:true});
    await waitFor(() => expect(drawer.result.current.season?.id).toBe('season-a'));
    expect(backend.subscribe).toHaveBeenCalledTimes(1);
    backend.fetch.mockResolvedValue({data:{...season('season-a'),commissioner_user_id:'new-member'},error:null});
    act(() => { notifyDraftSeasonChanged(); });
    await waitFor(() => expect(lobby.result.current.season?.commissioner_user_id).toBe('new-member'));
    expect(drawer.result.current.season?.commissioner_user_id).toBe('new-member');
    drawer.rerender({open:false}); expect(drawer.result.current.season).toBeNull();
    expect(backend.close).not.toHaveBeenCalled();
    lobby.unmount(); expect(backend.close).toHaveBeenCalledTimes(1);
  });
  it('distinguishes an unavailable season from a successful empty lookup', async () => {
    backend.fetch.mockResolvedValueOnce({data:null,error:{code:'42501'}}).mockResolvedValueOnce({data:null,error:null});
    const { result } = renderHook(() => useCurrentSeason('season-a'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.season).toBeNull();
    expect(result.current.error).toMatch(/could not be loaded/);
    await act(async () => { await result.current.refetch(); });
    expect(result.current.error).toBeNull(); expect(result.current.season).toBeNull();
  });

});
