import { cleanup, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AssetGuard } from '@/components/auth/AssetGuard';
import { DeepClaimDiscoveryCard } from '@/components/deepClaim/DeepClaimDiscoveryCard';
import { DeepClaimMark } from '@/components/deepClaim/DeepClaimMark';
import { HomeWidgetHub } from '@/components/home/HomeWidgetHub';
import { QuickBar } from '@/components/home/QuickBar';
import CompetePage from '@/pages/CompetePage';
import { ALL_NAV_ITEMS, activeTabPath, getRouteTitle, isGameShellRoute, isMobilePrimaryActive, navPathForRoute, pickMostUsedTabs } from '@/lib/appNavigation';
import { homeShortcut } from '@/lib/home/mobileHome';
import { getOnboarding } from '@/lib/onboarding/registry';
import { ONBOARDING_ICONS } from '@/lib/onboarding/icons';
import { NAV_ASSET_SLUGS, type InstalledAsset } from '@/types/assets';

const state = vi.hoisted(() => ({ installed: false, loading: false, appAdmin: false }));
vi.mock('@/hooks/useClubAssets', () => ({ useClubAssets: () => ({ isInstalled: (slug: string) => slug === 'deep-claim' && state.installed, isVisible: (slug: string) => slug === 'deep-claim' && state.installed, loading: state.loading }) }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'member-a' } }) }));
vi.mock('@/contexts/ClubContext', () => ({ useClub: () => ({ club: { id: 'club-a' }, isAppAdmin: state.appAdmin }) }));
vi.mock('@/hooks/useDraftSeasons', () => ({ useCurrentSeason: () => ({ season: null, loading: false }), useSeasonEntries: () => ({ entries: [] }), getSeasonDraftTarget: () => 12 }));

beforeEach(() => { state.installed = false; state.loading = false; state.appAdmin = false; });
afterEach(cleanup);

function guarded() {
  return <MemoryRouter initialEntries={['/deep-claim']}><Routes><Route path="/deep-claim" element={<AssetGuard slug="deep-claim"><h1>Your company</h1></AssetGuard>} /><Route path="/dashboard" element={<h1>DH Home</h1>} /></Routes></MemoryRouter>;
}

describe('Deep Claim existing application integration', () => {
  it('joins canonical navigation, titles, Compete context and immersive shells exactly once', () => {
    expect(ALL_NAV_ITEMS.filter(item => item.path === '/dh-games')).toHaveLength(1);
    expect(ALL_NAV_ITEMS.some(item => item.path === '/deep-claim')).toBe(false);
    expect(NAV_ASSET_SLUGS['/deep-claim']).toBe('deep-claim');
    expect(getRouteTitle('/deep-claim')).toBe('Deep Claim');
    expect(navPathForRoute('/deep-claim')).toBe('/dh-games');
    expect(isGameShellRoute('/deep-claim')).toBe(true);
    expect(isMobilePrimaryActive('/deep-claim', '/compete')).toBe(true);
    const defaults = pickMostUsedTabs({}, ALL_NAV_ITEMS);
    expect(defaults.map(item => item.path)).toEqual(['/dashboard', '/chat', '/finds', '/compete']);
    expect(activeTabPath('/deep-claim', defaults)).toBe('/compete');
  });

  it('groups installed game pins at their library while preserving other home shortcuts and pin order', () => {
    expect(homeShortcut('deep-claim')).toEqual(expect.objectContaining({ path: '/dh-games', label: 'DH Games' }));
    const pinned = ['deep-claim', 'chat', 'rune-delve', 'dead-air', 'mesomon'].map(slug =>
      ({ id: slug, asset: { slug, name: slug === 'chat' ? 'Club chat' : slug } }) as InstalledAsset,
    );
    const view = render(<MemoryRouter><QuickBar pinned={pinned} accent="152 72% 46%" onEditClick={vi.fn()} /></MemoryRouter>);
    expect(screen.getAllByRole('link').map(link => [link.getAttribute('aria-label'), link.getAttribute('href')])).toEqual([
      ['DH Games', '/dh-games'], ['Club chat', '/chat'], ['DH Pocket', '/dh-pocket'],
    ]);
    view.rerender(<MemoryRouter><HomeWidgetHub enabledAssets={pinned} installedSlugs={new Set(pinned.map(({ asset }) => asset.slug))}
      drafts={[]} draftSeason={null} draftSeasonTarget={0} draftSeasonCompleted={0} draftStandings={[]} /></MemoryRouter>);
    expect(screen.getByRole('link', { name: 'DH Games' })).toHaveAttribute('href', '/dh-games');
    expect(screen.getByRole('link', { name: 'DH Pocket' })).toHaveAttribute('href', '/dh-pocket');
    expect(screen.getByRole('link', { name: 'Chat' })).toHaveAttribute('href', '/chat');
    expect(screen.queryByRole('link', { name: 'Deep Claim' })).toBeNull();
  });

  it('uses the current three-step onboarding and available icon map', () => {
    const intro = getOnboarding('deep-claim');
    expect(intro).toEqual(expect.objectContaining({ featureType: 'game', featureKey: 'deep-claim', version: 2 }));
    expect(intro?.onboardingSteps).toHaveLength(3);
    expect(intro?.primaryCta.route).toBe('/deep-claim');
    expect(intro?.onboardingSteps[1].body).toMatch(/exploration or extraction/);
    expect(intro?.onboardingSteps[2].body).toMatch(/while you are away/);
    for (const step of intro?.onboardingSteps ?? []) expect(ONBOARDING_ICONS[step.iconKey!]).toBeTruthy();
    expect(ONBOARDING_ICONS[intro!.iconKey!]).toBeTruthy();
  });

  it('adds the DH Games entrance to Compete when Deep Claim is installed and enabled', () => {
    const view = render(<MemoryRouter><CompetePage /></MemoryRouter>);
    expect(screen.queryByRole('link', { name: /DH Games/ })).toBeNull();
    state.installed = true;
    view.rerender(<MemoryRouter><CompetePage /></MemoryRouter>);
    expect(screen.getByRole('link', { name: /DH Games.*1 game/ })).toHaveAttribute('href', '/dh-games');
    expect(screen.queryByRole('link', { name: /Deep Claim/ })).toBeNull();
  });

  it('redirects a direct link when the asset is not installed', () => {
    render(guarded());
    expect(screen.getByRole('heading', { name: 'DH Home' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Your company' })).toBeNull();
  });

  it('waits for asset hydration before redirecting or exposing the game', () => {
    state.loading = true;
    render(guarded());
    expect(screen.queryByRole('heading')).toBeNull();
  });

  it('allows the existing installed-member flow and preserves the existing admin audit bypass', () => {
    state.installed = true;
    const view = render(guarded());
    expect(screen.getByRole('heading', { name: 'Your company' })).toBeInTheDocument();
    state.installed = false; state.appAdmin = true;
    view.rerender(guarded());
    expect(screen.getByRole('heading', { name: 'Your company' })).toBeInTheDocument();
  });

  it('registers a lazy asset-guarded route inside the established protected club shell', () => {
    const source = readFileSync(resolve(__dirname, '../App.tsx'), 'utf8');
    expect(source).toContain('const DeepClaimPage = lazyWithRetry(() => import("./pages/DeepClaimPage"))');
    expect(source).toContain('<Route path="/deep-claim" element={<ProtectedPage assetSlug="deep-claim"><DeepClaimPage /></ProtectedPage>} />');
    expect(source).toMatch(/<ProtectedRoute\b[^>]*>\s*<ClubGate\b[^>]*>/);
  });

  it('uses a self-contained original emblem and a single real discovery link', () => {
    const view = render(<DeepClaimMark label="Deep Claim company emblem" />);
    expect(screen.getByRole('img', { name: 'Deep Claim company emblem' })).toBeVisible();
    expect(view.container.querySelector('image,img,canvas')).toBeNull();
    view.rerender(<MemoryRouter><DeepClaimDiscoveryCard /></MemoryRouter>);
    expect(screen.getAllByRole('link')).toHaveLength(1);
    expect(screen.getByRole('link')).toHaveAttribute('href', '/deep-claim');
    expect(screen.queryByRole('button')).toBeNull();
  });
});
