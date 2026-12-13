import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AssetGuard } from '@/components/auth/AssetGuard';

const lookup = vi.hoisted(() => vi.fn());
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'member' } }) }));
vi.mock('@/contexts/ClubContext', () => ({ useClub: () => ({ club: { id: 'club' }, isAppAdmin: false }) }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (table: string) => ({
      select: () => ({
        eq: () => ({ order: () => table === 'club_installed_assets' ? lookup() : Promise.resolve({ data: [] }) }),
      }),
    }),
  },
}));

function openGame(slug = 'landfall') {
  render(
    <MemoryRouter initialEntries={['/' + slug]}>
      <Routes>
        <Route path={'/' + slug} element={<AssetGuard slug={slug}><h1>Club map</h1></AssetGuard>} />
        <Route path="/dashboard" element={<h1>Dashboard</h1>} />
        <Route path="/dh-games" element={<h1>Library</h1>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('Landfall first installation check', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    lookup.mockReset().mockRejectedValueOnce(new Error('Offline'));
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('keeps the game closed after a network error and retries the actual club lookup in place', async () => {
    lookup.mockResolvedValueOnce({
      data: [{ club_id: 'club', enabled: true, visible_to_members: true, asset: { slug: 'landfall', is_active: true } }],
    });
    openGame();
    expect(screen.getByRole('status')).toHaveTextContent('Opening Landfall');
    const retry = await screen.findByRole('button', { name: 'Retry loading club games' });
    expect(screen.queryByRole('heading')).toBeNull();
    fireEvent.click(retry);
    expect(await screen.findByText('Club map')).toBeVisible();
    expect(lookup).toHaveBeenCalledTimes(2);
  });

  it('still denies access if the retry confirms no installation', async () => {
    lookup.mockResolvedValueOnce({ data: [] });
    openGame();
    fireEvent.click(await screen.findByRole('button'));
    expect(await screen.findByText('Dashboard')).toBeVisible();
    expect(screen.queryByText('Club map')).toBeNull();
  });

  it('returns to the library without retrying', async () => {
    openGame();
    fireEvent.click(await screen.findByRole('link', { name: /DH Games/ }));
    expect(await screen.findByText('Library')).toBeVisible();
    expect(lookup).toHaveBeenCalledTimes(1);
  });

  it('preserves other games’ existing redirect on a missing installation', async () => {
    openGame('deep-claim');
    expect(await screen.findByText('Dashboard')).toBeVisible();
    expect(screen.queryByRole('button')).toBeNull();
  });
});
