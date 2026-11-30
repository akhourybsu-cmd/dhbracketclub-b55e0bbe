import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CommissionerWorkspace } from '@/components/draft/commissioner/CommissionerWorkspace';
import { commissionerFixture } from './fixtures/commissionerWorkspace';

const wire = vi.hoisted(() => ({ fetch: vi.fn(), mutate: vi.fn(), from: vi.fn() }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'a' } }) }));
vi.mock('@/contexts/ClubContext', () => ({ useClub: () => ({ club: { id: 'club-1', name: 'Club' } }) }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: wire.from, rpc: vi.fn() } }));
vi.mock('@/lib/draft/commissioner', async () => ({
  ...await vi.importActual<typeof import('@/lib/draft/commissioner')>('@/lib/draft/commissioner'),
  fetchCommissionerWorkspace: wire.fetch, mutateCommissioner: wire.mutate,
}));
const newest = Array.from({ length: 13 }, (_, i) => ({
  id: (90-i).toString(), topic: `Draft ${i+1}`, created_at: '2026-11-30T12:00:00Z', status: 'setup',
}));
function candidatePage(rows: typeof newest | null) {
  const query = {
    select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), is: vi.fn().mockReturnThis(), ilike: vi.fn().mockReturnThis(),
    or: vi.fn().mockReturnThis(), order: vi.fn().mockReturnThis(), limit: vi.fn().mockReturnThis(),
    abortSignal: vi.fn().mockResolvedValue(rows ? { data: rows, error: null } : { data: null, error: { message: 'offline' } }),
  };
  wire.from.mockReturnValueOnce(query);
  return query;
}
function fixture(slots = 4) {
  const data = commissionerFixture();
  data.season.regular_season_drafts = slots;
  wire.fetch.mockResolvedValue(data);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><MemoryRouter>
    <CommissionerWorkspace seasonId="s1" />
  </MemoryRouter></QueryClientProvider>);
  return data;
}
beforeEach(() => vi.resetAllMocks());
afterEach(cleanup);
describe('Adding club drafts to a season', () => {
  it('reads only upon opening Season tools with space, recovers read errors, and confirms an eligible draft once', async () => {
    const failure = candidatePage(null);
    const retry = candidatePage([newest[0]]);
    candidatePage([newest[1]]);
    const data = fixture(5);
    await screen.findByRole('heading', { name: 'Season at a glance' });
    expect(wire.from).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('tab', { name: 'Season tools' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t load available drafts');
    expect(screen.queryByText(/No unassigned/)).not.toBeInTheDocument();
    expect(failure.eq).toHaveBeenCalledWith('club_id', 'club-1');
    expect(failure.eq).toHaveBeenCalledWith('is_live', false);
    expect(failure.select).toHaveBeenCalledWith(expect.stringContaining('assigned:draft_season_entries()'));
    expect(failure.is).toHaveBeenCalledWith('assigned', null);
    fireEvent.click(screen.getByRole('button', { name: 'Retry drafts' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Add Draft 1 to season' }));
    expect(retry.abortSignal).toHaveBeenCalled();
    const dialog = await screen.findByRole('dialog', { name: 'Add draft to season' });
    expect(wire.mutate).not.toHaveBeenCalled();
    const updated = {...data, entries: [...data.entries, {...data.entries[0], id: 'new', draft_id: newest[0].id, week_number: 4}]};
    wire.fetch.mockResolvedValue(updated);
    wire.mutate.mockResolvedValue({ ok: true, record: { week_number: 4 }, audit_id: 'ledger' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirm addition' }));
    expect(await screen.findByText('4 of 5 slots filled')).toBeVisible();
    expect(await screen.findByRole('button', {name: 'Add Draft 2 to season'})).toBeVisible();
    expect(screen.queryByRole('button', {name: 'Add Draft 1 to season'})).not.toBeInTheDocument();
    expect(wire.mutate).toHaveBeenCalledTimes(1);
    expect(wire.mutate.mock.calls[0].slice(0,3)).toEqual(['s1','add_draft',{draft_id:newest[0].id}]);
    expect(wire.from).toHaveBeenCalledTimes(3);
  });

  it('uses the date and ID of the last displayed row when paging, and resets the cursor when searching', async () => {
    const first = candidatePage(newest);
    const next = candidatePage([{...newest[12], topic: 'Older lineup'}]);
    const search = candidatePage([]);
    fixture();
    fireEvent.click(await screen.findByRole('tab', { name: 'Season tools' }));
    fireEvent.click(await screen.findByRole('button', { name: 'More drafts' }));
    expect(await screen.findByRole('button', { name: 'Add Older lineup to season' })).toBeVisible();
    expect(first.order.mock.calls).toEqual([['created_at',{ascending:false}],['id',{ascending:false}]]);
    expect(first.limit).toHaveBeenCalledWith(13);
    const after = newest[11];
    expect(next.or).toHaveBeenCalledWith(`created_at.lt.${after.created_at},and(created_at.eq.${after.created_at},id.lt.${after.id})`);
    const form = screen.getByRole('search', {name: 'Available drafts'});
    fireEvent.change(within(form).getByRole('searchbox'), { target: { value: 'Films' } });
    fireEvent.submit(form);
    expect(await screen.findByText('No available drafts match this topic.')).toBeVisible();
    expect(search.ilike).toHaveBeenCalledWith('topic', '%Films%');
    expect(search.or).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Previous drafts' })).not.toBeInTheDocument();
  });

  it('shows filled membership without querying available drafts', async () => {
    fixture(3);
    fireEvent.click(await screen.findByRole('tab', { name: 'Season tools' }));
    expect(await screen.findByText('3 of 3 slots filled')).toBeVisible();
    await waitFor(() => expect(wire.fetch).toHaveBeenCalledTimes(1));
    expect(wire.from).not.toHaveBeenCalled();
  });
});
