import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { StrictMode } from 'react';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useClubAssets } from '@/hooks/useClubAssets';
import { useClubOnboarding, useNewFeatures } from '@/hooks/useOnboarding';
import { readRecord, updateIntroStatus } from '@/lib/onboarding/storage';
import { AssetGuard } from '@/components/auth/AssetGuard';
import DHGamesPage from '@/pages/DHGamesPage';
import { useMostUsedTabs, useNavVisit } from '@/hooks/useMostUsedTabs';
import { QUERY_TIMEOUT_MS } from '@/lib/asyncGuards';

const source = vi.hoisted(() => ({
  club: 'club-a' as string | null,
  member: 'member' as string | null,
  admin: false,
  failure: null as 'platform_assets' | 'club_installed_assets' | 'timeout' | null,
  rows: [] as { club_id: string; enabled: boolean; visible_to_members: boolean; asset: { slug: string; is_active?: boolean } | null }[],
}));
vi.mock('@/contexts/ClubContext', () => ({
  useClub: () => ({ club: source.club && { id: source.club }, isClubAdmin: source.admin }),
}));
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: source.member && { id: source.member } }),
}));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (table: string) => ({
      select: () => ({
        eq: () => ({
          order: () => {
            if (source.failure === 'timeout' && table === 'club_installed_assets') return new Promise(() => {});
            if (source.failure === table) return Promise.resolve({ data: null, error: { message: 'Connection lost' } });
            return Promise.resolve({ data: table === 'club_installed_assets' ? source.rows : [], error: null });
          },
        }),
      }),
    }),
  },
}));

beforeEach(() => {
  source.member = 'member'; source.club = 'club-a'; source.admin = false; source.rows = []; source.failure = null;
  localStorage.clear();
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

describe('game collection access in the shared navigation', () => {
  it('reports a failed installation read and recovers even if the platform catalog is unavailable', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    source.failure = 'club_installed_assets';
    const { result, rerender } = renderHook(useClubAssets);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.installedAssetsFailed).toBe(true);
    source.failure = 'platform_assets';
    source.rows = [{ club_id: 'club-a', enabled: true, visible_to_members: true, asset: { slug: 'deep-claim' } }];
    await act(async () => { await result.current.refresh(); });
    expect(result.current.installedAssetsFailed).toBe(false);
    expect(result.current.filterNavPaths(['/dh-games'])).toEqual(['/dh-games']);
    source.failure = 'club_installed_assets';
    await act(async () => { await result.current.refresh(); });
    expect(result.current.installedAssetsFailed).toBe(true);
    source.club = 'club-b'; source.failure = null;
    rerender();
    expect(result.current.installedAssetsFailed).toBe(false);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.installedAssets).toEqual([]);
  });

  it('settles a stalled installation request and allows the member to retry', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.useFakeTimers();
    source.failure = 'timeout';
    const { result } = renderHook(useClubAssets);
    expect(result.current.loading).toBe(true);
    await act(async () => { await vi.advanceTimersByTimeAsync(QUERY_TIMEOUT_MS); });
    expect(result.current.loading).toBe(false);
    expect(result.current.installedAssetsFailed).toBe(true);
    source.failure = null;
    await act(async () => { await result.current.refresh(); });
    expect(result.current.installedAssetsFailed).toBe(false);
    expect(result.current.installedAssets).toEqual([]);
  });

  it('requires an installed and enabled title, honors visibility, and checks the active club', async () => {
    source.rows = [
      { club_id: 'club-a', enabled: true, visible_to_members: false, asset: { slug: 'mesomon' } },
      { club_id: 'club-a', enabled: false, visible_to_members: true, asset: { slug: 'nexus-defense' } },
      { club_id: 'club-b', enabled: true, visible_to_members: true, asset: { slug: 'dh-showdown' } },
    ];
    const { result, rerender } = renderHook(useClubAssets);
    const visible = () => result.current.filterNavPaths(['/dashboard', '/dh-pocket', '/dh-games']);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(visible()).toEqual(['/dashboard']);
    expect(result.current.installedAssets.map(row => row.asset.slug)).toEqual(['mesomon', 'nexus-defense']);
    source.admin = true;
    rerender();
    expect(visible()).toEqual(['/dashboard', '/dh-pocket']);
    source.club = 'club-b'; source.admin = false;
    rerender();
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(visible()).toEqual(['/dashboard', '/dh-games']);
    expect(result.current.installedAssets.map(row => row.asset.slug)).toEqual(['dh-showdown']);
  });
});

describe('Tiltworks access', () => {
  const installation = {
    club_id: 'club-a', enabled: true, visible_to_members: true, asset: { slug: 'dh-pinball', is_active: true },
  };
  function directLink() {
    return <MemoryRouter initialEntries={['/pinball/switchyard-13']}>
      <Routes>
        <Route path="/pinball/:cabinetId" element={<AssetGuard slug="dh-pinball"><h1>Switchyard 13</h1></AssetGuard>} />
        <Route path="/dashboard" element={<h1>Club Home</h1>} />
      </Routes>
    </MemoryRouter>;
  }

  it.each([
    ['other club', { club_id: 'club-b' }], ['disabled', { enabled: false }],
    ['inactive', { asset: { slug: 'dh-pinball', is_active: false } }], ['hidden', { visible_to_members: false }],
    ['missing', { asset: null }],
  ] as const)('keeps the shelf and deep link closed for a member (%s)', async (_, override) => {
    source.rows = [{ ...installation, ...override }];
    render(<MemoryRouter><DHGamesPage /></MemoryRouter>);
    render(directLink());
    expect(await screen.findByText('No games available')).toBeVisible();
    expect(await screen.findByText('Club Home')).toBeVisible();
    expect(screen.queryByText('Switchyard 13')).toBeNull();
    expect(screen.queryByRole('link', { name: 'Tiltworks' })).toBeNull();
  });

  it('allows a club admin to inspect a hidden, enabled installation', async () => {
    source.admin = true;
    source.rows = [{ ...installation, visible_to_members: false }];
    render(<MemoryRouter><DHGamesPage /></MemoryRouter>);
    render(directLink());
    expect(await screen.findByRole('link', { name: 'Tiltworks' })).toHaveAttribute('href', '/pinball');
    expect(await screen.findByText('Switchyard 13')).toBeVisible();
  });

  it('advertises the new disc once, loads it after a retry and clears access on club change', async () => {
    source.rows = [installation];
    updateIntroStatus('member', 'club-a', 'completed');
    const { result, unmount } = renderHook(() => useNewFeatures(useClubAssets()));
    await waitFor(() => expect(result.current.newFeatures).toHaveLength(1));
    const [feature] = result.current.newFeatures;
    expect(feature).toMatchObject({ featureKey: 'dh-pinball', displayName: 'Tiltworks', primaryCta: { route: '/pinball' } });
    expect(feature.onboardingSteps).toHaveLength(3);
    unmount();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    source.failure = 'club_installed_assets';
    const { rerender } = render(directLink());
    const retry = await screen.findByRole('button', { name: 'Retry loading club games' });
    expect(screen.queryByText('Switchyard 13')).toBeNull();
    source.failure = null;
    fireEvent.click(retry);
    expect(await screen.findByText('Switchyard 13')).toBeVisible();
    source.club = 'club-b';
    rerender(directLink());
    expect(screen.queryByText('Switchyard 13')).toBeNull();
    expect(await screen.findByText('Club Home')).toBeVisible();
  });
});

describe('Landfall discovery', () => {
  const installation = {
    club_id: 'club-a', enabled: true, visible_to_members: true, asset: { slug: 'landfall', is_active: true },
  };

  it.each([
    ['inactive catalog', { asset: { slug: 'landfall', is_active: false } }],
    ['restricted catalog row', { asset: null }],
    ['disabled installation', { enabled: false }],
    ['hidden installation', { visible_to_members: false }],
    ['different club', { club_id: 'club-b' }],
  ] as const)('keeps Landfall out of the library and onboarding (%s)', async (_, override) => {
    source.rows = [{ ...installation, ...override }];
    updateIntroStatus('member', 'club-a', 'completed');
    const { result } = renderHook(() => useNewFeatures(useClubAssets()));
    render(<MemoryRouter><DHGamesPage /></MemoryRouter>);
    await screen.findByText('No games available');
    expect(screen.queryByText('Landfall')).not.toBeInTheDocument();
    expect(result.current.newFeatures).toEqual([]);
  });

  it.each(['landfall', 'vacancy'])('does not advertise hidden %s as an admin preview', async (slug) => {
    source.admin = true;
    source.rows = [{ ...installation, asset: { slug, is_active: true }, visible_to_members: false }];
    updateIntroStatus('member', 'club-a', 'completed');
    const { result } = renderHook(() => useNewFeatures(useClubAssets()));
    render(<MemoryRouter><DHGamesPage /></MemoryRouter>);
    await screen.findByText('No games available');
    expect(result.current.newFeatures).toEqual([]);
  });

  it('leaves hidden games unseen during the tour, then offers the tutorial and cover when released', async () => {
    source.rows = [{ ...installation, visible_to_members: false }];
    const intro = renderHook(() => useClubOnboarding(useClubAssets()));
    await waitFor(() => expect(intro.result.current.needsFirstTime).toBe(true));
    act(() => intro.result.current.complete());
    expect(readRecord('member', 'club-a').features.landfall).toBeUndefined();
    intro.unmount();

    source.rows = [installation];
    const { result } = renderHook(() => useNewFeatures(useClubAssets()));
    render(<MemoryRouter><DHGamesPage /></MemoryRouter>);
    const card = await screen.findByRole('link', { name: /Landfall/ });
    expect(card).toHaveAttribute('href', '/landfall');
    expect(card.querySelector('img')).toHaveAttribute('src', '/landfall/cover.svg');
    await waitFor(() => expect(result.current.newFeatures).toHaveLength(1));
    const [tutorial] = result.current.newFeatures;
    expect(tutorial.featureKey).toBe('landfall');
    expect(tutorial.onboardingSteps).toHaveLength(3);
    expect(tutorial.primaryCta.route).toBe(card.getAttribute('href'));
  });
});

describe('game collection visits', () => {
  it('counts one visit per trip through a collection and keeps member histories scoped', () => {
    const key = 'dh_nav_usage_v1:member:club-a';
    const secondKey = 'dh_nav_usage_v1:member:club-b';
    localStorage.setItem(key, JSON.stringify({ '/riftwatch': 4, '/mesomon': 5, '/drafts': 6 }));
    localStorage.setItem(secondKey, JSON.stringify({ '/readshift': 4, '/nexus': 3, '/workouts': 5 }));
    function Member() {
      useNavVisit();
      const tabs = useMostUsedTabs(() => true);
      return <>
        <output>{tabs.map(item => item.path).join(' ')}</output>
        <Link to="/mesomon">Play</Link><Link to="/compete">Exit</Link>
        <Link to="/riftwatch/practice">Practice</Link>
      </>;
    }
    const router = () => <StrictMode><MemoryRouter initialEntries={['/dh-pocket']}><Member /></MemoryRouter></StrictMode>;
    const { rerender } = render(router());
    expect(screen.getByRole('status')).toHaveTextContent('/dh-pocket /drafts');
    fireEvent.click(screen.getByRole('link', { name: 'Play' }));
    expect(JSON.parse(localStorage.getItem(key)!)['/dh-pocket']).toBe(1);
    fireEvent.click(screen.getByRole('link', { name: 'Exit' }));
    fireEvent.click(screen.getByRole('link', { name: 'Practice' }));
    expect(JSON.parse(localStorage.getItem(key)!)['/dh-pocket']).toBe(2);
    source.club = 'club-b'; rerender(router());
    expect(screen.getByRole('status')).toHaveTextContent('/dh-games /workouts');
    expect(JSON.parse(localStorage.getItem(secondKey)!)['/dh-pocket']).toBe(1);
    source.member = null; source.club = null; rerender(router());
    expect(localStorage.getItem('dh_nav_usage_v1:anon:none')).toBeNull();
    expect(JSON.parse(localStorage.getItem(key)!)['/dh-pocket']).toBe(2);
  });
});
