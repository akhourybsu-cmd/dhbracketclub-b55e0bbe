import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, renderHook, screen, within, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Bookmark, MessageSquare } from 'lucide-react';
import { useQuickBar } from '@/components/home/useQuickBar';
import { defaultHomeLayout } from '@/lib/home/layout';
import { MobileHome } from '@/components/home/MobileHome';
import { buildHomeUpdates, homeShortcut } from '@/lib/home/mobileHome';
import { notificationCursor, notificationPath, notificationTime, showClubPreview } from '@/lib/notifications';
import type { InstalledAsset } from '@/types/assets';
import type { HomeTurn } from '@/hooks/useHomeStories';
import type { NextAction } from '@/lib/home/nextAction';

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({user: {id:'fixture-member'}}) }));
vi.mock('@/contexts/ClubContext', () => ({ useClub: () => ({club: {id:'fixture-club'}}) }));
const now=Date.parse('2026-09-10T17:00:00Z');
const asset=(slug:string,name=slug)=>({id:slug,asset:{slug,name},enabled:true,visible_to_members:true,sort_order:1}) as InstalledAsset;
const shortcuts={pinned:[asset('nfl-pickem'),asset('chat')],available:[asset('events')],max:6,replace:vi.fn(),pin:vi.fn(),unpin:vi.fn(),move:vi.fn(),reset:vi.fn()};
const actions:NextAction[]=[{id:'pick',label:'Your draft pick is up',sub:'Best movie villains',priority:100,icon:Bookmark,accent:'gold',to:'/drafts/one',assetSlug:'draft-arena'},
 {id:'chat',label:'New chat in #general',priority:55,icon:MessageSquare,accent:'primary',to:'/chat',assetSlug:'chat'}];
const input={installed:new Set(['feed','draft-arena','chat','events','birthdays-milestones']),now,
 activity:[{id:'old',event_type:'draft_created',created_at:'2026-09-09T17:00:00Z',target_id:null,profiles:{display_name:'Alex'}},
 {id:'new',event_type:'draft_completed',created_at:'2026-09-10T16:00:00Z',target_id:'one',profiles:{display_name:'Sam'}}],
 events:[{id:'late',title:'Sunday watch party',starts_at:'2026-09-13T17:00:00Z'},{id:'soon',title:'Thursday meetup',starts_at:'2026-09-11T17:00:00Z'}],
 campaigns:[],drafts:[{id:'one',topic:'Best movie villains',status:'in_progress'}],today:[],upcoming:[],showCelebrations:true};
beforeEach(()=>{cleanup();vi.clearAllMocks();});
describe('Mobile home organization',()=>{
 it('routes Home to the current Flamingo speaker without inviting someone offstage', () => {
  const turn:HomeTurn = {
    scene:{cast:['taco'],focus:'all',place:'The docks',question:'Who takes the line?'},
    seats:{gm:'Leo',klassic:'Mira',taco:'Jo'},mine:'taco',reserved:'taco',
    parts:[{id:'klassic',name:'StayKlassic'},{id:'taco',name:'Taco'}],last:null,
  };
  const home=(props:Partial<HomeTurn>,enabled=true,hidden=false) => <MemoryRouter>
    <MobileHome displayName="Jo" clubName="DH" installedSlugs={new Set(enabled?['narrative-rpg']:[])}
      actions={[]} updates={[]} shortcuts={shortcuts} onRefresh={vi.fn()} flamingo={{...turn,...props}}
      personalHome={{saved:true,save:vi.fn(),layout:{...defaultHomeLayout(),hidden:hidden?['flamingo']:[]}}}/>
  </MemoryRouter>;
  const view = render(home({}));
  const card = () => within(screen.getByRole('region',{name:'The Flamingo Protocol'})).getByRole('link');
  expect(card()).toHaveTextContent('Anyone in this scene can speak');
  expect(screen.queryByText('No games or stories in progress.')).toBeNull();
  expect(card()).toHaveTextContent('Who takes the line?');
  expect(card()).toHaveTextContent('Reply as Taco');
  expect(card()).toHaveAttribute('href','/narrative?view=scene');
  view.rerender(home({mine:'klassic'}));
  expect(card()).toHaveTextContent('You’re offstage');
  expect(card()).not.toHaveTextContent('Reply');
  const named:HomeTurn['scene'] = {...turn.scene,focus:'taco'};
  view.rerender(home({scene:named,last:{speaker:'Tony',body:'Where were you?'}}));
  expect(card()).toHaveTextContent('Your turn');
  expect(card()).toHaveTextContent('Tony · Where were you?');
  expect(card()).not.toHaveTextContent('Who takes the line?');
  view.rerender(home({scene:named,mine:'gm'}));
  expect(card()).toHaveTextContent('Jo as Taco');
  expect(card()).not.toHaveTextContent('Your turn');
  view.rerender(home({scene:{...named,focus:'gm'}}));
  expect(card()).toHaveTextContent('Leo · Game master');
  view.rerender(home({scene:{...named,focus:'gm'},mine:'gm'}));
  expect(card()).toHaveTextContent('Continue the scene');
  view.rerender(home({scene:named,mine:null,seats:{gm:'Leo'}}));
  expect(card()).toHaveTextContent('Taco needs a player');
  expect(card()).toHaveAttribute('href','/narrative?view=cast');
  view.rerender(home({scene:named,mine:null,reserved:'klassic',seats:{gm:'Leo'}}));
  expect(card()).toHaveAttribute('href','/narrative?view=scene');
  view.rerender(home({},false));
  expect(screen.queryByText('The Flamingo Protocol')).toBeNull();
  view.rerender(home({},true,true));
  // Hiding the turn prompt leaves the installed title in the games library.
  expect(screen.queryByRole('region',{name:'The Flamingo Protocol'})).toBeNull();
 });
 it('applies the chosen activity length and keeps the remaining updates accessible', () => {
  const events = Array.from({length:10}, (_,idx) => ({
    id:String(idx), title:'Match ' + idx, starts_at:new Date(now + (idx+1)*60_000).toISOString(),
  }));
  const updates = buildHomeUpdates({...input, events});
  const home = (activityLimit:3|5|8) => <MemoryRouter>
    <MobileHome displayName="Alex" clubName="DH" installedSlugs={input.installed}
      actions={[]} updates={updates} shortcuts={shortcuts} onRefresh={vi.fn()}
      personalHome={{saved:true,save:vi.fn(),layout:{...defaultHomeLayout(),activity:'upcoming',activityLimit}}} />
  </MemoryRouter>;
  const view = render(home(3));
  const count = () => within(screen.getByRole('tabpanel')).getAllByRole('listitem').length;
  expect(count()).toBe(3);
  fireEvent.click(screen.getByRole('button',{name:'Show all 10 updates'}));
  expect(count()).toBe(10);
  view.rerender(home(8));
  expect(count()).toBe(8);
  fireEvent.click(screen.getByRole('button',{name:'Show all 10 updates'}));
  fireEvent.click(screen.getByRole('button',{name:'Show less'}));
  expect(count()).toBe(8);
  view.rerender(home(5));
  expect(count()).toBe(5);
 });
 it('previews the current draft using available pins and leaves the underlying Home unchanged until Done', async () => {
  const save = vi.fn().mockResolvedValue(undefined);
  const layout = {...defaultHomeLayout(),pins:['chat','draft-arena','events']};
  const open = (showEvents:boolean) => <MemoryRouter>
    <MobileHome displayName="Alex" clubName="DH" installedSlugs={new Set(showEvents?['chat','events']:['chat'])}
      actions={[]} updates={[]} onRefresh={vi.fn()}
      shortcuts={{...shortcuts,pinned:[asset('chat')],available:showEvents?[asset('events')]:[]}}
      personalHome={{saved:true,save,layout}}/>
  </MemoryRouter>;
  const view = render(open(true));
  const choose = (name:string) => fireEvent.click(screen.getByRole('button',{name}));
  expect(screen.queryByRole('button', {name: 'Customize home'})).toBeNull();
  choose('Club extras');
  choose('Customize home');
  choose('Launcher');
  choose('Preview');
  const preview = screen.getByRole('region',{name:'Preview your Home'});
  expect(preview).toHaveFocus();
  expect(preview).toHaveTextContent('Events');
  expect(preview).not.toHaveTextContent('Draft Arena');
  expect(preview.querySelector('.home-experience')).toHaveAttribute('data-minimal','true');
  expect(view.container.querySelector('.home-experience')).toHaveAttribute('data-minimal','false');
  view.rerender(open(false));
  expect(preview).not.toHaveTextContent('Events');
  fireEvent.keyDown(document,{key:'Escape'});
  expect(await screen.findByRole('button',{name:'Preview'})).toHaveFocus();
  expect(screen.getByRole('button',{name:'Launcher'})).toHaveAttribute('aria-pressed','true');
  expect(save).not.toHaveBeenCalled();
  await act(async()=>choose('Done'));
  expect(save).toHaveBeenCalledOnce();
  expect(save).toHaveBeenCalledWith(expect.objectContaining({pins:layout.pins,minimal:true,shortcutStyle:'rows'}));
 });
 it('keeps customization in the three-dot menu with no apps, widgets or visible shortcuts', () => {
  const save = vi.fn();
  const layout = defaultHomeLayout();
  layout.minimal = true;
  layout.hidden = ['apps','score','activity','focus'];
  render(<MemoryRouter><MobileHome displayName="Alex" clubName="DH" installedSlugs={new Set()}
    actions={[]} updates={[]} onRefresh={vi.fn()} shortcuts={{...shortcuts,pinned:[],available:[]}}
    personalHome={{saved:true,save,layout}} /></MemoryRouter>);
  const trigger = screen.getByRole('button',{name:'Club extras'});
  expect(screen.queryByRole('button',{name:/Customize/i})).toBeNull();
  fireEvent.click(trigger);
  const menu = screen.getByRole('dialog',{name:'More from your club'});
  fireEvent.click(within(menu).getByRole('button',{name:'Customize home'}));
  expect(screen.getAllByRole('dialog')).toHaveLength(1);
  const editor = screen.getByRole('dialog',{name:'Customize home'});
  expect(within(editor).getByRole('button',{name:'Show DH Score'})).toBeVisible();
  fireEvent.click(within(editor).getByRole('button',{name:'Done'}));
  expect(trigger).toHaveFocus();
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(save).not.toHaveBeenCalled();
 });
 it('links directly to change requests below the main content even when More is closed',()=>{
  render(<MemoryRouter><MobileHome displayName="Alex" clubName="DH Club" installedSlugs={input.installed}
    actions={[]} updates={[]} shortcuts={shortcuts} onRefresh={vi.fn()}>
    <p>Hidden inside More</p>
  </MobileHome></MemoryRouter>);
  const link=screen.getByRole('link',{name:/Request a change/});
  expect(link).toHaveAttribute('href','/app-requests');
  expect(link).toBeVisible();
  expect(screen.queryByText('Hidden inside More')).toBeNull();
  expect(screen.getAllByRole('link').at(-1)).toBe(link);
 });
 it('keeps history, upcoming dates and active games distinct and sorts each correctly',()=>{
  const rows=buildHomeUpdates(input);
  expect(rows.filter(r=>r.section==='latest').map(r=>r.id)).toEqual(['activity-new','activity-old']);
  expect(rows.filter(r=>r.section==='upcoming').map(r=>r.id)).toEqual(['event-soon','event-late']);
  expect(rows.find(r=>r.id==='activity-old')?.to).toBe('/drafts');
  expect(rows.filter(r=>r.section==='playing')).toHaveLength(1);
 });
 it('never exposes an uninstalled module or invalid/stale event',()=>{
  expect(buildHomeUpdates({...input,installed:new Set()})).toEqual([]);
  expect(buildHomeUpdates({...input,events:[{id:'bad',title:'Bad date',starts_at:'nope'},{id:'past',title:'Past',starts_at:'2025-01-01T00:00:00Z'}]}).some(r=>r.section==='upcoming')).toBe(false);
 });
 it('uses canonical routes including NFL Game Center and newly added apps',()=>{
  expect(homeShortcut('nfl-pickem')?.path).toBe('/nfl');
  expect(homeShortcut('workout-competition')?.path).toBe('/workouts');
  expect(homeShortcut('narrative')?.path).toBe('/dh-games');
  expect(homeShortcut('lockbox')?.path).toBe('/dh-games');
  expect(homeShortcut('dead-air')?.path).toBe('/dh-pocket');
  expect(homeShortcut('missing')).toBeUndefined();
 });
 it('offers the handheld separately from shortcuts as soon as a cartridge is available',()=>{
  const home=(installedSlugs:Set<string>)=>(
    <MemoryRouter><MobileHome displayName="Alex" clubName="DH Club" installedSlugs={installedSlugs}
      actions={[]} updates={[]} shortcuts={{...shortcuts,pinned:[],available:[]}} onRefresh={vi.fn()}
      empty={<p>No games installed</p>} /></MemoryRouter>
  );
  const view=render(home(new Set()));
  expect(screen.queryByRole('link',{name:'Launch DH Pocket'})).not.toBeInTheDocument();
  expect(screen.getByText('No games installed')).toBeVisible();
  view.rerender(home(new Set(['mesomon'])));
  expect(screen.getByRole('link',{name:'Launch DH Pocket'})).toHaveAttribute('href','/dh-pocket');
  expect(screen.queryByText('No games installed')).not.toBeInTheDocument();
 });
 it('identifies the active club and keeps the next action ahead of pins and progress in reading order',()=>{
  render(<MemoryRouter><MobileHome displayName="Alex" clubName="The Thursday Club" clubLogoUrl="/thursday-mark.png"
    installedSlugs={input.installed} actions={actions} updates={[]} shortcuts={shortcuts} onRefresh={vi.fn()} /></MemoryRouter>);
  const masthead=screen.getByRole('banner');
  expect(within(masthead).getByText('The Thursday Club')).toBeVisible();
  const clubLogo=masthead.querySelector('img[src="/thursday-mark.png"]');
  expect(clubLogo).toBeTruthy();
  fireEvent.error(clubLogo!);
  expect(masthead.querySelector('img[src="/thursday-mark.png"]')).toBeNull();
  expect(within(masthead).getByText('The Thursday Club')).toBeVisible();
  const turn=screen.getByRole('region',{name:'For you'});
  const pins=screen.getByRole('region',{name:'Your shortcuts'});
  const score=screen.getByRole('region',{name:'Your DH progress'});
  expect(turn.compareDocumentPosition(pins) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(pins.compareDocumentPosition(score) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  fireEvent.click(screen.getByRole('tab',{name:'Upcoming'}));
  expect(screen.getByRole('link',{name:'Open calendar'})).toHaveAttribute('href','/events');
 });
 it('prioritizes one action, expands other actions, filters updates and preserves meaningful links',()=>{
  render(<MemoryRouter><MobileHome displayName="Alex Khoury" clubName="DH Club" installedSlugs={input.installed} actions={actions} updates={buildHomeUpdates(input)} shortcuts={shortcuts} onRefresh={vi.fn()} /></MemoryRouter>);
  expect(screen.getByRole('heading',{name:'Hey, Alex.'})).toBeInTheDocument();
  expect(screen.queryByText('New chat in #general')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'See 1 more'}));expect(screen.getByText('New chat in #general')).toBeInTheDocument();
  expect(screen.getByRole('link',{name:'NFL Game Center'})).toHaveAttribute('href','/nfl');
  expect(screen.getByText('Sam finished a draft')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('tab',{name:'Upcoming'}));expect(screen.getByText('Sunday watch party')).toBeInTheDocument();
  expect(screen.queryByText('Sam finished a draft')).not.toBeInTheDocument();
  fireEvent.keyDown(screen.getByRole('tab',{name:'Upcoming'}),{key:'ArrowRight'});expect(screen.getByRole('tab',{name:'In progress'})).toHaveAttribute('aria-selected','true');
 });
 it('collapses legacy game pins, preserves their order and keeps a library when its first installed game leaves',()=>{
  const key='dh_home_quickbar_v1:fixture-member:fixture-club';
  localStorage.setItem(key,JSON.stringify(['rune-delve','chat','nexus-defense','mesomon','riftwatch']));
  const catalog=['nexus-defense','chat','rune-delve','mesomon','riftwatch','events'].map(s=>asset(s));
  const {result,rerender}=renderHook(({rows})=>useQuickBar(rows),{initialProps:{rows:catalog}});
  const paths=()=>result.current.pinned.map(row=>homeShortcut(row.asset.slug)?.path);
  expect(paths()).toEqual(['/dh-games','/chat','/dh-pocket']);
  expect(result.current.available.map(row=>row.asset.slug)).toEqual(['events']);
  act(()=>result.current.move('riftwatch','up'));
  expect(paths()).toEqual(['/dh-games','/dh-pocket','/chat']);
  rerender({rows:catalog.filter(row=>row.asset.slug!=='nexus-defense'&&row.asset.slug!=='mesomon')});
  expect(paths()).toEqual(['/dh-games','/dh-pocket','/chat']);
  act(()=>result.current.unpin('rune-delve'));
  expect(paths()).toEqual(['/dh-pocket','/chat']);
  act(()=>result.current.pin('rune-delve'));
  expect(paths()).toEqual(['/dh-pocket','/chat','/dh-games']);
  localStorage.removeItem(key);
 });
 it('shows each library once in mobile shortcuts and exposes real campaign and saved-run destinations',()=>{
  const pinned=['nexus-defense','rune-delve','dead-air','mesomon'].map(s=>asset(s));
  const installed=new Set([...pinned.map(row=>row.asset.slug),'narrative-rpg']);
  const campaign={id:'mission',title:'The Lost Map',status:'active'};
  render(<MemoryRouter><MobileHome displayName="Alex" clubName="DH Club" installedSlugs={installed}
    signals={{
      checkpoint: { missionName: 'Endless Defense', waveLabel: 'Wave 7' },
      drop: { loading: false, error: false }, portfolio: { loading: false, error: false },
      forge: { loading: false, error: false },
      progress: { loading: false, error: false },
    }}
    shortcuts={{...shortcuts,pinned}} actions={[]} updates={buildHomeUpdates({...input,installed,campaigns:[campaign]})} onRefresh={vi.fn()}/></MemoryRouter>);
  const pins=within(screen.getByRole('region',{name:'Your shortcuts'}));
  expect(pins.getAllByRole('link')).toHaveLength(2);
  expect(pins.getByRole('link',{name:'DH Games'})).toHaveAttribute('href','/dh-games');
  expect(pins.getByRole('link',{name:'DH Pocket'})).toHaveAttribute('href','/dh-pocket');
  expect(screen.getByRole('link',{name:'Launch DH Pocket'})).toBeVisible();
  expect(screen.getByRole('link',{name:/Resume defense/})).toHaveAttribute('href','/nexus/battle/endless');
  fireEvent.click(screen.getByRole('tab',{name:'In progress'}));
  expect(screen.getByRole('link',{name:/The Lost Map/})).toHaveAttribute('href','/narrative/mission');
  fireEvent.click(pins.getByRole('button',{name:'Customize shortcuts'}));
  expect(screen.getByRole('button',{name:'Unpin DH Games'})).toBeVisible();
  expect(screen.getAllByRole('button',{name:'Unpin DH Pocket'})).toHaveLength(1);
 });
 it('supports customization, clear errors, and a quiet club without invented urgency',async()=>{
  const refresh=vi.fn();render(<MemoryRouter><MobileHome displayName="" clubName="DH Club" installedSlugs={input.installed} actions={[]} updates={[]} shortcuts={shortcuts} error="Connection failed" onRefresh={refresh} /></MemoryRouter>);
  expect(screen.queryByRole('region',{name:'For you'})).not.toBeInTheDocument();
  expect(screen.getByRole('alert')).toHaveTextContent('Connection failed');fireEvent.click(screen.getByRole('button',{name:'Try again'}));expect(refresh).toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button',{name:'Customize shortcuts'}));
  const sheet = within(screen.getByRole('dialog'));
  fireEvent.click(sheet.getByRole('button',{name:'Unpin Chat'}));
  expect(shortcuts.replace).not.toHaveBeenCalled();
  expect(sheet.getByRole('button',{name:'Chat'})).toBeVisible();
  await act(async () => { fireEvent.click(sheet.getByRole('button',{name:'Done'})); });
  expect(shortcuts.replace).toHaveBeenCalledWith(['nfl-pickem']);
 });
});
describe('Notification links and stable cursors',()=>{
 it('keeps stale club notifications and unavailable app links out of the Home bell preview',()=>{
  const show=(url:string|null,type='system',club_id:string|null='here') => showClubPreview(
    {url,type,club_id},'here',path=>!['/drafts','/dh-pocket?game=dead-air','/chat'].includes(path));
  expect(show('/drafts/old?tab=1')).toBe(false);
  expect(show(null,'draft_turn')).toBe(false);
  expect(show('/dh-pocket?game=dead-air')).toBe(false);
  expect(show('/dh-pocket?game=bellwake')).toBe(true);
  expect(show('/posts/123','mention')).toBe(true);
  expect(show('/events/old','event','elsewhere')).toBe(false);
  expect(show('/profile','system',null)).toBe(true);
 });
 it('allows internal deep links but rejects external or ambiguous destinations',()=>{
  expect(notificationPath('/chat?channel=one&message=two')).toContain('/chat?');
  for(const url of ['https://evil.test','//evil.test','/\\evil.test','/bad\npath','javascript:alert(1)',null]) expect(notificationPath(url)).toBeNull();
  expect(notificationTime('invalid')).toBe('Recently');
 });
 it('uses ID to break ties when notifications share a timestamp',()=>{
  expect(notificationCursor('00000000-0000-4000-8000-000000000001','2026-09-10T17:00:00+00:00')).toContain('and(created_at.eq.');
  expect(()=>notificationCursor('bad','2026-09-10T17:00:00Z')).toThrow();
 });
});
