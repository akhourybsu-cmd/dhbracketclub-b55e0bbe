import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import ChainRattlePage from '@/pages/ChainRattlePage';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { chainMoldNumbers, chainMoldProfile } from '../../supabase/functions/_shared/arcade/chainRattle';
import { ChainDiscBag, ChainDiscArt } from '@/components/pocket/chain-rattle/ChainDiscBag';
import {
  CHAIN_DISCS,
  STARTER_DISC,
  recordChainPractice,
  type ChainCollectionItem,
} from '@/lib/arcade/chainDiscs';

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'bag-member' } }) }));
vi.mock('@/contexts/ClubContext', () => ({ useClub: () => ({ club: { id: 'bag-club' } }) }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    rpc: async () => ({
      error: null,
      data: { dailyRuns: 0, dailyBaskets: 0, dailyAces: 0, dailyDays: 0, bestBaskets: 0 },
    }),
  },
}));
vi.mock('@/components/pocket/chain-rattle/useChainFeedback', () => ({
  useChainFeedback: () => ({
    prefs: { sound: false, reducedMotion: true, haptics: false },
    cue: () => {},
    setPreference: () => {},
  }),
}));

const progress = [1, 1, 0, 0, 5, 2];
const goals = [1, 1, 1, 1, 12, 3];
const items: ChainCollectionItem[] = CHAIN_DISCS.map((disc, i) => ({
  disc,
  current: progress[i],
  goal: goals[i],
  earned: progress[i] === goals[i],
}));
function bag() {
  return {
    items,
    equipped: STARTER_DISC,
    equip: vi.fn(),
    loading: false,
    syncError: null as string | null,
    refresh: vi.fn().mockResolvedValue(items),
  };
}
afterEach(cleanup);

describe('Chain Rattle disc bag', () => {
  it('shows six selectable original stamps and an honest owned count, with the same stamp in awards', () => {
    const { container } = render(
      <>
        <ChainDiscBag onTestFlight={vi.fn()} collection={bag()} onBack={() => {}} />
        <ChainDiscArt disc={CHAIN_DISCS[1]} />
      </>,
    );
    const shelf = screen.getByRole('group', { name: 'Disc library' });
    expect(within(shelf).getAllByRole('button')).toHaveLength(6);
    const graphics = [...shelf.querySelectorAll('svg[data-disc-stamp]')];
    expect(new Set(graphics.map((svg) => svg.getAttribute('data-disc-stamp'))).size).toBe(6);
    expect(new Set(graphics.map((svg) => svg.lastElementChild?.getAttribute('d'))).size).toBe(6);
    const windfalls = container.querySelectorAll('[data-disc-stamp="apple"]');
    expect(windfalls[0].innerHTML).toBe(windfalls[1].innerHTML);
    expect(screen.getByLabelText('2 of 6 discs collected')).toBeVisible();
    expect(within(shelf).getByRole('button', { name: 'Inspect Park Issue, equipped' })).toHaveAttribute(
      'data-chain-default-choice',
    );
  });

  it('previews locked discs on physical button focus, shows exact unlock progress and keeps them unequippable', () => {
    const collection = bag();
    render(<ChainDiscBag onTestFlight={vi.fn()} collection={collection} onBack={() => {}} />);
    const button = screen.getByRole('button', { name: 'Inspect Quarry Line, locked' });
    expect(button).toBeEnabled();
    fireEvent.focus(button);
    expect(button).toHaveAttribute('aria-pressed', 'true');
    const details = within(screen.getByRole('region', { name: 'Disc details' }));
    expect(details.getByRole('heading', { name: 'Quarry Line' })).toBeVisible();
    expect(details.getByText('Clear 12 baskets in verified Daily runs')).toBeVisible();
    expect(details.getByRole('progressbar')).toHaveAttribute('value', '5');
    expect(details.getByRole('progressbar')).toHaveAttribute('max', '12');
    expect(details.queryByRole('button', { name: /Equip/ })).toBeNull();
    expect(collection.equip).not.toHaveBeenCalled();
  });

  it('reads every mold’s actual flight ratings and lets a member test locked and owned discs', () => {
    const collection = bag();
    const testFlight = vi.fn();
    render(<ChainDiscBag collection={collection} onBack={() => {}} onTestFlight={testFlight} />);
    const details = within(screen.getByRole('region', { name: 'Disc details' }));
    for (const disc of CHAIN_DISCS) {
      fireEvent.click(screen.getByRole('button', { name: new RegExp('^Inspect ' + disc.name + ',') }), {
        detail: 1,
      });
      expect(details.getByText(disc.moldType)).toBeVisible();
      expect(details.getByText(disc.flightNote)).toBeVisible();
      const cells = details.getByLabelText('Flight ratings');
      const ratings = chainMoldNumbers(chainMoldProfile(disc.id));
      for (const [key, value] of Object.entries(ratings)) {
        const label = within(cells).getByText(key, { exact: false, selector: 'dt' });
        expect(label.nextElementSibling?.querySelector('strong')?.textContent).toBe(String(value));
      }
      fireEvent.click(details.getByRole('button', { name: 'Test flight' }));
      expect(testFlight).toHaveBeenLastCalledWith(disc);
    }
    expect(collection.equip).not.toHaveBeenCalled();
  });

  it('supports touch inspection, equipping, and returning to the shelf menu', () => {
    const collection = bag();
    const back = vi.fn();
    const view = render(<ChainDiscBag onTestFlight={vi.fn()} collection={collection} onBack={back} />);
    fireEvent.click(screen.getByRole('button', { name: 'Inspect Windfall, owned' }), { detail: 1 });
    expect(collection.equip).not.toHaveBeenCalled();
    expect(screen.getByText(/Flies straight and settles early/)).toBeVisible();
    expect(screen.getByText(/Daily uses standard flight for every disc/)).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Equip Windfall' }));
    expect(collection.equip).toHaveBeenCalledWith('windfall');
    view.rerender(
      <ChainDiscBag
        onTestFlight={vi.fn()}
        collection={{ ...collection, equipped: CHAIN_DISCS[1] }}
        onBack={back}
      />,
    );
    expect(screen.getByRole('button', { name: 'Inspect Windfall, equipped' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.queryByRole('button', { name: 'Equip Windfall' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(back).toHaveBeenCalledOnce();
  });

  it('equips a non-final stamp through the cartridge’s real D-pad and physical A control', async () => {
    // jsdom supplies no layout boxes. The cartridge excludes off-screen menu buttons using this API.
    const visible = vi
      .spyOn(HTMLElement.prototype, 'getClientRects')
      .mockReturnValue([document.body.getBoundingClientRect()] as unknown as DOMRectList);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    try {
      recordChainPractice({ clubId: 'bag-club', userId: 'bag-member' }, 1, 0);
      render(
        <QueryClientProvider client={client}>
          <ChainRattlePage onExitPocketGame={() => {}} />
        </QueryClientProvider>,
      );
      fireEvent.click(screen.getByRole('button', { name: 'Disc bag' }));
      await waitFor(() =>
        expect(screen.getByRole('button', { name: 'Inspect Park Issue, equipped' })).toHaveFocus(),
      );
      fireEvent.click(screen.getByRole('button', { name: 'Browse right' }), { detail: 1 });
      expect(screen.getByRole('button', { name: 'Inspect Windfall, owned' })).toHaveFocus();
      fireEvent.click(screen.getByRole('button', { name: 'A — Select' }), { detail: 1 });
      expect(screen.getByRole('button', { name: 'Inspect Windfall, equipped' })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
      fireEvent.click(screen.getByRole('button', { name: 'Browse right' }), { detail: 1 });
      expect(screen.getByRole('button', { name: 'Inspect Tree Swallow, locked' })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
      fireEvent.click(screen.getByRole('button', { name: 'A — Select' }), { detail: 1 });
      const range = within(screen.getByRole('region', { name: 'Disc test range' }));
      expect(range.getByRole('img', { name: /^Tree Swallow,/ })).toBeVisible();
      fireEvent.click(range.getByRole('button', { name: 'Back' }));
      await waitFor(() =>
        expect(screen.getByRole('button', { name: 'Inspect Tree Swallow, locked' })).toHaveFocus(),
      );
      expect(screen.getByRole('button', { name: 'Inspect Windfall, equipped' })).toBeVisible();
    } finally {
      cleanup();
      visible.mockRestore();
      client.clear();
      localStorage.clear();
    }
  });

  it('keeps cached progress inspectable and exposes a failed sync retry', async () => {
    const collection = {
      ...bag(),
      syncError: 'Daily records couldn’t sync.',
      refresh: vi.fn().mockRejectedValue(new Error('Try again when connected.')),
    };
    render(<ChainDiscBag onTestFlight={vi.fn()} collection={collection} onBack={() => {}} />);
    expect(screen.getByText(collection.syncError)).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Sync Daily progress' }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Try again when connected.'));
    expect(screen.getByLabelText('2 of 6 discs collected')).toBeVisible();
  });
});
