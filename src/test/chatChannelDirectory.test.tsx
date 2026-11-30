import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ChannelList } from '@/components/chat/ChannelList';
import type { Channel, ChannelMeta } from '@/components/chat/types';

function channel(
  id: string,
  category: string | null,
  position: number,
  extra: Partial<Channel> = {},
): Channel {
  return {
    id,
    name: id,
    category_id: category,
    position,
    description: null,
    icon: null,
    is_default: false,
    channel_type: 'general',
    post_permission: 'all',
    ...extra,
  };
}
const channels = [
  channel('news', 'clubhouse', 1, { channel_type: 'announcements' }),
  channel('lobby', 'clubhouse', 0),
  channel('music', 'social', 1, { description: 'Share an album' }),
  channel('quiet', null, 0, { notificationMode: 'muted' }),
];
const props = {
  channels,
  categories: [
    { id: 'clubhouse', name: 'Clubhouse', position: 0 },
    { id: 'social', name: 'Off duty', position: 1 },
  ],
  channelMeta: new Map<string, ChannelMeta>([
    ['news', { unread: true, unreadCount: 5, lastMessage: 'Schedule up', lastAuthor: 'Jay' }],
    ['music', { unread: true, unreadCount: 2, mentionCount: 1 }],
    ['quiet', { unread: true, unreadCount: 3, mentionCount: 1 }],
  ]),
  selectedChannel: null,
  currentUserId: 'user',
  loading: false,
  onCreateChannel: vi.fn(),
  onSelectChannel: vi.fn(),
};

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
});
afterEach(cleanup);

describe('chat channel directory', () => {
  it('shows eligible channels with new activity and direct mentions, retaining muted channels in All', () => {
    render(<ChannelList {...props} />);
    expect(screen.getByRole('button', { name: /^quiet, muted/ })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: /^Unread 2 channels$/ }));
    expect(screen.getByRole('button', { name: /^news,/ })).toHaveAccessibleDescription(
      'Jay: Schedule up',
    );
    expect(screen.queryByRole('button', { name: /^quiet,/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^Mentions 1 channel$/ }));
    const music = screen.getByRole('button', { name: 'music, 2 unread, 1 mention' });
    expect(screen.queryByRole('button', { name: /^news,/ })).toBeNull();
    fireEvent.click(music);
    expect(props.onSelectChannel).toHaveBeenCalledWith(channels[2]);
  });

  it('finds channels inside collapsed categories by name, description or category, then restores the directory', () => {
    render(<ChannelList {...props} />);
    fireEvent.click(screen.getByRole('button', { name: 'Off duty' }));
    expect(screen.queryByRole('button', { name: /^music,/ })).toBeNull();
    const search = screen.getByRole('searchbox', { name: 'Find a channel' });
    for (const term of ['#MUSIC', 'album', 'off duty']) {
      fireEvent.change(search, { target: { value: term } });
      expect(screen.getByRole('button', { name: /^music,/ })).toBeVisible();
    }
    fireEvent.change(search, { target: { value: 'xyz' } });
    expect(screen.getByRole('status')).toHaveTextContent('No matching channels');
    fireEvent.click(screen.getByRole('button', { name: 'Clear channel search' }));
    expect(search).toHaveFocus();
    expect(screen.queryByRole('button', { name: /^music,/ })).toBeNull();
  });

  it('keeps admin actions separate from channel selection and only reorders complete categories', () => {
    const onOpenSettings = vi.fn();
    const onReorderChannels = vi.fn();
    const { rerender } = render(
      <ChannelList
        {...props}
        isAdmin
        onOpenSettings={onOpenSettings}
        onReorderChannels={onReorderChannels}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Manage channels' }));
    fireEvent.click(screen.getByRole('button', { name: 'Settings for news' }));
    expect(onOpenSettings).toHaveBeenCalledWith(channels[0]);
    expect(props.onSelectChannel).not.toHaveBeenCalled();
    fireEvent.keyDown(screen.getByRole('button', { name: 'Reorder news' }), { key: 'ArrowUp' });
    expect(onReorderChannels).toHaveBeenCalledWith('clubhouse', [channels[0], channels[1]]);
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'lobby' } });
    expect(screen.queryByRole('button', { name: /Reorder / })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'New channel' }));
    fireEvent.change(screen.getByLabelText('Channel name'), { target: { value: 'Music Club' } });
    fireEvent.change(screen.getByLabelText('Category', { exact: true }), {
      target: { value: 'social' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));
    expect(props.onCreateChannel).toHaveBeenCalledWith('music-club', 'social');

    rerender(<ChannelList {...props} isAdmin={false} />);
    expect(screen.queryByRole('button', { name: 'New channel' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Settings for / })).toBeNull();
  });

  it('opens the dedicated admin screen with working controls even before the first channel exists', () => {
    const finish = vi.fn();
    const createCategory = vi.fn();
    render(
      <ChannelList
        {...props}
        channels={[]}
        categories={[]}
        isAdmin
        onCreateCategory={createCategory}
        onFinishManaging={finish}
      />,
    );
    expect(screen.getByRole('heading', { name: 'Manage channels' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'New category' }));
    fireEvent.change(screen.getByLabelText('Category name'), { target: { value: 'Hobbies' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));
    expect(createCategory).toHaveBeenCalledWith('Hobbies');
    fireEvent.click(screen.getByRole('button', { name: 'New channel' }));
    fireEvent.change(screen.getByLabelText('Channel name'), { target: { value: 'Club room' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));
    expect(props.onCreateChannel).toHaveBeenCalledWith('club-room', '');
    const done = screen.getByRole('button', { name: 'Finish managing channels' });
    expect(done).toHaveTextContent('Done');
    fireEvent.click(done);
    expect(finish).toHaveBeenCalledOnce();
  });

  it('uses the latest callbacks and channel data when switching and reveals an externally selected category', () => {
    localStorage.setItem('dh_chat_collapsed_categories_v1', '["social"]');
    const { rerender } = render(<ChannelList {...props} selectedChannel={channels[1]} />);
    expect(screen.getByRole('button', { name: 'lobby' })).toHaveAttribute('aria-current', 'page');
    const updated = { ...channels[2], description: 'New description' };
    const select = vi.fn();
    rerender(
      <ChannelList
        {...props}
        channels={[...channels.slice(0, 2), updated]}
        selectedChannel={updated}
        onSelectChannel={select}
      />,
    );
    const row = screen.getByRole('button', { name: /^music,/ });
    expect(within(row).getByText('New description')).toBeVisible();
    fireEvent.click(row);
    expect(select).toHaveBeenCalledWith(updated);
  });
});
