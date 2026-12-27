import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import DHGamesPage from '@/pages/DHGamesPage';
import { MODERN_GAMES } from '@/lib/gameLibraries';
import { warmGame } from '@/components/games/dh1Load';

vi.mock('@/components/games/dh1Load', () => ({ warmGame: vi.fn() }));

const state = vi.hoisted(() => ({
  clubId: 'club-a' as string | null,
  admin: false,
  clubLoading: false,
  loading: false,
  failed: false,
  installed: new Set<string>(),
  visible: new Set<string>(),
  refresh: vi.fn(),
}));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'member' }, loading: false }) }));
vi.mock('@/contexts/ClubContext', () => ({ useClub: () => ({
  club: state.clubId && { id: state.clubId }, isClubAdmin: state.admin, loading: state.clubLoading,
}) }));
vi.mock('@/hooks/useClubAssets', () => ({ useClubAssets: () => ({
  isInstalled: (slug: string) => state.installed.has(slug),
  isVisible: (slug: string) => state.visible.has(slug),
  installedAssetsFailed: state.failed, loading: state.loading, refresh: state.refresh,
}) }));

function page() {
  return <MemoryRouter initialEntries={['/dh-games']}>
    <Routes>
      <Route path="/dh-games" element={<DHGamesPage />} />
      <Route path="/compete" element={<h1>Compete</h1>} />
      <Route path="/vaultbound" element={<h1>Vaultbound game</h1>} />
    </Routes>
  </MemoryRouter>;
}
const catalog = () => within(screen.getByRole('list', { name: 'Games' }));

beforeEach(() => {
  localStorage.clear();
  state.clubId = 'club-a';
  state.admin = false;
  state.clubLoading = false;
  state.loading = false;
  state.failed = false;
  state.installed = new Set(['lockbox', 'deep-claim', 'dead-air', 'draft-arena']);
  state.visible = new Set(['lockbox', 'dead-air', 'draft-arena']);
  state.refresh.mockReset();
  vi.mocked(warmGame).mockClear();
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.useRealTimers(); });

describe('DH Games library', () => {
  it('opens an installed, member-visible game at its canonical route', () => {
    render(page());
    const links = catalog().getAllByRole('link');
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAccessibleName(/Vaultbound/);
    expect(links[0]).toHaveAttribute('href', '/vaultbound');
    vi.useFakeTimers();
    fireEvent.click(links[0]);
    expect(screen.getByRole('dialog', {name:'Starting Vaultbound'})).toBeVisible();
    act(() => vi.advanceTimersByTime(900));
    expect(screen.queryByText('Vaultbound game')).toBeNull();
    act(() => vi.advanceTimersByTime(900));
    expect(screen.getByRole('heading', { name: 'Vaultbound game' })).toBeInTheDocument();
  });

  it('wraps the shelf, jumps to any disc, and remembers a selection only for its club', () => {
    state.visible = state.installed = new Set(['nexus-defense','vacancy','deep-claim','lockbox']);
    const view = render(page());
    const selected = () => screen.getByRole('heading', {level:2}).textContent;
    expect(selected()).toBe('Nexus Defense');
    fireEvent.click(screen.getByRole('button', {name:'Previous game'}));
    expect(selected()).toBe('Vaultbound');
    fireEvent.keyDown(window, {key:'ArrowRight'});
    expect(selected()).toBe('Nexus Defense');
    fireEvent.click(screen.getByRole('button',{name:'All games'}));
    fireEvent.click(catalog().getByRole('link',{name:/Vacancy/}));
    expect(selected()).toBe('Vacancy');
    view.unmount();
    const restored = render(page());
    expect(selected()).toBe('Vacancy');
    state.clubId = 'other';
    restored.rerender(page());
    expect(selected()).toBe('Nexus Defense');
  });

  it('cancels on Escape and never launches a withdrawn disc or its replacement', () => {
    vi.useFakeTimers();
    const view = render(page());
    fireEvent.click(screen.getByRole('button', {name:'Play game'}));
    fireEvent.keyDown(window, {key:'Escape'});
    act(() => vi.advanceTimersByTime(2600));
    expect(screen.getByRole('button',{name:'Play game'})).toBeVisible();
    fireEvent.click(screen.getByRole('button', {name:'Insert Vaultbound disc'}));
    state.visible = state.installed = new Set(['nexus-defense']);
    view.rerender(page());
    act(() => vi.advanceTimersByTime(2600));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('heading',{name:'Nexus Defense'})).toBeVisible();
  });

  it('supports skipping insertion and an instant reduced motion launch', () => {
    const view = render(page());
    fireEvent.click(screen.getByRole('button',{name:'Play game'}));
    fireEvent.click(screen.getByRole('button',{name:'Skip'}));
    expect(screen.getByText('Vaultbound game')).toBeVisible();
    view.unmount();
    vi.spyOn(window, 'matchMedia').mockReturnValue({matches:true} as MediaQueryList);
    render(page());
    fireEvent.click(screen.getByRole('button',{name:'Play game'}));
    expect(screen.getByText('Vaultbound game')).toBeVisible();
  });

  it.each(MODERN_GAMES)('warms and launches only $title from its real disc', game => {
    state.visible = state.installed = new Set([game.slug]);
    render(<MemoryRouter initialEntries={['/dh-games']}>
      <Routes>
        <Route path="/dh-games" element={<DHGamesPage />} />
        <Route path={game.path} element={<h1>Playing {game.title}</h1>} />
      </Routes>
    </MemoryRouter>);
    expect(screen.queryByRole('button', { name: 'Next game' })).toBeNull();
    expect(warmGame).not.toHaveBeenCalled();
    const disc = catalog().getByRole('link');
    expect(disc).toHaveAttribute('href', game.path);
    fireEvent.click(disc);
    expect(warmGame).toHaveBeenCalledTimes(1);
    expect(warmGame).toHaveBeenCalledWith(game.path);
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    expect(screen.getByText('Playing ' + game.title)).toBeVisible();
  });

  it('includes hidden installed games for admins while excluding uninstalled titles and other libraries', () => {
    state.admin = true;
    render(page());
    expect(catalog().getAllByRole('link').map(link => link.getAttribute('href'))).toEqual(['/deep-claim', '/vaultbound']);
  });

  it('marks the Spare Keys edition only on the existing visible Vacancy game', () => {
    state.installed.add('vacancy');
    const library = render(page());
    expect(catalog().queryByRole('link', { name: /Spare Keys/ })).toBeNull();
    state.visible.add('vacancy');
    library.rerender(page());
    const game = catalog().getByRole('link', { name: /Vacancy.*Spare Keys/ });
    expect(game).toHaveAttribute('href', '/vacancy-colony');
    expect(game.querySelector('.dhg-keys')).toHaveAttribute('src', '/vacancy/assets/spare/key-tag.svg');
  });

  it('can return to Compete from an empty library', () => {
    state.installed.clear();
    render(page());
    expect(screen.getByRole('heading', { name: 'No games available' })).toBeInTheDocument();
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('link', { name: 'Compete' }));
    expect(screen.getByRole('heading', { name: 'Compete' })).toBeInTheDocument();
  });

  it('distinguishes failed reads from empty libraries and recovers after retry', () => {
    state.failed = true;
    const view = render(page());
    expect(screen.getByRole('heading', { name: /load your games/i })).toBeInTheDocument();
    expect(screen.queryByText('No games available')).not.toBeInTheDocument();
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /check again/i }));
    expect(state.refresh).toHaveBeenCalledOnce();
    state.failed = false;
    state.loading = true;
    view.rerender(page());
    expect(screen.getByRole('status')).toHaveTextContent('Loading games');
    state.loading = false;
    view.rerender(page());
    expect(catalog().getByRole('link', { name: /Vaultbound/ })).toBeInTheDocument();
  });

  it('replaces the previous club’s titles while switching clubs', () => {
    const view = render(page());
    expect(catalog().getByRole('link', { name: /Vaultbound/ })).toBeInTheDocument();
    state.clubLoading = true;
    view.rerender(page());
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
    state.clubLoading = false;
    state.clubId = 'club-b';
    state.installed = new Set(['nexus-defense']);
    state.visible = new Set(state.installed);
    view.rerender(page());
    expect(catalog().getByRole('link', { name: /Nexus Defense/ })).toHaveAttribute('href', '/nexus');
    expect(screen.queryByRole('link', { name: /Vaultbound/ })).not.toBeInTheDocument();
  });
});
