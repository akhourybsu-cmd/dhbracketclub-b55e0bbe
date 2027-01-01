import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { expect, it, vi } from 'vitest';
import { useHomeStories } from '@/hooks/useHomeStories';

const backend = vi.hoisted(() => ({
  rpc: vi.fn(), channel: vi.fn(), removeChannel: vi.fn(), from: vi.fn(),
}));
vi.mock('@/integrations/supabase/client', () => ({ supabase: backend }));

it('follows table changes and drops old cues on club, member and permission changes', async () => {
  const legacy = { id:'older', slug:null, title:'The Lost Map', status:'active', pitch:null };
  const campaigns = {
    select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), order: vi.fn().mockReturnThis(),
    limit: vi.fn().mockResolvedValue({data:[legacy,{...legacy,slug:'flamingo-protocol-v1'}],error:null}),
  };
  backend.from.mockReturnValue(campaigns);
  const channel = { on: vi.fn().mockReturnThis(), subscribe: vi.fn().mockReturnThis() };
  backend.channel.mockReturnValue(channel);
  backend.rpc.mockResolvedValue({data:{mine:'taco',scene:{focus:'all'}},error:null});
  const client = new QueryClient();
  const { result, rerender, unmount } = renderHook(
    ({ club, user }: {club?:string;user:string}) => useHomeStories(club,user),
    { initialProps:{club:undefined as string | undefined,user:'a'},
      wrapper:({children}:{children:ReactNode}) => <QueryClientProvider client={client}>{children}</QueryClientProvider> },
  );
  expect(backend.rpc).not.toHaveBeenCalled();
  expect(backend.channel).not.toHaveBeenCalled();
  expect(backend.from).not.toHaveBeenCalled();
  rerender({club:'west',user:'a'});
  await waitFor(() => expect(result.current.turn?.scene.focus).toBe('all'));
  expect(result.current.campaigns).toEqual([legacy]);
  expect(backend.rpc).toHaveBeenCalledWith('fp_home_turn',{p_club:'west'});
  const [, filter, notify] = channel.on.mock.calls[0];
  expect(filter).toMatchObject({table:'narrative_campaigns',filter:'club_id=eq.west'});
  backend.rpc.mockResolvedValue({data:{mine:'taco',scene:{focus:'taco'}},error:null});
  act(() => notify());
  await waitFor(() => expect(result.current.turn?.scene.focus).toBe('taco'));
  backend.rpc.mockResolvedValue({data:{mine:null,scene:{focus:'gm'}},error:null});
  rerender({club:'west',user:'b'});
  expect(result.current.turn).toBeNull();
  await waitFor(() => expect(result.current.turn?.scene.focus).toBe('gm'));
  backend.rpc.mockResolvedValue({data:{mine:'gm',scene:{focus:'all'}},error:null});
  rerender({club:'east',user:'b'});
  expect(result.current.turn).toBeNull();
  expect(backend.removeChannel).toHaveBeenCalledWith(channel);
  await waitFor(() => expect(result.current.turn?.mine).toBe('gm'));
  expect(backend.rpc).toHaveBeenLastCalledWith('fp_home_turn',{p_club:'east'});
  backend.rpc.mockResolvedValue({data:null,error:{code:'42501'}});
  act(() => result.current.refresh());
  await waitFor(() => expect(result.current.turn).toBeNull());
  unmount();
  client.clear();
});
