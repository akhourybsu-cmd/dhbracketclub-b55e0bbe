import { memo, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Reorder, useDragControls } from 'framer-motion';
import {
  AtSign,
  BellOff,
  Check,
  ChevronDown,
  FolderPlus,
  GripVertical,
  Hash,
  Inbox,
  Menu,
  Plus,
  Search,
  Settings,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { differenceInDays, format, isToday, isValid, isYesterday } from 'date-fns';
import { useNavDrawer } from '@/contexts/NavDrawerContext';
import { chatMessagePreview } from '@/lib/chatExperience';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { CHANNEL_EMOJI, type Channel, type Category, type ChannelMeta } from './types';
import { getChannelTypeMeta } from './channelTypeMeta';
import './channelDirectory.css';

interface ChannelListProps {
  channels: Channel[];
  categories: Category[];
  channelMeta: Map<string, ChannelMeta>;
  selectedChannel: Channel | null;
  currentUserId?: string;
  isAdmin?: boolean;
  clubName?: string;
  onlineCount?: number;
  loading: boolean;
  onSelectChannel: (ch: Channel) => void;
  onCreateChannel: (name: string, categoryId: string) => void;
  onEditChannel?: (channelId: string, newName: string) => void;
  onReorderChannels?: (categoryId: string | null, reordered: Channel[]) => void;
  onOpenSettings?: (channel: Channel) => void;
  onCreateCategory?: (name: string) => void;
  onFinishManaging?: () => void;
}

function formatPreviewTime(iso: string) {
  const date = new Date(iso);
  if (!isValid(date)) return '';
  if (isToday(date)) return format(date, 'h:mm a');
  if (isYesterday(date)) return 'Yesterday';
  return format(date, differenceInDays(new Date(), date) < 7 ? 'EEE' : 'MMM d');
}

const filters = ['All', 'Unread', 'Mentions'] as const;
type Filter = (typeof filters)[number];
const countLabel = (count: number) => (count > 99 ? '99+' : count);

interface ChannelRowProps {
  channel: Channel;
  meta?: ChannelMeta;
  selected: boolean;
  currentUserId?: string;
  onSelect: ChannelListProps['onSelectChannel'];
  onSettings?: ChannelListProps['onOpenSettings'];
  onMove?: (channel: Channel, offset: number) => void;
}

const ChannelRow = memo(function ChannelRow({
  channel,
  meta,
  selected,
  currentUserId,
  onSelect,
  onSettings,
  onMove,
}: ChannelRowProps) {
  const dragControls = useDragControls();
  const muted = channel.notificationMode === 'muted';
  const unread = meta?.unread ? Math.max(1, meta.unreadCount || 0) : 0;
  const mentions = unread ? meta?.mentionCount || 0 : 0;
  const type = getChannelTypeMeta(channel.channel_type);
  const Icon = type.icon;
  const emoji =
    channel.icon && channel.icon !== 'hash' ? channel.icon : CHANNEL_EMOJI[channel.name];
  const author = currentUserId && meta?.lastAuthorId === currentUserId ? 'You' : meta?.lastAuthor;
  const stateLabel = [
    channel.name,
    channel.channel_type !== 'general' && type.label,
    muted && 'muted',
    unread > 0 && `${unread} unread`,
    mentions > 0 && `${mentions} ${mentions === 1 ? 'mention' : 'mentions'}`,
  ]
    .filter(Boolean)
    .join(', ');
  const contents = (
    <>
      <button
        type="button"
        onClick={() => onSelect(channel)}
        aria-label={stateLabel}
        aria-describedby={`channel-preview-${channel.id}`}
        aria-current={selected ? 'page' : undefined}
        className="cd-channel"
        data-selected={selected}
        data-unread={unread > 0}
        data-muted={muted}
      >
        <span className="cd-icon" data-kind={channel.channel_type} aria-hidden="true">
          {emoji && channel.channel_type === 'general' ? (
            emoji
          ) : (
            <Icon size={19} strokeWidth={1.85} />
          )}
        </span>
        <span className="cd-summary">
          <span className="cd-title-line">
            <span className="cd-name">{channel.name}</span>
            {muted && <BellOff size={13} className="cd-muted" aria-label="Notifications muted" />}
            {meta?.lastMessageAt && (
              <time dateTime={meta.lastMessageAt}>{formatPreviewTime(meta.lastMessageAt)}</time>
            )}
          </span>
          <span className="cd-preview-line">
            <span className="cd-preview" id={`channel-preview-${channel.id}`}>
              {meta?.lastMessage ? (
                <>
                  {author && <b>{author}: </b>}
                  {chatMessagePreview(meta.lastMessage, 90)}
                </>
              ) : (
                channel.description || 'No messages yet'
              )}
            </span>
            {unread > 0 && (
              <span aria-hidden="true" className="cd-badge" data-mention={mentions > 0}>
                {mentions > 0 && <AtSign size={11} strokeWidth={2.5} />}
                {countLabel(mentions || unread)}
              </span>
            )}
          </span>
        </span>
      </button>
      {(onSettings || onMove) && (
        <span className="cd-row-tools">
          {onSettings && (
            <button
              type="button"
              onClick={() => onSettings(channel)}
              aria-label={`Settings for ${channel.name}`}
              className="cd-icon-button"
            >
              <Settings size={16} />
            </button>
          )}
          {onMove && (
            <button
              type="button"
              className="cd-icon-button cd-reorder"
              aria-label={`Reorder ${channel.name}`}
              title="Drag or use the up and down arrow keys to reorder"
              onPointerDown={(event) => dragControls.start(event)}
              onKeyDown={(event) => {
                if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
                event.preventDefault();
                onMove(channel, event.key === 'ArrowUp' ? -1 : 1);
              }}
            >
              <GripVertical size={16} />
            </button>
          )}
        </span>
      )}
    </>
  );
  return onMove ? (
    <Reorder.Item
      value={channel}
      dragListener={false}
      dragControls={dragControls}
      className="cd-row"
    >
      {contents}
    </Reorder.Item>
  ) : (
    <li className="cd-row">{contents}</li>
  );
});

const COLLAPSED_CATEGORIES_KEY = 'dh_chat_collapsed_categories_v1';
function readCollapsedCategories(): Set<string> {
  try {
    const ids = JSON.parse(localStorage.getItem(COLLAPSED_CATEGORIES_KEY) || '[]');
    return new Set(Array.isArray(ids) ? ids.filter((id) => typeof id === 'string') : []);
  } catch {
    return new Set();
  }
}

export function ChannelList({
  channels,
  categories,
  channelMeta,
  selectedChannel,
  currentUserId,
  isAdmin,
  clubName,
  onlineCount = 0,
  loading,
  onSelectChannel,
  onCreateChannel,
  onReorderChannels,
  onOpenSettings,
  onCreateCategory,
  onFinishManaging,
}: ChannelListProps) {
  const { setOpen: setNavOpen } = useNavDrawer();
  const [managing, setManaging] = useState(false);
  const [create, setCreate] = useState<'channel' | 'category' | null>(null);
  const [newName, setNewName] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('All');
  const [collapsed, setCollapsed] = useState<Set<string>>(readCollapsedCategories);
  const searchInput = useRef<HTMLInputElement>(null);
  const needle = query.trim().replace(/^#/, '').toLowerCase();
  const filtered = !!needle || filter !== 'All';
  const inManagementScreen = Boolean(isAdmin && onFinishManaging);
  const showTools = isAdmin && (managing || inManagementScreen);

  useEffect(() => {
    try {
      localStorage.setItem(COLLAPSED_CATEGORIES_KEY, JSON.stringify([...collapsed]));
    } catch {
      /* Private browsing */
    }
  }, [collapsed]);

  const selectedGroup = selectedChannel ? selectedChannel.category_id || '__uncategorized__' : null;
  useEffect(() => {
    if (selectedGroup)
      setCollapsed((prev) => {
        if (!prev.has(selectedGroup)) return prev;
        const next = new Set(prev);
        next.delete(selectedGroup);
        return next;
      });
  }, [selectedChannel?.id, selectedGroup]);

  const { groups, counts } = useMemo(() => {
    const groups = categories.map((cat) => ({
      id: cat.id,
      name: cat.name,
      categoryId: cat.id as string | null,
      channels: [] as Channel[],
    }));
    const byId = new Map(groups.map((group) => [group.id, group]));
    const other = {
      id: '__uncategorized__',
      name: 'Channels',
      categoryId: null,
      channels: [] as Channel[],
    };
    const counts = { All: channels.length, Unread: 0, Mentions: 0 };
    for (const channel of channels) {
      const meta = channelMeta.get(channel.id);
      const unread = !!meta?.unread && channel.notificationMode !== 'muted';
      const mentioned = unread && !!meta?.mentionCount;
      if (unread) counts.Unread++;
      if (mentioned) counts.Mentions++;
      if ((filter === 'Unread' && !unread) || (filter === 'Mentions' && !mentioned)) continue;
      const group = (channel.category_id && byId.get(channel.category_id)) || other;
      if (
        needle &&
        ![channel.name, channel.description, group.name].some((value) =>
          value?.toLowerCase().includes(needle),
        )
      )
        continue;
      group.channels.push(channel);
    }
    if (other.channels.length) groups.push(other);
    for (const group of groups)
      group.channels.sort((a, b) => a.position - b.position || a.name.localeCompare(b.name));
    return { groups: groups.filter((group) => group.channels.length), counts };
  }, [categories, channels, channelMeta, filter, needle]);

  const toggleCategory = (id: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const startCreate = (kind: 'channel' | 'category') => {
    setCreate(kind);
    setNewName('');
    setCategoryId(categories[0]?.id || '');
  };
  const submitCreate = (event: FormEvent) => {
    event.preventDefault();
    const name = newName.trim();
    if (!name || !showTools) return;
    if (create === 'category') onCreateCategory?.(name);
    if (create === 'channel') onCreateChannel(name.toLowerCase().replace(/\s+/g, '-'), categoryId);
    setCreate(null);
  };

  return (
    <nav className="cd-directory" aria-label={inManagementScreen ? "Manage channels" : "Chat channels"}>
      <header className="cd-header">
        <button
          type="button"
          className="cd-icon-button cd-menu"
          onClick={(event) => setNavOpen(true, event.currentTarget)}
          aria-label="Open navigation menu"
        >
          <Menu size={21} />
        </button>
        <div className="cd-identity">
          <h1>{inManagementScreen ? 'Manage channels' : 'Chat'}</h1>
          {(clubName || onlineCount > 0) && (
            <div className="cd-club">
              {clubName && <span>{clubName}</span>}
              {onlineCount > 0 && <span className="cd-presence">{onlineCount} online</span>}
            </div>
          )}
        </div>
        {inManagementScreen ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-11 shrink-0 rounded-xl px-3"
            aria-label="Finish managing channels"
            onClick={onFinishManaging}
          >
            Done
          </Button>
        ) : isAdmin && (
          <button
            type="button"
            className="cd-icon-button cd-manage"
            aria-label={managing ? 'Finish managing channels' : 'Manage channels'}
            title={managing ? 'Done' : 'Manage channels'}
            aria-pressed={managing}
            onClick={() => {
              setManaging(!managing);
              setCreate(null);
            }}
          >
            {managing ? <Check size={18} /> : <SlidersHorizontal size={18} />}
          </button>
        )}
      </header>

      {showTools && (
        <div className="cd-manage-tools">
          <Button type="button" size="sm" variant="outline" onClick={() => startCreate('channel')}>
            <Plus size={15} />
            New channel
          </Button>
          {onCreateCategory && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => startCreate('category')}
            >
              <FolderPlus size={15} />
              New category
            </Button>
          )}
        </div>
      )}
      {showTools && create && (
        <form onSubmit={submitCreate} className="cd-create">
          <label>
            {create === 'channel' ? 'Channel name' : 'Category name'}
            <Input
              key={create}
              autoFocus
              value={newName}
              onChange={(event) => setNewName(event.target.value)}
              required
            />
          </label>
          {create === 'channel' && categories.length > 0 && (
            <label>
              Category
              <select value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div>
            <Button type="submit" size="sm" disabled={!newName.trim()}>
              Create
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setCreate(null)}>
              Cancel
            </Button>
          </div>
        </form>
      )}

      <div className="cd-search">
        <Search size={16} aria-hidden="true" />
        <input
          ref={searchInput}
          type="search"
          aria-label="Find a channel"
          placeholder="Find a channel"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape') setQuery('');
          }}
        />
        {query && (
          <button
            type="button"
            aria-label="Clear channel search"
            onClick={() => {
              setQuery('');
              searchInput.current?.focus();
            }}
          >
            <X size={15} />
          </button>
        )}
      </div>
      {channels.length > 0 && (
        <div className="cd-filters" role="group" aria-label="Filter channels">
          {filters.map((option) => (
            <button
              type="button"
              key={option}
              aria-pressed={filter === option}
              onClick={() => setFilter(option)}
            >
              {option}
              {option !== 'All' && counts[option] > 0 && (
                <span
                  aria-label={`${counts[option]} ${counts[option] === 1 ? 'channel' : 'channels'}`}
                >
                  {countLabel(counts[option])}
                </span>
              )}
            </button>
          ))}
        </div>
      )}

      {groups.map((group) => {
        const isCollapsed = !filtered && collapsed.has(group.id);
        // A filtered reorder would send a partial category to the parent.
        const canReorder =
          showTools &&
          !filtered &&
          onReorderChannels &&
          group.channels.length > 1 &&
          group.channels.every((channel) => channel.category_id === group.categoryId);
        const moveChannel = (channel: Channel, offset: number) => {
          const ordered = [...group.channels];
          const index = ordered.indexOf(channel);
          const to = index + offset;
          if (index < 0 || to < 0 || to >= ordered.length) return;
          [ordered[index], ordered[to]] = [ordered[to], ordered[index]];
          onReorderChannels?.(group.categoryId, ordered);
        };
        const rows =
          !isCollapsed &&
          group.channels.map((channel) => (
            <ChannelRow
              key={channel.id}
              channel={channel}
              meta={channelMeta.get(channel.id)}
              selected={selectedChannel?.id === channel.id}
              currentUserId={currentUserId}
              onSelect={onSelectChannel}
              onSettings={showTools ? onOpenSettings : undefined}
              onMove={canReorder ? moveChannel : undefined}
            />
          ));
        const unreadChannels = isCollapsed
          ? group.channels.filter(
              (ch) => ch.notificationMode !== 'muted' && channelMeta.get(ch.id)?.unread,
            ).length
          : 0;
        return (
          <section className="cd-group" key={group.id} aria-label={group.name}>
            <h2>
              {filtered ? (
                <span className="cd-group-label">
                  <span className="cd-group-name">{group.name}</span>
                </span>
              ) : (
                <button
                  type="button"
                  aria-expanded={!isCollapsed}
                  className="cd-group-label"
                  onClick={() => toggleCategory(group.id)}
                >
                  <ChevronDown size={13} />
                  <span className="cd-group-name">{group.name}</span>
                  {unreadChannels > 0 && (
                    <span className="cd-group-unread">{unreadChannels} unread</span>
                  )}
                </button>
              )}
            </h2>
            {!isCollapsed &&
              (canReorder ? (
                <Reorder.Group
                  axis="y"
                  values={group.channels}
                  onReorder={(ordered) => onReorderChannels(group.categoryId, ordered)}
                >
                  {rows}
                </Reorder.Group>
              ) : (
                <ul>{rows}</ul>
              ))}
          </section>
        );
      })}
      {loading && channels.length === 0 ? (
        <div className="cd-loading" role="status" aria-label="Loading channels">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} aria-hidden="true">
              <i className="skeleton-shimmer" />
              <b className="skeleton-shimmer" />
            </div>
          ))}
        </div>
      ) : (
        groups.length === 0 && (
          <div className="cd-empty">
            {needle ? (
              <Search size={23} />
            ) : filter === 'Mentions' ? (
              <AtSign size={23} />
            ) : filter === 'Unread' ? (
              <Inbox size={23} />
            ) : (
              <Hash size={23} />
            )}
            <p role="status">
              {needle
                ? 'No matching channels'
                : filter === 'Mentions'
                  ? 'No unread mentions'
                  : filter === 'Unread'
                    ? 'You’re caught up'
                    : 'No channels yet'}
            </p>
            {filtered && (
              <button
                type="button"
                onClick={() => {
                  setFilter('All');
                  setQuery('');
                }}
              >
                Show all channels
              </button>
            )}
          </div>
        )
      )}
    </nav>
  );
}
