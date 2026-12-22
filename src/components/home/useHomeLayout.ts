import { useEffect, useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useClub } from '@/contexts/ClubContext';
import { readHomeLayout, type HomeLayout } from '@/lib/home/layout';
import { QUERY_TIMEOUT_MS, withTimeout } from '@/lib/asyncGuards';

export interface PersonalHome {
  layout: HomeLayout;
  saved: boolean;
  save: (draft: HomeLayout) => Promise<void>;
}

// DashboardHome is keyed by member and club. One small top-level metadata
// patch preserves unrelated profile fields and other clubs' settings.
export function useHomeLayout(): PersonalHome {
  const { user } = useAuth();
  const { club } = useClub();
  const memberId = user?.id;
  const clubId = club?.id;
  const key = 'dh_home_v2_' + clubId;
  const [value, setValue] = useState<unknown>(() => user?.user_metadata?.[key]);
  const revision = useRef(0);

  // A different device may have saved a layout since the cached sign-in.
  // Start with the session copy and never gate the home page on this read.
  useEffect(() => {
    if (!memberId || !clubId || !supabase.auth) return;
    const requests = revision;
    const current = ++requests.current;
    void withTimeout(supabase.auth.getUser(), QUERY_TIMEOUT_MS, 'home layout').then(({data, error}) => {
      if (!error && data.user?.id === memberId && requests.current === current) {
        setValue(data.user.user_metadata?.[key]);
      }
    }).catch(() => { /* The session copy is still usable offline. */ });
    return () => { requests.current++; };
  }, [memberId, clubId, key]);

  async function save(draft: HomeLayout) {
    if (!memberId || !clubId) throw new Error('Sign in to save your home.');
    revision.current++;
    const { data } = await withTimeout(supabase.auth.getSession(), QUERY_TIMEOUT_MS, 'home member');
    if (data.session?.user.id !== memberId) throw new Error('Your account changed.');
    const layout = readHomeLayout(draft);
    const result = await withTimeout(supabase.auth.updateUser({ data: { [key]: layout } }), QUERY_TIMEOUT_MS, 'save home layout');
    if (result.error || result.data.user?.id !== memberId) throw new Error('Home save failed.');
    setValue(layout);
  }

  return { layout: readHomeLayout(value), saved: !!value, save };
}
