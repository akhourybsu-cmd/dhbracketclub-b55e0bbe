import { QueryClient } from '@tanstack/react-query';
import { expect, it } from 'vitest';
import { acknowledgeChatRead, chatUnreadKey } from '@/lib/chatUnreadCache';

it('applies confirmed reads to the active membership and keeps newer arrivals', () => {
  const client = new QueryClient();
  const mine = chatUnreadKey('club', 'member', false);
  const other = chatUnreadKey('other', 'member', false);
  const rooms = [
    { id: 'general', name: 'General', lastMessageAt: '2026-09-07T11:10:00Z' },
    { id: 'sports', name: 'Sports', lastMessageAt: '2026-09-07T11:09:00Z' },
  ];
  client.setQueryData(mine, rooms);
  client.setQueryData(other, rooms);
  const read = (time: string) => acknowledgeChatRead(client, 'club', 'member', false, 'general', time);
  read('2026-09-07T11:09:59Z');
  expect(client.getQueryData(mine)).toEqual(rooms);
  read('2026-09-07T11:10:00Z');
  expect(client.getQueryData(mine)).toEqual(rooms.slice(1));
  expect(client.getQueryData(other)).toEqual(rooms);
});
