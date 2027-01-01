import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  activeFocus, applyHomePreset, defaultHomeLayout, HOME_PRESETS,
  matchingHomePreset, readHomeLayout, shiftItem, visibleBlocks,
} from '@/lib/home/layout';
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
  it('retains legacy compact layouts and gives minimal mode precedence over compact', () => {
    const legacy = readHomeLayout({ compact: true, pins: ['chat'] });
    expect(legacy).toEqual({ ...defaultHomeLayout(), compact: true, pins: ['chat'] });
    expect(matchingHomePreset(legacy)).toBeNull();
    expect(readHomeLayout({ ...legacy, minimal: true })).toEqual({ ...legacy, compact: false, minimal: true });
  });

  it('ignores malformed display preferences and never trusts a preset name in stored metadata', () => {
    const bad = readHomeLayout({
      preset: 'Scoreboard', minimal: 'true', compact: 1, columns: 'three', shortcutStyle: ['rows'], activityLimit: '8',
    });
    expect(bad).toEqual(defaultHomeLayout());
    expect(matchingHomePreset(bad)).toBe('Classic');
    for (const activityLimit of [0, -1, 5.5, 100, Infinity]) {
      expect(readHomeLayout({ activityLimit }).activityLimit).toBe(5);
    }
  });

  it('adds the Flamingo cue to an existing layout once and respects its new position', () => {
    const old = {order:['apps','priority','activity','focus','score'],hidden:['focus']};
    const upgraded = readHomeLayout(old);
    expect(matchingHomePreset({...applyHomePreset(upgraded,'Launcher'),order:upgraded.order})).toBe('Launcher');
    expect(upgraded.hidden).toEqual(old.hidden);
    const moved = {...upgraded,order:['flamingo',...old.order],hidden:['focus','flamingo']};
    expect(readHomeLayout(moved)).toEqual(moved);
  });

  it.each([
    ['Classic', ['priority','flamingo','apps','score','activity','focus'], false, false, 'auto', 'tiles', 5],
    ['Launcher', ['apps','priority','flamingo','activity','focus','score'], false, true, 'split', 'rows', 3],
    ['Social', ['activity','priority','flamingo','apps','focus','score'], true, false, 'single', 'tiles', 8],
    ['Scoreboard', ['score','priority','flamingo','apps','activity','focus'], false, false, 'split', 'list', 3],
  ] as const)('applies %s while retaining member choices', (name, order, compact, minimal, columns, shortcutStyle, activityLimit) => {
    const choices = { hidden: ['focus'], pins: ['events', 'chat'], activity: 'upcoming', pocket: false, focus: ['daily-find'] };
    const original = readHomeLayout(choices);
    const layout = applyHomePreset(applyHomePreset(original, 'Launcher'), name);
    expect(layout).toEqual({ ...choices, order, compact, minimal, columns, shortcutStyle, activityLimit });
    expect(readHomeLayout(JSON.parse(JSON.stringify(layout)))).toEqual(layout);
    expect(matchingHomePreset(layout)).toBe(name);
    expect(matchingHomePreset({ ...layout, order: [...layout.order].reverse() })).toBeNull();
    expect(matchingHomePreset({ ...layout, activityLimit: activityLimit === 3 ? 8 : 3 })).toBeNull();
    layout.order.pop();
    expect(applyHomePreset(original, name).order).toEqual(order);
    expect(original).toEqual(readHomeLayout(choices));
  });

  it('saves and restores display selections across sessions, including custom layouts', async () => {
    const { result, unmount } = renderHook(useHomeLayout);
    expect(HOME_PRESETS).toEqual(['Classic', 'Launcher', 'Social', 'Scoreboard']);
    const social = applyHomePreset(defaultHomeLayout(), 'Social');
    const custom = { ...social, shortcutStyle: 'list' as const };
    await act(() => result.current.save(custom));
    expect(fixture.updateUser).toHaveBeenCalledWith({ data: { dh_home_v2_west: custom } });
    unmount();
    fixture.user.user_metadata = fixture.updateUser.mock.calls[0][0].data;
    const restored = renderHook(useHomeLayout);
    await waitFor(() => expect(restored.result.current.layout).toEqual(custom));
    expect(matchingHomePreset(restored.result.current.layout)).toBeNull();
  });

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
    expect(layout.order).toEqual(['apps','priority','flamingo','score','activity','focus']);
    expect(layout.compact).toBe(false);
    expect(layout.pins).toEqual(['abc']);
    expect(layout.activity).toBe('latest');
    expect(visibleBlocks(layout, ['priority','score'])).toEqual(['priority']);
    expect(activeFocus(layout,['daily-find'])).toEqual(['daily-find']);
    expect(shiftItem(layout.order,'score',-1).slice(0,4)).toEqual(['apps','priority','score','flamingo']);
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
