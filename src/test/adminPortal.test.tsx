import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminRoute } from '@/components/auth/AdminRoute';
import AdminAssetCatalogPage from '@/pages/AdminAssetCatalogPage';
import AdminClubsPage from '@/pages/AdminClubsPage';
import AdminCompetitionsPage from '@/pages/AdminCompetitionsPage';
import AdminDashboardPage from '@/pages/AdminDashboardPage';
import AdminFeatureFlagsPage from '@/pages/AdminFeatureFlagsPage';
import AdminUsersPage from '@/pages/AdminUsersPage';

const state = vi.hoisted(() => ({
  appAdmin: true, owner: false, clubAdmin: false, desktop: false,
  installed: new Set<string>(), failWrite: false, failRead: false,
  read: vi.fn(), update: vi.fn(), refresh: vi.fn(), setEnabled: vi.fn(), toggleMe: vi.fn(),
}));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'user' } }) }));
vi.mock('@/contexts/ClubContext', () => ({ useClub: () => ({
  club: { id: 'a', name: 'Current club' }, loading: false,
  isPlatformOwner: state.owner, isAppAdmin: state.appAdmin, isClubAdmin: state.clubAdmin,
}) }));
vi.mock('@/hooks/useMediaQuery', () => ({ useMediaQuery: () => state.desktop }));
vi.mock('@/hooks/useClubAssets', () => ({ useClubAssets: () => ({
  isInstalled: (slug: string) => state.installed.has(slug), refresh: state.refresh,
}) }));
vi.mock('@/hooks/useFeatureFlags', () => ({ useFeatureFlags: () => ({
  flags: [{ key: 'example', enabled: false }], userId: 'user', myFlags: new Set(),
  setEnabled: state.setEnabled, toggleMe: state.toggleMe,
}) }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (table: string) => {
      state.read(table);
      const assets = [
        { id: 'a', slug: 'sample', name: 'Sample app', category: 'social', is_active: true, is_premium: false, club_installed_assets: [{ count: 12 }] },
        { id: 'b', slug: 'test', name: 'Test game', category: 'games', is_active: false, is_premium: true, club_installed_assets: [{ count: 1 }] },
      ];
      const result = Promise.resolve({
        data: table === 'platform_assets' ? assets : [], count: 1, error: state.failRead ? new Error('Unavailable') : null,
      });
      const builder = Object.assign(result, {
        select: () => builder, order: () => builder, gte: () => builder, eq: () => builder,
        update: (patch: object) => { state.update(table, patch); return builder; },
        single: () => Promise.resolve({ data: null, error: state.failWrite ? new Error('Denied') : null }),
      });
      return builder;
    },
  },
}));

function visit(path: string) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[path]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <Routes>
          <Route path="/admin" element={<AdminRoute><AdminDashboardPage /></AdminRoute>} />
          <Route path="/admin/clubs" element={<AdminRoute><AdminClubsPage /></AdminRoute>} />
          <Route path="/admin/competitions" element={<AdminRoute><AdminCompetitionsPage /></AdminRoute>} />
          <Route path="/admin/assets" element={<AdminRoute><AdminAssetCatalogPage /></AdminRoute>} />
          <Route path="/admin/users" element={<AdminRoute><AdminUsersPage /></AdminRoute>} />
          <Route path="/admin/feature-flags" element={<AdminRoute><AdminFeatureFlagsPage /></AdminRoute>} />
          <Route path="/dashboard" element={<p>Home</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  state.installed.clear();
  Object.assign(state, { appAdmin: true, owner: false, clubAdmin: false, desktop: false, failWrite: false, failRead: false });
});
afterEach(cleanup);

describe('Admin Portal', () => {
  it('lists available tools and keeps owner-only and unfinished pages out of the app admin menu', async () => {
    visit('/admin');
    const nav = screen.getByRole('navigation', { name: 'Platform tools' });
    expect(within(nav).getAllByRole('link').map(link => link.getAttribute('href'))).toEqual([
      '/admin/users', '/admin/requests', '/admin/assets', '/admin/feature-flags', '/admin/competitions', '/admin/audit', '/admin/diagnostics',
    ]);
    expect(screen.getByRole('link', { name: 'Asset Library' })).toHaveAttribute('href', '/club/assets');
    await waitFor(() => expect(screen.getByLabelText('Platform overview')).toHaveAttribute('aria-busy', 'false'));
  });

  it('denies an app admin the club-owner route before loading any requests', async () => {
    visit('/admin/clubs');
    expect(await screen.findByText('Home')).toBeVisible();
    expect(state.read).not.toHaveBeenCalled();
  });

  it('marks the current phone section and closes the sheet on navigation', async () => {
    state.appAdmin = false;
    state.owner = true;
    visit('/admin/users');
    fireEvent.click(screen.getByRole('button', { name: 'All tools' }));
    const menu = within(screen.getByRole('dialog'));
    expect(menu.getByRole('link', { name: 'Users' })).toHaveAttribute('aria-current', 'page');
    expect(menu.getByRole('link', { name: 'Clubs' })).toHaveAttribute('href', '/admin/clubs');
    expect(menu.queryByRole('link', { name: 'Club Settings' })).toBeNull();
    fireEvent.click(menu.getByRole('link', { name: 'Competitions' }));
    expect(await screen.findByRole('heading', { name: 'Competitions' })).toBeVisible();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('shows only installed game tools and keeps the desktop navigation in sync', () => {
    state.desktop = true;
    state.installed.add('nexus-defense');
    visit('/admin/competitions');
    expect(screen.getByRole('link', { name: 'Competitions' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: /Nexus Defense/ })).toHaveAttribute('href', '/nexus/leaderboard');
    expect(screen.getByRole('link', { name: /Journey Studio/ })).toHaveAttribute('href', '/journey/studio');
    expect(screen.queryByRole('link', { name: /NFL Game Center/ })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Rune Delve' })).toBeNull();
  });

  it('shows owner-only accounts the flag state without controls that require the app admin role', () => {
    state.owner = true;
    state.appAdmin = false;
    visit('/admin/feature-flags');
    expect(screen.getByRole('heading', { name: 'example' })).toBeVisible();
    expect(screen.queryByRole('button', { name: /Turn on|Give me early access/ })).toBeNull();
  });

  it('keeps global feature releases separate from personal early access', async () => {
    visit('/admin/feature-flags');
    const personal = screen.getByRole('button', { name: /Give me early access/ });
    fireEvent.click(personal);
    await waitFor(() => expect(personal).toBeEnabled());
    expect(state.toggleMe).toHaveBeenCalledWith('example');
    fireEvent.click(screen.getByRole('button', { name: /Turn on for everyone/ }));
    expect(state.setEnabled).not.toHaveBeenCalled();
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Turn on for everyone' }));
    await waitFor(() => expect(state.setEnabled).toHaveBeenCalledWith('example', true));
  });

  it('filters the platform catalog and recovers from failed reads', async () => {
    state.failRead = true;
    visit('/admin/assets');
    state.failRead = false;
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Sample app')).toBeVisible();
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'sample' } });
    expect(screen.queryByText('Test game')).toBeNull();
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'inactive' } });
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.getAllByRole('article')).toHaveLength(2);
    expect(state.update).not.toHaveBeenCalled();
  });

  it('requires confirmation, rolls back denied changes and refreshes clubs only on success', async () => {
    visit('/admin/assets');
    fireEvent.click(await screen.findByRole('button', { name: 'Active · Deactivate Sample app' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(state.update).not.toHaveBeenCalled();
    state.failWrite = true;
    fireEvent.click(screen.getByRole('button', { name: 'Active · Deactivate Sample app' }));
    fireEvent.click(screen.getByRole('button', { name: 'Deactivate' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Active · Deactivate Sample app' })).toBeEnabled());
    expect(state.update).toHaveBeenCalledWith('platform_assets', { is_active: false });
    expect(state.refresh).not.toHaveBeenCalled();
    state.failWrite = false;
    fireEvent.click(screen.getByRole('button', { name: /Mark as premium · Sample/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Mark as premium' }));
    await waitFor(() => expect(state.refresh).toHaveBeenCalledOnce());
    expect(state.update).toHaveBeenLastCalledWith('platform_assets', { is_premium: true });
  });
});
