import { it, expect, describe, vi, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import MediaListsPage from '@/pages/MediaListsPage';
import { formatScore, keyOf, matches, parseScore, ranked, starters, type Entry } from '@/features/mediaLists/model';
import { APP_NAV_SECTIONS, getRouteTitle, isGameShellRoute } from '@/lib/appNavigation';
import { canDiscoverAsset } from '@/types/assets';
import { getOnboarding } from '@/lib/onboarding/registry';
import { getEntries } from '@/features/mediaLists/api';

const { rpc, invoke } = vi.hoisted(() => ({ rpc: vi.fn(), invoke: vi.fn() }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'me' } }) }));
vi.mock('@/contexts/ClubContext', () => ({ useClub: () => ({ club: { id: 'home', name: 'Test club' } }) }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc, functions: { invoke } } }));
const entry = (i: number, score = 76, who = 'me'): Entry => ({
  ...starters[i], entry_id: String(i), user_id: who, display_name: who, avatar_url: null, score,
  review: 'A club review', updated_at: '2026-01-01T00:00:00Z',
});
function launch(rows: Entry[]) {
  rpc.mockResolvedValue({ data: rows, error: null });
  render(<QueryClientProvider client={new QueryClient()}><MediaListsPage /></QueryClientProvider>);
}
afterEach(() => { cleanup(); vi.resetAllMocks(); });
describe('Everlist', () => {
  it('has a visible-only social entry alongside the existing Rankings route', () => {
    const club = APP_NAV_SECTIONS.find(s => s.label === 'Club life');
    expect(club.items.map(i => i.path)).toEqual(expect.arrayContaining(['/media-lists', '/rankings']));
    expect(getRouteTitle('/media-lists')).toBe('Everlist');
    expect(getOnboarding('media-lists').primaryCta.route).toBe('/media-lists');
    expect(isGameShellRoute('/media-lists')).toBe(false);
    expect(canDiscoverAsset('media-lists', false, true)).toBe(false);
  });
  it('stores tenths including both ends and rejects rounding, blanks or exponents', () => {
    for (let i = 0; i <= 100; i++) expect(parseScore(formatScore(i))).toBe(i);
    expect(parseScore('9,2')).toBe(92);
    for (const s of ['10.1', '9.99', '-1', '', 'abc', '1e1', '   ']) expect(parseScore(s)).toBeNull();
  });
  it('uses competition ranks and reorders after a score edit', () => {
    const entries = [entry(0, 0), entry(1), entry(2)];
    expect(ranked(entries).map(e => e.rank)).toEqual([1, 1, 3]);
    entries[0].score = 100;
    expect(ranked(entries).map(e => e.rank)).toEqual([1, 2, 2]);
    expect(ranked(entries)[0].entry_id).toBe('0');
  });
  it('keeps verified editions distinct and deduplicates an overlapping live search', () => {
    const first = starters[0];
    const other = { ...first, external_id: 'tt9999999' };
    const results = matches(first.category, first.title, [first, other, other], [first]);
    expect(results.filter(r => keyOf(r) === keyOf(first))).toHaveLength(1);
    expect(results.filter(r => keyOf(r) === keyOf(other))).toHaveLength(1);
    expect(results.every(s => s.category === first.category)).toBe(true);
  });
  it('uses the last entry as a cursor for larger clubs', async () => {
    rpc.mockResolvedValueOnce({ data: Array.from({length:250}, (_,i) => ({entry_id:String(i)})) })
      .mockResolvedValueOnce({ data: [entry(0)] });
    expect(await getEntries('here')).toHaveLength(251);
    expect(rpc).toHaveBeenLastCalledWith('media_lists_entries', {p_club_id:'here', p_after:'249'});
  });
  it('opens another member’s reviews without exposing an edit or removal action', async () => {
    launch([entry(0, 91, 'Ana')]);
    fireEvent.click(await screen.findByRole('button', {name:'People'}));
    fireEvent.click(await screen.findByText('Ana'));
    fireEvent.click(await screen.findByText(starters[0].title));
    const panel = within(screen.getByRole('dialog'));
    expect(panel.getByText('A club review')).toBeVisible();
    expect(panel.queryByText('Edit pick')).toBeNull();
    fireEvent.click(panel.getByText('Rate this pick'));
    expect(panel.getByLabelText('Review')).toHaveValue('');
    expect(panel.queryByText('Remove')).toBeNull();
  });
  it('jumps from reviews to a personal comparison, keeping rank and a zero score', async () => {
    launch([entry(0, 0), { ...entry(0, 67, 'Ana'), entry_id: 'ana0' }, entry(1, 98, 'Ana')]);
    fireEvent.click(await screen.findByText(starters[0].title));
    fireEvent.click(screen.getByRole('button', { name: 'Open Ana’s list' }));
    fireEvent.click(screen.getByRole('button', { name: /Both rated/ }));
    expect(screen.getByText('You 0.0')).toBeVisible();
    expect(screen.getByText('#2')).toBeVisible();
    expect(screen.queryByText(starters[1].title)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /New to you/ }));
    expect(screen.getByText(starters[1].title)).toBeVisible();
    expect(screen.getByText('#1')).toBeVisible();
    expect(screen.queryByText('You 0.0')).toBeNull();
  });
  it('does not send unconfirmed metadata to the write RPC and retains the form on failure', async () => {
    launch([]);
    const pick = starters[0];
    fireEvent.click(await screen.findByText(pick.title));
    const save = screen.getByRole('button', { name:'Save pick' });
    expect(save).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Score'), { target: { value: '0.0' } });
    fireEvent.change(screen.getByLabelText('Review'), { target: { value: 'My opinion' } });
    invoke.mockResolvedValueOnce({ data: null, error: {message:'bad record'} });
    fireEvent.click(save);
    expect(await screen.findByRole('alert')).toBeVisible();
    expect(screen.getByLabelText('Review')).toHaveValue('My opinion');
    expect(rpc).toHaveBeenCalledTimes(1);
    invoke.mockResolvedValueOnce({data:{ok:true}});
    fireEvent.click(save);
    await waitFor(() => expect(rpc).toHaveBeenCalledWith('media_lists_rate', {
      p_category: pick.category, p_external_id: pick.external_id, p_review:'My opinion', p_score:0, p_club_id:'home',
    }));
    expect(invoke.mock.calls[0][1].body).toEqual({
      action:'verify', category:pick.category, external_id:pick.external_id, club_id:'home',
    });
  });
});
