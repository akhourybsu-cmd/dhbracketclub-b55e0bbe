import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ChainRattleBoard, ChainReceiptSummary } from '@/components/arcade/ChainRattleBoard';
import { loadChainBoard, type ChainBoard, type ChainReceipt } from '@/lib/arcade/chainRattleClient';
vi.mock('@/lib/arcade/chainRattleClient', () => ({
  loadChainBoard: vi.fn(),
  retryPendingChainSaves: vi.fn().mockResolvedValue(undefined),
  easternDay: () => '2026-11-29',
}));
const owner = { clubId: 'park', userId: 'sky' };
const empty: ChainBoard = {
  period: 'today',
  courseDate: '2026-11-28',
  challengeId: 'yesterday',
  totalMembers: 0,
  entries: [],
  personalBest: null,
};
const row = {
  displayName: 'Sky',
  rank: 1,
  isMe: true,
  avatarUrl: null,
  baskets: 9,
  aces: 0,
  achievedAt: '2026-11-28T17:00:00Z',
};
let client: QueryClient;
beforeEach(() => {
  client = new QueryClient();
  vi.clearAllMocks();
});
afterEach(() => {
  cleanup();
  client.clear();
});
describe('Chain Rattle daily scorecard', () => {
  it('shows the returned course day, actual rank, and both golf metrics once per member', async () => {
    vi.mocked(loadChainBoard).mockResolvedValue({
      ...empty,
      totalMembers: 2,
      personalBest: row,
      entries: [row, { ...row, rank: 2, isMe: false, displayName: 'Ash', baskets: 8, aces: 4 }],
    });
    render(
      <QueryClientProvider client={client}>
        <ChainRattleBoard owner={owner} challengeId="yesterday" />
      </QueryClientProvider>,
    );
    const table = await screen.findByRole('table');
    expect(screen.getByText('Nov 28')).toBeVisible();
    expect(within(table).getAllByText('Sky')).toHaveLength(1);
    expect(within(table).getByRole('columnheader', { name: 'Baskets' })).toBeVisible();
    expect(within(table).getByRole('columnheader', { name: 'Aces' })).toBeVisible();
    expect(within(table).getByRole('row', { name: /#2 Ash 8 4/ })).toBeVisible();
    expect(loadChainBoard).toHaveBeenCalledWith(owner, 'yesterday');
  });

  it('keeps the empty club honest and separates queries by member and challenge', async () => {
    vi.mocked(loadChainBoard).mockResolvedValue(empty);
    const view = render(
      <QueryClientProvider client={client}>
        <ChainRattleBoard owner={owner} />
      </QueryClientProvider>,
    );
    expect(await screen.findByText(/No scores yet/)).toBeVisible();
    const next = { ...owner, userId: 'ash' };
    view.rerender(
      <QueryClientProvider client={client}>
        <ChainRattleBoard owner={next} challengeId="yesterday" />
      </QueryClientProvider>,
    );
    expect(await screen.findByText(/No scores yet/)).toBeVisible();
    expect(loadChainBoard).toHaveBeenNthCalledWith(1, owner, undefined);
    expect(loadChainBoard).toHaveBeenNthCalledWith(2, next, 'yesterday');
    expect(client.getQueryCache().getAll()).toHaveLength(2);
  });

  it('renders the verified rank and personal best awarded for an ace tiebreak', () => {
    const receipt: ChainReceipt = {
      status: 'verified',
      baskets: 8,
      aces: 2,
      shots: 23,
      holeIndex: 8,
      isPersonalBest: true,
      personalBest: { baskets: 8, aces: 2 },
      rank: 2,
      previousRank: 3,
      rankChange: 1,
      leaderboard: empty,
    };
    render(<ChainReceiptSummary receipt={receipt} />);
    expect(screen.getByText('Club #2')).toBeVisible();
    expect(screen.getByText('Up 1 place')).toBeVisible();
    expect(screen.getByText('New personal best')).toBeVisible();
  });
});
