import { AuthRetryableFetchError } from '@supabase/supabase-js';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { attachVacancyBridge } from '@/lib/vacancyBridge';

const api = vi.hoisted(() => ({ getSession: vi.fn(), invoke: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { auth: { getSession: api.getSession }, functions: { invoke: api.invoke } },
}));

const origin = window.location.origin;
const frame = document.createElement('iframe');
const connected = vi.fn();
const exit = vi.fn();
let detach: () => void;

function request(source: Window, from = origin) {
  window.dispatchEvent(new MessageEvent('message', {
    source, origin: from, data: {source: 'vacancy-client', op: 'load', id: 'attempt'},
  }));
}
beforeEach(() => {
  vi.clearAllMocks();
  document.body.appendChild(frame);
  detach = attachVacancyBridge(frame, 'club-a', 'member-a', connected, exit);
});
afterEach(() => {
  detach();
  frame.remove();
  vi.restoreAllMocks();
});

it('a temporary session refresh outage preserves the in-game retry path', async () => {
  const reply = vi.spyOn(frame.contentWindow!, 'postMessage').mockImplementation(() => {});
  api.getSession.mockResolvedValueOnce({
    data: { session: null }, error: new AuthRetryableFetchError('Network offline', 0),
  });
  request(frame.contentWindow!);
  await vi.waitFor(() => expect(reply).toHaveBeenCalled());
  expect(reply).toHaveBeenCalledWith(expect.objectContaining({ id: 'attempt', code: 'unavailable' }), origin);
  expect(api.invoke).not.toHaveBeenCalled();
});

it('only the embedded game can confirm startup and a changed member still loses access', async () => {
  const reply = vi.spyOn(frame.contentWindow!, 'postMessage').mockImplementation(() => {});
  request(window);
  request(frame.contentWindow!, 'https://outside.example');
  expect(connected).not.toHaveBeenCalled();
  expect(api.getSession).not.toHaveBeenCalled();
  api.getSession.mockResolvedValueOnce({ data: { session: { user: { id: 'member-b' } } } });
  request(frame.contentWindow!);
  expect(connected).toHaveBeenCalledOnce();
  await vi.waitFor(() => expect(reply).toHaveBeenCalled());
  expect(reply).toHaveBeenCalledWith(expect.objectContaining({ id: 'attempt', code: 'sign_in' }), origin);
  expect(api.invoke).not.toHaveBeenCalled();
});

it('an expired gateway session requests sign-in even when the gateway omits the error code', async () => {
  const reply = vi.spyOn(frame.contentWindow!, 'postMessage').mockImplementation(() => {});
  api.getSession.mockResolvedValueOnce({ data: { session: { user: { id: 'member-a' } } } });
  api.invoke.mockResolvedValueOnce({
    error: { context: new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 }) },
  });
  request(frame.contentWindow!);
  await vi.waitFor(() => expect(reply).toHaveBeenCalled());
  expect(reply).toHaveBeenCalledWith(expect.objectContaining({ code: 'sign_in', error: expect.stringMatching(/Sign in/) }), origin);
});

it('only accepts navigation from the current same-origin Vacancy frame without touching colony state', () => {
  const leave = (source: Window, from = origin, client = 'vacancy-client') =>
    window.dispatchEvent(new MessageEvent('message', { source, origin: from, data: { source: client, op: 'exit' } }));
  leave(window);
  leave(frame.contentWindow!, 'https://outside.example');
  leave(frame.contentWindow!, origin, 'other-client');
  expect(exit).not.toHaveBeenCalled();
  leave(frame.contentWindow!);
  expect(exit).toHaveBeenCalledOnce();
  expect(connected).not.toHaveBeenCalled();
  expect(api.getSession).not.toHaveBeenCalled();
  expect(api.invoke).not.toHaveBeenCalled();
});
