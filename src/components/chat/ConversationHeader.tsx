import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import * as ChannelMenu from "@radix-ui/react-dropdown-menu";
import {
  BellOff,
  AtSign,
  Check,
  ChevronDown,
  Menu,
  MessageCircleMore,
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
  typingUsers?: string[];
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
  onSearchShortcut: () => void;
  onPins: () => void;
  onMembers: () => void;
  onMedia?: () => void;
  onSettings: () => void;
  onMenu: () => void;
}

function ChannelMark({ channel }: { channel: Channel }) {
  const { icon: Icon, accent } = getChannelTypeMeta(channel.channel_type);
  const custom = channel.icon && channel.icon !== "hash" ? channel.icon : null;
  const mark = custom || (channel.name === "general"
    ? <MessageCircleMore size={20} />
    : CHANNEL_EMOJI[channel.name]);
  return (
    <span
      className="chat-room-mark"
      style={{ "--room-accent": accent } as CSSProperties}
      aria-hidden="true"
    >
      {channel.channel_type === "general" && mark ? (
        mark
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
  typingUsers = [],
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
  onSearchShortcut,
  onPins,
  onMembers,
  onMedia,
  onSettings,
  onMenu,
}: ConversationHeaderProps) {
  const { setOpen: setNavOpen } = useNavDrawer();
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const openedWithKeyboard = useRef(false);
  const cancelReveal = useRef(false);
  const searchAfterClose = useRef(false);
  const attentionDescription = useId();
  const unreadElsewhere = useMemo(
    () =>
      channels.reduce((count, channel) => {
        if (
          channel.id === room.id ||
          channel.archived_at ||
          channel.notificationMode === "muted"
        )
          return count;
        return count + (channelMeta.get(channel.id)?.unread ? 1 : 0);
      }, 0),
    [channels, channelMeta, room.id],
  );
  const { label } = getChannelTypeMeta(room.channel_type);
  const subtitle =
    room.description || (room.channel_type === "general" ? clubName : label);
  let typingStatus = "";
  if (typingUsers.length === 1) typingStatus = `${typingUsers[0]} is typing…`;
  else if (typingUsers.length === 2)
    typingStatus = `${typingUsers[0]} and ${typingUsers[1]} are typing…`;
  else if (typingUsers.length > 2)
    typingStatus = `${typingUsers.length} people are typing…`;
  const subline = typingStatus || subtitle;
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

  useEffect(() => {
    if (!switcherOpen) return;
    cancelReveal.current = false;
    // Radix portals and positions the list after the trigger opens.
    const frame = requestAnimationFrame(() => {
      if (cancelReveal.current) return;
      const menu = menuRef.current;
      const current = menu?.querySelector<HTMLElement>(
        '[role="menuitemradio"][aria-checked="true"]',
      );
      if (!menu || !current) return;
      if (openedWithKeyboard.current) current.focus({ preventScroll: true });
      const bounds = menu.getBoundingClientRect();
      const item = current.getBoundingClientRect();
      // Scroll this popup alone. During keyboard or touch use the conversation
      // beneath it must retain its position in the timeline.
      if (item.bottom > bounds.bottom || item.top < bounds.top) {
        menu.scrollTop +=
          item.top - bounds.top - (menu.clientHeight - item.height) / 2;
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [switcherOpen]);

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
            aria-describedby={
              unreadElsewhere ? attentionDescription : undefined
            }
            title={room.name}
            onKeyDown={(event) => {
              if (["ArrowDown", "Enter", " "].includes(event.key))
                openedWithKeyboard.current = true;
            }}
            onPointerDown={() => {
              openedWithKeyboard.current = false;
            }}
          >
            <ChannelMark channel={room} />
            <span className="chat-switch-identity">
              <span className="chat-switch-title">
                <span>{room.name}</span>
                {room.notificationMode === "muted" && (
                  <BellOff size={13} aria-label="Channel muted" />
                )}
              </span>
              <span
                className="chat-switch-subtitle"
                data-typing={!!typingStatus}
                title={subline}
              >
                {typingStatus && (
                  <span
                    className="chat-switch-typing-mark"
                    aria-hidden="true"
                  >
                    <i />
                  </span>
                )}
                <span>{subline}</span>
              </span>
            </span>
            <span
              className="chat-switch-affordance"
              data-unread={unreadElsewhere > 0}
              aria-hidden="true"
            >
              <ChevronDown size={15} className="chat-switch-chevron" />
            </span>
          </ChannelMenu.Trigger>
        </h2>
        <span
          className="sr-only"
          role="status"
          aria-live="polite"
          aria-atomic="true"
        >
          {typingStatus}
        </span>
        {unreadElsewhere > 0 && (
          <span id={attentionDescription} className="sr-only">
            {unreadElsewhere} other{" "}
            {unreadElsewhere === 1 ? "channel has" : "channels have"} unread
            messages.
          </span>
        )}
        <ChannelMenu.Portal>
          <ChannelMenu.Content
            ref={menuRef}
            className="chat-switch-menu"
            onPointerDown={() => {
              cancelReveal.current = true;
            }}
            onEscapeKeyDown={(event) => event.stopPropagation()}
            onKeyDown={(event) => {
              cancelReveal.current = true;
              if (
                !(event.ctrlKey || event.metaKey) ||
                event.key.toLowerCase() !== "k"
              )
                return;
              event.preventDefault();
              event.stopPropagation();
              searchAfterClose.current = true;
              setSwitcherOpen(false);
            }}
            onCloseAutoFocus={(event) => {
              if (!searchAfterClose.current) return;
              event.preventDefault();
              searchAfterClose.current = false;
              onSearchShortcut();
            }}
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
