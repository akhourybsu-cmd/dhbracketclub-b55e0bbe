import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { MessageReportsPanel } from '@/components/chat/MessageReportsPanel';

const backend = vi.hoisted(() => ({
  request: vi.fn<typeof fetch>(),
  channel: { on: vi.fn().mockReturnThis(), subscribe: vi.fn().mockReturnThis() },
  removeChannel: vi.fn(),
}));

// Keep PostgREST request serialization, but never open a network connection.
vi.mock('@/integrations/supabase/client', async () => {
  const { createClient } = await import('@supabase/supabase-js');
  const client = createClient('https://reports.invalid', 'fixture', {
    global: { fetch: backend.request },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return { supabase: Object.assign(client, {
    channel: () => backend.channel,
    removeChannel: backend.removeChannel,
  }) };
});

const report = {
  id: 'report-1', message_id: 'message-1', reporter_id: 'reporter',
  reason: 'Repeated promotion', created_at: '2026-01-11T12:00:00Z',
  message: { content: 'Visit the shop', user_id: 'author', club_id: 'north' },
};

function openPanel() {
  return render(<MessageReportsPanel clubId="north" reviewerId="moderator" />);
}

beforeEach(() => {
  let pending = true;
  backend.request.mockImplementation(async (input, init) => {
    const table = new URL(String(input)).pathname.split('/').pop();
    if (table === 'profiles') return Response.json([
      { id: 'author', display_name: 'Jordan Park' },
      { id: 'reporter', display_name: 'Casey Lake' },
    ]);
    if (table !== 'message_reports') throw new Error('Unexpected table');
    if (init?.method === 'PATCH') {
      pending = false;
      return Response.json({ id: report.id });
    }
    return Response.json(pending ? [report] : []);
  });
});

afterEach(() => { cleanup(); vi.clearAllMocks(); });

it('loads only pending reports for the active club and looks up both names', async () => {
  const view = openPanel();
  await screen.findByRole('button', { name: 'Reviewed' });
  expect(view.container).toHaveTextContent('Casey Lake');
  expect(view.container).toHaveTextContent('Jordan Park');
  expect(view.container).toHaveTextContent(report.reason);
  expect(view.container).toHaveTextContent(report.message.content);

  const [reports, profiles] = backend.request.mock.calls.map(([input]) => new URL(String(input)));
  expect(reports.pathname).toMatch(/\/message_reports$/);
  expect(reports.searchParams.get('select')).toContain('message:messages!inner(content,user_id,club_id)');
  expect(reports.searchParams.get('message.club_id')).toBe('eq.north');
  expect(reports.searchParams.get('status')).toBe('eq.pending');
  expect(profiles.pathname).toMatch(/\/profiles$/);
  expect(profiles.searchParams.get('id')).toMatch(/^in\.\((author,reporter|reporter,author)\)$/);
  view.unmount();
  expect(backend.removeChannel).toHaveBeenCalledWith(backend.channel);
});

it('shows a read failure instead of an empty queue and lets the reviewer refresh', async () => {
  backend.request.mockResolvedValueOnce(Response.json({ message: 'Forbidden' }, { status: 403 }));
  openPanel();
  expect(await screen.findByRole('alert')).toBeInTheDocument();
  expect(screen.queryByText(/no pending reports/i)).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
  await screen.findByRole('button', { name: 'Dismiss' });
  expect(screen.queryByRole('alert')).toBeNull();
});

it.each([
  ['Reviewed', 'reviewed', 403],
  ['Dismiss', 'dismissed', 406],
] as const)('keeps the row after a failed %s action and records the reviewer on retry', async (action, status, failure) => {
  const view = openPanel();
  const button = () => screen.getByRole('button', { name: action });
  await screen.findByRole('button', { name: action });
  backend.request.mockResolvedValueOnce(Response.json({ message: 'Update failed' }, { status: failure }));
  fireEvent.click(button());
  await waitFor(() => {
    expect(backend.request.mock.calls.some(([, init]) => init?.method === 'PATCH')).toBe(true);
    expect(button()).toBeEnabled();
  });
  expect(view.container).toHaveTextContent(report.reason);
  fireEvent.click(button());
  await waitFor(() => expect(view.container).not.toHaveTextContent(report.reason));
  const writes = backend.request.mock.calls.filter(([, init]) => init?.method === 'PATCH');
  expect(writes).toHaveLength(2);
  for (const [input, init] of writes) {
    const url = new URL(String(input));
    expect(url.pathname).toMatch(/\/message_reports$/);
    expect(url.searchParams.get('id')).toBe('eq.report-1');
    expect(url.searchParams.get('status')).toBe('eq.pending');
    expect(url.searchParams.get('select')).toBe('id');
    expect(new Headers(init.headers).get('accept')).toBe('application/vnd.pgrst.object+json');
    expect(JSON.parse(String(init.body))).toMatchObject({ status, reviewed_by: 'moderator' });
  }
});
