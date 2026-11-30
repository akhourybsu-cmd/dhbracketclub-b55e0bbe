import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QUERY_TIMEOUT_MS } from '@/lib/asyncGuards';
import { ChatMembersPanel } from '@/components/chat/ChatMembersPanel';
import { ChatSearchPanel } from '@/components/chat/ChatSearchPanel';
import { ChannelSettingsDialog } from '@/components/chat/ChannelSettingsDialog';
import type { Channel, Message } from '@/components/chat/types';

const db = vi.hoisted(() => ({ read: vi.fn(), upsert: vi.fn(), eq: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: () => {
    const query = { select: () => query, eq: (key: string, value: string) => { db.eq(key, value); return query; }, maybeSingle: db.read, upsert: db.upsert };
    return query;
  } },
}));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'current-member' } }) }));

const channel: Channel = { id: 'lobby-channel', club_id: 'club-one', name: 'lobby', position: 0, category_id: null, icon: null, description: null, channel_type: 'general', post_permission: 'all', is_default: false };
const message: Message = { id: 'original', channel_id: channel.id, user_id: 'casey-d', profiles: { display_name: 'Casey', avatar_url: null }, content: 'Planning the weekend. '.repeat(30) + 'Bring the grill.', created_at: '2026-08-15T18:15:00Z', edited_at: null, parent_message_id: null, is_pinned: false };
const searchProps = { query: 'grill', onQueryChange: vi.fn(), scope: 'channel' as const, onScopeChange: vi.fn(), currentChannel: channel, channels: [channel], results: [], onSelectResult: vi.fn(), onClose: vi.fn(), loading: false };
const settingsProps = { channel, categories: [], open: true, onOpenChange: vi.fn(), onUpdate: vi.fn(), onDelete: vi.fn(), onNotificationChange: vi.fn() };

beforeEach(() => { vi.clearAllMocks(); db.read.mockReset(); db.upsert.mockReset(); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('chat search and member lookup', () => {
  it('opens the matching message and shows the phrase even when it occurs deep in a long post', () => {
    render(<ChatSearchPanel {...searchProps} results={[message]} />);
    const result = screen.getByRole('button', { name: /Casey.*grill/i });
    expect(result.querySelector('mark')).toHaveTextContent('grill');
    expect(result.textContent?.length).toBeLessThan(220);
    fireEvent.click(result);
    expect(searchProps.onSelectResult).toHaveBeenCalledWith(message);
  });

  it('offers a retry for failed searches and a wider search for an empty channel result', () => {
    const retry = vi.fn();
    const view = render(<ChatSearchPanel {...searchProps} error="Search unavailable" onRetry={retry} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Search unavailable');
    expect(screen.queryByText('No messages found')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Retry search' }));
    expect(retry).toHaveBeenCalledOnce();
    view.rerender(<ChatSearchPanel {...searchProps} />);
    fireEvent.click(screen.getByRole('button', { name: 'Search all channels' }));
    expect(searchProps.onScopeChange).toHaveBeenCalledWith('all');
  });

  it('uses only roster presence and restores input focus after clearing a filter', () => {
    render(<ChatMembersPanel members={[
      { id: 'casey-d', display_name: 'Casey', avatar_url: null },
      { id: 'alex-ten', display_name: 'Alex', avatar_url: null },
    ]} onlineUserIds={new Set(['alex-ten', 'unknown'])} currentUserId="alex-ten" />);
    expect(screen.getByText('1 online · 2 total')).toBeVisible();
    expect(within(screen.getByRole('region', { name: 'Online members' })).getByText('Alex')).toBeVisible();
    const input = screen.getByRole('textbox', { name: 'Find a member' });
    fireEvent.change(input, { target: { value: 'CASE' } });
    expect(screen.queryByText('Alex')).toBeNull();
    expect(screen.getByText('Casey')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Clear member search' }));
    expect(input).toHaveFocus();
    expect(screen.getByText('Alex')).toBeVisible();
  });

  it('distinguishes loading and unavailable rosters from empty results', () => {
    const retry = vi.fn();
    const common = { members: [], onlineUserIds: new Set<string>(), onRetry: retry };
    const view = render(<ChatMembersPanel {...common} loading />);
    expect(screen.getByRole('status')).toHaveTextContent('Loading members');
    expect(screen.queryByText('0 online · 0 total')).toBeNull();
    view.rerender(<ChatMembersPanel {...common} error="Members unavailable" />);
    fireEvent.click(within(screen.getByRole('alert')).getByRole('button', { name: 'Retry' }));
    expect(retry).toHaveBeenCalledOnce();
  });
});

describe('channel notification settings', () => {
  it('opens instantly with a known preference and reports its new value only after a confirmed write', async () => {
    let finish!: () => void;
    db.read.mockResolvedValueOnce({ data: { mode: 'all' }, error: null });
    db.upsert.mockImplementation(() => new Promise(resolve => { finish = () => resolve({ data: null, error: null }); }));
    render(<ChannelSettingsDialog {...settingsProps} channel={{ ...channel, notificationMode: 'mentions' }} />);
    expect(db.read).toHaveBeenCalledOnce();
    expect(screen.getByRole('button', { name: /mentions only/i })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: /muted/i }));
    expect(screen.getByRole('button', { name: /muted/i })).toBeDisabled();
    expect(settingsProps.onNotificationChange).not.toHaveBeenCalled();
    await act(async () => finish());
    expect(db.upsert).toHaveBeenCalledWith({ user_id: 'current-member', channel_id: channel.id, mode: 'muted' }, { onConflict: 'user_id,channel_id' });
    expect(settingsProps.onNotificationChange).toHaveBeenCalledWith(channel.id, 'muted');
  });

  it('reconciles a preference updated on another device without blocking on open', async () => {
    db.read.mockResolvedValueOnce({ data: { mode: 'muted' }, error: null });
    render(<ChannelSettingsDialog {...settingsProps} channel={{ ...channel, notificationMode: 'all' }} />);
    expect(screen.getByRole('button', { name: /all messages/i })).toHaveAttribute('aria-pressed', 'true');
    await waitFor(() => expect(screen.getByRole('button', { name: /muted/i })).toHaveAttribute('aria-pressed', 'true'));
    expect(settingsProps.onNotificationChange).toHaveBeenCalledWith(channel.id, 'muted');
  });

  it('offers recovery for an unanswered preference read without displaying a false default', async () => {
    vi.useFakeTimers();
    db.read.mockReturnValueOnce(new Promise(() => {})).mockResolvedValueOnce({ data: { mode: 'muted' }, error: null });
    render(<ChannelSettingsDialog {...settingsProps} />);
    expect(screen.getByRole('button', { name: /all messages/i })).toBeDisabled();
    await act(async () => vi.advanceTimersByTimeAsync(QUERY_TIMEOUT_MS + 10));
    expect(screen.getByRole('alert')).toHaveTextContent('Couldn’t load');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Retry' })); });
    expect(screen.getByRole('button', { name: /muted/i })).toHaveAttribute('aria-pressed', 'true');
    expect(db.eq).toHaveBeenCalledWith('user_id', 'current-member');
    expect(db.eq).toHaveBeenCalledWith('channel_id', channel.id);
  });

  it('restores the previous choice after a failed write and can check the persisted setting', async () => {
    db.upsert.mockRejectedValue(new Error('offline'));
    db.read.mockResolvedValueOnce({ data: { mode: 'all' }, error: null }).mockResolvedValueOnce({ data: { mode: 'mentions' }, error: null });
    render(<ChannelSettingsDialog {...settingsProps} channel={{ ...channel, notificationMode: 'all' }} />);
    fireEvent.click(screen.getByRole('button', { name: /muted/i }));
    await screen.findByRole('alert');
    expect(screen.getByRole('button', { name: /all messages/i })).toHaveAttribute('aria-pressed', 'true');
    expect(settingsProps.onNotificationChange).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Check setting' }));
    await waitFor(() => expect(screen.getByRole('button', { name: /mentions only/i })).toHaveAttribute('aria-pressed', 'true'));
  });

  it('ignores a late read after switching between channels', async () => {
    let finish!: () => void;
    db.read.mockImplementationOnce(() => new Promise(resolve => { finish = () => resolve({ data: { mode: 'muted' }, error: null }); })).mockResolvedValueOnce({ data: { mode: 'all' }, error: null });
    const view = render(<ChannelSettingsDialog {...settingsProps} />);
    view.rerender(<ChannelSettingsDialog {...settingsProps} channel={{ ...channel, id: 'sports', name: 'sports', notificationMode: 'all' }} />);
    await act(async () => finish());
    expect(screen.getByRole('button', { name: /all messages/i })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('dialog')).toHaveAccessibleName('sports');
  });
});
