import { it, expect, describe, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import MediaListsPage from '@/pages/MediaListsPage';
import { parseScore, place, ranked, scoreLabel, starters, toMedia, type Entry } from '@/features/mediaLists/model';
import { local, curated, features } from '@/features/mediaLists/featured';
import { APP_NAV_SECTIONS, getRouteTitle, isGameShellRoute, isMobilePrimaryActive } from '@/lib/appNavigation';
import { canDiscoverAsset, NAV_ASSET_SLUGS } from '@/types/assets';
import { getOnboarding } from '@/lib/onboarding/registry';
import { getEntries } from '@/features/mediaLists/api';

const { rpc, invoke, club } = vi.hoisted(() => ({
  rpc: vi.fn(), invoke: vi.fn(), club: { id: 'home', status: 'active', member: 'home' },
}));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'me' } }) }));
vi.mock('@/contexts/ClubContext', () => ({ useClub: () => ({ club, membership: { club_id: club.member } }) }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc, functions: { invoke } } }));

const entry = (i: number, score = 76, who = 'me'): Entry => ({
  ...starters[i], entry_id: who + i, user_id: who, display_name: who, avatar_url: null, score,
  review: 'A club review', updated_at: '2026-01-01T00:00:00Z',
});
function launch(rows: Entry[], route = '') {
  const client = new QueryClient();
  rpc.mockImplementation(async (name: string) => ({
    data: name === 'dh_presence_directory'
      ? ['me','Ana','Bryn'].map(id=>({id,display_name:id,avatar_url:null}))
      : name === 'media_lists_entries_v2' ? rows : null, error:null,
  }));
  render(<QueryClientProvider client={client}>
    <MemoryRouter initialEntries={['/media-lists' + route]} future={{v7_startTransition:true,v7_relativeSplatPath:true}}>
      <MediaListsPage />
    </MemoryRouter>
  </QueryClientProvider>);
  return client;
}
beforeEach(() => {
  club.status='active';
  club.member='home';
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  HTMLDialogElement.prototype.showModal = function () { this.open=true; };
  HTMLDialogElement.prototype.close = function () { this.open=false; };
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.resetAllMocks(); });
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', {name}));
const change = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), {target:{value}});

describe('Everlist', () => {
  it('has a visible-only social entry alongside the existing Rankings route', () => {
    const section = APP_NAV_SECTIONS.find(s => s.label === 'Club life');
    expect(section.items.map(i => i.path)).toEqual(expect.arrayContaining(['/media-lists', '/rankings']));
    expect(NAV_ASSET_SLUGS['/media-lists']).toBe('media-lists');
    expect(getRouteTitle('/rankings')).toBe('Rankings');
    expect(getRouteTitle('/media-lists')).toBe('Everlist');
    expect(getOnboarding('media-lists').primaryCta.route).toBe('/media-lists');
    expect(isGameShellRoute('/media-lists')).toBe(false);
    expect(isMobilePrimaryActive('/media-lists','/club')).toBe(true);
    expect(canDiscoverAsset('media-lists', false, true)).toBe(false);
  });
  it('does not read a club while the membership belongs to a previous club', () => {
    club.member='elsewhere';
    launch([]);
    expect(rpc).not.toHaveBeenCalled();
    expect(invoke).not.toHaveBeenCalled();
  });
  it('stops before reading profiles for a disabled installation', async () => {
    rpc.mockResolvedValueOnce({error:{code:'42501',message:'disabled'}});
    launch([]);
    expect(await screen.findByRole('alert')).toHaveTextContent('isn’t available');
    expect(rpc).toHaveBeenCalledTimes(1);
  });
  it('stores tenths including both ends and rejects rounding, blanks or exponents', () => {
    for (let i = 0; i <= 100; i++) expect(parseScore(scoreLabel(i))).toBe(i);
    expect(parseScore('9,2')).toBe(92);
    for (const s of ['10.1', '9.99', '-1', '', 'abc', '1e1', '   ']) expect(parseScore(s)).toBeNull();
  });
  it('uses competition ranks and reorders after a score edit', () => {
    const rows = [entry(0, 0), entry(1), entry(2)].map(e => ({
      pick: toMedia(e).id, person: e.user_id, score:e.score, review:e.review, updated:0,
    }));
    const ranks = () => ranked(rows,local).map(e => place(rows,e.score));
    expect(ranks()).toEqual([1, 1, 3]);
    rows[0].score = 100;
    expect(ranks()).toEqual([1, 2, 2]);
    expect(ranked(rows,local)[0].pick).toBe(rows[0].pick);
  });
  it('retains every provider key in the curated catalog and changes spotlight without writing', async () => {
    expect(curated.length).toBe(starters.length);
    expect(new Set(curated.map(m=>m.id))).toEqual(new Set(starters.map(m=>toMedia(m).id)));
    launch([]);
    await screen.findByRole('region',{name:'Spotlight'});
    for (const f of features) {
      expect(screen.getByRole('heading',{level:1})).toHaveTextContent(local.get(f.id).title);
      press('Next spotlight');
    }
    expect(invoke).not.toHaveBeenCalled();
  });
  it('uses the last entry as a cursor for larger clubs', async () => {
    rpc.mockResolvedValueOnce({ data: Array.from({length:250}, (_,i) => ({entry_id:String(i)})) })
      .mockResolvedValueOnce({ data: [entry(0)] });
    expect(await getEntries('here')).toHaveLength(251);
    expect(rpc).toHaveBeenLastCalledWith('media_lists_entries_v2', {p_club_id:'here', p_after:'249'});
  });
  it('lists visible members with no ratings and filters their profiles', async () => {
    launch([], '?view=people');
    await screen.findByText('Bryn');
    expect(rpc).toHaveBeenCalledWith('dh_presence_directory',{p_club_id:'home'});
    change('Find people','brYn');
    expect(screen.queryByText('Ana')).toBeNull();
    fireEvent.click(screen.getByText('Bryn'));
    expect(await screen.findByText('No picks yet')).toBeVisible();
    expect(screen.queryByText('DH profile')).toBeNull();
  });
  it('keeps directory searches local and clears the member name before switching to media', async () => {
    launch([]);
    await screen.findByRole('region', {name:'Spotlight'});
    fireEvent.keyDown(window, {key:'/'});
    change('Category','people');
    change('Search club members','Bryn');
    expect(await within(screen.getByRole('dialog')).findByText('Bryn')).toBeVisible();
    await act(() => new Promise<void>(resolve => setTimeout(resolve, 410)));
    expect(invoke).not.toHaveBeenCalled();
    change('Category','all');
    expect(screen.getByLabelText('Search catalog')).toHaveValue('');
  });
  it('opens another member’s reviews without exposing an edit or removal action', async () => {
    launch([entry(0, 91, 'Ana')], '?view=u-Ana&category=movie');
    fireEvent.click(await screen.findByText(starters[0].title));
    const panel = within(screen.getByRole('dialog'));
    expect(panel.getByText('A club review')).toBeVisible();
    expect(panel.queryByText('Edit ranking')).toBeNull();
    fireEvent.click(panel.getByText('Rank this'));
    expect(screen.getByLabelText('Review')).toHaveValue('');
    expect(screen.queryByText('Remove')).toBeNull();
  });
  it('jumps from reviews to a comparison and retains ranks across filters, including zero', async () => {
    launch([entry(0, 0), entry(0, 67, 'Ana'), {...entry(1, 98, 'Ana'),review:''}], '?view=club');
    fireEvent.click((await screen.findAllByRole('button', {name:'Open Ana’s list'}))[0]);
    press(/Both rated/);
    expect(screen.getByText('You 0.0')).toBeVisible();
    expect(screen.getByText('#2')).toBeVisible();
    expect(screen.queryByText(starters[1].title)).toBeNull();
    press(/New to you/);
    expect(screen.getByText(starters[1].title)).toBeVisible();
    expect(screen.getByText('#1')).toBeVisible();
    expect(screen.queryByText('You 0.0')).toBeNull();
    press(/Full list/);
    press('Reviews only');
    expect(screen.getAllByRole('article')).toHaveLength(1);
    expect(screen.getByRole('article')).toHaveTextContent('A club review');
    expect(screen.getByText('#2')).toBeVisible();
  });
  it('uses live IDs only, deduplicates an existing title, and preserves the search on Back',async()=>{
    const other={...starters[0],external_id:'tt9999999',subtitle:'1990 · Different release'};
    invoke.mockResolvedValue({data:{items:[starters[0],other,other]}});
    launch([]);
    fireEvent.click(await screen.findByRole('button',{name:'Add pick'}));
    change('Category','movie');
    change('Search catalog','Dune');
    await screen.findByText(/Different release/);
    const panel=within(screen.getByRole('dialog'));
    const editions = starters.filter(s=>s.title===starters[0].title && s.category==='movies');
    expect(panel.getAllByText(starters[0].title)).toHaveLength(editions.length+1);
    expect(panel.getAllByText(/Different release/)).toHaveLength(1);
    fireEvent.click(panel.getByText(/Different release/));
    press('Back');
    expect(screen.getByLabelText('Search catalog')).toHaveValue('Dune');
    fireEvent.click(await screen.findByText(/Different release/));
    change('Your score','8.7');
    const save=screen.getByRole('button',{name:'Save ranking'});
    expect(save).toBeDisabled();
    fireEvent.load(screen.getByRole('dialog').querySelector('img'));
    fireEvent.click(save);
    await waitFor(()=>expect(invoke).toHaveBeenLastCalledWith('media-lists',expect.objectContaining({
      body:{action:'verify',club_id:'home',category:'movies',external_id:'tt9999999'},
    })));
  });
  it('resolves a pasted share link across categories, preserving the exact ID when ranking', async () => {
    launch([], '?view=discover&category=book');
    const video = { category: 'videos', external_id: 'youtube:aqz-KE-bpKQ', title: 'A public film',
      subtitle: 'Studio', artwork: 'https://i.ytimg.com/vi/aqz-KE-bpKQ/hqdefault.jpg',
      url: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ' };
    invoke.mockResolvedValueOnce({ data:{items:[video]} });
    fireEvent.click(await screen.findByRole('button',{name:'Add pick'}));
    const link = 'https://youtu.be/aqz-KE-bpKQ?si='+'x'.repeat(150);
    change('Search catalog', 'Shared with friends '+link);
    fireEvent.click(await screen.findByText(video.title));
    expect(invoke).toHaveBeenCalledTimes(1);
    expect(invoke.mock.calls[0][1].body).toEqual({action:'resolve',club_id:'home',category:'all',query:link});
    expect(screen.getByRole('link',{name:'View on YouTube'})).toHaveAttribute('href',video.url);
    fireEvent.load(screen.getByRole('dialog').querySelector('img'));
    change('Your score','9.4');
    invoke.mockResolvedValueOnce({ data:{ok:true} });
    press('Save ranking');
    await waitFor(()=>expect(rpc).toHaveBeenCalledWith('media_lists_rate',{
      p_category:'videos',p_external_id:video.external_id,p_review:'',p_club_id:'home',p_score:94,
    }));
    expect(invoke.mock.calls[1][1].body).toEqual({action:'verify',club_id:'home',category:'videos',external_id:video.external_id});
  });
  it('explains unsupported links without publishing them or starting a keyword lookup', async () => {
    launch([]);
    invoke.mockResolvedValueOnce({ data:{ items:[] } });
    fireEvent.click(await screen.findByRole('button',{name:'Add pick'}));
    change('Search catalog','https://example.org/video/1234');
    expect(await screen.findByText(/couldn’t match this link/)).toBeVisible();
    expect(invoke).toHaveBeenCalledTimes(1);
    expect(invoke.mock.calls[0][1].body.action).toBe('resolve');
    expect(rpc.mock.calls.some(([fn])=>fn==='media_lists_rate')).toBe(false);
  });
  it('retains a draft when background reads and verification fail and writes only the confirmed ID', async () => {
    const client = launch([]);
    const m = local.get(features[0].id);
    fireEvent.click(await screen.findByRole('button',{name:'Rank this movie'}));
    const save = screen.getByRole('button', { name:'Save ranking' });
    expect(save).toBeDisabled();
    fireEvent.load(screen.getByRole('dialog').querySelector('img'));
    change('Your score','0.0');
    change('Review','My opinion');
    rpc.mockResolvedValueOnce({data:null,error:{message:'offline'}});
    await act(async()=>{ await client.refetchQueries({queryKey:['media-lists']}); });
    expect(await screen.findByText(/refresh these picks/)).toBeVisible();
    invoke.mockResolvedValueOnce({ data: null, error: {message:'bad record'} });
    fireEvent.click(save);
    expect(await screen.findByRole('alert')).toBeVisible();
    expect(screen.getByLabelText('Review')).toHaveValue('My opinion');
    expect(rpc.mock.calls.some(([fn])=>fn==='media_lists_rate')).toBe(false);
    invoke.mockResolvedValueOnce({data:{ok:true}});
    fireEvent.click(save);
    await waitFor(() => expect(rpc).toHaveBeenCalledWith('media_lists_rate', {
      p_category: 'movies', p_external_id: m.id.slice(6), p_review:'My opinion', p_club_id:'home', p_score:0,
    }));
    expect(await screen.findByText(/Ranked #1/)).toBeVisible();
  });
});
