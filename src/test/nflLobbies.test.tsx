import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import NFLGameCenterPage from '@/pages/NFLGameCenterPage';
import PickemHomePage from '@/pages/PickemHomePage';
import PickemRulesPage from '@/pages/PickemRulesPage';
import { HomeWidgetHub } from '@/components/home/HomeWidgetHub';

function ClubHome() {
  return <HomeWidgetHub enabledAssets={[]} installedSlugs={new Set(['nfl-pickem'])} drafts={[]}
    draftSeason={null} draftSeasonTarget={0} draftSeasonCompleted={0} draftStandings={[]} />;
}

const data = vi.hoisted(() => ({
  saved: [] as string[], weekStatus: 'open', ready: true, unlocked: true,
  error: null as string | null, retry: vi.fn(),
}));
const now = Date.parse('2026-10-01T12:00:00Z');
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'member' } }) }));
vi.mock('@/hooks/usePickem', async importOriginal => ({
  ...await importOriginal<typeof import('@/hooks/usePickem')>(),
  useActiveSeason: () => ({ season: { id: 'season', name: '2026 NFL', current_week: 4 } }),
  useCurrentWeek: () => ({ week: { id: 'week', week_number: 4, label: 'Week 4', status: data.weekStatus } }),
  useWeekGames: () => ({ games: [
    { id: 'too-late', kickoff_at: '2026-10-01T12:00:00Z', status: 'scheduled', away_score: null, home_score: null },
    { id: 'open', kickoff_at: '2026-10-01T18:00:00Z', status: 'scheduled', away_score: null, home_score: null },
  ] }),
  useMyWeekPicks: () => ({ picks: data.saved.map(game_id => ({ game_id })), error: data.error, refetch: data.retry }),
  useWeekLock: () => ({ now, lockAt: new Date('2026-10-01T18:00:00Z') }),
  usePickemAdmin: () => ({ isAdmin: false }),
  useSeasonStandings: () => ({ standings: [] }),
  useSeasonWeeks: () => ({ weeks: [] }),
  useSeasonWeeklyLeaders: () => ({ leaders: [] }),
}));
vi.mock('@/hooks/useCrazyChainWeeks', () => ({
  useCrazyChainWeeks: () => ({ weeks: [{id:'week', week_number:4}] }),
  chooseChainBoardWeek: (weeks: unknown[]) => weeks[0],
}));
vi.mock('@/hooks/useCrazyChainBoard', () => ({
  useCrazyChainBoard: () => ({
    migrationReady: data.ready, now,
    board: { games: [{ game_id: 'open', unlocked: data.unlocked }] },
  }),
}));
vi.mock('@/hooks/useCrazyChain', () => ({
  useMyCrazyChainEntry: () => ({ entry: null }),
  useCrazyChainStandings: () => ({ standings: [] }),
  useCrazyChainMarkets: () => ({ markets: [{status:'open',game_id:'open'},{status:'open',game_id:'too-late'}] }),
}));

beforeEach(() => {
  data.saved = [];
  data.weekStatus = 'open';
  data.ready = true;
  data.unlocked = true;
  data.error = null;
  data.retry.mockClear();
});
afterEach(cleanup);

it('explains the deadline for a rescheduled matchup on the rules screen', () => {
  render(<MemoryRouter><PickemRulesPage /></MemoryRouter>);
  expect(screen.getByText(/deadline follows the new kickoff time/i)).toBeVisible();
});

describe.each([['Game Center', NFLGameCenterPage], ['Pick’em', PickemHomePage], ['Club home', ClubHome]] as const)('%s weekly card', (_label, Page) => {
  it('counts remaining eligible games and links a scored week directly to results', () => {
    const view = render(<MemoryRouter><Page /></MemoryRouter>);
    expect(screen.getByRole('link', {name:'Make picks'})).toHaveAttribute('href','/pickem/week/4');
    data.saved = ['too-late'];
    view.rerender(<MemoryRouter><Page /></MemoryRouter>);
    expect(screen.getByRole('link', {name:'Finish picks'})).toHaveAttribute('href','/pickem/week/4');
    data.saved = ['open'];
    view.rerender(<MemoryRouter><Page /></MemoryRouter>);
    expect(screen.getByRole('link', {name:'Review picks'})).toHaveAttribute('href','/pickem/week/4');
    data.weekStatus = 'scored';
    view.rerender(<MemoryRouter><Page /></MemoryRouter>);
    expect(screen.getByRole('link', {name:'View week results'})).toHaveAttribute('href','/pickem/week/4/results');
  });

  it('offers weekly picks when the Crazy Chain board is unavailable and retries failed pick lookups', () => {
    data.ready = false;
    const view = render(<MemoryRouter><Page /></MemoryRouter>);
    expect(screen.getByRole('link', {name:'Make picks'})).toHaveAttribute('href','/pickem/week/4');
    data.error = 'Connection interrupted';
    view.rerender(<MemoryRouter><Page /></MemoryRouter>);
    fireEvent.click(within(screen.getByRole('alert')).getByRole('button', {name:'Try again'}));
    expect(data.retry).toHaveBeenCalledOnce();
  });
});

it('advertises only open Crazy Chain predictions on server-released games', () => {
  const view = render(<MemoryRouter><NFLGameCenterPage /></MemoryRouter>);
  expect(screen.getByRole('link', {name:/Crazy Chain 1 open prediction/})).toHaveAttribute('href','/nfl/crazy-chain?week=4');
  data.unlocked = false;
  view.rerender(<MemoryRouter><NFLGameCenterPage /></MemoryRouter>);
  expect(screen.getByRole('link', {name:/Crazy Chain Predictions closed/})).toBeVisible();
});
