import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CompetePage from '@/pages/CompetePage';

const session = vi.hoisted(() => ({ installed: new Set<string>(), visible: new Set<string>(), admin: false, loading: false, failed: false, refresh: vi.fn() }));
vi.mock('@/hooks/useClubAssets', () => ({ useClubAssets: () => ({
  isInstalled: (slug: string) => session.installed.has(slug),
  isVisible: (slug: string) => session.visible.has(slug),
  loading: session.loading, installedAssetsFailed: session.failed, refresh: session.refresh,
}) }));
vi.mock('@/contexts/ClubContext', () => ({ useClub: () => ({ club: { id: 'current' }, isClubAdmin: session.admin }) }));
vi.mock('@/hooks/useDraftSeasons', () => ({
  useCurrentSeason: () => ({ season: { id: 'current-season', name: 'Autumn' } }),
  useSeasonEntries: () => ({ entries: [{ is_playoff: true, drafts: { status: 'in_progress', topic: 'Complete Breakfast' } }] }),
}));
beforeEach(() => { session.installed.clear(); session.visible.clear(); session.admin = false; session.loading = false; session.failed = false; session.refresh.mockClear(); });
afterEach(cleanup);

const page = () => <MemoryRouter><CompetePage /></MemoryRouter>;
describe('Compete game libraries and competition entries', () => {
  it('shows one link per available library while retaining an active draft and club activities', () => {
    for (const slug of ['mesomon', 'riftwatch', 'deep-claim', 'rune-delve', 'lockbox', 'draft-arena', 'brackets', 'polls']) {
      session.installed.add(slug);
      session.visible.add(slug);
    }
    render(page());
    const libraries = within(screen.getByRole('region', { name: 'Game libraries' }));
    expect(libraries.getAllByRole('link')).toHaveLength(2);
    expect(libraries.getByRole('link', { name: /DH Pocket.*2 cartridges/ })).toHaveAttribute('href', '/dh-pocket');
    expect(libraries.getByRole('link', { name: /DH Games.*3 games/ })).toHaveAttribute('href', '/dh-games');
    expect(screen.queryByRole('link', { name: /mesomon|nexus|rune delve|deep claim|riftwatch|vaultbound|lockbox/i })).toBeNull();
    const competitions = within(screen.getByRole('region', { name: 'Competitions' }));
    expect(competitions.getByRole('link', { name: /Draft Arena Playoffs · Complete Breakfast Enter/ })).toHaveAttribute('href', '/drafts');
    expect(competitions.getByRole('link', { name: /Brackets/ })).toHaveAttribute('href', '/brackets');
    const activities = within(screen.getByRole('region', { name: 'Club activities' }));
    expect(activities.getByRole('link', { name: 'Polls' })).toHaveAttribute('href', '/polls');
    expect(activities.queryByRole('link', { name: /Brackets/ })).toBeNull();
  });

  it('omits empty libraries and hidden competitions and lets admins discover installed hidden items', () => {
    for (const slug of ['riftwatch', 'draft-arena', 'rankings']) session.installed.add(slug);
    session.visible.add('deep-claim');
    const view = render(page());
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent('no games or competitions available');
    session.admin = true;
    view.rerender(page());
    expect(screen.getByRole('link', { name: /DH Pocket.*1 cartridge/ })).toBeVisible();
    expect(screen.queryByRole('link', { name: /DH Games/ })).toBeNull();
    expect(screen.getByRole('link', { name: /Draft Arena/ })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Rankings' })).toBeVisible();
  });

  it('offers a retry when the club catalog failed to load', () => {
    session.failed = true;
    render(page());
    const alert = screen.getByRole('alert');
    expect(alert).toBeVisible();
    expect(screen.queryByText(/no games/i)).toBeNull();
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(session.refresh).toHaveBeenCalledTimes(1);
  });

  it('reserves the empty state until installed assets finish loading', () => {
    session.loading = true;
    render(page());
    expect(screen.getByRole('status')).toHaveTextContent('Loading club activities');
    expect(screen.queryByText(/no games/i)).toBeNull();
  });
});
