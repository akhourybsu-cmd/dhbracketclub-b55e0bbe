import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { useClub } from '@/contexts/ClubContext';
import { HYDRATE_TIMEOUT_MS, withTimeout } from '@/lib/asyncGuards';

/** Admin views should re-read current permissions and data on every visit. */
export function useAdminQuery<T>(key: string, load: () => Promise<T>, enabled = true) {
  const { user } = useAuth();
  const { club } = useClub();
  const queryKey = ['admin', user?.id, club?.id, key];
  const query = useQuery({
    queryKey,
    queryFn: () => withTimeout(load(), HYDRATE_TIMEOUT_MS, key),
    enabled,
    networkMode: 'always',
    retry: false,
    staleTime: 0,
    gcTime: 0,
  });
  return { ...query, queryKey };
}
