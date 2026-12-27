import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { formatLockDay } from '@/hooks/useLockbox';
import LockboxCrackPage from '@/pages/LockboxCrackPage';
import { MazeBuilder } from '@/components/lockbox/MazeBuilder';
import { validateMaze } from '@/lib/lockboxMazes';

const rpc = vi.hoisted(() => vi.fn());
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'me' } }) }));
vi.mock('@/contexts/ClubContext', () => ({ useClub: () => ({ club: { id: 'club' } }) }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc } }));
vi.mock('@/lib/activityLogger', () => ({ logActivity: vi.fn() }));

function openRival() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/vaultbound/their-lock']}>
        <Routes>
          <Route path="/vaultbound/:lockId" element={<LockboxCrackPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
const ready = {
  id: 'their-lock',
  user_id: 'rival',
  profiles: { display_name: 'Jess' },
  attempt: null,
  guesses: [],
  closed: false,
  server_now: '2026-12-16T01:00:00Z',
  ends_at: '2026-12-16T05:00:00Z',
};
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
afterEach(cleanup);
beforeEach(() => rpc.mockReset());

describe('Club vaults', () => {
  it('labels old and new rounds by day number, including leap days', () => {
    expect(formatLockDay({ year: 2026, week_number: 349 })).toBe('Dec 15');
    expect(formatLockDay({ year: 2024, week_number: 60 })).toBe('Feb 29');
  });

  it('can submit a valid editable example', () => {
    const save = vi.fn();
    render(<MazeBuilder onSave={save} isPending={false} />);
    click('Start with an editable maze');
    click('Seal club vault');
    expect(save).toHaveBeenCalledTimes(1);
    expect(validateMaze(save.mock.calls[0][0]).valid).toBe(true);
  });

  it('allows an open Eastern evening round and sends only the choice and next turn', async () => {
    rpc.mockImplementation(async (name: string) => ({
      data: name === 'lockbox_guess_v1' ? { correct: false } : ready,
      error: null,
    }));
    openRival();
    await screen.findByText('Set the dials');
    click('0');
    click('3');
    click('4');
    click('Submit guess');
    await waitFor(() =>
      expect(rpc).toHaveBeenCalledWith('lockbox_guess_v1', {
        p_club: 'club',
        p_lock: 'their-lock',
        p_turn: 1,
        p_phase: 'number',
        p_guess: '0,3,4',
      }),
    );
  });

  it('reports a closed deep link before accepting any guesses', async () => {
    rpc.mockResolvedValue({ data: { ...ready, closed: true }, error: null });
    openRival();
    await screen.findByText(/round has ended/);
    expect(screen.queryByText('Submit guess')).toBeNull();
    expect(screen.getByRole('link', { name: 'Club vaults' })).toHaveAttribute(
      'href',
      '/vaultbound?mode=club&tab=crack',
    );
  });

  it('retries missing server support without falling back to local scoring', async () => {
    rpc
      .mockResolvedValueOnce({ data: null, error: { code: 'PGRST202', message: 'missing' } })
      .mockResolvedValue({ data: ready, error: null });
    openRival();
    await screen.findByText(/waiting for a server update/);
    click('Retry');
    await screen.findByText('Set the dials');
    expect(rpc.mock.calls.map((c) => c[0])).toEqual(['lockbox_rival_v1', 'lockbox_rival_v1']);
  });

  it('replays a complete path, charges only at the flag and restores mines from server history', async () => {
    const maze = {
      ...ready,
      attempt: { phase: 'maze', total_attempts: 3 },
      guesses: [{ phase: 'maze', mine_index: 5 }],
      maze_grid: [
        [3, 0, 4, 1, 1],
        [0, 1, 1, 1, 1],
        [1, 1, 1, 1, 1],
        [1, 1, 1, 1, 1],
        [1, 1, 1, 1, 1],
      ],
    };
    rpc.mockImplementation(async (name: string) => ({
      data: name === 'lockbox_guess_v1' ? { correct: false } : maze,
      error: null,
    }));
    openRival();
    await screen.findByText('Trace a safe route');
    expect(screen.getByRole('button', { name: /Mine, row 2/ })).toBeDisabled();
    click(/Tile, row 1, column 2/);
    click('Undo');
    click(/Tile, row 1, column 2/);
    expect(rpc).toHaveBeenCalledTimes(1);
    click(/Exit, row 1/);
    await waitFor(() =>
      expect(rpc).toHaveBeenCalledWith('lockbox_guess_v1', {
        p_club: 'club',
        p_lock: 'their-lock',
        p_turn: 4,
        p_phase: 'maze',
        p_guess: '0,1,2',
      }),
    );
  });
});
