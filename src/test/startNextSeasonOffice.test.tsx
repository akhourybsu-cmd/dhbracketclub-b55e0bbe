import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StartNextSeasonSheet } from '@/components/draft/StartNextSeasonSheet';
import { commissionerFixture } from './fixtures/commissionerWorkspace';

const wire = vi.hoisted(() => ({ club: 'c1', members: ['actor', 'prior'], failMembership: false, create: vi.fn(), clubReads: [] as string[] }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'actor' } }) }));
vi.mock('@/contexts/ClubContext', () => ({ useClub: () => ({ club: { id: wire.club } }) }));
vi.mock('@/hooks/useDraftSeasons', () => ({ createSeason: wire.create }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from(table: string) {
      let fields = '', scopedClub = '';
      const result = () => {
        if (table === 'profiles') return {data:[{id:'actor',display_name:'Blair'},{id:'prior',display_name:'Alex'}],error:null};
        if (table === 'club_members') {
          wire.clubReads.push(scopedClub);
          return wire.failMembership ? {data:null,error:{message:'offline'}} : {data:wire.members.map(user_id => ({user_id})),error:null};
        }
        return {data:fields === 'season_number' ? [{season_number:1}] : {commissioner_user_id:'prior'},error:null};
      };
      const builder = {
        select(keys: string) { fields=keys; return this; },
        eq(col: string, value: string) { if (col === 'club_id') scopedClub=value; return this; },
        order() { return this; }, limit() { return this; }, in() { return this; }, abortSignal() { return this; },
        maybeSingle() { return Promise.resolve(result()); },
        then(resolve: (r: unknown) => unknown) { return Promise.resolve(result()).then(resolve); },
      };
      return builder;
    },
  },
}));
function show() {
  const previous = {...commissionerFixture().season, commissioner_user_id: 'prior', status: 'complete'};
  const client = new QueryClient();
  const element = () => <QueryClientProvider client={client}><StartNextSeasonSheet open previousSeason={previous}
      onOpenChange={() => {}} onCreated={() => {}} /></QueryClientProvider>;
  const view=render(element());
  return () => view.rerender(element());
}
beforeEach(() => {
  wire.create.mockReset().mockResolvedValue({season_number:2});
  wire.members=['actor','prior']; wire.club='c1'; wire.failMembership=false; wire.clubReads.length=0;
});
afterEach(cleanup);
describe('New season commissioner', () => {
  it.each([
    {members:['actor','prior'], label:'Alex will continue as commissioner.', expected:'prior'},
    {members:['actor'], label:'You’ll be the commissioner.', expected:'actor'},
  ])('submits the commissioner named in the eligibility preview ($expected)', async ({members,label,expected}) => {
    wire.members=members;
    show();
    expect(await screen.findByText(label)).toBeVisible();
    fireEvent.click(screen.getByRole('button',{name:'Launch Season 2'}));
    await waitFor(() => expect(wire.create).toHaveBeenCalledTimes(1));
    expect(wire.create).toHaveBeenCalledWith(expect.objectContaining({commissionerUserId:expected}));
    expect(wire.clubReads).toEqual(['c1']);
  });
  it('rechecks the new club, keeps a failed read out of the launch flow, and recovers', async () => {
    const changeClub=show();
    expect(await screen.findByText('Alex will continue as commissioner.')).toBeVisible();
    wire.failMembership=true; wire.club='c2'; wire.members=['actor']; changeClub();
    expect(screen.queryByText('Alex will continue as commissioner.')).not.toBeInTheDocument();
    expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t check club membership');
    expect(screen.getByRole('button',{name:'Launch New season'})).toBeDisabled();
    wire.failMembership=false;
    fireEvent.click(screen.getByRole('button',{name:'Retry preview'}));
    expect(await screen.findByText('You’ll be the commissioner.')).toBeVisible();
    expect(wire.clubReads).toEqual(['c1','c2','c2']);
    expect(wire.create).not.toHaveBeenCalled();
  });
});
