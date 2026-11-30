import { useMemo, useState, type CSSProperties } from "react";
import * as ChannelMenu from "@radix-ui/react-dropdown-menu";
import {
  BellOff,
  AtSign,
  Check,
  ChevronDown,
  Menu,
  SlidersHorizontal,
  Ellipsis,
  Link2,
  Pin,
  Search,
  Settings2,
  UsersRound,
} from "lucide-react";
import { MobileIconButton } from "@/components/mobile/MobileIconButton";
import { getChannelTypeMeta } from "./channelTypeMeta";
import { useNavDrawer } from "@/contexts/NavDrawerContext";
import {
  CHANNEL_EMOJI,
  type Channel,
  type Category,
  type ChannelMeta,
} from "./types";
import "./conversationSwitcher.css";

interface ConversationHeaderProps {
  room: Channel;
  clubName?: string;
  searchOpen: boolean;
  pinsOpen: boolean;
  membersOpen: boolean;
  menuOpen: boolean;
  channels: Channel[];
  categories: Category[];
  channelMeta: Map<string, ChannelMeta>;
  onSelectChannel: (channel: Channel) => void;
  onManageChannels?: () => void;
  onSearch: () => void;
  onPins: () => void;
  onMembers: () => void;
  onMedia?: () => void;
  onSettings: () => void;
  onMenu: () => void;
}

function ChannelMark({ channel }: { channel: Channel }) {
  const { icon: Icon, accent } = getChannelTypeMeta(channel.channel_type);
  const custom =
    channel.icon && channel.icon !== "hash"
      ? channel.icon
      : CHANNEL_EMOJI[channel.name];
  return (
    <span
      className="chat-room-mark"
      style={{ "--room-accent": accent } as CSSProperties}
      aria-hidden="true"
    >
      {channel.channel_type === "general" && custom ? (
        custom
      ) : (
        <Icon size={18} strokeWidth={1.9} />
      )}
    </span>
  );
}

function RoomChoice({
  channel,
  meta,
}: {
  channel: Channel;
  meta?: ChannelMeta;
}) {
  const unread = meta?.unread ? Math.max(1, meta.unreadCount || 0) : 0;
  const mentions = unread ? meta?.mentionCount || 0 : 0;
  const muted = channel.notificationMode === "muted";
  const accessibleName = [
    channel.name,
    muted && "muted",
    unread > 0 && `${unread} unread`,
    mentions > 0 && `${mentions} ${mentions === 1 ? "mention" : "mentions"}`,
  ]
    .filter(Boolean)
    .join(", ");
  return (
    <ChannelMenu.RadioItem
      className="chat-switch-choice"
      value={channel.id}
      textValue={channel.name}
      aria-label={accessibleName}
      data-muted={muted}
    >
      <ChannelMark channel={channel} />
      <span className="chat-switch-name">{channel.name}</span>
      {muted && <BellOff size={14} aria-hidden="true" />}
      {unread > 0 && (
        <span className="chat-switch-count" aria-hidden="true">
          {mentions > 0 && <AtSign size={11} strokeWidth={2.5} />}
          {Math.min(mentions || unread, 99)}
          {(mentions || unread) > 99 && "+"}
        </span>
      )}
      <ChannelMenu.ItemIndicator className="chat-switch-check">
        <Check size={16} strokeWidth={2.5} />
      </ChannelMenu.ItemIndicator>
    </ChannelMenu.RadioItem>
  );
}

export function ConversationHeader({
  room,
  clubName,
  searchOpen,
  pinsOpen,
  membersOpen,
  menuOpen,
  channels,
  categories,
  channelMeta,
  onSelectChannel,
  onManageChannels,
  onSearch,
  onPins,
  onMembers,
  onMedia,
  onSettings,
  onMenu,
}: ConversationHeaderProps) {
  const { setOpen: setNavOpen } = useNavDrawer();
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const { label } = getChannelTypeMeta(room.channel_type);
  const subtitle =
    room.description || (room.channel_type === "general" ? clubName : label);
  const groups = useMemo(() => {
    if (!switcherOpen) return [];
    const groups = categories.map((category) => ({
      ...category,
      rooms: [] as Channel[],
    }));
    const byId = new Map(groups.map((group) => [group.id, group]));
    const ungrouped = {
      id: "uncategorized",
      name: "Channels",
      position: 0,
      rooms: [] as Channel[],
    };
    for (const channel of channels) {
      if (channel.archived_at) continue;
      (byId.get(channel.category_id ?? "") ?? ungrouped).rooms.push(channel);
    }
    const visible = groups
      .sort((a, b) => a.position - b.position)
      .concat(ungrouped)
      .filter((group) => group.rooms.length);
    for (const group of visible)
      group.rooms.sort(
        (a, b) => a.position - b.position || a.name.localeCompare(b.name),
      );
    return visible;
  }, [switcherOpen, categories, channels]);

  return (
    <header className="chat-conversation-header">
      <MobileIconButton
        onClick={(event) => setNavOpen(true, event.currentTarget)}
        aria-label="Open navigation menu"
        className="lg:hidden"
      >
        <Menu size={20} />
      </MobileIconButton>
      <ChannelMenu.Root open={switcherOpen} onOpenChange={setSwitcherOpen}>
        <h2 className="chat-switch-heading" aria-label={room.name}>
          <ChannelMenu.Trigger
            className="chat-switch-trigger"
            aria-label={`Switch channel, current channel ${room.name}`}
          >
            <ChannelMark channel={room} />
            <span className="chat-switch-identity">
              <span className="chat-switch-title">
                <span>{room.name}</span>
                {room.notificationMode === "muted" && (
                  <BellOff size={13} aria-label="Channel muted" />
                )}
              </span>
              {subtitle && (
                <span className="chat-switch-subtitle">{subtitle}</span>
              )}
            </span>
            <ChevronDown
              size={15}
              className="chat-switch-chevron"
              aria-hidden="true"
            />
          </ChannelMenu.Trigger>
        </h2>
        <ChannelMenu.Portal>
          <ChannelMenu.Content
            className="chat-switch-menu"
            aria-labelledby={undefined}
            aria-label="Switch channel"
            align="start"
            side="bottom"
            sideOffset={6}
            collisionPadding={12}
            loop
          >
            <ChannelMenu.RadioGroup
              value={room.id}
              onValueChange={(id) => {
                const channel = channels.find(
                  (candidate) => candidate.id === id && !candidate.archived_at,
                );
                if (channel && id !== room.id) onSelectChannel(channel);
              }}
            >
              {groups.map((group) => (
                <ChannelMenu.Group key={group.id} aria-label={group.name}>
                  <ChannelMenu.Label className="chat-switch-label">
                    {group.name}
                  </ChannelMenu.Label>
                  {group.rooms.map((channel) => (
                    <RoomChoice
                      key={channel.id}
                      channel={channel}
                      meta={channelMeta.get(channel.id)}
                    />
                  ))}
                </ChannelMenu.Group>
              ))}
            </ChannelMenu.RadioGroup>
            {onManageChannels && (
              <>
                <ChannelMenu.Separator className="chat-switch-rule" />
                <ChannelMenu.Item
                  className="chat-switch-manage"
                  onSelect={onManageChannels}
                >
                  <SlidersHorizontal size={16} /> Manage channels
                </ChannelMenu.Item>
              </>
            )}
          </ChannelMenu.Content>
        </ChannelMenu.Portal>
      </ChannelMenu.Root>
      <div
        role="group"
        aria-label="Conversation tools"
        className="chat-room-tools"
      >
        <MobileIconButton
          onClick={onSearch}
          title="Search messages (Ctrl or ⌘ K)"
          aria-label="Search messages"
          aria-pressed={searchOpen}
          className="chat-room-search"
        >
          <Search size={18} />
          <span className="hidden xl:inline">Search</span>
        </MobileIconButton>
        <MobileIconButton
          onClick={onPins}
          title="Pinned messages"
          aria-label="Open pinned messages"
          aria-pressed={pinsOpen}
          className="hidden sm:inline-flex"
        >
          <Pin size={17} />
        </MobileIconButton>
        <MobileIconButton
          onClick={onMembers}
          title="Members"
          aria-label="Toggle member list"
          aria-pressed={membersOpen}
          className="hidden sm:inline-flex"
        >
          <UsersRound size={18} />
        </MobileIconButton>
        {onMedia && (
          <MobileIconButton
            onClick={onMedia}
            title="Shared media"
            aria-label="Open shared media"
            className="hidden sm:inline-flex"
          >
            <Link2 size={18} />
          </MobileIconButton>
        )}
        <MobileIconButton
          onClick={onSettings}
          title="Channel settings"
          aria-label="Channel settings"
          className="hidden sm:inline-flex"
        >
          <Settings2 size={18} />
        </MobileIconButton>
        <MobileIconButton
          onClick={onMenu}
          title="Channel actions"
          aria-label="Channel actions"
          aria-haspopup="dialog"
          aria-expanded={menuOpen}
          className="sm:hidden"
        >
          <Ellipsis size={21} />
        </MobileIconButton>
      </div>
    </header>
  );
}
