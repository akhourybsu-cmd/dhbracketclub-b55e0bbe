import { act, cleanup, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HomeWidgetHub } from '@/components/home/HomeWidgetHub';
import { ClubOnboardingFlow } from '@/components/onboarding/ClubOnboardingFlow';
import { WhatIsNewCard } from '@/components/onboarding/WhatIsNewCard';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { useClubOnboarding, useNewFeatures } from '@/hooks/useOnboarding';
import { getOnboarding } from '@/lib/onboarding/registry';
import { readRecord, updateIntroStatus } from '@/lib/onboarding/storage';
import type { InstalledAsset } from '@/types/assets';

vi.mock('@/contexts/ClubContext', () => ({
  useClub: () => ({ club: { id: 'club' }, isClubAdmin: false }),
}));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'member' } }) }));
vi.mock('@/hooks/useClubAssets', () => ({
  useClubAssets: () => { throw new Error('Home already loaded this catalog'); },
}));

afterEach(() => {
  cleanup();
  localStorage.clear();
});

function installation(slug: string, enabled = true, visible = true, active = true) {
  return {
    enabled,
    visible_to_members: visible,
    asset: { slug, name: getOnboarding(slug)?.displayName ?? slug, id: slug, is_active: active },
  } as InstalledAsset;
}

const apps = [
  installation('chat', false),
  installation('draft-arena', false),
  installation('landfall', true, false),
  installation('vacancy', true, true, false),
  installation('feed'),
];

describe('Home uses one current list of apps', () => {
  it('teaches personal layout preferences without promoting a disabled app', async () => {
    render(<ClubOnboardingFlow open club={null} displayName="Ada" installedAssets={apps} isAdmin={false}
      onComplete={vi.fn()} onDismiss={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await screen.findByText(/tap the three dots and choose Customize home/);
    expect(screen.getByText('Layout')).toBeInTheDocument();
    expect(screen.getByText('Shortcuts')).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent(/draft|chat|conversation/i);
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await screen.findByText('1 app available');
    expect(screen.getByText('Feed')).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent(/draft|chat|vacancy|landfall/i);
  });

  it('does not count hidden apps toward automatic tour completion or mark them as seen', () => {
    const snapshot = { installedAssets: apps, loading: false };
    const { result } = renderHook(() => useClubOnboarding(snapshot));
    expect(result.current.needsFirstTime).toBe(true);
    act(() => result.current.complete());
    expect(Object.keys(readRecord('member', 'club').features)).toEqual(['feed']);
  });

  it('does not start a tour against a missing catalog', () => {
    const { result } = renderHook(() => useClubOnboarding({ installedAssets: [], loading: true }));
    expect(result.current.needsFirstTime).toBe(false);
    act(() => result.current.dismiss());
    expect(readRecord('member', 'club').introStatus).toBe('not_started');
  });

  it('only links to current apps when a widget has stale launcher data', () => {
    render(<MemoryRouter>
      <HomeWidgetHub enabledAssets={apps} installedSlugs={new Set(['feed'])} drafts={[]} draftSeason={null}
        draftSeasonTarget={0} draftSeasonCompleted={0} draftStandings={[]} />
    </MemoryRouter>);
    const links = screen.getAllByRole('link').map(link => link.getAttribute('href'));
    expect(links).toEqual(['/compete', '/feed']);
  });

  it('withdraws an open tutorial with its app and lets a member open the next one', async () => {
    updateIntroStatus('member', 'club', 'completed');
    function Tools({ installedAssets }: { installedAssets: InstalledAsset[] }) {
      const { newFeatures, dismissAll } = useNewFeatures({ installedAssets, loading: false });
      return <MemoryRouter>
        <Sheet open>
          <SheetContent side="bottom">
            <SheetTitle>My club</SheetTitle>
            <SheetDescription>App updates</SheetDescription>
            <WhatIsNewCard newFeatures={newFeatures} accent="152 72% 46%" onFeatureCompleted={vi.fn()}
              onFeatureDismissed={vi.fn()} onFeatureRemindLater={vi.fn()} onDismissAll={dismissAll} />
          </SheetContent>
        </Sheet>
      </MemoryRouter>;
    }
    const { rerender } = render(<Tools installedAssets={[installation('draft-arena'), installation('feed')]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Draft Arena' }));
    const tutorial = await screen.findByRole('dialog', { name: 'Welcome to Draft Arena' });
    fireEvent.click(within(tutorial).getByRole('button', { name: 'Next' }));
    rerender(<Tools installedAssets={apps} />);
    await waitFor(() => expect(tutorial).not.toBeInTheDocument());
    expect(screen.getByText('Feed is now available')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Show me' }));
    const live = await screen.findByRole('dialog', { name: 'Your club has a feed' });
    expect(within(live).getByRole('link', { name: 'Open Feed' })).toHaveAttribute('href', '/feed');
    expect(document.body).not.toHaveTextContent(/draft|brackets|events/i);
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(live).not.toBeInTheDocument());
    expect(screen.getByRole('dialog', { name: 'My club' })).toBeInTheDocument();
  });
});
