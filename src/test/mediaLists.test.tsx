import { it, expect, describe, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import MediaListsPage from '@/pages/MediaListsPage';
import { parseScore, place, ranked, scoreLabel, starters, toMedia, type Entry } from '@/features/mediaLists/model';
import { local, spotlightPicks } from '@/features/mediaLists/featured';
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

function chooseCategory(name: string) {
  const panel = within(screen.getByRole('dialog'));
  fireEvent.click(panel.getByRole('button', {name: /^Category: /}));
  const choices = within(panel.getByRole('group', {name:'Choose category'}));
  fireEvent.click(choices.getByRole('button', {name}));
  expect(panel.getByRole('button', {name:'Category: ' + name})).toHaveAttribute('aria-expanded','false');
}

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
  it('keeps every starter searchable without presenting a canned list to a new club', async () => {
    expect(new Set(local.keys())).toEqual(new Set(starters.map(m => toMedia(m).id)));
    launch([]);
    const first = await screen.findByRole('button', {name:'Add your first pick'});
    expect(screen.queryByRole('region', {name:'Club spotlight'})).toBeNull();
    expect(screen.queryByText(/Dune|Interstellar|Explore the catalog/)).toBeNull();
    expect(screen.queryByText('From your club')).toBeNull();
    expect(invoke).not.toHaveBeenCalled();
    press('How it works');
    expect(screen.getByRole('dialog', {name:'How Everlist works'})).toBeVisible();
    press('Close');
    fireEvent.click(first);
    const panel = within(screen.getByRole('dialog', {name:'Add a pick'}));
    expect(panel.getByRole('button', {name:'Category: All media'})).toHaveAttribute('aria-expanded','false');
    change('Search catalog', 'Spirited Away');
    expect(panel.getByText('Spirited Away')).toBeVisible();
    expect(invoke).not.toHaveBeenCalled();
  });
  it('lets a new member try the guide and return to the same page of optional starters', async () => {
    launch([]);
    fireEvent.click(await screen.findByRole('button', {name:'How it works'}));
    press('Get started');
    const results = () => screen.getByRole('dialog').querySelectorAll('button.result');
    expect(results()).toHaveLength(0);
    press('Browse starter titles');
    expect(results()).toHaveLength(12);
    press('Show more');
    const pick = results()[19];
    const title = pick.textContent;
    pick.parentElement!.scrollTop = 700;
    fireEvent.click(pick);
    press('Back');
    expect(results()[19]).toHaveTextContent(title!);
    expect(results()[19].parentElement!.scrollTop).toBe(700);
    expect(invoke).not.toHaveBeenCalled();
  });
  it('starts an empty club in the chosen category without pre-ranking a title', async () => {
    launch([]);
    fireEvent.click(await screen.findByRole('button', {name:'Start with Books'}));
    const panel = within(screen.getByRole('dialog', {name:'Add a pick'}));
    expect(panel.getByRole('button', {name:'Category: Books'})).toHaveAttribute('aria-expanded','false');
    change('Search catalog', 'Dune');
    expect(panel.getAllByText('Dune')).toHaveLength(1);
    expect(panel.getByText(/Frank Herbert/)).toBeVisible();
    expect(rpc.mock.calls.some(([name]) => name === 'media_lists_rate')).toBe(false);
  });
  it('keeps the first-pick welcome when joining a club with ratings and shows real club picks', async () => {
    launch([entry(1, 84, 'Ana')]);
    expect(await screen.findByRole('button', {name:'Add your first pick'})).toBeEnabled();
    expect(screen.getByRole('heading', {name:'From your club'})).toBeVisible();
    expect(screen.getAllByText(starters[1].title).length).toBeGreaterThan(0);
    expect(screen.queryByRole('region', {name:'Club spotlight'})).toBeNull();
    expect(screen.queryByText(/Dune|Explore the catalog/)).toBeNull();
  });
  it('shows the highest scoring personal pick when no one else has rated anything', async () => {
    launch([entry(1, 0), entry(2, 91)]);
    const view = await screen.findByRole('button', {name:'View my list'});
    expect(screen.queryByRole('button', {name:'Add your first pick'})).toBeNull();
    expect(screen.queryByRole('region', {name:'Club spotlight'})).toBeNull();
    expect(screen.getByRole('heading', {level:1})).toHaveTextContent(starters[2].title);
    fireEvent.click(view);
    expect((await screen.findAllByText('#1'))[0]).toBeVisible();
    expect(screen.getByText('0.0')).toBeVisible();
  });
  it('keeps one spotlight per title and gives other reviewers a turn before repeating a reviewer', () => {
    const picks = [
      ['me','mine'], ['Ana','shared'], ['Ana','second'], ['Bryn','shared'], ['Bryn','third'],
      ['Ana','fourth'], ['Ana','fifth'], ['Ana','sixth'], ['Ana','seventh'],
    ].map(([person,pick], i) => ({person,pick,score:90,review:'',updated:100-i}));
    expect(spotlightPicks(picks,'me').map(r => r.pick)).toEqual([
      'shared', 'third', 'second', 'fourth', 'fifth', 'sixth',
    ]);
  });
  it('cycles only other members’ recent picks, respects the category and opens the selected release', async () => {
    const book = starters.findIndex(m => m.title === 'The Hobbit' && m.category === 'books');
    const recent = { ...entry(2, 0, 'Bryn'), updated_at:'2026-01-03T00:00:00Z' };
    const older = { ...entry(1, 95, 'Ana'), updated_at:'2026-01-02T00:00:00Z' };
    launch([
      { ...entry(0, 100), updated_at:'2026-01-04T00:00:00Z' },
      older,
      entry(book, 83, 'Ana'),
      recent,
    ], '?view=discover&category=movie');
    const current = () => screen.getByRole('region', {name:'Club spotlight'});
    await screen.findByRole('region', {name:'Club spotlight'});
    expect(current()).toHaveTextContent(recent.title);
    expect(current()).toHaveTextContent('Bryn');
    expect(current()).toHaveTextContent('0.0');
    press('Next spotlight');
    expect(current()).toHaveTextContent(older.title);
    fireEvent.click(within(current()).getByRole('button', {name:'Details'}));
    const details = within(screen.getByRole('dialog', {name:'Pick details'}));
    expect(details.getByRole('heading', {name:older.title})).toBeVisible();
    expect(details.getByRole('link', {name:'View on IMDb'})).toHaveAttribute('href', older.url);
    press('Close');
    press('Next spotlight');
    expect(current()).toHaveTextContent(recent.title);
    press('Books');
    expect(current()).toHaveTextContent(starters[book].title);
    expect(screen.queryByRole('button', {name:'Next spotlight'})).toBeNull();
    press('Videos');
    expect(screen.queryByRole('region', {name:'Club spotlight'})).toBeNull();
    press('Add video');
    expect(screen.getByRole('button', {name:'Category: Videos'})).toHaveAttribute('aria-expanded','false');
    expect(invoke).not.toHaveBeenCalled();
  });
  it('keeps a spotlight selection through refresh, falls back on removal and restores welcome when empty', async () => {
    const own = entry(1, 0);
    const first = entry(2, 75, 'Ana');
    const shared = entry(1, 88, 'Bryn');
    const client = launch([own, first, shared]);
    const refresh = async (data: Entry[]) => {
      rpc.mockResolvedValueOnce({data,error:null});
      await act(async () => { await client.refetchQueries({queryKey:['media-lists']}); });
    };
    const current = () => screen.getByRole('region', {name:'Club spotlight'});
    await screen.findByRole('region', {name:'Club spotlight'});
    press('Next spotlight');
    expect(current()).toHaveTextContent(shared.title);
    expect(current()).toHaveTextContent('You 0.0');
    expect(within(current()).getByRole('button', {name:'Edit my score'})).toBeEnabled();

    await refresh([own, {...shared,score:93}, first]);
    await waitFor(() => expect(current()).toHaveTextContent('9.3'));
    expect(current()).toHaveTextContent(shared.title);
    await refresh([own, first]);
    await waitFor(() => expect(current()).toHaveTextContent(first.title));
    expect(current()).not.toHaveTextContent(shared.title);

    await refresh([]);
    expect(await screen.findByRole('button', {name:'Add your first pick'})).toBeEnabled();
    expect(screen.queryByRole('region', {name:'Club spotlight'})).toBeNull();
    expect(screen.queryByText(starters[1].title)).toBeNull();
    expect(screen.queryByText(starters[2].title)).toBeNull();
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
  it('keeps the search when picking a category, handles arrow keys and clears just the input', async () => {
    launch([]);
    fireEvent.click(await screen.findByRole('button',{name:'Add your first pick'}));
    change('Search catalog','Dune');
    press('Category: All media');
    const menu = within(screen.getByRole('group',{name:'Choose category'}));
    expect(menu.queryByRole('button',{name:'People'})).toBeNull();
    const all = menu.getByRole('button',{name:'All media',pressed:true});
    expect(all).toHaveFocus();
    fireEvent.keyDown(all,{key:'ArrowDown'});
    const books = menu.getByRole('button',{name:'Books'});
    expect(books).toHaveFocus();
    fireEvent.click(books);
    expect(screen.getByLabelText('Search catalog')).toHaveValue('Dune');
    expect(screen.getByText(/Frank Herbert/)).toBeVisible();
    press('Clear search');
    expect(screen.getByRole('button',{name:'Category: Books'})).toBeVisible();
    expect(screen.getByLabelText('Search catalog')).toHaveFocus();
    expect(screen.getByLabelText('Search catalog')).toHaveValue('');
  });
  it('picks any list filter in a single category sheet without changing tabs', async () => {
    launch([entry(0)], '?view=lists');
    fireEvent.click(await screen.findByRole('button',{name:'Show all categories'}));
    const categories=within(screen.getByRole('dialog',{name:'Categories'}));
    expect(categories.getAllByRole('button',{pressed:true})).toHaveLength(1);
    fireEvent.click(categories.getByRole('button',{name:'Movies'}));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('button',{name:'Movies',pressed:true})).toBeVisible();
    expect(screen.getByText(starters[0].title)).toBeVisible();
  });
  it('keeps directory searches local and clears the member name before switching to media', async () => {
    launch([]);
    await screen.findByRole('button', {name:'Add your first pick'});
    fireEvent.keyDown(window, {key:'/'});
    chooseCategory('People');
    change('Search club members','Bryn');
    expect(await within(screen.getByRole('dialog')).findByText('Bryn')).toBeVisible();
    await act(() => new Promise<void>(resolve => setTimeout(resolve, 410)));
    expect(invoke).not.toHaveBeenCalled();
    chooseCategory('All media');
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
    chooseCategory('Movies');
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
    const movie = starters.find(m => m.title === 'Spirited Away');
    fireEvent.click(await screen.findByRole('button', {name:'Add your first pick'}));
    change('Search catalog', movie.title);
    fireEvent.click(within(screen.getByRole('dialog')).getByText(movie.title));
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
      p_category: 'movies', p_external_id: movie.external_id, p_review:'My opinion', p_club_id:'home', p_score:0,
    }));
    expect(await screen.findByText(/Ranked #1/)).toBeVisible();
    expect(invoke.mock.calls.map(([,options]) => options.body)).toEqual([
      {action:'verify', club_id:'home', category:'movies', external_id:movie.external_id},
      {action:'verify', club_id:'home', category:'movies', external_id:movie.external_id},
    ]);
  });
});
