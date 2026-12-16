import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import DHGamesPage from '@/pages/DHGamesPage';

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
      <Route path="/lockbox" element={<h1>Lockbox game</h1>} />
    </Routes>
  </MemoryRouter>;
}
const catalog = () => within(screen.getByRole('list', { name: 'Games' }));

beforeEach(() => {
  state.clubId = 'club-a';
  state.admin = false;
  state.clubLoading = false;
  state.loading = false;
  state.failed = false;
  state.installed = new Set(['lockbox', 'deep-claim', 'dead-air', 'draft-arena']);
  state.visible = new Set(['lockbox', 'dead-air', 'draft-arena']);
  state.refresh.mockReset();
});
afterEach(cleanup);

describe('DH Games library', () => {
  it('opens an installed, member-visible game at its canonical route', () => {
    render(page());
    const links = catalog().getAllByRole('link');
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAccessibleName(/DH Lockbox/);
    expect(links[0]).toHaveAttribute('href', '/lockbox');
    fireEvent.click(links[0]);
    expect(screen.getByRole('heading', { name: 'Lockbox game' })).toBeInTheDocument();
  });

  it('includes hidden installed games for admins while excluding uninstalled titles and other libraries', () => {
    state.admin = true;
    render(page());
    expect(catalog().getAllByRole('link').map(link => link.getAttribute('href'))).toEqual(['/deep-claim', '/lockbox']);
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
    expect(catalog().getByRole('link', { name: /DH Lockbox/ })).toBeInTheDocument();
  });

  it('replaces the previous club’s titles while switching clubs', () => {
    const view = render(page());
    expect(catalog().getByRole('link', { name: /DH Lockbox/ })).toBeInTheDocument();
    state.clubLoading = true;
    view.rerender(page());
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
    state.clubLoading = false;
    state.clubId = 'club-b';
    state.installed = new Set(['nexus-defense']);
    state.visible = new Set(state.installed);
    view.rerender(page());
    expect(catalog().getByRole('link', { name: /Nexus Defense/ })).toHaveAttribute('href', '/nexus');
    expect(screen.queryByRole('link', { name: /DH Lockbox/ })).not.toBeInTheDocument();
  });
});
