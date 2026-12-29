import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import DHGamesPage from '@/pages/DHGamesPage';
import { discRecords, loadClubStandings } from '@/components/games/clubStandings';
import { MODERN_GAMES } from '@/lib/gameLibraries';

const api = vi.hoisted(() => ({
  clubId: 'club-a', rpc: vi.fn(), getArcadeLeaderboard: vi.fn(),
}));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'member' } }) }));
vi.mock('@/contexts/ClubContext', () => ({ useClub: () => ({ club: { id: api.clubId } }) }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: api.rpc } }));
vi.mock('@/lib/arcade/client', () => ({ getArcadeLeaderboard: api.getArcadeLeaderboard }));
vi.mock('@/hooks/useClubAssets', () => ({ useClubAssets: () => ({
  isVisible: (slug: string) => ['nexus-defense', 'dh-pinball'].includes(slug),
  isInstalled: () => true,
}) }));

const row = { displayName: 'Jo', score: 512000, rank: 1, isMe: true };
const button = (name: string) => screen.getByRole('button', { name });
const view = (client = new QueryClient()) => <MemoryRouter>
  <QueryClientProvider client={client}><DHGamesPage /></QueryClientProvider>
</MemoryRouter>;

beforeEach(() => {
  localStorage.clear();
  api.clubId = 'club-a';
  api.rpc.mockReset().mockResolvedValue({ data: { totalMembers: 0, entries: [] } });
  api.getArcadeLeaderboard.mockReset().mockResolvedValue({ totalMembers: 1, entries: [row] });
});
afterEach(cleanup);

describe('DH1 club standings', () => {
  it('defines a ranking and a rule for every modern disc', () => {
    expect(Object.keys(discRecords).sort()).toEqual(MODERN_GAMES.map(game => game.slug).sort());
    for (const { metric, detail } of Object.values(discRecords)) {
      expect(metric.length).toBeGreaterThan(0);
      expect(detail.length).toBeGreaterThan(0);
    }
  });

  it('loads only on demand, skips hidden games, and leaves the selected disc alone', async () => {
    render(view());
    expect(api.rpc).not.toHaveBeenCalled();
    fireEvent.click(button('Club standings'));
    expect(await screen.findByText('No club records yet')).toBeVisible();
    expect(api.rpc).toHaveBeenCalledWith('dh_game_standings', { p_club: 'club-a', p_game: 'nexus-defense' });
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'ArrowRight' });
    expect(await screen.findByText('Jo')).toBeVisible();
    expect(screen.getByText('You')).toBeVisible();
    expect(api.getArcadeLeaderboard).toHaveBeenCalledWith({
      clubId: 'club-a', gameKey: 'tiltworks-switchyard-13', rulesetVersion: 'switchyard-13-v2',
    }, 'all_time');
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Nexus Defense' })).toBeVisible();
  });

  it('recovers from failed data and drops the old board on a club switch', async () => {
    api.rpc.mockResolvedValueOnce({ error: { message: 'Offline' } })
      .mockResolvedValueOnce({ data: { totalMembers: 1, entries: [row] } });
    const client = new QueryClient();
    const test = render(view(client));
    fireEvent.click(button('Club standings'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t load');
    fireEvent.click(button('Retry'));
    expect(await screen.findByText('Jo')).toBeVisible();
    api.clubId = 'club-b';
    test.rerender(view(client));
    expect(screen.queryByText('Jo')).not.toBeInTheDocument();
    fireEvent.click(button('Club standings'));
    await waitFor(() => expect(api.rpc).toHaveBeenLastCalledWith('dh_game_standings',
      { p_club: 'club-b', p_game: 'nexus-defense' }));
    expect(await screen.findByText('No club records yet')).toBeVisible();
  });

  it('rejects malformed rows instead of presenting a fictitious empty board', async () => {
    api.rpc.mockResolvedValueOnce({ data: { totalMembers: 1, entries: [null] } });
    await expect(loadClubStandings(api.clubId,'readshift')).rejects.toThrow('Standings unavailable');
  });
});
