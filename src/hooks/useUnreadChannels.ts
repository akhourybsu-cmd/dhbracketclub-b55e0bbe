import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { useClub } from '@/contexts/ClubContext';
import { supabase } from '@/integrations/supabase/client';
import { QUERY_TIMEOUT_MS, withTimeout } from '@/lib/asyncGuards';

import { chatUnreadKey, type UnreadChannel } from '@/lib/chatUnreadCache';
export type { UnreadChannel } from '@/lib/chatUnreadCache';

/** The latest other member's top-level message in each accessible channel. */
export async function readHomeUnreadChannels(clubId: string, userId: string, isClubAdmin: boolean) {
  let query = supabase.from('channels')
    .select('id,name,channel_notification_prefs(mode),channel_read_states(last_read_at),messages(created_at)')
    .eq('club_id', clubId).is('archived_at', null)
    .eq('channel_notification_prefs.user_id', userId)
    .eq('channel_read_states.user_id', userId)
    .eq('messages.club_id', clubId).is('messages.parent_message_id', null).neq('messages.user_id', userId)
    .order('created_at', { referencedTable: 'messages', ascending: false })
    .limit(1, { referencedTable: 'messages' });
  if (!isClubAdmin) query = query.neq('channel_type', 'admin_only');
  const { data, error } = await withTimeout(query, QUERY_TIMEOUT_MS, 'Home unread channels');
  if (error) throw error;
  const unread: UnreadChannel[] = [];
  for (const channel of data ?? []) {
    const latest = channel.messages[0]?.created_at;
    const read = channel.channel_read_states[0]?.last_read_at;
    if (latest && channel.channel_notification_prefs[0]?.mode !== 'muted' && (!read || Date.parse(latest) > Date.parse(read))) {
      unread.push({ id: channel.id, name: channel.name, lastMessageAt: latest });
    }
  }
  return unread.sort((a, b) => Date.parse(b.lastMessageAt) - Date.parse(a.lastMessageAt));
}

export function useUnreadChannels(enabled = true) {
  const { user } = useAuth();
  const { club, isClubAdmin } = useClub();
  const userId = user?.id, clubId = club?.id;
  const ready = !!userId && !!clubId && enabled;
  const query = useQuery({
    queryKey: chatUnreadKey(clubId, userId, isClubAdmin),
    enabled: ready,
    staleTime: 30_000,
    refetchInterval: 30_000,
    retry: 1,
    queryFn: () => readHomeUnreadChannels(clubId!, userId!, isClubAdmin),
  });
  return { unreadChannels: ready && !query.isError ? query.data ?? [] : [], refresh: () => { if (ready) void query.refetch(); } };
}
