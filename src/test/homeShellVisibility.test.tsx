import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useClubAssets } from '@/hooks/useClubAssets';
import { useMostUsedTabs } from '@/hooks/useMostUsedTabs';

const fixture = vi.hoisted(() => ({
  member: 'member',
  installations: vi.fn(),
  catalog: vi.fn(),
  write: vi.fn(),
  insert: vi.fn(),
  remove: vi.fn(),
}));

vi.mock('@/contexts/ClubContext', () => ({
  useClub: () => ({ club: { id: 'club' }, isClubAdmin: true }),
}));
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: fixture.member } }),
}));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (table: string) => ({
      select: () => ({
        eq: () => ({ order: table === 'platform_assets' ? fixture.catalog : fixture.installations }),
      }),
      insert: () => ({ select: () => ({ single: fixture.insert }) }),
      delete: () => ({ eq: fixture.remove }),
      update: (patch: object) => ({ eq: (_field: string, id: string) => fixture.write(id, patch) }),
    }),
  },
}));

function installation(slug: string, enabled = true) {
  return {
    club_id: 'club', id: slug, asset_id: slug, enabled, visible_to_members: true,
    asset: { slug, is_active: true },
  };
}

const always = ['/dashboard', '/compete', '/club', '/profile', '/feats'];
const paths = [...always, '/chat', '/drafts', '/media-lists', '/dh-games', '/dh-pocket'];
function useShell() {
  const shell = useClubAssets();
  const drawer = useClubAssets();
  const tabs = useMostUsedTabs(path => shell.filterNavPaths([path]).length > 0);
  return { shell, drawer, tabs: tabs.map(tab => tab.path) };
}

beforeEach(() => {
  fixture.member = 'member';
  fixture.catalog.mockResolvedValue({ data: [] });
  fixture.write.mockResolvedValue({ error: null });
  localStorage.setItem('dh_nav_usage_v1:member:club', JSON.stringify({
    '/drafts': 100, '/nexus': 90, '/mesomon': 80, '/media-lists': 70,
  }));
});
afterEach(() => { cleanup(); localStorage.clear(); vi.resetAllMocks(); vi.restoreAllMocks(); });

describe('Home shell visibility', () => {
  it('shows core links but never guesses app availability on load or after either read fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    fixture.catalog.mockResolvedValue({ data: null, error: { message: 'unavailable' } });
    fixture.installations.mockResolvedValueOnce({ data: null, error: { message: 'unavailable' } })
      .mockResolvedValue({ data: [
        installation('chat', false), installation('draft-arena', false), installation('media-lists'),
        installation('nexus-defense', false), installation('mesomon', false),
      ] });
    const { result } = renderHook(useShell);
    expect(result.current.shell.filterNavPaths(paths)).toEqual(always);
    expect(result.current.tabs).toEqual(['/dashboard', '/compete', '/club', '/feats']);
    await waitFor(() => expect(result.current.drawer.installedAssetsFailed).toBe(true));
    expect(result.current.shell.installedAssetsFailed).toBe(true);
    expect(result.current.shell.filterNavPaths(paths)).toEqual(always);
    await act(async () => { await result.current.shell.refresh(); });
    expect(result.current.drawer.filterNavPaths(paths)).toEqual([...always, '/media-lists']);
    expect(result.current.tabs).toEqual(['/dashboard', '/media-lists', '/compete', '/club']);
    expect(fixture.installations).toHaveBeenCalledTimes(2);
    expect(fixture.catalog).toHaveBeenCalledTimes(2);
  });

  it('checks for external changes once on return without a loading flash or stale high-usage tabs', async () => {
    fixture.installations.mockResolvedValueOnce({ data: [installation('chat'), installation('draft-arena')] })
      .mockResolvedValue({ data: [installation('chat', false), installation('draft-arena', false)] });
    const { result } = renderHook(useShell);
    await waitFor(() => expect(result.current.tabs).toContain('/drafts'));
    expect(result.current.tabs).toContain('/chat');
    act(() => {
      window.dispatchEvent(new Event('focus'));
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(result.current.shell.loading).toBe(false);
    expect(result.current.drawer.loading).toBe(false);
    await waitFor(() => expect(result.current.drawer.filterNavPaths(paths)).toEqual(always));
    expect(result.current.tabs).not.toContain('/chat');
    expect(result.current.tabs).not.toContain('/drafts');
    act(() => { window.dispatchEvent(new Event('focus')); });
    expect(fixture.installations).toHaveBeenCalledTimes(2);
  });

  it('discards reads started before a successful disable, including for an admin with the drawer mounted', async () => {
    const room = installation('draft-arena');
    let finish: () => void;
    fixture.installations.mockResolvedValueOnce({ data: [room] })
      .mockImplementationOnce(() => new Promise(resolve => { finish = () => resolve({ data: [room] }); }))
      .mockResolvedValue({ data: [{ ...room, enabled: false }] });
    const { result } = renderHook(useShell);
    await waitFor(() => expect(result.current.tabs).toContain('/drafts'));
    act(() => { window.dispatchEvent(new Event('focus')); });
    await act(async () => { await result.current.drawer.setEnabled(room.id, false); });
    expect(fixture.write).toHaveBeenCalledWith(room.id, { enabled: false });
    expect(result.current.tabs).not.toContain('/drafts');
    await act(async () => { finish(); });
    expect(result.current.shell.filterNavPaths(paths)).toEqual(always);
    expect(result.current.drawer.filterNavPaths(paths)).toEqual(always);
  });

  it('updates mounted shortcuts through install, uninstall and undo without re-fetching', async () => {
    const chat = { ...installation('chat'), asset: { id: 'chat', slug: 'chat', is_active: true } };
    fixture.installations.mockResolvedValue({ data: [] });
    fixture.catalog.mockResolvedValue({ data: [chat.asset] });
    fixture.insert.mockResolvedValueOnce({ data: chat }).mockResolvedValueOnce({ data: { ...chat, id: 'restored' } });
    fixture.remove.mockResolvedValue({ error: null });
    const { result } = renderHook(useShell);
    await waitFor(() => expect(result.current.shell.loading).toBe(false));
    await act(async () => { await result.current.drawer.install('chat'); });
    expect(result.current.tabs).toContain('/chat');
    const [record] = result.current.drawer.installedAssets;
    expect(record.id).toBe('chat');
    await act(async () => { await result.current.drawer.uninstall('chat'); });
    expect(result.current.tabs).not.toContain('/chat');
    await act(async () => { await result.current.drawer.restore(record); });
    expect(result.current.tabs).toContain('/chat');
    expect(result.current.shell.installedAssets.map(row => row.id)).toEqual(['restored']);
    expect(fixture.installations).toHaveBeenCalledTimes(1);
  });

  it('keeps changes account-scoped even within the same club and rolls back failed toggles', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    fixture.installations.mockResolvedValue({ data: [installation('chat')] });
    const { result, rerender } = renderHook(useShell);
    await waitFor(() => expect(result.current.tabs).toContain('/chat'));
    fixture.write.mockResolvedValueOnce({ error: { message: 'not permitted' } });
    await act(async () => { await expect(result.current.drawer.setEnabled('chat', false)).rejects.toBeTruthy(); });
    expect(result.current.drawer.isVisible('chat')).toBe(true);
    expect(result.current.tabs).toContain('/chat');
    await act(async () => { await result.current.drawer.setVisible('chat', false); });
    expect(result.current.tabs).not.toContain('/chat');
    fixture.member = 'other';
    rerender();
    expect(result.current.shell.installedAssets).toHaveLength(0);
    expect(result.current.shell.loading).toBe(true);
    await waitFor(() => expect(result.current.tabs).toContain('/chat'));
  });
});
