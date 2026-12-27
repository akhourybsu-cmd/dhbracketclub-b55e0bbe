import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Link, MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MODERN_GAMES, discSelectionKey } from '@/lib/gameLibraries';
import { isGameShellRoute } from '@/lib/appNavigation';
import { AppLayout } from '@/components/AppLayout';
import { useNavVisit } from '@/hooks/useMostUsedTabs';

const device = vi.hoisted(() => ({ desktop: false }));
const unreadRooms = vi.hoisted(() => vi.fn(() => ({ unreadChannels: [] })));
vi.mock('@/hooks/useUnreadChannels', () => ({ useUnreadChannels: unreadRooms }));
vi.mock('@/hooks/useMediaQuery', () => ({ useMediaQuery: () => device.desktop }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'member' } }) }));
vi.mock('@/contexts/ClubContext', () => ({ useClub: () => ({ club: { id: 'club', name: 'Fixture Club' }, membership: { club_id: 'club' } }) }));
vi.mock('@/hooks/useClubAssets', () => ({ useClubAssets: () => ({ filterNavPaths: (paths: string[]) => paths }) }));
vi.mock('@/hooks/useSoundEffect', () => ({ useSoundEffect: () => ({ play: vi.fn() }) }));
vi.mock('@/components/feats/DHScoreCard', () => ({ DHScoreSync: () => <span data-testid="dh-score-sync" hidden /> }));
vi.mock('@/components/AppDrawer', () => ({ AppDrawer: () => <div data-testid="club-drawer" /> }));
vi.mock('@/components/mobile/MobileAppHeader', () => ({ MobileAppHeader: () => <header>Club header</header> }));
vi.mock('@/components/BottomTabBar', () => ({ BottomTabBar: () => <nav aria-label="Club tabs" /> }));
vi.mock('@/components/NotificationBell', () => ({ NotificationBell: () => <button>Club notifications</button> }));
vi.mock('@/components/ThemeToggle', () => ({ ThemeToggle: () => <button>Club theme</button> }));
vi.mock('@/components/celebrations/KrisBirthdayGate', () => ({ KrisBirthdayGate: () => <div data-testid="club-celebration" /> }));

function Destination() {
  const { pathname } = useLocation();
  return <section aria-label="Destination">
    <span>{pathname}</span>
    <Link to="/compete">Leave arena</Link>
    <Link to="/drafts">Enter arena</Link>
  </section>;
}

function MemberRoute() {
  useNavVisit();
  return <AppLayout><Destination /></AppLayout>;
}

function mount(path: string) {
  return render(<MemoryRouter initialEntries={[path]}><MemberRoute /></MemoryRouter>);
}

beforeEach(() => {
  device.desktop = false;
  unreadRooms.mockClear();
  localStorage.clear();
});
afterEach(cleanup);

describe('Draft Arena club frame', () => {
  it.each(['/drafts', '/drafts/AB12', '/drafts/lineup/AB12', '/drafts/live/create', '/drafts/live/AB12', '/drafts/seasons/2026', '/drafts/AB12/magazine', '/drafts/AB12/kiosk', '/DRAFTS/'])(
    'gives %s its own viewport and controls on desktop', path => {
      device.desktop = true;
      const { container } = mount(path);
      expect(screen.getByLabelText('Destination')).toHaveTextContent(path);
      expect(container.querySelector('.app-main-content, .app-desktop-sidebar')).toBeNull();
      expect(screen.queryByTestId('club-drawer')).toBeNull();
      expect(screen.queryByTestId('club-celebration')).toBeNull();
      expect(screen.queryByRole('navigation', { name: 'Club tabs' })).toBeNull();
      expect(screen.getByTestId('dh-score-sync')).toBeInTheDocument();
      expect(unreadRooms).not.toHaveBeenCalled();
    });

  it.each(['/nfl', '/NFL/', '/pickem/week/4', '/nfl/crazy-chain/history'])('lets NFL own its header, navigation and scroll container on %s', path => {
    const { container } = mount(path);
    expect(screen.getByLabelText('Destination')).toHaveTextContent(path);
    expect(container.querySelector('.app-main-content')).toBeNull();
    expect(screen.queryByTestId('club-drawer')).toBeNull();
    expect(screen.getByTestId('dh-score-sync')).toBeInTheDocument();
    expect(unreadRooms).not.toHaveBeenCalled();
  });

  it.each([false, true])('gives football its own shell and restores club navigation on exit (desktop %s)', desktop => {
    device.desktop = desktop;
    const { container } = mount('/CALL-SHEET/');
    expect(container.querySelector('.app-main-content, .app-desktop-sidebar')).toBeNull();
    expect(screen.queryByTestId('club-drawer')).toBeNull();
    expect(screen.queryByText('Club header')).toBeNull();
    expect(screen.getByTestId('dh-score-sync')).toBeInTheDocument();
    expect(unreadRooms).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('link', { name: 'Leave arena' }));
    if (desktop) expect(container.querySelector('.app-desktop-sidebar')).toBeInTheDocument();
    else expect(screen.getByRole('navigation', { name: 'Club tabs' })).toBeVisible();
  });

  it('restores the mobile club header and tabs on exit, and counts visits while inside the Arena', () => {
    mount('/drafts/lineup');
    expect(screen.queryByText('Club header')).toBeNull();
    expect(screen.queryByRole('navigation', { name: 'Club tabs' })).toBeNull();
    expect(JSON.parse(localStorage.getItem('dh_nav_usage_v1:member:club') ?? '{}')['/drafts']).toBe(1);
    fireEvent.click(screen.getByRole('link', { name: 'Leave arena' }));
    expect(screen.getByText('Club header')).toBeVisible();
    expect(screen.getByRole('navigation', { name: 'Club tabs' })).toBeVisible();
    expect(screen.getByTestId('club-drawer')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('link', { name: 'Enter arena' }));
    expect(screen.queryByText('Club header')).toBeNull();
    expect(screen.queryByTestId('club-drawer')).toBeNull();
  });

  it('preserves the desktop club sidebar on FORGE and ordinary club pages', () => {
    device.desktop = true;
    const { container } = mount('/workouts');
    expect(container.querySelector('.app-desktop-sidebar')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('link', { name: 'Leave arena' }));
    expect(container.querySelector('.app-desktop-sidebar')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Club notifications' })).toBeVisible();
  });
});

describe('standalone DH Games', () => {
  it.each(MODERN_GAMES)('gives $title the full screen on entry and deep links', ({ path, slug }) => {
    for (const desktop of [false, true]) {
      device.desktop = desktop;
      const url = desktop ? path.toUpperCase() + '/match' : path;
      expect(isGameShellRoute(url)).toBe(true);
      expect(isGameShellRoute(path + '-news')).toBe(false);
      const { container, unmount } = mount(url);
      expect(container.querySelector('.app-main-content, .app-desktop-sidebar')).toBeNull();
      expect(screen.queryByTestId('club-drawer')).toBeNull();
      expect(screen.queryByRole('navigation', { name: 'Club tabs' })).toBeNull();
      expect(screen.queryByText('Club header')).toBeNull();
      expect(screen.getByTestId('dh-score-sync')).toBeInTheDocument();
      expect(localStorage.getItem(discSelectionKey('club', 'member'))).toBe(slug);
      expect(localStorage.getItem(discSelectionKey('other', 'member'))).toBeNull();
      expect(unreadRooms).not.toHaveBeenCalled();
      unmount();
      localStorage.clear();
    }
  });

  it('keeps the last disc on the shelf and restores club navigation on leaving', () => {
    localStorage.setItem(discSelectionKey('club', 'member'), 'vacancy');
    const { container } = mount('/dh-games');
    expect(container.querySelector('.app-main-content')).toBeNull();
    expect(localStorage.getItem(discSelectionKey('club', 'member'))).toBe('vacancy');
    fireEvent.click(screen.getByRole('link', { name: 'Leave arena' }));
    expect(screen.getByText('Club header')).toBeVisible();
    expect(screen.getByRole('navigation', { name: 'Club tabs' })).toBeVisible();
  });
});
