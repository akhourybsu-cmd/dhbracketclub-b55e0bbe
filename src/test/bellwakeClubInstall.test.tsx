import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import ClubSettingsPage from '@/pages/ClubSettingsPage';
import ClubAssetsPage from '@/pages/ClubAssetsPage';
import DHPocketPage from '@/pages/DHPocketPage';
import { BELLWAKE } from '@/lib/arcade/bellwakeDefinition';

const session = vi.hoisted(() => ({
  club: { id: 'first', name: 'First club', accent_color: '152 72% 46%' },
  owner: true,
  identities: { owner: { id: 'owner' }, member: { id: 'member' } },
  request: vi.fn<typeof fetch>(),
}));
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: session.owner ? session.identities.owner : session.identities.member, loading: false }),
}));
vi.mock('@/contexts/ClubContext', () => ({
  useClub: () => ({ club: session.club, isClubAdmin: session.owner, loading: false }),
}));
vi.mock('@/integrations/supabase/client', async () => {
  const { createClient } = await import('@supabase/supabase-js');
  return { supabase: createClient('https://club-fixture.invalid', 'fixture-key', {
    global: { fetch: session.request },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  }) };
});

const asset = {
  id: 'cartridge', slug: BELLWAKE.key, name: BELLWAKE.name, category: 'games', placement_area: 'games',
  short_description: BELLWAKE.shortDescription, full_description: BELLWAKE.shortDescription, icon_name: 'BellRing',
  is_active: true, is_premium: false, requires_configuration: false, default_configuration_json: {},
};
type Install = { id: string; club_id: string; asset_id: string; installed_by: string; enabled: boolean; visible_to_members: boolean };

// Keep the real asset hook, PostgREST request serialization, install control and shelf. Only
// the transport is local, so leaving Settings and opening Pocket rereads persistent club rows.
function installTransport() {
  const rows = new Map<string, Install>();
  session.request.mockImplementation(async (input, init) => {
    const url = new URL(String(input));
    const table = url.pathname.split('/').pop();
    const verb = init?.method ?? 'GET';
    if (table === 'platform_assets') return Response.json([asset]);
    if (table === 'club_installed_assets') {
      if (verb === 'GET') {
        const club = url.searchParams.get('club_id');
        const installs = [...rows.values()].filter(row => club === `eq.${row.club_id}`);
        return Response.json(installs.map(row => ({ ...row, asset })));
      }
      if (verb === 'POST') {
        const install = JSON.parse(String(init?.body));
        const row = { ...install, id: `installed-${install.club_id}` };
        rows.set(row.id, row);
        return Response.json({ ...row, asset });
      }
      const id = url.searchParams.get('id')?.slice(3) ?? '';
      if (!rows.has(id)) throw new Error('Missing installation');
      if (verb === 'PATCH') Object.assign(rows.get(id)!, JSON.parse(String(init?.body)));
      else if (verb === 'DELETE') rows.delete(id);
      else throw new Error(`Unexpected installation verb ${verb}`);
      return new Response(null, { status: 204 });
    }
    // The settings overview also loads unrelated optional plugins and the club roster.
    if (table === 'get_club_password') return Response.json(null);
    return Response.json([]);
  });
  return rows;
}

async function open(path: string, owner: boolean, clubId = 'first') {
  cleanup();
  session.club = { ...session.club, id: clubId };
  session.owner = owner;
  render(<MemoryRouter initialEntries={[path]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
    <Routes>
      <Route path="/club/settings" element={<ClubSettingsPage />} />
      <Route path="/club/assets" element={<ClubAssetsPage />} />
      <Route path="/dh-pocket" element={<DHPocketPage />} />
    </Routes>
  </MemoryRouter>);
  await act(() => vi.advanceTimersByTimeAsync(1650));
}

async function click(element: HTMLElement) {
  fireEvent.click(element);
  await act(() => vi.advanceTimersByTimeAsync(0));
}

afterEach(() => { cleanup(); vi.useRealTimers(); });

it('lets the owner add Bellwake to one club and enforces its installation, visibility and enable controls on the shelf', async () => {
  vi.useFakeTimers();
  const rows = installTransport();
  await open('/dh-pocket', false);
  expect(screen.getByText('No cartridges installed')).toBeVisible();

  await open('/club/settings', true);
  await click(screen.getByRole('link', { name: /Browse Asset Library/ }));
  expect(screen.getByRole('heading', { name: 'Bellwake' })).toBeInTheDocument();
  await click(screen.getByRole('button', { name: 'Preview Bellwake' }));
  expect(rows.size).toBe(0);
  await click(screen.getByRole('button', { name: 'Add to Club' }));
  expect(screen.getByRole('status')).toHaveTextContent('Bellwake is ready');
  expect(rows.get('installed-first')).toMatchObject({ club_id: 'first', asset_id: asset.id, installed_by: 'owner', enabled: true, visible_to_members: true });
  expect(screen.getByRole('link', { name: 'Play Bellwake' })).toHaveAttribute('href', BELLWAKE.route);
  await open('/dh-pocket', false);
  expect(screen.getByRole('button', { name: 'Play Bellwake' })).toBeVisible();
  await open('/dh-pocket', false, 'second');
  expect(screen.getByText('No cartridges installed')).toBeVisible();

  await open('/club/assets', true);
  await click(screen.getByRole('button', { name: 'Manage Bellwake' }));
  await click(screen.getByRole('button', { name: 'Hide from members' }));
  await open(BELLWAKE.route, false);
  expect(screen.getByText('No cartridges installed')).toBeVisible();
  await open('/dh-pocket', true);
  expect(screen.getByRole('button', { name: 'Play Bellwake' })).toBeVisible();

  await open('/club/assets', true);
  await click(screen.getByRole('button', { name: 'Manage Bellwake' }));
  await click(screen.getByRole('button', { name: 'Disable' }));
  expect(screen.queryByRole('link', { name: 'Play Bellwake' })).toBeNull();
  await open(BELLWAKE.route, true);
  expect(screen.getByText('No cartridges installed')).toBeVisible();

  await open('/club/assets', true);
  await click(screen.getByRole('button', { name: 'Manage Bellwake' }));
  await click(screen.getByTitle('Remove from club'));
  expect(rows.size).toBe(1);
  await click(screen.getByRole('button', { name: 'Remove app' }));
  expect(rows.size).toBe(0);
  await open('/dh-pocket', true);
  expect(screen.getByText('No cartridges installed')).toBeVisible();
});

it('keeps a failed installation on the preview and never celebrates an optimistic write', async () => {
  vi.useFakeTimers();
  const rows = installTransport();
  await open('/club/assets?view=available', true);
  await click(screen.getByRole('button', { name: 'Preview Bellwake' }));
  let finish: (response: Response) => void;
  session.request.mockImplementationOnce(() => new Promise<Response>(resolve => { finish = resolve; }));
  await click(screen.getByRole('button', { name: 'Add to Club' }));
  expect(screen.getByRole('button', { name: 'Installing…' })).toBeDisabled();
  expect(screen.queryByText('Bellwake is ready')).toBeNull();
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    await act(async () => {
      finish(Response.json({ message: 'Denied' }, { status: 403 }));
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(rows.size).toBe(0);
    expect(screen.getByRole('alert')).toHaveTextContent('Couldn’t confirm');
    expect(screen.queryByText('Bellwake is ready')).toBeNull();
    await click(screen.getByRole('button', { name: 'Add to Club' }));
    expect(rows.size).toBe(1);
    expect(screen.getByText('Bellwake is ready')).toBeVisible();
  } finally { error.mockRestore(); }
});

it('never advertises a hidden app as ready, including on a stale enable attempt', async () => {
  vi.useFakeTimers();
  const rows = installTransport();
  rows.set('old', { id: 'old', asset_id: asset.id, club_id: 'first', enabled: false, visible_to_members: false, installed_by: 'owner' });
  await open('/club/assets?view=installed', true);
  await click(screen.getByRole('button', { name: 'Manage Bellwake' }));
  session.request.mockResolvedValueOnce(new Response(null, { status: 204, headers: { 'content-range': '*/0' } }));
  await click(screen.getByRole('button', { name: 'Enable' }));
  expect(screen.getByRole('alert')).toBeVisible();
  expect(screen.getByRole('button', { name: 'Enable' })).toBeEnabled();
  await click(screen.getByRole('button', { name: 'Enable' }));
  expect(screen.getByText('Bellwake is enabled')).toBeVisible();
  expect(screen.queryByRole('link', { name: 'Play Bellwake' })).toBeNull();
  await click(screen.getByRole('button', { name: 'Manage' }));
  await click(screen.getByRole('button', { name: 'Show to members' }));
  expect(screen.getByText('Bellwake is ready')).toBeVisible();
  expect(screen.getByRole('link', { name: 'Play Bellwake' })).toHaveAttribute('href', BELLWAKE.route);
});
