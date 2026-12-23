import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { setupLink } from '@/components/clubAssets/catalog';
import ClubSettingsPage from '@/pages/ClubSettingsPage';
import AiUsageReportPage from '@/pages/AiUsageReportPage';

const session = vi.hoisted(() => ({
  club: { id: 'north', name: 'North Club', accent_color: '152 72% 46%' },
  admin: true,
  appAdmin: true,
  enabled: new Set<string>(),
  request: vi.fn<typeof fetch>(),
  refresh: vi.fn(),
  failed: false,
  retryApps: vi.fn(),
}));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'alex' } }) }));
vi.mock('@/contexts/ClubContext', () => ({
  useClub: () => ({ club: session.club, isClubAdmin: session.admin, isAppAdmin: session.appAdmin, refresh: session.refresh }),
}));
vi.mock('@/hooks/useClubAssets', () => ({
  useClubAssets: () => ({
    isInstalled: (slug: string) => session.enabled.has(slug),
    installedAssets: ['chat', 'birthdays-milestones', 'narrative-rpg', 'workout-competition']
      .map(slug => ({ asset: { slug }, enabled: session.enabled.has(slug) })),
    installedAssetsFailed: session.failed,
    refresh: session.retryApps,
  }),
}));
// A disabled panel must stay unmounted, even if its child hooks normally run before returning null.
vi.mock('@/components/chat/MessageReportsPanel', () => ({ MessageReportsPanel: () => <div>Reports panel</div> }));
vi.mock('@/components/celebrations/CelebrationSettingsPanel', () => ({ CelebrationSettingsPanel: () => <div>Birthday panel</div> }));
vi.mock('@/components/narrative/NarrativeApprovalsPanel', () => ({ NarrativeApprovalsPanel: () => <div>Approvals panel</div> }));
vi.mock('@/integrations/supabase/client', async () => {
  const { createClient } = await import('@supabase/supabase-js');
  return { supabase: createClient('https://settings.invalid', 'fixture', {
    global: { fetch: session.request },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  }) };
});

function Fixture({ search }: { search: string }) {
  return (
    <MemoryRouter initialEntries={[`/club/settings${search}`]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Routes>
        <Route path="/club/settings" element={<><Location /><ClubSettingsPage /></>} />
        <Route path="/profile" element={<p>Member profile</p>} />
      </Routes>
    </MemoryRouter>
  );
}

function Location() {
  return <output>{useLocation().search}</output>;
}

function selectTab(name: string) {
  fireEvent.mouseDown(screen.getByRole('tab', { name }), { button: 0 });
  expect(screen.getByRole('tabpanel', { name })).toBeVisible();
}

const denied = () => Response.json({ message: 'Denied' }, { status: 403 });

beforeEach(() => {
  session.admin = true;
  session.appAdmin = true;
  session.club = { ...session.club, id: 'north', name: 'North Club' };
  session.enabled.clear();
  session.failed = false;
  session.request.mockImplementation(async input => {
    const table = new URL(String(input)).pathname.split('/').pop();
    if (table === 'get_club_password') return Response.json('north-password');
    if (table === 'clubs') return Response.json({ id: 'north', password_visible: true });
    if (table === 'club_members') return Response.json([{ id: '1', user_id: 'alex', role: 'admin', joined_at: '2026-01-01' }]);
    if (table === 'profiles') return Response.json([{ id: 'alex', display_name: 'Alex Green' }]);
    if (table === 'invite_codes') return Response.json([{ id: 'inv', code: 'NORTH-SKY', is_active: true }]);
    return Response.json([]);
  });
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

it('redirects a non-admin before any password or roster request', () => {
  session.admin = false;
  render(<Fixture search="?tab=access" />);
  expect(screen.getByText('Member profile')).toBeVisible();
  expect(session.request).not.toHaveBeenCalled();
});

it('falls back to General, preserves unsaved identity edits across tabs, and writes to the active club', async () => {
  render(<Fixture search="?tab=unknown&keep=1" />);
  expect(screen.getByRole('tab', { name: 'General' })).toHaveAttribute('aria-selected', 'true');
  expect(screen.getByRole('link', { name: 'Browse Asset Library' })).toHaveAttribute('href', '/club/assets');
  expect(session.request).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText('Club name'), { target: { value: '  Riverside  ' } });
  fireEvent.click(screen.getByLabelText('Coral'));
  selectTab('Members');
  expect(screen.getByText('?tab=members&keep=1')).toBeVisible();
  await screen.findByText('Alex Green');
  selectTab('General');
  expect(screen.getByLabelText('Coral')).toBeChecked();
  fireEvent.click(screen.getByRole('button', { name: 'Save settings' }));
  await waitFor(() => expect(session.refresh).toHaveBeenCalledOnce());
  const [url, init] = session.request.mock.calls.find(([, init]) => init?.method === 'PATCH')!;
  expect(new URL(String(url)).searchParams.get('id')).toBe('eq.north');
  expect(JSON.parse(String(init.body))).toEqual({ name: 'Riverside', accent_color: '14 90% 60%' });
});

it.each([
  ['chat', 'Message reports'],
  ['birthdays-milestones', 'Celebration settings'],
  ['narrative-rpg', 'Campaign approvals'],
])('opens the matching settings panel from the %s library shortcut', async (slug, name) => {
  session.enabled = new Set(['chat', 'birthdays-milestones', 'narrative-rpg']);
  const url = new URL(setupLink(slug, { isAppAdmin: true, isPlatformOwner: false })!.to, 'https://settings.invalid');
  render(<Fixture search={url.search} />);
  expect(screen.getByRole('region', { name })).toHaveFocus();
  selectTab('General');
  selectTab('Apps');
  expect(screen.getByRole('tab', { name: 'Apps' })).toHaveFocus();
  await waitFor(() => expect(screen.getByRole('switch', { name: 'Toggle AI features' })).toBeEnabled());
});

it('keeps the moderation queue out of club-only admin settings even on a direct link', async () => {
  session.enabled.add('chat');
  session.appAdmin = false;
  render(<Fixture search="?tab=apps&tool=chat" />);
  expect(screen.queryByText('Reports panel')).toBeNull();
  await waitFor(() => expect(screen.getByRole('switch', { name: 'Toggle AI features' })).toBeEnabled());
});

it('deep links to Apps, gates optional panels on enabled installs, and recovers from an app lookup error', async () => {
  session.enabled.add('chat');
  const view = render(<Fixture search="?tab=apps" />);
  expect(screen.getByRole('tabpanel', { name: 'Apps' })).toBeVisible();
  expect(screen.getByRole('link', { name: /Manage installed apps/ })).toHaveAttribute('href', '/club/assets?view=installed');
  expect(screen.getByRole('link', { name: /usage report/ })).toHaveAttribute('href', '/club/ai-usage');
  expect(screen.getByText('Reports panel')).toBeVisible();
  expect(screen.queryByText('Birthday panel')).toBeNull();
  expect(screen.queryByText('Approvals panel')).toBeNull();
  expect(screen.queryByText('FORGE')).toBeNull();
  session.failed = true;
  view.rerender(<Fixture search="?tab=apps" />);
  expect(screen.queryByText('Reports panel')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(session.retryApps).toHaveBeenCalledOnce();
  session.failed = false;
  session.enabled = new Set(['narrative-rpg', 'birthdays-milestones', 'workout-competition']);
  view.rerender(<Fixture search="?tab=apps" />);
  expect(screen.getByText('Approvals panel')).toBeVisible();
  expect(screen.getByText('Birthday panel')).toBeVisible();
  expect(screen.getByRole('link', { name: /FORGE/ })).toHaveAttribute('href', '/workouts/admin');
  await waitFor(() => expect(screen.getByRole('switch', { name: 'Toggle AI features' })).toBeEnabled());
});

it('retries a failed roster, filters members, and opens the access tab from Invite', async () => {
  session.request.mockResolvedValueOnce(denied());
  render(<Fixture search="?tab=members" />);
  fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
  await screen.findByText('Alex Green');
  expect(screen.getByText('Admin')).toBeVisible();
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Taylor' } });
  expect(screen.getByText(/No members match/)).toBeVisible();
  fireEvent.click(screen.getByRole('link', { name: 'Invite' }));
  expect(screen.getByRole('tab', { name: 'Access' })).toHaveFocus();
  expect(await screen.findByLabelText('Club password')).toHaveAttribute('type', 'password');
  expect(screen.getByText('NORTH-SKY')).toBeVisible();
});

it('masks password drafts on return and rolls back failed visibility and scoped code changes', async () => {
  render(<Fixture search="?tab=access" />);
  await screen.findByLabelText('Club password');
  fireEvent.click(screen.getByRole('button', { name: 'Show password' }));
  fireEvent.change(screen.getByLabelText('Club password'), { target: { value: 'draft-password' } });
  selectTab('General');
  expect(screen.queryByLabelText('Club password')).toBeNull();
  selectTab('Access');
  expect(await screen.findByLabelText('Club password')).toHaveValue('draft-password');
  expect(screen.getByLabelText('Club password')).toHaveAttribute('type', 'password');
  session.request.mockResolvedValueOnce(denied());
  const visibility = screen.getByRole('switch', { name: 'Visible to members' });
  fireEvent.click(visibility);
  await waitFor(() => expect(visibility).toBeChecked());
  const code = screen.getByRole('button', { name: 'Active code NORTH-SKY' });
  session.request.mockResolvedValueOnce(denied());
  fireEvent.click(code);
  await waitFor(() => expect(code).toHaveAttribute('aria-pressed', 'true'));
  const [url] = session.request.mock.calls.at(-1)!;
  expect(new URL(String(url)).searchParams.get('club_id')).toBe('eq.north');
  expect(new URL(String(url)).searchParams.get('id')).toBe('eq.inv');
});

it('ignores a delayed password read from a different club', async () => {
  let resolveFirst: (value: Response) => void;
  const first = new Promise<Response>(resolve => { resolveFirst = resolve; });
  session.request.mockImplementationOnce(() => first);
  const view = render(<Fixture search="?tab=access" />);
  await screen.findByText('NORTH-SKY');
  session.club = { ...session.club, id: 'south', name: 'South Club' };
  session.request.mockResolvedValueOnce(Response.json('south-password'));
  view.rerender(<Fixture search="?tab=access" />);
  expect(await screen.findByLabelText('Club password')).toHaveValue('south-password');
  await act(async () => resolveFirst(Response.json('north-password')));
  expect(screen.getByLabelText('Club password')).toHaveValue('south-password');
});

it('returns to Apps from AI usage and ignores the prior period when it resolves late', async () => {
  let resolveFirst: (value: Response) => void;
  const first = new Promise<Response>(resolve => { resolveFirst = resolve; });
  session.request.mockImplementationOnce(() => first);
  session.request.mockResolvedValueOnce(Response.json({ scope: 'global', totals: { calls: 17 } }));
  render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><AiUsageReportPage /></MemoryRouter>);
  await waitFor(() => expect(session.request).toHaveBeenCalledOnce());
  fireEvent.click(screen.getByRole('button', { name: '7 days' }));
  expect(await screen.findByText('17')).toBeVisible();
  expect(screen.getByRole('link', { name: 'Club Settings' })).toHaveAttribute('href', '/club/settings?tab=apps');
  expect(screen.getByText(/All clubs/)).toBeVisible();
  await act(async () => resolveFirst(Response.json({ scope: 'club', totals: { calls: 88 } })));
  expect(screen.queryByText('88')).toBeNull();
  expect(screen.getByText('17')).toBeVisible();
});
