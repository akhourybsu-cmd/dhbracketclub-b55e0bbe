import { describe, expect, it, vi } from 'vitest';
import { readHomeUnreadChannels } from '@/hooks/useUnreadChannels';
import { rankNextActions } from '@/lib/home/nextAction';

const db = vi.hoisted(() => ({ from: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: db }));

describe('Home unread actions', () => {
  it('scopes unread chat to visible channels, honors muting and opens the actual unread channel', async () => {
    const date = '2026-11-30T13:30:00Z';
    const row = (id: string, read?: string, mode?: string) => ({
      id, name: id.toUpperCase(), messages: [{ created_at: date }],
      channel_read_states: read ? [{ last_read_at: read }] : [],
      channel_notification_prefs: mode ? [{ mode }] : [],
    });
    const query = {
      select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), is: vi.fn().mockReturnThis(),
      neq: vi.fn().mockReturnThis(), order: vi.fn().mockReturnThis(), limit: vi.fn().mockReturnThis(),
      then: (resolve: (value: unknown) => unknown) => Promise.resolve({ data: [
        row('muted', undefined, 'muted'), row('seen', date), row('general'), { ...row('empty'), messages: [] },
      ], error: null }).then(resolve),
    };
    db.from.mockReturnValue(query);
    const unreadChannels = await readHomeUnreadChannels('club-one', 'member', false);
    expect(db.from).toHaveBeenCalledWith('channels');
    expect(query.eq).toHaveBeenCalledWith('club_id', 'club-one');
    expect(query.eq).toHaveBeenCalledWith('channel_read_states.user_id', 'member');
    expect(query.neq).toHaveBeenCalledWith('messages.user_id', 'member');
    expect(query.neq).toHaveBeenCalledWith('channel_type', 'admin_only');
    expect(query.is).toHaveBeenCalledWith('archived_at', null);
    expect(unreadChannels.map(c => c.id)).toEqual(['general']);
    const input = { userId: 'member', installedSlugs: new Set(['chat']), unreadChannels };
    expect(rankNextActions(input)[0].to).toBe('/chat?channel=general');
    expect(rankNextActions({ ...input, unreadChannels: [...unreadChannels, { id: 'team', name: 'Team' }] })[0].to).toBe('/chat');
    expect(rankNextActions({ ...input, installedSlugs: new Set() })).toEqual([]);
  });
});
