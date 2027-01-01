import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { QUERY_TIMEOUT_MS, withTimeout } from '@/lib/asyncGuards';
import { useTableChanges, type Turn, type TurnTable } from '@/games/flamingo/table';

export type HomeTurn = TurnTable & { last: Pick<Turn, 'speaker' | 'body'> | null };

// Independently refresh the spotlight and the legacy campaign list. Neither
// the Home editor nor its live preview should open a second connection.
export function useHomeStories(club?: string, user?: string) {
  const enabled = !!club && !!user;
  const key = ['home-stories', club, user] as const;
  useTableChanges('home-stories', club, user);
  const stories = useQuery({
    queryKey: [...key, 'campaigns'], enabled, gcTime: 0, retry: 1,
    queryFn: async () => {
      const { data, error } = await withTimeout(supabase.from('narrative_campaigns')
        .select('id,slug,title,pitch,status').eq('club_id', club!).eq('status','active')
        .order('updated_at', { ascending: false }).limit(20), QUERY_TIMEOUT_MS, 'Home campaigns');
      if (error) throw error;
      return data.filter(row => row.slug !== 'flamingo-protocol-v1');
    },
  });
  const turn = useQuery({
    queryKey: [...key, 'spotlight'], enabled, gcTime: 0, networkMode: 'always',
    retry: (count, error) => !('code' in error && error.code === '42501') && count < 1,
    refetchInterval: 30_000, refetchOnWindowFocus: 'always',
    queryFn: async () => {
      const { data, error } = await withTimeout(supabase.rpc('fp_home_turn', { p_club: club! }),
        QUERY_TIMEOUT_MS, 'Flamingo turn');
      if (error) throw error;
      return data as HomeTurn | null;
    },
  });

  return {
    campaigns: enabled && !stories.isError ? stories.data ?? [] : [],
    turn: enabled && !turn.isError ? turn.data ?? null : null,
    refresh: () => {
      if (!enabled) return;
      void stories.refetch();
      void turn.refetch();
    },
  };
}
