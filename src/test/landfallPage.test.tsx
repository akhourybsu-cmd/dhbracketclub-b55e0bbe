import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import LandfallPage from '@/pages/LandfallPage';

const sandbox = vi.hoisted(() => ({
  member: 'member-a',
  club: 'club-a',
  enabled: true,
  visible: true,
  gate: vi.fn(),
  invoke: vi.fn(),
  getSession: vi.fn(),
  channel: vi.fn(),
  removeChannel: vi.fn(),
}));
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: sandbox.member && { id: sandbox.member } }),
}));
vi.mock('@/contexts/ClubContext', () => ({
  useClub: () => ({ club: sandbox.club && { id: sandbox.club }, isAppAdmin: true }),
}));
vi.mock('@/hooks/useClubAssets', () => ({
  useClubAssets: () => ({
    isInstalled: (slug: string) => slug === 'landfall' && sandbox.enabled,
    isVisible: (slug: string) => slug === 'landfall' && sandbox.visible,
  }),
}));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    rpc: sandbox.gate,
    functions: { invoke: sandbox.invoke },
    auth: { getSession: sandbox.getSession },
    channel: sandbox.channel,
    removeChannel: sandbox.removeChannel,
  },
}));

const screenForUser = () => (
  <MemoryRouter initialEntries={['/landfall']}>
    <Routes>
      <Route path="/landfall" element={<LandfallPage />} />
      <Route path="/dh-games" element={<span>Games library</span>} />
    </Routes>
  </MemoryRouter>
);

beforeEach(() => {
  vi.resetAllMocks();
  Object.assign(sandbox, { member: 'member-a', club: 'club-a', enabled: true, visible: true });
  sandbox.channel.mockImplementation(() => ({ on: () => ({ subscribe: () => ({}) }) }));
  sandbox.gate.mockResolvedValue({ data: true });
  sandbox.getSession.mockResolvedValue({ data: { session: { user: { id: 'member-a' } } } });
  sandbox.invoke.mockResolvedValue({ data: { u: 'member-a', state: {}, rev: 1 } });
});
afterEach(cleanup);

function message(frame: HTMLIFrameElement, origin = location.origin) {
  window.dispatchEvent(
    new MessageEvent('message', {
      source: frame.contentWindow,
      origin,
      data: {
        id: 1,
        type: 'landfall',
        rev: 0,
        member: 'other-member',
        club: 'other-club',
        economy: 1,
        requestId: 'request',
        order: { k: 'join' },
      },
    }),
  );
}

describe('Landfall access and frame', () => {
  it.each([{ enabled: false }, { visible: false }, { member: '' }, { club: '' }])(
    'does not mount the game for %j, even with an admin route bypass',
    async (flags) => {
      Object.assign(sandbox, flags);
      render(screenForUser());
      expect(await screen.findByText('Games library')).toBeVisible();
      expect(sandbox.gate).not.toHaveBeenCalled();
      expect(sandbox.channel).not.toHaveBeenCalled();
      expect(screen.queryByTitle('Landfall')).toBeNull();
    },
  );
  it('fails closed on an inactive catalog entry and lets a transport failure retry', async () => {
    sandbox.gate.mockRejectedValueOnce(Error('offline')).mockResolvedValueOnce({ data: false });
    render(screenForUser());
    const retry = await screen.findByText('Try again');
    expect(screen.getByRole('link', { name: /Back to DH Games/ })).toHaveAttribute('href', '/dh-games');
    fireEvent.click(retry);
    expect(await screen.findByText('Games library')).toBeVisible();
    expect(sandbox.gate).toHaveBeenCalledWith('landfall_access_v1', { p_club: 'club-a' });
    expect(sandbox.channel).not.toHaveBeenCalled();
  });
  it('offers only the shared map and drops the previous session when identity changes', async () => {
    const page = render(screenForUser());
    const frame = await screen.findByTitle('Landfall');
    expect(frame).not.toHaveAttribute('data-slot');
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByRole('main').children).toHaveLength(1);
    expect(screen.queryByRole('banner')).toBeNull();
    expect(screen.queryByRole('link')).toBeNull();
    sandbox.member = 'member-b';
    sandbox.club = 'club-b';
    sandbox.gate.mockResolvedValueOnce({ data: false });
    page.rerender(screenForUser());
    expect(screen.queryByTitle('Landfall')).toBeNull();
    expect(await screen.findByText('Games library')).toBeVisible();
    expect(sandbox.removeChannel).toHaveBeenCalledOnce();
    expect(sandbox.gate).toHaveBeenLastCalledWith('landfall_access_v1', { p_club: 'club-b' });
  });
  it('allows returning to the shelf before admission completes', async () => {
    sandbox.gate.mockReturnValueOnce(new Promise(() => {}));
    render(screenForUser());
    fireEvent.click(screen.getByRole('link', { name: /Back to DH Games/ }));
    expect(await screen.findByText('Games library')).toBeVisible();
    expect(sandbox.channel).not.toHaveBeenCalled();
  });
  it('only lets the current same-origin game exit and tears down the subscription', async () => {
    render(screenForUser());
    const frame = (await screen.findByTitle('Landfall')) as HTMLIFrameElement;
    const exit = (source: Window | null, origin = location.origin) => {
      act(() => {
        window.dispatchEvent(new MessageEvent('message', { source, origin, data: { type: 'landfall-exit' } }));
      });
    };
    exit(window);
    exit(frame.contentWindow, 'https://example.org');
    expect(screen.getByTitle('Landfall')).toBe(frame);
    exit(frame.contentWindow);
    expect(await screen.findByText('Games library')).toBeVisible();
    expect(sandbox.removeChannel).toHaveBeenCalledOnce();
    expect(sandbox.invoke).not.toHaveBeenCalled();
  });
  it('accepts messages only from the mounted frame and supplies host identity to the function', async () => {
    render(screenForUser());
    const frame = (await screen.findByTitle('Landfall')) as HTMLIFrameElement;
    message(frame, 'https://example.org');
    message(document.createElement('iframe'));
    expect(sandbox.getSession).not.toHaveBeenCalled();
    message(frame);
    await waitFor(() =>
      expect(sandbox.invoke).toHaveBeenCalledWith(
        'landfall',
        expect.objectContaining({
          body: { club: 'club-a', member: 'member-a', rev: 0, requestId: 'request', order: { k: 'join' } },
        }),
      ),
    );
    sandbox.invoke.mockResolvedValueOnce({ data: { blocked: true } });
    message(frame);
    expect(await screen.findByText('Games library')).toBeVisible();
    expect(sandbox.removeChannel).toHaveBeenCalledOnce();
  });
  it('ignores old race preferences and switch messages without replacing the shared map', async () => {
    const legacyKey = 'landfall-race:club-a:member-a';
    localStorage.setItem(legacyKey, '1');
    try {
      render(screenForUser());
      const frame = (await screen.findByTitle('Landfall')) as HTMLIFrameElement;
      act(() => {
        window.dispatchEvent(new MessageEvent('message', {
          source: frame.contentWindow,
          origin: location.origin,
          data: { type: 'landfall-switch', economy: 2 },
        }));
      });
      expect(screen.getByTitle('Landfall')).toBe(frame);
      expect(sandbox.invoke).not.toHaveBeenCalled();
      expect(sandbox.channel).toHaveBeenCalledOnce();
      message(frame);
      await waitFor(() => expect(sandbox.invoke).toHaveBeenCalledOnce());
      expect(sandbox.invoke.mock.calls[0][1].body).not.toHaveProperty('economy');
    } finally {
      localStorage.removeItem(legacyKey);
    }
  });
  it('rejects a successful snapshot bearing a different member identity', async () => {
    sandbox.invoke.mockResolvedValueOnce({ data: { state: {}, u: 'member-b', rev: 1 } });
    render(screenForUser());
    message((await screen.findByTitle('Landfall')) as HTMLIFrameElement);
    expect(await screen.findByText('Games library')).toBeVisible();
    expect(sandbox.removeChannel).toHaveBeenCalledOnce();
  });
  it('keeps the map mounted during a server interruption and restores the sync indicator', async () => {
    render(screenForUser());
    const frame = (await screen.findByTitle('Landfall')) as HTMLIFrameElement;
    const posted = vi.spyOn(frame.contentWindow!, 'postMessage');
    const expectStatus = async (label: string) => {
      await waitFor(() => expect(posted).toHaveBeenCalledWith({ type: 'landfall-status', label }, location.origin));
      posted.mockClear();
    };
    message(frame);
    await expectStatus('Periodic sync');
    sandbox.invoke.mockResolvedValueOnce({ data: { unavailable: true, error: 'Retry' } });
    message(frame);
    await expectStatus('Connecting…');
    expect(screen.getByTitle('Landfall')).toBe(frame);
    message(frame);
    await expectStatus('Periodic sync');
    expect(sandbox.removeChannel).not.toHaveBeenCalled();
  });
  it('removes the previous map when the authenticated account changes before an order', async () => {
    render(screenForUser());
    const frame = (await screen.findByTitle('Landfall')) as HTMLIFrameElement;
    sandbox.getSession.mockResolvedValueOnce({ data: { session: { user: { id: 'member-b' } } } });
    await act(async () => message(frame));
    expect(await screen.findByText('Games library')).toBeVisible();
    expect(sandbox.invoke).not.toHaveBeenCalled();
  });
});
