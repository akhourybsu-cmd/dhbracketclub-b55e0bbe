/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useState, useCallback, useRef, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";
import { acknowledgeChatRead, chatUnreadKey } from "@/lib/chatUnreadCache";
import { useAuth } from "@/contexts/AuthContext";
import { useClub } from "@/contexts/ClubContext";
import { cn } from "@/lib/utils";

import { AnimatePresence, motion, MotionConfig } from "framer-motion";
import {
  Pin,
  X,
  Link2,
  Lock,
  Bell,
  Reply,
  UsersRound,
  Loader2,
} from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { format } from "date-fns";
import { chatToast as toast } from "@/lib/chatToast";

import { ConversationHeader } from "@/components/chat/ConversationHeader";
import { ChannelList } from "@/components/chat/ChannelList";
import {
  MessageList,
  type TimelinePosition,
} from "@/components/chat/MessageList";
import {
  MessageComposer,
  type MessageComposerHandle,
  type MentionMember,
  type AttachmentDraft,
} from "@/components/chat/MessageComposer";
import { UserAvatar } from "@/components/chat/UserAvatar";
import { ChannelSettingsDialog } from "@/components/chat/ChannelSettingsDialog";
import { ChatMembersPanel } from "@/components/chat/ChatMembersPanel";
import {
  ChatSearchPanel,
  type ChatSearchScope,
} from "@/components/chat/ChatSearchPanel";
import type {
  Channel,
  Category,
  ChannelMeta,
  Message,
  NotificationMode,
} from "@/components/chat/types";

import { useChatMessages } from "@/hooks/useChatMessages";
import { useChatRealtime, useChatTyping } from "@/hooks/useChatRealtime";
import { useChatActions } from "@/hooks/useChatActions";
import { applySlashCommand } from "@/lib/chatSlashCommands";
import { useClubPresence } from "@/hooks/useClubPresence";
import { MemberLoadError } from "@/components/member/MemberLoadError";
import { memberData, memberErrorMessage } from "@/lib/memberData";
import { mergeTimeline } from "@/lib/chatTimeline";
import { ChatSendIntents, sendChatMessage } from "@/lib/chatSend";
import "@/components/chat/chat.css";
import {
  chatMessagePreview,
  defaultChatChannel,
  chatSearchPattern,
  messageMentionsDisplayName,
} from "@/lib/chatExperience";
import { useNavDrawer } from "@/contexts/NavDrawerContext";
import { useChatViewport } from "@/hooks/useChatViewport";
import { ChatBottomSheet } from "@/components/chat/ChatBottomSheet";
import { Button } from "@/components/ui/button";

type DirectoryMeta = ChannelMeta & { mentionCandidates?: string[] };

const CHAT_DRAFT_PREFIX = "dh_chat_draft_v1";

function readChatDraft(userId: string, channelId: string): string {
  try {
    return (
      localStorage.getItem(`${CHAT_DRAFT_PREFIX}:${userId}:${channelId}`) ?? ""
    );
  } catch {
    return "";
  }
}

function writeChatDraft(userId: string, channelId: string, value: string) {
  const key = `${CHAT_DRAFT_PREFIX}:${userId}:${channelId}`;
  try {
    if (value.trim()) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch {
    /* private mode / full storage */
  }
}

// Account, club and role changes discard private drafts in memory, the active
// room, scroll positions, pending requests and realtime callbacks together.
export default function ChatPage() {
  const { user } = useAuth();
  const { club, isClubAdmin } = useClub();
  return (
    <MotionConfig reducedMotion="user">
      <ChatWorkspace key={`${user?.id}:${club?.id}:${isClubAdmin}`} />
    </MotionConfig>
  );
}

function ChatWorkspace() {
  const { user } = useAuth();
  const { isClubAdmin, club } = useClub();
  const navigate = useNavigate();
  const { isNavAvailable } = useNavDrawer();
  const hasSharedMedia = isNavAvailable("/shared");
  const composerRef = useRef<MessageComposerHandle>(null);
  const messageWindowRef = useRef<Message[]>([]);

  // One viewport authority for iOS Safari/WebViews and Android keyboard modes.
  const { height: chatHeight, keyboardOpen } = useChatViewport();
  const [showMobileActions, setShowMobileActions] = useState(false);
  const [jumpSignal, setJumpSignal] = useState<{
    id: string;
    n: number;
  } | null>(null);
  const [replyingTo, setReplyingTo] = useState<Message | null>(null);

  const startReply = useCallback((msg: Message) => {
    setReplyingTo(msg);
    composerRef.current?.focus();
  }, []);

  const [channels, setChannels] = useState<Channel[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [directoryMeta, setChannelMeta] = useState<Map<string, DirectoryMeta>>(
    new Map(),
  );
  const [selectedChannel, setSelectedChannel] = useState<Channel | null>(null);
  const selectedIdRef = useRef<string | null>(null);
  selectedIdRef.current = selectedChannel?.id || null;
  const [managingChannels, setManagingChannels] = useState(false);
  const [loading, setLoading] = useState(true);
  const [channelError, setChannelError] = useState<string | null>(null);

  const [newMessage, setNewMessage] = useState("");
  const [sendIntents] = useState(() => new ChatSendIntents());
  const sendLocks = useRef(new Set<string>());
  const [sendingRooms, setSendingRooms] = useState<ReadonlySet<string>>(
    new Set(),
  );
  const sending = !!selectedChannel && sendingRooms.has(selectedChannel.id);
  const composerDraft = useRef({ text: newMessage, reply: replyingTo });
  composerDraft.current = { text: newMessage, reply: replyingTo };
  const atLatestRef = useRef(true);
  const timelinePositions = useRef<Record<string, TimelinePosition>>({});
  const viewingRef = useRef(false);
  const [attachmentDrafts, setAttachmentDrafts] = useState<
    Record<string, AttachmentDraft>
  >({});
  const attachmentDraftsRef = useRef(attachmentDrafts);
  attachmentDraftsRef.current = attachmentDrafts;
  useEffect(
    () => () => {
      Object.values(attachmentDraftsRef.current).forEach((draft) =>
        draft.images.forEach((image) => URL.revokeObjectURL(image.previewUrl)),
      );
    },
    [],
  );

  // Pinned
  const pinRequest = useRef(0);
  const [showPinned, setShowPinned] = useState(false);
  const [pinnedMessages, setPinnedMessages] = useState<Message[]>([]);
  const [pinnedLoading, setPinnedLoading] = useState(false);

  // Search
  const [searchQuery, setSearchQuery] = useState("");
  const [showSearch, setShowSearch] = useState(false);
  const [searchResults, setSearchResults] = useState<Message[] | null>(null);
  const [searchScope, setSearchScope] = useState<ChatSearchScope>("channel");
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchAttempt, setSearchAttempt] = useState(0);
  const [searchLoading, setSearchLoading] = useState(false);

  // Keep the conversation in focus; members are available on demand.
  const [showMembers, setShowMembers] = useState(false);
  viewingRef.current =
    !managingChannels &&
    !showSearch &&
    !showPinned &&
    (!showMembers || window.innerWidth >= 1280);

  const queryClient = useQueryClient();
  const currentUserId = user?.id;
  const activeClubId = club?.id;
  const visibleChannelIds = useRef(new Set<string>());
  const localReadTimes = useRef(new Map<string, string>());
  const markRead = useCallback(
    async (channelId: string) => {
      if (
        !currentUserId ||
        !activeClubId ||
        selectedIdRef.current !== channelId ||
        !viewingRef.current ||
        document.visibilityState !== "visible"
      )
        return;
      try {
        const readAt = new Date().toISOString();
        await memberData(
          (supabase as any).from("channel_read_states").upsert(
            {
              channel_id: channelId,
              club_id: activeClubId,
              user_id: currentUserId,
              last_read_at: readAt,
            },
            { onConflict: "user_id,channel_id" },
          ),
          "Save read position",
        );
        acknowledgeChatRead(
          queryClient,
          activeClubId,
          currentUserId,
          isClubAdmin,
          channelId,
          readAt,
        );
        if ((localReadTimes.current.get(channelId) || "") > readAt) return;
        localReadTimes.current.set(channelId, readAt);
        setChannelMeta((previous) => {
          const next = new Map(previous);
          const row = next.get(channelId);
          if (row && (!row.lastMessageAt || row.lastMessageAt <= readAt))
            next.set(channelId, {
              ...row,
              unread: false,
              unreadCount: 0,
              mentionCandidates: [],
            });
          return next;
        });
      } catch {
        /* A later read refresh can settle the marker without interrupting chat. */
      }
    },
    [activeClubId, currentUserId, isClubAdmin, queryClient],
  );

  // Members for @mention autocomplete
  const [members, setMembers] = useState<MentionMember[]>([]);
  const [membersLoading, setMembersLoading] = useState(true);
  const [membersError, setMembersError] = useState<string | null>(null);
  const [membersRequest, setMembersRequest] = useState(0);
  const retryMembers = () => setMembersRequest((attempt) => attempt + 1);
  const membersRef = useRef<MentionMember[]>([]);
  useEffect(() => {
    membersRef.current = members;
  }, [members]);
  const currentDisplayName =
    members.find((member) => member.id === currentUserId)?.display_name ||
    user?.user_metadata?.display_name ||
    user?.email?.split("@")[0] ||
    "";
  // Resolving a renamed profile changes the mention badges locally; it does
  // not issue a second directory, preview and read-state request.
  const channelMeta = useMemo(
    () =>
      new Map<string, ChannelMeta>(
        [...directoryMeta].map(([id, entry]) => [
          id,
          {
            ...entry,
            mentionCount:
              entry.mentionCandidates?.filter((text) =>
                messageMentionsDisplayName(text, currentDisplayName),
              ).length || 0,
          },
        ]),
      ),
    [directoryMeta, currentDisplayName],
  );

  // Last read timestamp for unread divider
  // undefined = read-state still loading for the current channel; string|null =
  // resolved. The message list waits for a resolved value before deciding
  // whether to land on the unread divider.
  const [lastReadAt, setLastReadAt] = useState<string | null | undefined>(
    undefined,
  );

  // Channel settings dialog
  const [settingsChannel, setSettingsChannel] = useState<Channel | null>(null);

  // ═══ HOOKS ═══
  const {
    messages,
    setMessages,
    hasMore,
    hasNewer,
    loadingMore,
    loading: messagesLoading,
    olderError,
    error: messageError,
    fetchMessages,
    fetchMessagesAround,
    loadOlderMessages,
  } = useChatMessages(user?.id, selectedChannel?.id, selectedIdRef);
  messageWindowRef.current = messages;

  // Shared echo set so optimistic reaction toggles (useChatActions)
  // and realtime listeners (useChatRealtime) cooperate. When we
  // optimistically apply a reaction, we record the action here; the
  // realtime listener checks the set and skips applying its own
  // echo, preventing double-counting.
  const reactionEchoRef = useRef<Set<string>>(new Set());

  const {
    play,
    toggleReaction,
    togglePin,
    deleteMessage,
    startEditing,
    handleSaveEdit,
    editingMessageId,
    editContent,
    setEditContent,
    cancelEdit,
  } = useChatActions(user?.id, {
    messages,
    setMessages,
    reactionEchoRef,
    activeChannelRef: selectedIdRef,
  });

  const { connection } = useChatRealtime({
    channelId: selectedChannel?.id,
    userId: user?.id,
    members,
    play,
    setMessages,
    reactionEchoRef,
    activeChannelRef: selectedIdRef,
    followLatest: !hasNewer,
    onReconnect: () => {
      if (selectedChannel && !hasNewer) {
        const id = selectedChannel.id;
        void fetchMessages(id, undefined, true).then((loaded) => {
          if (loaded && atLatestRef.current && selectedIdRef.current === id)
            void markRead(id);
        });
      }
    },
  });

  const { typingUsers, broadcastTyping, stopTyping } = useChatTyping(
    selectedChannel?.id,
    user?.id,
    members,
  );

  // Club-wide presence — drives the green online dot on message
  // avatars (Discord-style). Reuses the same presence channel that
  // the Home page's MembersOnline strip uses, so opening Chat
  // doesn't fire a second WebSocket.
  const { onlineIds } = useClubPresence({
    displayName:
      currentDisplayName || user?.user_metadata?.display_name || undefined,
    avatarUrl: user?.user_metadata?.avatar_url || null,
  });

  /* ═══ FETCH CHANNELS ═══ */
  const selectedChannelRef = useRef<Channel | null>(null);
  selectedChannelRef.current = selectedChannel;

  // Deep-link support: /chat?channel=<id>&message=<id> (from notifications).
  // Open the target channel, then jump to the message once its list loads.
  const [searchParams, setSearchParams] = useSearchParams();
  const pendingContextRef = useRef<string | null>(null);
  const directoryRequest = useRef(0);
  const invalidateDirectory = useCallback(() => {
    directoryRequest.current++;
  }, []);
  const fetchChannels = useCallback(async () => {
    if (!currentUserId || !activeClubId) return;
    const request = ++directoryRequest.current;
    setLoading(true);
    setChannelError(null);

    // Labels may arrive later. The room picker already groups unlabeled rooms.
    void memberData(
      supabase
        .from("channel_categories")
        .select("*")
        .eq("club_id", activeClubId)
        .order("position"),
      "Load chat categories",
    )
      .then((rows) => {
        if (request === directoryRequest.current) setCategories(rows ?? []);
      })
      .catch((error) =>
        console.warn("[ChatPage] category labels unavailable", error),
      );

    try {
      let channelQuery = supabase
        .from("channels")
        .select(
          "*, channel_notification_prefs(mode), channel_read_states(last_read_at)",
        )
        .eq("club_id", activeClubId)
        .is("archived_at", null)
        .eq("channel_notification_prefs.user_id", currentUserId)
        .eq("channel_read_states.user_id", currentUserId)
        .order("position");
      if (!isClubAdmin)
        channelQuery = channelQuery.neq("channel_type", "admin_only");
      const chs = await memberData(channelQuery, "Load chat channels");
      if (request !== directoryRequest.current) return;
      if (chs) {
        const readStatesMap = new Map(
          chs.map((ch) => [ch.id, ch.channel_read_states[0]?.last_read_at]),
        );
        const visibleChs = chs.map(
          ({
            channel_notification_prefs,
            channel_read_states: _read,
            ...row
          }) =>
            ({
              ...row,
              notificationMode: (channel_notification_prefs[0]?.mode ||
                "all") as NotificationMode,
            }) as Channel,
        );
        visibleChannelIds.current = new Set(visibleChs.map((ch) => ch.id));
        setChannels(visibleChs);
        setLoading(false);
        // Entry selection happens once the route and its authorized rooms are
        // both known. A notification must never briefly open or mark General read.
        if (selectedChannelRef.current) {
          const refreshed = visibleChs.find(
            (room) => room.id === selectedChannelRef.current?.id,
          );
          setSelectedChannel(refreshed ?? null);
          if (!refreshed) setMessages([]);
        }
        const chIds = visibleChs.map((c) => c.id);
        const lastMsgs =
          chIds.length > 0
            ? await memberData(
                supabase
                  .from("messages")
                  .select(
                    "channel_id, content, created_at, user_id, profiles:user_id(display_name)",
                  )
                  .is("parent_message_id", null)
                  .in("channel_id", chIds)
                  .order("created_at", { ascending: false })
                  .limit(500),
                "Load chat previews",
              ).catch((error) => {
                console.warn("[ChatPage] previews unavailable", error);
                return [];
              })
            : [];

        if (request !== directoryRequest.current) return;
        const meta = new Map<string, DirectoryMeta>();
        if (lastMsgs) {
          lastMsgs.forEach((m: any) => {
            const lastRead = Math.max(
              Date.parse(readStatesMap.get(m.channel_id) || "") || 0,
              Date.parse(localReadTimes.current.get(m.channel_id) || "") || 0,
            );
            const fromMe = m.user_id === currentUserId;
            const isUnread = !fromMe && Date.parse(m.created_at) > lastRead;
            const existing = meta.get(m.channel_id);
            if (!existing) {
              meta.set(m.channel_id, {
                lastMessage: m.content,
                lastMessageAt: m.created_at,
                lastAuthor: m.profiles?.display_name || "",
                lastAuthorId: m.user_id,
                unread: false,
                unreadCount: 0,
                mentionCount: 0,
              });
            }
            if (isUnread) {
              const next = meta.get(m.channel_id)!;
              next.unread = true;
              next.unreadCount = (next.unreadCount || 0) + 1;
              if (m.content.includes("@"))
                (next.mentionCandidates ||= []).push(m.content);
            }
          });
        }
        chIds.forEach((id: string) => {
          if (!meta.has(id))
            meta.set(id, { unread: false, unreadCount: 0, mentionCount: 0 });
        });
        setChannelMeta((previous) => {
          // A live arrival can be newer than the in-flight preview snapshot.
          for (const [id, live] of previous) {
            if (
              visibleChannelIds.current.has(id) &&
              live.lastMessageAt &&
              live.lastMessageAt > (meta.get(id)?.lastMessageAt || "")
            )
              meta.set(id, live);
          }
          return meta;
        });
      }
    } catch (error) {
      if (request !== directoryRequest.current) return;
      console.error("[ChatPage] channel hydrate failed", error);
      setChannelError(memberErrorMessage(error));
    } finally {
      if (request === directoryRequest.current) setLoading(false);
    }
  }, [currentUserId, activeClubId, isClubAdmin, setMessages]);

  useEffect(() => {
    void fetchChannels();
    return invalidateDirectory;
  }, [fetchChannels, invalidateDirectory]);

  /* ═══ GLOBAL REALTIME — keep channel previews live across ALL channels ═══ */
  useEffect(() => {
    if (!currentUserId || !activeClubId) return;
    let subscribed = true;
    const ch = supabase
      .channel(`chat-channel-previews:${activeClubId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: `club_id=eq.${activeClubId}`,
        },
        async (payload) => {
          const m = payload.new as any;
          if (
            m.parent_message_id ||
            !visibleChannelIds.current.has(m.channel_id)
          )
            return;
          // Look up author name from cached members ref; only fetch from DB if unknown
          const cachedMember = membersRef.current.find(
            (mb) => mb.id === m.user_id,
          );
          let authorName = cachedMember?.display_name || "";
          if (!cachedMember) {
            const { data: prof } = await supabase
              .from("profiles")
              .select("display_name")
              .eq("id", m.user_id)
              .maybeSingle();
            authorName = prof?.display_name || "";
          }
          if (!subscribed || !visibleChannelIds.current.has(m.channel_id))
            return;
          const isViewing =
            viewingRef.current &&
            atLatestRef.current &&
            document.visibilityState === "visible" &&
            selectedIdRef.current === m.channel_id;
          const fromMe = m.user_id === currentUserId;
          if (isViewing) void markRead(m.channel_id);
          setChannelMeta((prev) => {
            const next = new Map(prev);
            const existing = next.get(m.channel_id) || { unread: false };
            next.set(m.channel_id, {
              ...existing,
              lastMessage: m.content,
              lastMessageAt: m.created_at,
              lastAuthor: authorName,
              lastAuthorId: m.user_id,
              // The active channel is read immediately. A message sent from this
              // account on another device must not erase older unread items here.
              unread: isViewing ? false : fromMe ? existing.unread : true,
              unreadCount: isViewing
                ? 0
                : fromMe
                  ? existing.unreadCount || 0
                  : (existing.unreadCount || 0) + 1,
              mentionCandidates: isViewing
                ? []
                : !fromMe && m.content.includes("@")
                  ? [m.content, ...(existing.mentionCandidates || [])].slice(
                      0,
                      500,
                    )
                  : existing.mentionCandidates,
            });
            return next;
          });
        },
      )
      .subscribe();
    return () => {
      subscribed = false;
      supabase.removeChannel(ch);
    };
  }, [currentUserId, activeClubId, markRead]);
  useEffect(() => {
    if (!currentUserId || !activeClubId) return;
    let cancelled = false;
    setMembersLoading(true);
    setMembersError(null);
    (async () => {
      try {
        const memberRows = await memberData(
          supabase
            .from("club_members")
            .select("user_id, role")
            .eq("club_id", activeClubId),
          "Load chat members",
        );
        const memberIds = memberRows.map((row) => row.user_id);
        const profileRows =
          memberIds.length > 0
            ? await memberData(
                supabase
                  .from("profiles")
                  .select("id, display_name, avatar_url")
                  .in("id", memberIds),
                "Load chat member profiles",
              )
            : [];
        const roles = new Map(memberRows.map((row) => [row.user_id, row.role]));
        const list = profileRows
          .filter((profile) => profile.id && profile.display_name)
          .map((profile) => ({
            id: profile.id,
            display_name: profile.display_name,
            avatar_url: profile.avatar_url,
            role:
              roles.get(profile.id) === "admin"
                ? ("admin" as const)
                : ("member" as const),
          }));
        if (!cancelled) setMembers(list);
      } catch (memberError) {
        console.error("[ChatPage] member rail hydrate failed", memberError);
        if (!cancelled) setMembersError(memberErrorMessage(memberError));
      } finally {
        if (!cancelled) setMembersLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [currentUserId, activeClubId, membersRequest]);

  /* ═══ FETCH MESSAGES ═══ */
  const selectedChannelId = selectedChannel?.id;
  const [latestSignal, setLatestSignal] = useState(0);
  const onAtLatestChange = useCallback(
    (atLatest: boolean) => {
      const wasLatest = atLatestRef.current;
      atLatestRef.current = atLatest;
      if (
        atLatest &&
        !wasLatest &&
        selectedChannelId &&
        !messagesLoading &&
        lastReadAt !== undefined
      )
        void markRead(selectedChannelId);
    },
    [selectedChannelId, markRead, messagesLoading, lastReadAt],
  );
  const loadLatest = async () => {
    if (!selectedChannelId) return;
    const channelId = selectedChannelId;
    if (await fetchMessages(channelId)) {
      if (selectedIdRef.current !== channelId) return;
      setJumpSignal(null);
      setLatestSignal((value) => value + 1);
      void markRead(channelId);
    }
  };
  useEffect(() => {
    if (!selectedChannelId || !currentUserId || managingChannels) return;
    let cancelled = false;

    const targetMessageId = pendingContextRef.current;
    pendingContextRef.current = null;
    const loadMessages = targetMessageId
      ? fetchMessagesAround(selectedChannelId, targetMessageId).then(
          (found) => found || fetchMessages(selectedChannelId),
        )
      : fetchMessages(selectedChannelId);

    // Capture the saved position alongside the timeline, before acknowledging
    // the visit. A failed timeline read must never mark unseen messages read.
    const loadReadPosition = memberData(
      supabase
        .from("channel_read_states")
        .select("last_read_at")
        .eq("channel_id", selectedChannelId)
        .eq("user_id", currentUserId)
        .maybeSingle(),
      "Load channel read state",
    )
      .then((row) => {
        if (!cancelled) setLastReadAt(row?.last_read_at ?? null);
        return true;
      })
      .catch(() => {
        if (!cancelled) setLastReadAt(null);
        return false;
      });
    void Promise.all([loadMessages, loadReadPosition]).then(
      ([loaded, readAvailable]) => {
        if (cancelled || !loaded) return;
        if (
          readAvailable &&
          !targetMessageId &&
          timelinePositions.current[selectedChannelId]?.atLatest !== false
        ) {
          void markRead(selectedChannelId);
        }

        // Deep-link jump: land on the notification's message once loaded.
        if (targetMessageId) {
          setJumpSignal((prev) => ({
            id: targetMessageId,
            n: (prev?.n ?? 0) + 1,
          }));
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, [
    fetchMessages,
    fetchMessagesAround,
    selectedChannelId,
    currentUserId,
    managingChannels,
    markRead,
  ]);

  const handleLoadMore = useCallback(() => {
    if (selectedChannel) loadOlderMessages(selectedChannel.id);
  }, [selectedChannel, loadOlderMessages]);

  /* ═══ ACTIONS ═══ */
  const handleSend = async (imageUrls?: string[]) => {
    if (!selectedChannel || !user || !club) return false;
    const channelId = selectedChannel.id;
    if (sendLocks.current.has(channelId)) return false;
    const draftText = newMessage;
    const replyTarget = replyingTo;
    const content = [applySlashCommand(draftText.trim()), ...(imageUrls || [])]
      .filter(Boolean)
      .join("\n");
    if (!content) return false;

    const intent = sendIntents.begin({
      club_id: club.id,
      channel_id: channelId,
      user_id: user.id,
      content,
      reply_to_id: replyTarget?.id ?? null,
    });
    sendLocks.current.add(channelId);
    setSendingRooms(new Set(sendLocks.current));
    play("tap");
    if (selectedIdRef.current === channelId) {
      stopTyping();
      const currentDraft = composerDraft.current;
      const matchesDraft =
        currentDraft.text === draftText &&
        currentDraft.reply?.id === replyTarget?.id;
      if (matchesDraft) {
        composerDraft.current = { text: "", reply: null };
        setNewMessage("");
        setReplyingTo(null);
      }
    }
    if (readChatDraft(user.id, channelId) === draftText)
      writeChatDraft(user.id, channelId, "");

    const replyToPreview = replyTarget
      ? {
          id: replyTarget.id,
          content: replyTarget.content,
          user_id: replyTarget.user_id,
          display_name: replyTarget.profiles?.display_name,
        }
      : null;

    const optimisticMsg: Message = {
      id: intent.id,
      channel_id: selectedChannel.id,
      user_id: user.id,
      content,
      parent_message_id: null,
      is_pinned: false,
      created_at: new Date().toISOString(),
      edited_at: null,
      profiles: {
        display_name: currentDisplayName || "You",
        avatar_url:
          membersRef.current.find((member) => member.id === user.id)
            ?.avatar_url || null,
      },
      reply_count: 0,
      reactions: [],
      reply_to_id: replyTarget?.id ?? null,
      reply_to: replyToPreview,
      _optimistic: true,
    };
    if (selectedIdRef.current === channelId)
      setMessages((prev) =>
        prev.some((message) => message.id === intent.id)
          ? prev
          : mergeTimeline(prev, [optimisticMsg]),
      );

    try {
      const { message, inserted } = await sendChatMessage(intent);
      sendIntents.complete(intent);
      if (selectedIdRef.current === channelId) {
        setMessages((previous) => {
          const current = previous.find((row) => row.id === intent.id);
          if (current && !current._optimistic) return previous;
          return mergeTimeline(previous, [
            {
              ...message,
              reply_count: 0,
              reactions: [],
              reply_to: replyToPreview,
            },
          ]);
        });
      }
      if (!inserted) return true;
      // Fire-and-forget: push notification + link preview generation.
      void supabase.functions
        .invoke("send-push-notification", {
          body: {
            record: {
              id: message.id,
              channel_id: message.channel_id,
              user_id: message.user_id,
              content: message.content,
              reply_to_author_id: replyTarget?.user_id ?? null,
            },
          },
        })
        .catch(() => {});

      return true;
    } catch {
      if (selectedIdRef.current === channelId) {
        // A confirmed realtime echo can beat a lost HTTP acknowledgment.
        if (
          messageWindowRef.current.some(
            (message) =>
              message.id === intent.id &&
              !message._optimistic &&
              message.user_id === intent.user_id &&
              message.channel_id === intent.channel_id &&
              message.content === intent.content &&
              (message.reply_to_id ?? null) === intent.reply_to_id,
          )
        ) {
          sendIntents.complete(intent);
          return true;
        }
        setMessages((previous) =>
          previous.filter(
            (message) => message.id !== intent.id || !message._optimistic,
          ),
        );
        if (!composerDraft.current.text && !composerDraft.current.reply) {
          setNewMessage((current) => current || draftText);
          if (replyTarget) setReplyingTo((current) => current ?? replyTarget);
        }
      } else if (draftText && !readChatDraft(user.id, channelId)) {
        writeChatDraft(user.id, channelId, draftText);
      }
      toast.error("Couldn’t send. Check your connection and try again.");
      return false;
    } finally {
      sendLocks.current.delete(channelId);
      setSendingRooms(new Set(sendLocks.current));
    }
  };

  const handleTogglePin = useCallback(
    async (msg: Message) => {
      const changed = await togglePin(msg);
      if (!changed) return;
      if (showPinned && selectedIdRef.current === msg.channel_id) {
        if (msg.is_pinned) {
          setPinnedMessages((prev) => prev.filter((m) => m.id !== msg.id));
        } else {
          setPinnedMessages((prev) => [msg, ...prev]);
        }
      }
    },
    [togglePin, showPinned],
  );

  const loadPinnedMessages = async () => {
    if (!selectedChannel) return;
    const id = selectedChannel.id;
    const request = ++pinRequest.current;
    setShowPinned(true);
    setPinnedLoading(true);
    try {
      const data = await memberData(
        supabase
          .from("messages")
          .select("*, profiles:user_id(display_name, avatar_url)")
          .eq("channel_id", selectedChannel.id)
          .eq("is_pinned", true)
          .order("created_at", { ascending: false }),
        "Load pinned messages",
      );
      if (request === pinRequest.current && id === selectedIdRef.current)
        setPinnedMessages(data || []);
    } catch (loadError) {
      if (request !== pinRequest.current || id !== selectedIdRef.current)
        return;
      setShowPinned(false);
      toast.error(memberErrorMessage(loadError));
    } finally {
      if (request === pinRequest.current && id === selectedIdRef.current)
        setPinnedLoading(false);
    }
  };

  const handleCreateChannel = async (name: string, categoryId: string) => {
    if (!user || !activeClubId) return;
    try {
      await memberData(
        supabase
          .from("channels")
          .insert({
            club_id: activeClubId,
            name,
            category_id: categoryId || null,
            created_by: user.id,
            position: channels.length,
          })
          .select("id"),
        "Create channel",
      );
      play("success");
      void fetchChannels();
    } catch (createError) {
      toast.error(memberErrorMessage(createError));
    }
  };

  const handleEditChannel = async (channelId: string, newName: string) => {
    if (!user) return;
    try {
      await memberData(
        supabase
          .from("channels")
          .update({ name: newName })
          .eq("id", channelId)
          .select("id"),
        "Rename channel",
      );
      play("success");
      toast.success("Channel renamed");
      setChannels((prev) =>
        prev.map((ch) => (ch.id === channelId ? { ...ch, name: newName } : ch)),
      );
      if (selectedChannel?.id === channelId) {
        setSelectedChannel((prev) =>
          prev ? { ...prev, name: newName } : prev,
        );
      }
    } catch (updateError) {
      toast.error(memberErrorMessage(updateError));
    }
  };

  const handleUpdateChannel = async (
    channelId: string,
    updates: Partial<
      Pick<
        Channel,
        | "name"
        | "description"
        | "icon"
        | "category_id"
        | "is_default"
        | "channel_type"
        | "post_permission"
      >
    >,
  ): Promise<boolean> => {
    if (!user) return false;
    try {
      await memberData(
        supabase
          .from("channels")
          .update(updates as any)
          .eq("id", channelId)
          .select("id"),
        "Update channel",
      );
    } catch (updateError) {
      toast.error(memberErrorMessage(updateError));
      return false;
    }
    play("success");
    toast.success("Channel updated");
    setChannels((prev) =>
      prev.map((ch) => (ch.id === channelId ? { ...ch, ...updates } : ch)),
    );
    if (selectedChannel?.id === channelId) {
      setSelectedChannel((prev) =>
        prev ? ({ ...prev, ...updates } as Channel) : prev,
      );
    }
    return true;
  };

  const handleDeleteChannel = async (channelId: string) => {
    if (!user) return;
    // messages.channel_id has ON DELETE CASCADE — no need to nuke rows client-side.
    try {
      await memberData(
        supabase.from("channels").delete().eq("id", channelId).select("id"),
        "Delete channel",
      );
      play("success");
      toast.success("Channel deleted");
      setChannels((prev) => prev.filter((ch) => ch.id !== channelId));
      if (selectedChannel?.id === channelId) {
        setSelectedChannel(null);
        setMessages([]);
        setSettingsChannel(null);
      }
    } catch (deleteError) {
      toast.error(memberErrorMessage(deleteError));
    }
  };

  const handleCreateCategory = async (name: string) => {
    if (!user || !activeClubId) return;
    try {
      await memberData(
        supabase
          .from("channel_categories")
          .insert({ club_id: activeClubId, name, position: categories.length })
          .select("id"),
        "Create channel category",
      );
      play("success");
      void fetchChannels();
    } catch (createError) {
      toast.error(memberErrorMessage(createError));
    }
  };

  const handleReorderChannels = async (
    categoryId: string | null,
    reordered: Channel[],
  ) => {
    setChannels((prev) => {
      const inCategory = (channel: Channel) =>
        categoryId === null
          ? !channel.category_id
          : channel.category_id === categoryId;
      const others = prev.filter((ch) => !inCategory(ch));
      const updated = reordered.map((ch, i) => ({ ...ch, position: i }));
      return [...others, ...updated].sort((a, b) => a.position - b.position);
    });
    await Promise.all(
      reordered.map((ch, i) =>
        supabase.from("channels").update({ position: i }).eq("id", ch.id),
      ),
    );
  };

  const selectChannel = useCallback(
    (ch: Channel, fromMember = true) => {
      if (ch.id === selectedChannel?.id) {
        setManagingChannels(false);
        return;
      }
      // Immediately update selected channel & header
      selectedIdRef.current = ch.id;
      setSelectedChannel(ch);
      // Clear all channel-specific state atomically
      setMessages([]);
      setJumpSignal(null);
      setShowMembers(false);
      setShowMobileActions(false);
      setReplyingTo(null);
      setShowPinned(false);
      setPinnedMessages([]);
      setLastReadAt(undefined);
      setShowSearch(false);
      setSearchQuery("");
      setSearchResults(null);
      cancelEdit();
      setNewMessage(user ? readChatDraft(user.id, ch.id) : "");
      setManagingChannels(false);
      if (fromMember) play("tap");
    },
    [selectedChannel?.id, user, cancelEdit, play, setMessages],
  );

  // Jump to a message in the main list (from the pinned panel). Closes the
  // pinned/search side view first so the list is on screen.
  const jumpToMessage = useCallback(
    async (id: string) => {
      const channelId = selectedIdRef.current;
      if (!channelId) return;
      setShowPinned(false);
      setShowSearch(false);
      setSearchResults(null);
      const found =
        messageWindowRef.current.some((message) => message.id === id) ||
        (await fetchMessagesAround(channelId, id));
      if (selectedIdRef.current !== channelId) return;
      if (!found) {
        toast.error("Could not load that message");
        return;
      }
      setJumpSignal((previous) => ({ id, n: (previous?.n ?? 0) + 1 }));
    },
    [fetchMessagesAround],
  );

  // Home shortcuts, copied message links, and in-app room selection all restore
  // the destination room's draft and clear the previous room's transient UI.
  useEffect(() => {
    const channelId = searchParams.get("channel");
    const scope = searchParams.get("search");
    const wantsSearch = scope === "channel" || scope === "all";
    if (!channels.length || (!channelId && !wantsSearch && selectedChannel))
      return;
    const requested = channelId
      ? channels.find((room) => room.id === channelId)
      : null;
    const target = requested ?? selectedChannel ?? defaultChatChannel(channels);
    if (!target) return;
    if (channelId && !requested) toast.error("This channel is unavailable.");
    const messageId = requested ? searchParams.get("message") : null;
    if (messageId && (target.id !== selectedChannel?.id || managingChannels)) {
      pendingContextRef.current = messageId;
    } else if (messageId) {
      void jumpToMessage(messageId);
    }
    selectChannel(target, false);
    if (wantsSearch) {
      setShowSearch(true);
      setSearchScope(scope);
      setShowPinned(false);
      setShowMembers(false);
    }
    if (!channelId && !wantsSearch) return;
    const rest = new URLSearchParams(searchParams);
    for (const key of ["channel", "message", "search"]) rest.delete(key);
    setSearchParams(rest, { replace: true });
  }, [
    channels,
    searchParams,
    setSearchParams,
    selectChannel,
    selectedChannel,
    managingChannels,
    jumpToMessage,
  ]);

  const openSearchResult = async (message: Message) => {
    const targetChannel = channels.find(
      (channel) => channel.id === message.channel_id,
    );
    if (!targetChannel) {
      toast.error("That channel is no longer available");
      return;
    }

    setShowSearch(false);
    setSearchQuery("");
    setSearchResults(null);
    if (targetChannel.id !== selectedChannel?.id) {
      pendingContextRef.current = message.id;
      selectChannel(targetChannel);
      return;
    }

    // Search opens a window around the result even when it was previously
    // paged into history. Jump to latest can then fetch fresh arrivals.
    setMessages([]);
    setJumpSignal(null);
    const found = await fetchMessagesAround(targetChannel.id, message.id);
    if (selectedIdRef.current !== targetChannel.id) return;
    if (found) setJumpSignal(previous => ({ id: message.id, n: (previous?.n ?? 0) + 1 }));
    else toast.error("Could not load that message");
  };

  // A message draft survives channel switches, route changes, and accidental
  // PWA closes without requiring any server-side schema or synchronization.
  useEffect(() => {
    if (!user || !selectedChannel) return;
    writeChatDraft(user.id, selectedChannel.id, newMessage);
  }, [newMessage, selectedChannel, user]);

  /* ═══ DB-SIDE SEARCH ═══ */
  useEffect(() => {
    if (!showSearch || searchQuery.trim().length < 2 || !selectedChannel) {
      setSearchResults(null);
      setSearchLoading(false);
      setSearchError(null);
      return;
    }
    let cancelled = false;
    setSearchLoading(true);
    setSearchError(null);
    const timer = setTimeout(async () => {
      try {
        let query = supabase
          .from("messages")
          .select("*, profiles:user_id(display_name, avatar_url)")
          .is("parent_message_id", null)
          .ilike("content", chatSearchPattern(searchQuery))
          .order("created_at", { ascending: false })
          .limit(75);

        if (searchScope === "channel") {
          query = query.eq("channel_id", selectedChannel.id);
        } else {
          const visibleChannelIds = channels.map((channel) => channel.id);
          if (visibleChannelIds.length === 0) {
            if (!cancelled) setSearchResults([]);
            return;
          }
          query = query.in("channel_id", visibleChannelIds);
        }
        const data = await memberData(query, "Search messages");
        if (!cancelled)
          setSearchResults(
            (data ?? []).map((m) => ({ ...m, reply_count: 0, reactions: [] })),
          );
      } catch (error) {
        if (!cancelled) {
          setSearchResults(null);
          setSearchError(memberErrorMessage(error));
        }
      } finally {
        if (!cancelled) setSearchLoading(false);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    channels,
    searchQuery,
    searchScope,
    showSearch,
    selectedChannel,
    searchAttempt,
  ]);

  // Fast search from anywhere in Chat. Escape closes transient panels before
  // it can bubble into browser/PWA chrome.
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        const room = selectedChannel ?? defaultChatChannel(channels);
        if (!room || event.repeat || settingsChannel || showMobileActions)
          return;
        event.preventDefault();
        if (managingChannels) {
          selectChannel(room, false);
          setSearchScope("all");
        }
        setShowPinned(false);
        setShowMembers(false);
        setShowSearch(true);
      } else if (
        event.key === "Escape" &&
        (showSearch || showPinned || showMembers)
      ) {
        setShowSearch(false);
        setShowPinned(false);
        setShowMembers(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    showMembers,
    showPinned,
    showSearch,
    channels,
    selectedChannel,
    selectChannel,
    managingChannels,
    showMobileActions,
    settingsChannel,
  ]);

  const channelType = selectedChannel?.channel_type || "general";
  const postPermission = selectedChannel?.post_permission || "all";
  const isAnnouncement = channelType === "announcements";
  const isAdminOnly = channelType === "admin_only";
  const canPost = postPermission === "all" || isClubAdmin;
  const lockedReason = isAdminOnly
    ? "Admin-only channel"
    : isAnnouncement
      ? "Only admins can post announcements"
      : "Only admins can post here";

  if (channelError && channels.length === 0) {
    return (
      <div
        className="dh-chat chat-viewport member-page flex min-h-0 min-w-0 items-center justify-center overflow-hidden px-4"
        data-keyboard-open={keyboardOpen}
        style={{ height: chatHeight }}
      >
        <div className="w-full max-w-md">
          <MemberLoadError
            message={channelError}
            onRetry={() => void fetchChannels()}
          />
        </div>
      </div>
    );
  }

  return (
    <div
      className="dh-chat chat-viewport flex min-h-0 min-w-0 overflow-hidden"
      data-keyboard-open={keyboardOpen}
      style={{ height: chatHeight }}
    >
      {managingChannels && isClubAdmin ? (
        <div className="chat-manage-pane w-full min-w-0 overflow-y-auto overscroll-contain">
          <ChannelList
            onFinishManaging={() => setManagingChannels(false)}
            channels={channels}
            categories={categories}
            channelMeta={channelMeta}
            selectedChannel={selectedChannel}
            currentUserId={user?.id}
            clubName={club?.name}
            onlineCount={
              members.filter((member) => onlineIds.has(member.id)).length
            }
            isAdmin={isClubAdmin}
            loading={loading}
            onSelectChannel={selectChannel}
            onCreateChannel={handleCreateChannel}
            onEditChannel={handleEditChannel}
            onReorderChannels={handleReorderChannels}
            onOpenSettings={setSettingsChannel}
            onCreateCategory={handleCreateCategory}
          />
        </div>
      ) : !selectedChannel ? (
        <div className="chat-entry-state" role="status">
          {loading || channels.length > 0 ? (
            <>
              <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />{" "}
              Opening chat…
            </>
          ) : (
            <>
              <span>No channels yet</span>
              {isClubAdmin && (
                <Button
                  variant="outline"
                  onClick={() => setManagingChannels(true)}
                >
                  Manage channels
                </Button>
              )}
            </>
          )}
        </div>
      ) : (
        <div className="chat-conversation flex flex-col flex-1 min-w-0">
          <ConversationHeader
            room={selectedChannel}
            clubName={club?.name}
            searchOpen={showSearch}
            pinsOpen={showPinned}
            membersOpen={showMembers}
            menuOpen={showMobileActions}
            channels={channels}
            categories={categories}
            channelMeta={channelMeta}
            onSelectChannel={selectChannel}
            onManageChannels={
              isClubAdmin ? () => setManagingChannels(true) : undefined
            }
            onSearch={() => {
              setShowSearch(!showSearch);
              setShowPinned(false);
              setShowMembers(false);
              if (showSearch) setSearchQuery("");
            }}
            onPins={() => {
              setShowSearch(false);
              setShowMembers(false);
              if (showPinned) setShowPinned(false);
              else void loadPinnedMessages();
            }}
            onMembers={() => {
              setShowMembers(!showMembers);
              setShowSearch(false);
              setShowPinned(false);
            }}
            onMedia={hasSharedMedia ? () => navigate("/shared") : undefined}
            onSettings={() => setSettingsChannel(selectedChannel)}
            onMenu={() => setShowMobileActions(true)}
          />
          {connection === "reconnecting" && (
            <div className="chat-connection-notice" role="status">
              <span /> Reconnecting…
              <button
                type="button"
                onClick={() =>
                  selectedChannel &&
                  void fetchMessages(selectedChannel.id, undefined, true)
                }
              >
                Retry sync
              </button>
            </div>
          )}
          <div className="flex flex-1 min-h-0">
            {/* Keep the member rail beside the timeline on wide screens and
              give it the full content pane on smaller screens. */}
            <div
              className={cn(
                "flex flex-col flex-1 min-w-0 min-h-0 overflow-hidden",
                showMembers && "hidden xl:flex",
              )}
            >
              {showSearch && selectedChannel ? (
                <ChatSearchPanel
                  query={searchQuery}
                  onQueryChange={setSearchQuery}
                  scope={searchScope}
                  onScopeChange={setSearchScope}
                  currentChannel={selectedChannel}
                  channels={channels}
                  results={searchResults ?? []}
                  loading={searchLoading}
                  error={searchError}
                  onRetry={() => setSearchAttempt((count) => count + 1)}
                  onSelectResult={(message) => void openSearchResult(message)}
                  onClose={() => {
                    setShowSearch(false);
                    setSearchQuery("");
                    setSearchResults(null);
                  }}
                />
              ) : showPinned ? (
                <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-sm font-bold flex items-center gap-1.5">
                      <Pin
                        className="w-3.5 h-3.5"
                        style={{ color: "hsl(var(--premium-warm))" }}
                      />{" "}
                      Pinned Messages
                    </h3>
                    <button
                      onClick={() => setShowPinned(false)}
                      className="flex h-11 w-11 items-center justify-center rounded-xl hover:bg-muted/50"
                      aria-label="Close pinned messages"
                    >
                      <X className="w-4 h-4 text-muted-foreground/70" />
                    </button>
                  </div>
                  <div className="space-y-2">
                    {pinnedLoading ? (
                      <div
                        className="flex items-center justify-center gap-2 py-10 text-xs font-medium text-muted-foreground/60"
                        role="status"
                      >
                        <Loader2 className="h-4 w-4 animate-spin" /> Loading
                        pinned messages
                      </div>
                    ) : (
                      pinnedMessages.map((msg) => (
                        <div
                          key={msg.id}
                          className="glass-card relative overflow-hidden"
                        >
                          <button
                            type="button"
                            onClick={() => void jumpToMessage(msg.id)}
                            className="w-full p-3.5 pr-14 text-left hover:bg-muted/10 transition-colors btn-press"
                            title="Jump to message"
                          >
                            <div className="flex items-center gap-2 mb-1.5 relative z-10">
                              <UserAvatar
                                userId={msg.user_id}
                                name={msg.profiles?.display_name || "?"}
                                avatarUrl={msg.profiles?.avatar_url}
                                size={24}
                              />
                              <span className="text-[11px] font-bold text-foreground/80">
                                {msg.profiles?.display_name}
                              </span>
                              <span className="text-[9px] text-muted-foreground/70">
                                {format(
                                  new Date(msg.created_at),
                                  "MMM d, h:mm a",
                                )}
                              </span>
                            </div>
                            <p className="text-[13px] text-foreground/80 leading-relaxed pl-8 relative z-10 line-clamp-3">
                              {msg.content}
                            </p>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleTogglePin(msg)}
                            className="absolute right-1.5 top-1.5 flex h-11 w-11 items-center justify-center rounded-xl hover:bg-muted/50 transition-colors"
                            title="Unpin"
                            aria-label="Unpin message"
                          >
                            <Pin className="w-3.5 h-3.5 text-premium-warm" />
                          </button>
                        </div>
                      ))
                    )}
                    {!pinnedLoading && pinnedMessages.length === 0 && (
                      <p className="text-xs text-muted-foreground/70 text-center py-8">
                        No pinned messages in this channel
                      </p>
                    )}
                  </div>
                </div>
              ) : (
                <>
                  {messageError ? (
                    <div className="flex flex-1 items-center justify-center overflow-y-auto p-4">
                      <div className="w-full max-w-md">
                        <MemberLoadError
                          compact
                          message={messageError}
                          onRetry={() => {
                            if (selectedChannel)
                              void fetchMessages(selectedChannel.id);
                          }}
                        />
                      </div>
                    </div>
                  ) : (
                    <MessageList
                      key={selectedChannel?.id || "none"}
                      messages={messages}
                      selectedChannel={selectedChannel}
                      userId={user?.id}
                      currentDisplayName={currentDisplayName}
                      onlineUserIds={onlineIds}
                      onToggleReaction={toggleReaction}
                      onReply={canPost ? startReply : undefined}
                      onReplyJump={jumpToMessage}
                      onTogglePin={handleTogglePin}
                      onStartEditing={startEditing}
                      onDeleteMessage={deleteMessage}
                      onSaveEdit={handleSaveEdit}
                      editingMessageId={editingMessageId}
                      editContent={editContent}
                      onEditContentChange={setEditContent}
                      onCancelEdit={cancelEdit}
                      jumpSignal={jumpSignal}
                      onLoadMore={handleLoadMore}
                      hasMore={hasMore}
                      hasNewer={hasNewer}
                      onLoadLatest={() => void loadLatest()}
                      scrollToBottomTrigger={latestSignal}
                      loadingMore={loadingMore}
                      loading={messagesLoading}
                      olderError={olderError}
                      onAtLatestChange={onAtLatestChange}
                      savedPosition={
                        timelinePositions.current[selectedChannel?.id || ""]
                      }
                      onPositionChange={(position) => {
                        if (selectedChannel)
                          timelinePositions.current[selectedChannel.id] =
                            position;
                      }}
                      isSearchActive={false}
                      lastReadAt={lastReadAt}
                    />
                  )}
                  <div className="chat-composer-dock flex-shrink-0 z-10">
                    <AnimatePresence>
                      {typingUsers.length > 0 && (
                        <motion.div
                          initial={{ opacity: 0, y: 4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: 4 }}
                          transition={{ duration: 0.15 }}
                          className="px-4 sm:px-5 pt-1.5 pb-0 flex items-center gap-1.5"
                        >
                          <div className="flex gap-[3px] items-center">
                            {[0, 1, 2].map((i) => (
                              <motion.span
                                key={i}
                                className="w-1.5 h-1.5 rounded-full bg-muted-foreground/50 block"
                                animate={{ y: [0, -4, 0] }}
                                transition={{
                                  duration: 0.6,
                                  repeat: Infinity,
                                  delay: i * 0.15,
                                  ease: "easeInOut",
                                }}
                              />
                            ))}
                          </div>
                          {/* Discord-style typing line: bold the names,
                              italicise the verb, end with an ellipsis so the
                              animation reads as in-progress speech. */}
                          <span className="text-[10px] text-muted-foreground/65 font-medium italic">
                            {typingUsers.length === 1 ? (
                              <>
                                <span className="font-bold not-italic text-foreground/80">
                                  {typingUsers[0]}
                                </span>{" "}
                                is typing…
                              </>
                            ) : typingUsers.length <= 3 ? (
                              <>
                                <span className="font-bold not-italic text-foreground/80">
                                  {typingUsers.join(", ")}
                                </span>{" "}
                                are typing…
                              </>
                            ) : (
                              <>Several people are typing…</>
                            )}
                          </span>
                        </motion.div>
                      )}
                    </AnimatePresence>
                    {/* Inline-reply bar */}
                    <AnimatePresence>
                      {replyingTo && canPost && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: "auto" }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ duration: 0.15 }}
                          className="px-4 sm:px-5 pt-1.5"
                        >
                          <div className="chat-reply-context flex items-center gap-2 rounded-lg bg-muted/25 border border-border/15 pl-3">
                            <Reply className="w-3.5 h-3.5 flex-shrink-0 text-primary/70 -scale-x-100" />
                            <span className="min-w-0 flex-1">
                              <strong className="block text-xs text-foreground">
                                {replyingTo.profiles?.display_name ||
                                  "Club member"}
                              </strong>
                              <span className="block truncate text-xs text-muted-foreground">
                                {chatMessagePreview(replyingTo.content, 100)}
                              </span>
                            </span>
                            <button
                              onClick={() => setReplyingTo(null)}
                              className="ml-auto w-11 h-11 rounded-md flex items-center justify-center hover:bg-muted/50 transition-colors flex-shrink-0"
                              aria-label="Cancel reply"
                            >
                              <X className="w-3.5 h-3.5 text-muted-foreground/70" />
                            </button>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                    <AnimatePresence initial={false} mode="wait">
                      {canPost ? (
                        <motion.div
                          key="composer"
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: 6 }}
                          transition={{
                            duration: 0.16,
                            ease: [0.22, 1, 0.36, 1],
                          }}
                        >
                          <MessageComposer
                            key={selectedChannel.id}
                            ref={composerRef}
                            value={newMessage}
                            onChange={setNewMessage}
                            onSend={handleSend}
                            onTyping={broadcastTyping}
                            disabled={sending}
                            attachmentDraft={
                              attachmentDrafts[selectedChannel?.id || ""] || {
                                images: [],
                                files: [],
                              }
                            }
                            onAttachmentDraftChange={(update) => {
                              const id = selectedChannel?.id || "";
                              setAttachmentDrafts((previous) => ({
                                ...previous,
                                [id]: update(
                                  previous[id] || { images: [], files: [] },
                                ),
                              }));
                            }}
                            placeholder={
                              isAnnouncement
                                ? `Post an announcement to #${selectedChannel?.name || ""}`
                                : `Message #${selectedChannel?.name || ""}`
                            }
                            members={members}
                            userId={user?.id}
                          />
                        </motion.div>
                      ) : (
                        <motion.div
                          key="locked"
                          role="status"
                          aria-live="polite"
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: 6 }}
                          transition={{
                            duration: 0.16,
                            ease: [0.22, 1, 0.36, 1],
                          }}
                          className="flex items-center gap-2 px-4 py-3 text-[12px] font-semibold text-muted-foreground/80"
                          style={{
                            background: "hsl(var(--muted) / 0.3)",
                            borderTop: "1px solid hsl(var(--border) / 0.2)",
                            paddingBottom:
                              "calc(0.75rem + env(safe-area-inset-bottom, 0px))",
                          }}
                        >
                          <Lock
                            className="w-3.5 h-3.5 text-muted-foreground/60 flex-shrink-0"
                            aria-hidden="true"
                          />
                          <span>{lockedReason}</span>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </>
              )}
            </div>
            {showMembers && (
              <div className="w-full min-w-0 border-l border-border/20 xl:w-[248px] xl:flex-shrink-0">
                <ChatMembersPanel
                  loading={membersLoading}
                  error={membersError}
                  onRetry={retryMembers}
                  members={members}
                  onlineUserIds={onlineIds}
                  currentUserId={user?.id}
                  onClose={() => setShowMembers(false)}
                />
              </div>
            )}
          </div>
        </div>
      )}
      {settingsChannel && (
        <ChannelSettingsDialog
          channel={settingsChannel}
          categories={categories}
          open={!!settingsChannel}
          isAdmin={isClubAdmin}
          onOpenChange={(open) => {
            if (!open) setSettingsChannel(null);
          }}
          onNotificationChange={(id, mode) => {
            setChannels((previous) =>
              previous.map((room) =>
                room.id === id ? { ...room, notificationMode: mode } : room,
              ),
            );
            setSelectedChannel((previous) =>
              previous?.id === id
                ? { ...previous, notificationMode: mode }
                : previous,
            );
            void queryClient.invalidateQueries({
              queryKey: chatUnreadKey(activeClubId, currentUserId, isClubAdmin),
            });
          }}
          onUpdate={handleUpdateChannel}
          onDelete={handleDeleteChannel}
        />
      )}
      <ChatBottomSheet
        open={showMobileActions}
        onOpenChange={setShowMobileActions}
        title={selectedChannel ? `#${selectedChannel.name}` : "Channel actions"}
      >
        <div className="space-y-1">
          <Button
            variant="ghost"
            className="h-12 w-full justify-start"
            onClick={() => {
              setShowMobileActions(false);
              setShowSearch(false);
              setShowMembers(false);
              void loadPinnedMessages();
            }}
          >
            <Pin /> Pinned messages
          </Button>
          <Button
            variant="ghost"
            className="h-12 w-full justify-start"
            onClick={() => {
              setShowMobileActions(false);
              setShowMembers(true);
              setShowSearch(false);
              setShowPinned(false);
            }}
          >
            <UsersRound /> Members
          </Button>
          {hasSharedMedia && (
            <Button
              variant="ghost"
              className="h-12 w-full justify-start"
              onClick={() => {
                setShowMobileActions(false);
                navigate("/shared");
              }}
            >
              <Link2 /> Shared media
            </Button>
          )}
          {selectedChannel && (
            <Button
              variant="ghost"
              className="h-12 w-full justify-start"
              onClick={() => {
                setShowMobileActions(false);
                setSettingsChannel(selectedChannel);
              }}
            >
              <Bell /> Notifications & settings
            </Button>
          )}
        </div>
      </ChatBottomSheet>
    </div>
  );
}
