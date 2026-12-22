import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { activeFocus, defaultHomeLayout, readHomeLayout, shiftItem, visibleBlocks } from '@/lib/home/layout';
import { useHomeLayout } from '@/components/home/useHomeLayout';
import { useQuickBar } from '@/components/home/useQuickBar';
import type { InstalledAsset } from '@/types/assets';

const fixture = vi.hoisted(() => ({
  user: { id: 'alex', user_metadata: {} as Record<string, unknown> },
  club: { id: 'west' },
  getUser: vi.fn(), getSession: vi.fn(), updateUser: vi.fn(),
}));
vi.mock('@/contexts/ClubContext', () => ({ useClub: () => ({ club: fixture.club }) }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: fixture.user }) }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { auth: fixture } }));

beforeEach(() => {
  fixture.user = { id: 'alex', user_metadata: { dh_home_v2_east: { compact: true } } };
  fixture.club = { id: 'west' };
  fixture.getSession.mockImplementation(async () => ({ data: { session: { user: fixture.user } } }));
  fixture.getUser.mockImplementation(async () => ({ data: { user: fixture.user } }));
  fixture.updateUser.mockImplementation(async ({data}) => ({ data: { user: { id: fixture.user.id, user_metadata: data } } }));
});
afterEach(() => { cleanup(); vi.resetAllMocks(); localStorage.clear(); });

describe('Personal home', () => {
  it('only sends a preference patch for the signed-in member’s active club', async () => {
    const { result } = renderHook(useHomeLayout);
    expect(result.current.layout.compact).toBe(false);
    expect(fixture.updateUser).not.toHaveBeenCalled();
    const layout = { ...defaultHomeLayout(), compact: true, pins: ['chat','events'] };
    await act(() => result.current.save(layout));
    expect(fixture.updateUser).toHaveBeenCalledWith({ data: { dh_home_v2_west: layout } });
    expect(result.current.layout).toEqual(layout);
    expect(result.current.saved).toBe(true);
    fixture.user = { id: 'jordan', user_metadata: {} };
    await expect(result.current.save(defaultHomeLayout())).rejects.toThrow('account changed');
    expect(fixture.updateUser).toHaveBeenCalledTimes(1);
  });

  it('restores the server copy on a new device and keeps it on a failed save', async () => {
    fixture.getUser.mockResolvedValue({ data: { user: { id: 'alex', user_metadata: {
      dh_home_v2_west: { hidden:['score'], activity:'upcoming', pins:[] },
    } } } });
    const { result } = renderHook(useHomeLayout);
    await waitFor(() => expect(result.current.layout.hidden).toEqual(['score']));
    expect(result.current.layout.activity).toBe('upcoming');
    expect(result.current.layout.pins).toEqual([]);
    fixture.updateUser.mockResolvedValue({ error: new Error('offline') });
    await expect(result.current.save(defaultHomeLayout())).rejects.toThrow();
    expect(result.current.layout.hidden).toEqual(['score']);
  });

  it('prevents a late preference read from undoing a newer save', async () => {
    let reply!: (value: unknown) => void;
    fixture.getUser.mockReturnValue(new Promise(resolve => { reply = resolve; }));
    const { result } = renderHook(useHomeLayout);
    await act(() => result.current.save({ ...defaultHomeLayout(), compact:true }));
    await act(async () => reply({ data: { user:fixture.user } }));
    expect(result.current.layout.compact).toBe(true);
  });

  it('rejects malformed fields, fills missing sections and has a fallback if the only visible app goes away', () => {
    const layout = readHomeLayout({ order:['apps','apps','x'], hidden:['priority','activity','score','focus'],
      compact:'true', activity:'fake', pins:['/admin','abc','abc',{},null,[],1], focus:['draft-arena'] });
    expect(layout.order).toEqual(['apps','priority','score','activity','focus']);
    expect(layout.compact).toBe(false);
    expect(layout.pins).toEqual(['abc']);
    expect(layout.activity).toBe('latest');
    expect(visibleBlocks(layout, ['priority','score'])).toEqual(['priority']);
    expect(activeFocus(layout,['daily-find'])).toEqual(['daily-find']);
    expect(shiftItem(layout.order,'score',-1).slice(0,3)).toEqual(['apps','score','priority']);
    expect(shiftItem(layout.order,'apps',-1)).toBe(layout.order);
  });

  it('uses active account pins over legacy device pins and prunes disabled entries even with stale preferences', () => {
    const rows = ['chat','draft-arena','nfl-pickem','events','rune-delve','nexus-defense'].map((slug,i) => ({
      enabled: slug !== 'draft-arena', visible_to_members:true, sort_order:i, asset:{slug, is_active:slug !== 'events'},
    }) as InstalledAsset);
    localStorage.setItem('dh_home_quickbar_v1:alex:west', JSON.stringify(['chat']));
    const {result, rerender} = renderHook(({pins}:{pins: string[] | null | undefined}) => useQuickBar(rows,pins),
      {initialProps:{pins:undefined} as {pins:string[] | null | undefined}});
    const pinned = () => result.current.pinned.map(row => row.asset.slug);
    expect(pinned()).toEqual(['chat']);
    rerender({ pins:['draft-arena','events','nfl-pickem','dh-games','nexus-defense'] });
    expect(pinned()).toEqual(['nfl-pickem','rune-delve']);
    expect(result.current.available.map(row => row.asset.slug)).toEqual(['chat']);
    rerender({ pins:[] });
    expect(pinned()).toEqual([]);
    rerender({ pins:null });
    expect(pinned()).toEqual(['chat','nfl-pickem','rune-delve']);
  });
});
