import { supabase } from '@/integrations/supabase/client';

interface SeasonSubscription {
  listeners: Set<() => void>;
  close: () => void;
}
const subscriptions = new Map<string, SeasonSubscription>();
let sequence = 0;

/** The lobby, drawer and welcome sheet can observe the same club at once. */
export function subscribeToDraftSeasons(userId: string, clubId: string, refresh: () => void) {
  const key = userId + ':' + clubId;
  let subscription = subscriptions.get(key);
  if (!subscription) {
    const listeners = new Set<() => void>();
    const notify = () => { for (const listener of listeners) listener(); };
    let lastResume = -Infinity;
    const onResume = () => {
      const now = performance.now();
      if (!document.hidden && now - lastResume > 300) { lastResume = now; notify(); }
    };
    const channel = supabase.channel('draft-seasons-' + clubId + '-' + ++sequence)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'draft_seasons', filter: 'club_id=eq.' + clubId }, notify)
      .subscribe();
    document.addEventListener('visibilitychange', onResume);
    window.addEventListener('focus', onResume);
    window.addEventListener('online', onResume);
    subscription = { listeners, close: () => {
      document.removeEventListener('visibilitychange', onResume);
      window.removeEventListener('focus', onResume);
      window.removeEventListener('online', onResume);
      void supabase.removeChannel(channel);
    } };
    subscriptions.set(key, subscription);
  }
  subscription.listeners.add(refresh);
  return () => {
    subscription.listeners.delete(refresh);
    if (subscription.listeners.size === 0) {
      subscription.close();
      subscriptions.delete(key);
    }
  };
}

/** Invalidate mounted entry points as soon as the server acknowledges a role change. */
export function notifyDraftSeasonChanged() {
  for (const subscription of subscriptions.values()) {
    for (const listener of subscription.listeners) listener();
  }
}
