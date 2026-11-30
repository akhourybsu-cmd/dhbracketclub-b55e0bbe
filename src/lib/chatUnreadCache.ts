import type { QueryClient } from '@tanstack/react-query';

export interface UnreadChannel {
  id: string;
  name: string;
  lastMessageAt: string;
}

export function chatUnreadKey(clubId: string | undefined, userId: string | undefined, admin: boolean) {
  return ['home-unread-channels', clubId, userId, admin] as const;
}

// A more recent arrival can already be in the cache when the read receipt returns.
export function acknowledgeChatRead(client: QueryClient, clubId: string, userId: string, admin: boolean, channelId: string, readAt: string) {
  client.setQueryData<UnreadChannel[]>(chatUnreadKey(clubId, userId, admin), current =>
    current?.filter(room => room.id !== channelId || Date.parse(room.lastMessageAt) > Date.parse(readAt)),
  );
}
