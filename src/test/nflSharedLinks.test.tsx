import type { PropsWithChildren } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useParams, useSearchParams } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PickemShareCard } from '@/components/chat/PickemShareCard';
import { useActiveSeason } from '@/hooks/usePickem';

type Row = Record<string, unknown>;
const context = vi.hoisted(() => ({ clubId: 'club-north', viewer: 'teammate' }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: context.viewer } }) }));
vi.mock('@/contexts/ClubContext', () => ({ useClub: () => ({ club: { id: context.clubId } }) }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: (table: string) => readTable(table) } }));

const archiveWeek = 'b39699cf-a69e-4481-b180-d789a35ce2bc';
const currentWeek = '6fbce96d-db20-4ac9-9b88-8122e5c763df';
const author = 'card-author';
const archive = { id: 'old-season', name: '2025 season', year: 2025, status: 'complete' };
const active = { id: 'new-season', name: '2026 season', year: 2026, status: 'active' };
let tables: Record<string, Row[]>;
let client: QueryClient;

function readTable(table: string) {
  const filters = new Map<string, unknown>();
  let fields = '*';
  const rows = () => {
    if (!tables[table]) throw Error('Unexpected table ' + table);
    return tables[table].filter(row => [...filters].every(([key, value]) => row[key] === value)).map(row =>
      fields === '*' ? row : Object.fromEntries(fields.split(',').map(field => {
        const key = field.split('!')[0];
        return [key, row[key]];
      })),
    );
  };
  const query = {
    select(columns: string) { fields = columns; return query; },
    eq(key: string, value: unknown) { filters.set(key, value); return query; },
    order: () => query,
    limit: () => query,
    abortSignal: () => query,
    maybeSingle: async () => {
      const found = rows();
      return found.length > 1 ? { data: null, error: { message: 'Multiple rows returned' } } : { data: found[0] ?? null, error: null };
    },
    then(resolve: (value: { data: Row[]; error: null }) => unknown) {
      return Promise.resolve({ data: rows(), error: null }).then(resolve);
    },
  };
  return query;
}

beforeEach(() => {
  context.clubId = 'club-north';
  context.viewer = 'teammate';
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  const now = Date.now();
  const kickoff = new Date(now + 10 * 60_000).toISOString();
  const started = new Date(now - 10 * 60_000).toISOString();
  const oldCutoff = new Date(now - 48 * 3600_000).toISOString();
  tables = {
    nfl_seasons: [active, archive],
    nfl_weeks: [
      { id: archiveWeek, week_number: 4, label: '2025 Week 4', featured_game_id: 'final', nfl_seasons: archive },
      { id: currentWeek, week_number: 4, label: '2026 Week 4', featured_game_id: 'upcoming', nfl_seasons: active },
    ],
    nfl_teams: ['SEA', 'BUF', 'CLE', 'DEN'].map(abbr => ({ id: abbr, abbr, city: '', name: abbr, logo_url: '/' + abbr + '.png' })),
    nfl_games: [
      { id: 'final', week_id: archiveWeek, kickoff_at: '2025-01-01T00:00:00Z', status: 'final', home_team_id: 'BUF', away_team_id: 'SEA' },
      { id: 'started', week_id: currentWeek, kickoff_at: started, pickem_unlock_until: kickoff, status: 'scheduled', home_team_id: 'BUF', away_team_id: 'SEA' },
      { id: 'upcoming', week_id: currentWeek, kickoff_at: kickoff, chain_lock_at: oldCutoff, pickem_unlock_until: oldCutoff, status: 'scheduled', home_team_id: 'DEN', away_team_id: 'CLE' },
    ],
    nfl_picks: [
      { club_id: 'club-north', user_id: author, week_id: archiveWeek, game_id: 'final', picked_team_id: 'SEA', is_correct: true },
      { club_id: 'club-south', user_id: author, week_id: archiveWeek, game_id: 'final', picked_team_id: 'BUF', is_correct: false },
      { club_id: 'club-north', user_id: 'other-author', week_id: archiveWeek, game_id: 'final', picked_team_id: 'BUF', is_correct: false },
      { club_id: 'club-north', user_id: author, week_id: currentWeek, game_id: 'started', picked_team_id: 'BUF', is_correct: null },
      { club_id: 'club-north', user_id: author, week_id: currentWeek, game_id: 'upcoming', picked_team_id: 'CLE', is_correct: null },
    ],
    nfl_tiebreakers: [
      { club_id: 'club-north', user_id: author, week_id: archiveWeek, predicted_total: 42 },
      { club_id: 'club-south', user_id: author, week_id: archiveWeek, predicted_total: 61 },
      { club_id: 'club-north', user_id: 'other-author', week_id: archiveWeek, predicted_total: 31 },
      { club_id: 'club-north', user_id: author, week_id: currentWeek, predicted_total: 55 },
    ],
  };
});
afterEach(() => { cleanup(); client.clear(); });

function Provider({ children }: PropsWithChildren) {
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

function SlateDestination() {
  const { number } = useParams();
  const [params] = useSearchParams();
  const id = params.get('weekId') ?? '';
  const { season } = useActiveSeason({ id, number: Number(number) });
  return <output>{season?.name} / Week {number} / {id}</output>;
}

function card(weekId: string, weekNumber = 4) {
  return <MemoryRouter initialEntries={['/chat']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
    <Routes>
      <Route path="/chat" element={<PickemShareCard weekId={weekId} weekNumber={weekNumber} authorId={author} authorName="Mara" />} />
      <Route path="/pickem/week/:number" element={<SlateDestination />} />
    </Routes>
  </MemoryRouter>;
}

describe('NFL shared weeks', () => {
  it('defaults to the current season, but never substitutes it for a mismatched or unknown week link', async () => {
    type Selection = { id: string; number: number } | undefined;
    const hook = renderHook(({ selection }: { selection?: Selection }) => useActiveSeason(selection), {
      wrapper: Provider, initialProps: { selection: undefined as Selection },
    });
    await waitFor(() => expect(hook.result.current.season?.id).toBe(active.id));
    for (const selection of [{ id: archiveWeek, number: 8 }, { id: 'unknown', number: 4 }, { id: '', number: 4 }]) {
      hook.rerender({ selection });
      await waitFor(() => expect(hook.result.current.loading).toBe(false));
      expect(hook.result.current.error).toBeNull();
      expect(hook.result.current.season).toBeNull();
    }
    hook.rerender({ selection: { id: archiveWeek, number: 4 } });
    await waitFor(() => expect(hook.result.current.season?.id).toBe(archive.id));
  });

  it('shows the archived card for its author and club and opens the archived slate from chat', async () => {
    render(card(archiveWeek), { wrapper: Provider });
    expect(await screen.findByRole('heading', { name: 'Mara · 2025 Week 4' })).toBeVisible();
    expect(screen.getByRole('img', { name: 'SEA' })).toBeVisible();
    expect(screen.getByText('1/1 correct')).toBeVisible();
    expect(screen.getByText(/42 total points/)).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: /View picks/ }));
    expect(await screen.findByText('2025 season / Week 4 / ' + archiveWeek)).toBeVisible();
  });

  it('separates cached cards when the viewer changes clubs', async () => {
    const view = render(card(archiveWeek), { wrapper: Provider });
    expect(await screen.findByText(/42 total points/)).toBeVisible();
    context.clubId = 'club-south';
    view.rerender(card(archiveWeek));
    expect(await screen.findByText(/61 total points/)).toBeVisible();
    expect(screen.queryByText(/42 total points/)).not.toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'BUF' })).toBeVisible();
    expect(screen.getByText('0/1 correct')).toBeVisible();
  });

  it('shows the author all picks and keeps other viewers’ pre-kickoff picks and featured forecast hidden', async () => {
    // A stale grade must not reveal an upcoming pick in the card totals.
    tables.nfl_picks.find(row => row.game_id === 'upcoming')!.is_correct = true;
    context.viewer = author;
    const view = render(card(currentWeek), { wrapper: Provider });
    expect(await screen.findByRole('img', { name: 'CLE' })).toBeVisible();
    expect(screen.getByText(/55 total points/)).toBeVisible();
    expect(screen.getByText('1/1 correct')).toBeVisible();
    context.viewer = 'teammate';
    view.rerender(card(currentWeek));
    expect(await screen.findByText('Reveals at lock')).toBeVisible();
    expect(screen.getByRole('img', { name: 'BUF' })).toBeVisible();
    expect(screen.queryByRole('img', { name: 'CLE' })).not.toBeInTheDocument();
    expect(screen.queryByText(/55 total points/)).not.toBeInTheDocument();
    expect(screen.queryByText('1/1 correct')).not.toBeInTheDocument();
  });

  it('withholds another author’s featured forecast when its matchup is missing from the returned slate', async () => {
    tables.nfl_games = tables.nfl_games.filter(row => row.id !== 'upcoming');
    render(card(currentWeek), { wrapper: Provider });
    expect(await screen.findByRole('img', { name: 'BUF' })).toBeVisible();
    expect(screen.queryByText(/55 total points/)).not.toBeInTheDocument();
  });

  it('does not render a valid-looking card or navigation from a mismatched week number', async () => {
    render(card(archiveWeek, 7), { wrapper: Provider });
    await waitFor(() => expect(screen.queryByLabelText('Loading pick card')).not.toBeInTheDocument());
    expect(screen.queryByRole('article')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /View picks/ })).not.toBeInTheDocument();
  });
});
