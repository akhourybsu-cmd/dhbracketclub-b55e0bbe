import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import ProfilePage from '@/pages/ProfilePage';

const fixture = vi.hoisted(() => ({
  user: { id: 'one' }, club: { id: 'a', name: 'Club A' },
  apps: [] as string[], requests: [] as string[], filters: [] as [string, string, unknown][],
  update: vi.fn(),
}));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: fixture.user }) }));
vi.mock('@/contexts/ClubContext', () => ({ useClub: () => ({ club: fixture.club, isClubAdmin: false }) }));
vi.mock('@/hooks/useClubAssets', () => ({
  useClubAssets: () => ({
    installedAssets: ['feed', 'draft-arena', 'chat', 'brackets', 'rune-delve', 'polls', 'events', 'readshift', 'birthdays-milestones'].map(slug => ({
      asset: { slug }, enabled: fixture.apps.includes(slug), visible_to_members: slug !== 'events',
    })),
  }),
}));
vi.mock('@/hooks/usePushNotifications', () => ({ usePushNotifications: () => ({ isSupported: true }) }));
vi.mock('@/hooks/useNotificationPreferences', () => ({
  useNotificationPreferences: () => ({ prefs: { system: true }, update: fixture.update }),
}));
vi.mock('@/hooks/useSoundEffect', () => ({ useSoundEffect: () => ({ play: vi.fn() }) }));
vi.mock('@/hooks/useSoundSettings', () => ({
  useSoundSettings: () => ({ settings: { master: true, categories: { ambient: true } } }),
}));
vi.mock('@/hooks/useAmbientMusic', () => ({ useMusicPref: () => ({ enabled: true }) }));
vi.mock('@/components/profile/LinkedAccounts', () => ({ default: () => null }));
vi.mock('@/components/feats/DHScoreCard', () => ({ DHScoreCard: () => <p>Lifetime 450 DH</p> }));
vi.mock('@/components/celebrations/ProfileCelebrationsSection', () => ({ ProfileCelebrationsSection: () => <p>Birthday settings</p> }));
vi.mock('@/components/readshift/ProfileReadshiftSection', () => ({ ProfileReadshiftSection: () => <p>READSHIFT</p> }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    rpc: async () => ({ data: null }),
    from: (table: string) => {
      fixture.requests.push(table);
      const filter = (key: string, value: unknown) => {
        fixture.filters.push([table, key, value]);
        return query;
      };
      const rows: Record<string, unknown> = {
        profiles: { display_name: 'Alex' },
        draft_results: [{ points_awarded: 17, rank: 1 }],
        activity_feed: [
          { id: 'draft', club_id: 'a', created_at: new Date().toISOString(), event_type: 'draft_created', metadata: { topic: 'Quarterbacks' } },
          { id: 'poll', club_id: 'a', created_at: new Date().toISOString(), event_type: 'poll_created', metadata: { question: 'Chinese food?' } },
          { id: 'other', club_id: 'b', created_at: new Date().toISOString(), event_type: 'draft_created', metadata: { topic: 'Lunch' } },
        ],
      };
      const query = {
        select: () => query, in: filter, eq: filter, order: () => query, limit: () => query, single: () => query,
        then: (resolve: (value: unknown) => unknown) => Promise.resolve({ data: rows[table] ?? [], error: null }).then(resolve),
      };
      return query;
    },
  },
}));

afterEach(() => {
  cleanup();
  fixture.requests = [];
  fixture.filters = [];
  fixture.club = { id: 'a', name: 'Club A' };
});
const profile = () => <MemoryRouter><ProfilePage /></MemoryRouter>;

it('only reads stats and shows preferences for visible apps, retaining the name edit and lifetime score when disabled', async () => {
  fixture.apps = ['feed', 'draft-arena', 'events', 'rune-delve'];
  const view = render(profile());
  expect(await screen.findByText('17')).toBeVisible();
  expect(screen.getByText(/Quarterbacks/)).toBeVisible();
  expect(screen.queryByText(/Chinese food|Lunch|Events|Polls|READSHIFT/)).toBeNull();
  expect(screen.getByRole('switch', { name: 'Drafts' })).toBeVisible();
  expect(screen.getByRole('switch', { name: 'Background Music' })).toBeVisible();
  expect(fixture.requests.sort()).toEqual(['activity_feed', 'draft_results', 'profiles']);
  expect(fixture.filters).toContainEqual(['activity_feed', 'club_id', 'a']);
  expect(fixture.filters).toContainEqual(['draft_results', 'club_id', 'a']);
  fireEvent.change(screen.getByLabelText('Display Name'), { target: { value: 'Lex' } });
  fixture.apps = [];
  await act(async () => view.rerender(profile()));
  expect(screen.getByLabelText('Display Name')).toHaveValue('Lex');
  expect(screen.getByText('Lifetime 450 DH')).toBeVisible();
  expect(screen.getByRole('switch', { name: 'Announcements' })).toBeChecked();
  expect(screen.queryByText(/Draft|Quarterbacks|Rune|Background Music|Chat|Bracket|Birthday|Your Stats|Recent Activity/i)).toBeNull();
  expect(fixture.update).not.toHaveBeenCalled();
});

it('drops the previous club’s activity when switching and keeps enabled account controls', async () => {
  fixture.apps = ['feed', 'draft-arena', 'chat', 'readshift', 'birthdays-milestones'];
  const view = render(profile());
  expect(await screen.findByText(/Quarterbacks/)).toBeVisible();
  expect(screen.getByRole('switch', { name: 'Chat Messages' })).toBeVisible();
  expect(screen.getByText('Chat & Message Security')).toBeVisible();
  expect(screen.getByText('Birthday settings')).toBeVisible();
  expect(screen.getByText('READSHIFT')).toBeVisible();
  fixture.club = { id: 'b', name: 'Club B' };
  view.rerender(profile());
  expect(screen.queryByText(/Quarterbacks/)).toBeNull();
  expect(await screen.findByText(/Lunch/)).toBeVisible();
});
