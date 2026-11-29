import type { ReactElement } from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WeekNavigator } from '@/components/pickem/WeekNavigator';
import type { NflWeek } from '@/hooks/usePickem';
import PickemHistoryPage from '@/pages/PickemHistoryPage';
import PickemStandingsPage from '@/pages/PickemStandingsPage';
import PickemWeekResultsPage from '@/pages/PickemWeekResultsPage';

const store = vi.hoisted(() => ({
  retryPicks: vi.fn(), retryLeaders: vi.fn(), firstSeason: vi.fn(), picksFailed: false, leadersFailed: false,
  filters: [] as [string, string, string][],
}));
const weeks = [1, 3].map(number => ({
  id: `week-${number}`, season_id: 'season', week_number: number, label: `Week ${number}`, status: 'scored',
  starts_at: '', ends_at: '', featured_game_id: null,
})) as NflWeek[];
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'member' } }) }));
vi.mock('@/contexts/ClubContext', () => ({ useClub: () => ({ club: { id: 'club' } }) }));
vi.mock('@/hooks/usePickem', () => ({
  useActiveSeason: (scope?: { id: string; number: number }) => {
    store.firstSeason(scope);
    return { season: { id: 'season', name: '2026' }, loading: false };
  },
  useSeasonWeeks: () => ({ weeks }),
  useWeekGames: () => ({ games: [{ id: 'game', home_team_id: 'a', away_team_id: 'b', home_score: 21, away_score: 17,
    home_team: { id: 'a', abbr: 'ATL', name: 'Falcons' }, away_team: { id: 'b', abbr: 'CHI', name: 'Bears' },
    winner_team_id: 'a', kickoff_at: '2026-11-12T18:00:00Z', status: 'final' }] }),
  useMyWeekPicks: () => ({ picks: store.picksFailed ? [] : [{ game_id: 'game', picked_team_id: 'a', is_correct: null }],
    error: store.picksFailed ? 'Network error' : null, refetch: store.retryPicks }),
  useWeeklyStandings: () => ({ standings: [], loading: false }),
  useSeasonStandings: () => ({ standings: ['Maria', 'Kris', 'Ren'].map((name, index) => ({
    id: String(index), profiles: { display_name: name }, rank: index > 0 ? 2 : 1,
    total_correct: 2, total_picked: 3, accuracy: 2 / 3, weekly_wins: 0,
  })) }),
  useSeasonWeeklyLeaders: () => ({ leaders: [], error: store.leadersFailed ? 'Network error' : null, refetch: store.retryLeaders }),
}));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: (table: string) => {
    const q = {
      select: () => q,
      eq: (name: string, value: string) => { store.filters.push([table, name, value]); return q; },
      abortSignal: () => Promise.resolve({ error: null, data: table === 'nfl_picks' ? [{ week_id: 'week-3' }]
        : [{ week_id: 'week-3', correct_picks: 1, total_picks: 1, rank: 1 }] }),
    }; return q;
  } },
}));

beforeEach(() => {
  vi.clearAllMocks();
  store.picksFailed = false; store.leadersFailed = false; store.filters.length = 0;
});
afterEach(cleanup);

function open(element: ReactElement, path = '/', route = '/') {
  return render(<QueryClientProvider client={new QueryClient()}><MemoryRouter initialEntries={[path]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
    <Routes><Route path={route} element={element} /></Routes>
  </MemoryRouter></QueryClientProvider>);
}

describe('NFL reports and week navigation', () => {
  const recap = () => open(<PickemWeekResultsPage />, '/pickem/week/3/results?weekId=week-3', '/pickem/week/:weekNumber/results');

  it('carries a shared recap back to the same season and keeps an ungraded pick on the scoreboard', () => {
    recap();
    expect(store.firstSeason).toHaveBeenCalledWith({ id: 'week-3', number: 3 });
    expect(screen.getByRole('link', { name: 'View slate' })).toHaveAttribute('href', '/pickem/week/3?weekId=week-3');
    expect(screen.getByText('Awaiting grade')).toBeVisible();
    expect(screen.getByText('Your pick')).toBeVisible();
    expect(screen.queryByText('No pick')).toBeNull();
  });

  it('offers to retry a failed pick lookup without labeling games as missed picks', () => {
    store.picksFailed = true;
    recap();
    fireEvent.click(within(screen.getByRole('alert')).getByRole('button', { name: 'Retry' }));
    expect(store.retryPicks).toHaveBeenCalledOnce();
    expect(screen.queryByText('No pick')).toBeNull();
    expect(screen.getByText('Falcons')).toBeVisible();
  });

  it('preserves a shared second place and keeps the season board usable if weekly leaders fail', () => {
    store.leadersFailed = true;
    open(<PickemStandingsPage />);
    expect(screen.getAllByText('T-2')).toHaveLength(2);
    fireEvent.click(within(screen.getByRole('alert')).getByRole('button', { name: 'Retry' }));
    expect(store.retryLeaders).toHaveBeenCalledOnce();
    expect(screen.getByText('Maria')).toBeVisible();
  });

  it('counts only this member’s played weeks in the active club and links to the exact recap', async () => {
    open(<PickemHistoryPage />);
    const row = await screen.findByRole('link', { name: /Week 3/ });
    expect(row).toHaveAttribute('href', '/pickem/week/3/results?weekId=week-3');
    expect(screen.queryByRole('link', { name: /Week 1/ })).toBeNull();
    expect(screen.getByText('Scored weeks').nextElementSibling).toHaveTextContent('1');
    for (const table of ['nfl_weekly_standings', 'nfl_picks']) {
      for (const [column, value] of [['season_id', 'season'], ['user_id', 'member'], ['club_id', 'club']]) {
        expect(store.filters).toContainEqual([table, column, value]);
      }
    }
  });

  it('moves to the next available week across gaps using the destination week ID', () => {
    open(<WeekNavigator weeks={weeks} currentWeek={1} basePath="/pickem/week" />, '/pickem/week/1?weekId=week-1', '/pickem/week/:id');
    const nav = screen.getByRole('navigation', { name: 'Choose a week' });
    expect(within(nav).getByRole('link', { name: 'Week 1' })).toHaveAttribute('aria-current', 'page');
    expect(within(nav).getByRole('link', { name: /Next week/ })).toHaveAttribute('href', '/pickem/week/3?weekId=week-3');
  });
});
