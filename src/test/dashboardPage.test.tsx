import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import DashboardPage from '@/pages/DashboardPage';
import { homeDraftRoom } from '@/lib/home/draftRooms';

const state=vi.hoisted(()=>({
  user:{id:'member'},club:{id:'club',name:'DH Club'},desktop:false,fail:false,failTable:'',assetsFailed:false,refreshAssets:vi.fn(),
  assets:['feed','posts','chat','events','draft-arena','mesomon','deep-claim'].map((slug,index)=>({id:slug,sort_order:index,enabled:true,visible_to_members:true,asset:{slug,name:slug}})),
  draftRows:[] as Parameters<typeof homeDraftRoom>[0][],
  personalDrafts:[] as Parameters<typeof homeDraftRoom>[0][],
  season:null as null | {id:string;name:string;status:string},
  entries:[] as {season_id:string;is_playoff:boolean;drafts:{status:string}}[],
  filters:[] as {table:string;key:string;value:unknown}[],
}));
vi.mock('@/contexts/AuthContext',()=>({useAuth:()=>({user:state.user})}));
vi.mock('@/contexts/ClubContext',()=>({useClub:()=>({club:state.club,isClubAdmin:false})}));
vi.mock('@/hooks/useMediaQuery',()=>({useMediaQuery:()=>state.desktop}));
vi.mock('@/hooks/useHomeSignals',()=>({useHomeSignals:()=>({data:{progress:{loading:false,error:false},drop:{loading:false,error:false},portfolio:{loading:false,error:false},forge:{loading:false,error:false},checkpoint:null},refresh:vi.fn(),refreshing:false})}));
vi.mock('@/hooks/useClubAssets',()=>({useClubAssets:()=>({installedAssets:state.assets,allAssets:[],loading:false,installedAssetsFailed:state.assetsFailed,refresh:state.refreshAssets,isInstalled:(slug:string)=>state.assets.some(item=>item.asset.slug===slug&&item.enabled),isVisible:(slug:string)=>state.assets.some(item=>item.asset.slug===slug&&item.visible_to_members)})}));
vi.mock('@/hooks/usePwaInstall',()=>({usePwaInstall:()=>({canInstall:false})}));
vi.mock('@/hooks/useDraftSeasons',()=>({useCurrentSeason:()=>({season:state.season}),useSeasonStandings:()=>({standings:[]}),useSeasonEntries:()=>({entries:state.entries}),getSeasonDraftTarget:()=>4}));
vi.mock('@/hooks/useRealtimeSubscription',()=>({useActivityFeedUpdates:()=>{},useDraftListUpdates:()=>{}}));
vi.mock('@/hooks/useNarrativeCampaigns',()=>({useNarrativeCampaigns:()=>({campaigns:[]})}));
vi.mock('@/hooks/useCelebrations',()=>({useUpcomingCelebrations:()=>({upcoming:[]}),useTodayCelebrations:()=>({today:[]}),useCelebrationSettings:()=>({settings:{show_on_home:true}})}));
vi.mock('@/hooks/useUnreadChannels',()=>({useUnreadChannels:()=>({unreadChannels:[],refresh:vi.fn()})}));
vi.mock('@/hooks/useOnboarding',()=>({useClubOnboarding:()=>({needsFirstTime:true}),useNewFeatures:()=>({newFeatures:[]})}));
vi.mock('@/components/home/FeaturedModule',()=>({FeaturedModule:()=>null}));
vi.mock('@/components/home/MembersOnline',()=>({MembersOnline:()=>null}));
vi.mock('@/components/home/DiscoverStrip',()=>({DiscoverStrip:()=>null}));
vi.mock('@/components/home/EmptyClubState',()=>({EmptyClubState:()=> <span data-testid="fresh-club" />}));
vi.mock('@/components/home/dashboard/HomeDashboard',()=>({HomeDashboard:()=> <div data-testid="desktop-home">Desktop home</div>}));
vi.mock('@/components/onboarding/ClubOnboardingFlow',()=>({ClubOnboardingFlow:()=> <div data-testid="onboarding"/>}));
vi.mock('@/components/onboarding/WhatIsNewCard',()=>({WhatIsNewCard:()=>null}));
vi.mock('@/integrations/supabase/client',()=>({supabase:{from:(table:string)=>{
  let personal=false;
  const request={select:()=>request,eq:(key:string,value:unknown)=>{if(key==='seat.user_id')personal=true;state.filters.push({table,key,value});return request;},in:()=>request,gte:()=>request,order:()=>request,limit:()=>request,single:()=>request,
    then:(resolve:(value:unknown)=>unknown,reject?:(error:unknown)=>unknown)=>Promise.resolve({error:state.fail||state.failTable===table?{message:'Fixture failure'}:null,
      data:table==='drafts'?(personal?state.personalDrafts:state.draftRows):table==='profiles'?{display_name:'Alex',avatar_url:null}:table==='activity_feed'?[{id:'activity',event_type:'post_created',created_at:'2026-09-10T12:00:00Z',target_id:'post',profiles:{display_name:'Jordan'}}]:table==='events'?[{id:'event',title:'Watch party',starts_at:'2099-09-13T17:00:00Z'}]:[]}).then(resolve,reject)};
  return request;
}}}));
beforeEach(()=>{state.desktop=false;state.fail=false;state.failTable='';state.assetsFailed=false;state.refreshAssets.mockClear();state.filters=[];state.draftRows=[];state.personalDrafts=[];state.season=null;state.entries=[];state.assets=state.assets.map(item=>({...item,visible_to_members:true}));localStorage.clear();});
afterEach(cleanup);
describe('Dashboard orchestration',()=>{
  it('recognizes a club with only Deep Claim and retries unreadable installations before showing a fresh-club prompt', async () => {
    state.assets = state.assets.map(item => ({ ...item, visible_to_members: item.asset.slug === 'deep-claim' }));
    const view = render(<MemoryRouter><DashboardPage /></MemoryRouter>);
    await screen.findByRole('heading', { name: 'Hey, Alex.' });
    expect(screen.queryByTestId('fresh-club')).not.toBeInTheDocument();

    state.assets = state.assets.map(item => ({ ...item, visible_to_members: false }));
    state.assetsFailed = true;
    view.rerender(<MemoryRouter><DashboardPage /></MemoryRouter>);
    expect(await screen.findByRole('alert')).toHaveTextContent('club apps');
    expect(screen.queryByTestId('fresh-club')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(state.refreshAssets).toHaveBeenCalledOnce();

    state.assetsFailed = false;
    view.rerender(<MemoryRouter><DashboardPage /></MemoryRouter>);
    expect(await screen.findByTestId('fresh-club')).toBeInTheDocument();
  });
  it('keeps one responsive home and one onboarding flow across rerenders',async()=>{
    const view=render(<MemoryRouter><DashboardPage/></MemoryRouter>);
    await screen.findByRole('heading',{name:'Hey, Alex.'});
    expect(screen.queryByTestId('desktop-home')).not.toBeInTheDocument();
    expect(screen.getAllByTestId('onboarding')).toHaveLength(1);
    expect(screen.getByRole('link',{name:'Launch DH Pocket'})).toHaveAttribute('href','/dh-pocket');
    expect(screen.getByText('Jordan started a discussion')).toBeInTheDocument();
    expect(state.filters.filter(item=>['drafts','events','activity_feed'].includes(item.table))).toEqual(expect.arrayContaining([
      {table:'drafts',key:'club_id',value:'club'},{table:'events',key:'club_id',value:'club'},{table:'activity_feed',key:'club_id',value:'club'},
    ]));
    act(()=>{state.desktop=true;view.rerender(<MemoryRouter><DashboardPage/></MemoryRouter>);});
    expect(screen.queryByTestId('desktop-home')).not.toBeInTheDocument();
    expect(screen.getAllByRole('heading',{name:'Hey, Alex.'})).toHaveLength(1);
    expect(screen.getAllByTestId('onboarding')).toHaveLength(1);
  });
  it('does not expose hidden apps through shortcuts or activity',async()=>{
    state.assets=state.assets.map(item=>({...item,visible_to_members:!['posts','mesomon'].includes(item.asset.slug)}));
    render(<MemoryRouter><DashboardPage/></MemoryRouter>);
    await screen.findByRole('heading',{name:'Hey, Alex.'});
    expect(screen.queryByText('Jordan started a discussion')).not.toBeInTheDocument();
    expect(screen.queryByRole('link',{name:'Discussions'})).not.toBeInTheDocument();
    expect(screen.queryByRole('link',{name:'Launch DH Pocket'})).not.toBeInTheDocument();
  });
  it('shows query failures with retry instead of a perpetual skeleton or false empty state',async()=>{
    state.fail=true;render(<MemoryRouter><DashboardPage/></MemoryRouter>);
    await screen.findByRole('alert');
    expect(screen.queryByLabelText('Loading home')).not.toBeInTheDocument();
    state.fail=false;fireEvent.click(screen.getByRole('button',{name:'Try again'}));
    await waitFor(()=>expect(screen.queryByRole('alert')).not.toBeInTheDocument());
    await screen.findByRole('heading',{name:'Hey, Alex.'});
  });
  it('uses the confirmed turn for each draft format and keeps paused and unconfirmed turns out of the action list',async()=>{
    const participants=[{user_id:'sam',pick_order:1},{user_id:'member',pick_order:2}];
    const base={status:'in_progress',draft_format:'classic',is_live:false,clock_paused_at:null,num_rounds:2,
      current_pick_user_id:'sam',draft_participants:participants,draft_picks:[{count:0}],draft_skips:[{count:0}]};
    const live={...base,is_live:true,draft_skips:[{count:1}]};
    state.draftRows=[
      {...live,id:'live',topic:'Live club draft'},
      {...live,id:'paused',topic:'Paused club draft',clock_paused_at:'2026-11-30T10:00:00Z'},
      {...base,id:'lineup',topic:'Breakfast',draft_format:'lineup',current_pick_user_id:'member',draft_picks:[{count:1}]},
      {...base,id:'lineup-unconfirmed',topic:'Lineup catching up',draft_format:'lineup',draft_picks:[{count:1}]},
      {...base,id:'over',topic:'Completed picks',draft_picks:[{count:4}]},
      {...base,id:'classic',topic:'Classic club draft',draft_picks:[{count:1}]},
    ];
    render(<MemoryRouter><DashboardPage/></MemoryRouter>);
    await screen.findByRole('heading',{name:'Your draft pick is up'});
    const actions=within(screen.getByRole('region',{name:'For you'}));
    expect(actions.getByRole('link',{name:/Live club draft/})).toHaveAttribute('href','/drafts/live/live');
    fireEvent.click(actions.getByRole('button',{name:'See 2 more'}));
    expect(actions.getByRole('link',{name:/Breakfast/})).toHaveAttribute('href','/drafts/lineup/lineup');
    expect(actions.getByRole('link',{name:/Classic club draft/})).toHaveAttribute('href','/drafts/classic');
    expect(actions.queryByText('Paused club draft')).not.toBeInTheDocument();
    expect(actions.queryByText('Lineup catching up')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab',{name:'In progress'}));
    expect(screen.getByRole('link',{name:/Draft in progress.*Paused club draft/})).toHaveAttribute('href','/drafts/live/paused');
  });
  it('finds a member’s turn even when the latest ten club rooms are all new lobbies',async()=>{
    const base={draft_format:'classic',is_live:false,clock_paused_at:null,num_rounds:3,
      current_pick_user_id:null,draft_participants:[{user_id:'member',pick_order:1}],draft_picks:[{count:0}],draft_skips:[{count:0}]};
    state.draftRows=Array.from({length:10},(_,i)=>({...base,id:'lobby-'+i,status:'setup',topic:'Lobby '+i}));
    state.personalDrafts=[{...base,id:'older',status:'in_progress',topic:'Older room'}];
    render(<MemoryRouter><DashboardPage/></MemoryRouter>);
    expect(await screen.findByRole('link',{name:/Older room/})).toHaveAttribute('href','/drafts/older');
    expect(state.filters).toContainEqual({table:'drafts',key:'seat.user_id',value:'member'});
  });
  it('uses completed regular drafts for the season countdown',async()=>{
    state.season={id:'winter',name:'Winter',status:'regular_season'};
    state.entries=['complete','complete','in_progress','setup'].map(status=>({season_id:'winter',is_playoff:false,drafts:{status}}));
    state.entries.push({season_id:'old',is_playoff:false,drafts:{status:'complete'}},{season_id:'winter',is_playoff:true,drafts:{status:'complete'}});
    render(<MemoryRouter><DashboardPage/></MemoryRouter>);
    expect(await screen.findByRole('link',{name:/Season ends in 2 drafts/})).toHaveAttribute('href','/drafts?tab=season&season=winter');
  });
  it('retains successful profile and calendar data when the feed query fails',async()=>{
    state.failTable='activity_feed';render(<MemoryRouter><DashboardPage/></MemoryRouter>);
    await screen.findByRole('alert');await screen.findByRole('heading',{name:'Hey, Alex.'});
    fireEvent.click(screen.getByRole('tab',{name:'Upcoming'}));expect(screen.getByText('Watch party')).toBeInTheDocument();
    state.failTable='';fireEvent.click(screen.getByRole('button',{name:'Try again'}));
    await waitFor(()=>expect(screen.queryByRole('alert')).not.toBeInTheDocument());
  });
});
