import { useState, useCallback, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { Message } from "@/components/chat/types";
import {
  HYDRATE_TIMEOUT_MS,
  QUERY_TIMEOUT_MS,
  withTimeout,
} from "@/lib/asyncGuards";
import { memberData, memberErrorMessage } from "@/lib/memberData";
import { beforeMessage, mergeTimeline } from "@/lib/chatTimeline";

const PAGE_SIZE = 50;

const MESSAGE_PAGE =
  "*, profiles:user_id(display_name, avatar_url), message_reactions(id, emoji, user_id)" as const;

type MessageRow = Omit<Message, "profiles"> & {
  profiles?: { display_name: string; avatar_url: string | null } | null;
  message_reactions: NonNullable<Message["reactionRows"]>;
};

function replyPreview(
  row: Pick<MessageRow, "id" | "content" | "user_id"> & {
    profiles?: { display_name: string } | null;
  },
) {
  return {
    id: row.id,
    content: row.content,
    user_id: row.user_id,
    display_name: row.profiles?.display_name,
  };
}

function shapeMessagePage(rows: MessageRow[], userId: string): Message[] {
  const byId = new Map(rows.map((row) => [row.id, row]));
  return rows.map(({ message_reactions, profiles, ...row }) => {
    const byEmoji = new Map<
      string,
      NonNullable<Message["reactions"]>[number]
    >();
    for (const { emoji, user_id } of message_reactions) {
      const reaction = byEmoji.get(emoji) || {
        emoji,
        count: 0,
        user_reacted: false,
      };
      reaction.count++;
      if (user_id === userId) reaction.user_reacted = true;
      byEmoji.set(emoji, reaction);
    }
    const quoted = row.reply_to_id && byId.get(row.reply_to_id);
    return {
      ...row,
      profiles: profiles ?? undefined,
      reactions: [...byEmoji.values()],
      reactionRows: message_reactions,
      reply_to: quoted ? replyPreview(quoted) : null,
    };
  });
}

export function useChatMessages(
  userId: string | undefined,
  channelId?: string,
  externalActiveRef?: React.RefObject<string | null>,
) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [hasNewer, setHasNewer] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [olderError, setOlderError] = useState<string | null>(null);
  const requestRef = useRef(0);
  const pendingPage = useRef<"window" | "older" | null>(null);
  // Track the active channel to discard stale fetch results
  const localChannelRef = useRef<string | null>(null);
  const activeChannelRef = externalActiveRef || localChannelRef;
  const controlledRoom = !!externalActiveRef || channelId !== undefined;
  const windowChannelRef = useRef<string | null>(null);
  if (!externalActiveRef && channelId !== undefined)
    localChannelRef.current = channelId;

  // A new full window always supersedes pending history, including a retry or
  // a same-room jump. An older request may finish only its own generation.
  const startWindow = useCallback(() => {
    pendingPage.current = "window";
    setLoading(true);
    setLoadingMore(false);
    setError(null);
    setOlderError(null);
    return ++requestRef.current;
  }, []);

  const beginRoom = useCallback(() => {
    startWindow();
    windowChannelRef.current = null;
    setMessages([]);
    setHasMore(false);
    setHasNewer(false);
  }, [startWindow]);

  const isCurrent = useCallback(
    (room: string, generation: number) =>
      activeChannelRef.current === room && requestRef.current === generation,
    [activeChannelRef],
  );

  // Most inline replies quote a neighbor already visible in the same page. Older
  // quotes hydrate in the background and never replace a newer edit or reaction.
  const loadMissingQuotes = useCallback(
    async (page: Message[], channelId: string, request: number) => {
      const ids = [
        ...new Set(
          page.flatMap((m) =>
            m.reply_to_id && !m.reply_to ? [m.reply_to_id] : [],
          ),
        ),
      ];
      if (!ids.length) return;
      try {
        const data = await memberData(
          supabase
            .from("messages")
            .select("id, content, user_id, profiles:user_id(display_name)")
            .eq("channel_id", channelId)
            .in("id", ids),
          "Load quoted chat messages",
        );
        if (!isCurrent(channelId, request)) return;
        const quotes = new Map(
          (data || []).map((m) => [m.id, replyPreview(m)]),
        );
        if (!quotes.size) return;
        setMessages((previous) =>
          previous.map((m) => {
            const quote = m.reply_to_id && quotes.get(m.reply_to_id);
            return m.channel_id === channelId && !m.reply_to && quote
              ? { ...m, reply_to: quote }
              : m;
          }),
        );
      } catch (err) {
        console.warn("[useChatMessages] quoted message unavailable", err);
      }
    },
    [isCurrent],
  );

  const fetchMessages = useCallback(
    async (
      channelId: string,
      before?: Pick<Message, "id" | "created_at">,
      preserveHistory = false,
    ) => {
      if (
        !userId ||
        (controlledRoom && activeChannelRef.current !== channelId)
      )
        return false;
      if (before) {
        if (activeChannelRef.current !== channelId || windowChannelRef.current !== channelId || pendingPage.current) {
          return false;
        }
        pendingPage.current = "older";
        setLoadingMore(true);
        setOlderError(null);
      } else if (!controlledRoom) {
        localChannelRef.current = channelId;
      }
      const request = before ? requestRef.current : startWindow();

      let query = supabase
        .from("messages")
        .select(MESSAGE_PAGE)
        .eq("channel_id", channelId)
        .is("parent_message_id", null)
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(PAGE_SIZE);

      if (before) query = query.or(beforeMessage(before));

      try {
        const { data, error: apiError } = await withTimeout(
          query,
          QUERY_TIMEOUT_MS,
          "chat messages",
        );
        if (apiError) throw apiError;
        if (!data) return false;

        // Discard result if user switched channels while this was in flight
        if (!isCurrent(channelId, request)) return false;

        const enriched = shapeMessagePage([...data].reverse(), userId);
        windowChannelRef.current = channelId;
        if (before) {
          setMessages((prev) => mergeTimeline(enriched, prev));
        } else {
          // Keep messages delivered by realtime while this page was loading.
          setMessages((prev) =>
            preserveHistory
              ? mergeTimeline(prev.filter(message => message.channel_id === channelId), enriched)
              : mergeTimeline(
                  enriched,
                  prev.filter(
                    (message) =>
                      message.channel_id === channelId &&
                      (message._optimistic ||
                        (!enriched.some(
                          (fetched) => fetched.id === message.id,
                        ) &&
                          message.created_at >=
                            (enriched[enriched.length - 1]?.created_at || ""))),
                  ),
                ),
          );
        }
        setHasMore(data.length === PAGE_SIZE);
        if (!before) setHasNewer(false);
        setOlderError(null);
        void loadMissingQuotes(enriched, channelId, request);
        return true;
      } catch (error) {
        if (isCurrent(channelId, request)) {
          console.error("[useChatMessages] fetch failed", error);
          if (before) setOlderError(memberErrorMessage(error));
          else setError(memberErrorMessage(error));
        }
        return false;
      } finally {
        if (isCurrent(channelId, request)) {
          pendingPage.current = null;
          if (before) setLoadingMore(false);
          else setLoading(false);
        }
      }
    },
    [userId, loadMissingQuotes, controlledRoom, activeChannelRef, startWindow, isCurrent],
  );

  /**
   * Load a focused window around one message. This makes notification and
   * search deep links reliable even when the target is older than the newest
   * 50-message page.
   */
  const fetchMessagesAround = useCallback(
    async (
      channelId: string,
      messageId: string,
      onUnavailable?: () => Promise<boolean>,
    ): Promise<boolean> => {
      if (
        !userId ||
        (controlledRoom && activeChannelRef.current !== channelId)
      )
        return false;
      if (!controlledRoom) localChannelRef.current = channelId;
      const request = startWindow();
      // Start recovery under the same request guard as the lookup. A caller
      // cannot distinguish a missing message from a superseded lookup by its
      // boolean result alone.
      const recover = async (): Promise<boolean> => {
        if (!isCurrent(channelId, request) || !onUnavailable) return false;
        return onUnavailable();
      };

      try {
        const { data: target, error: targetError } = await withTimeout(
          supabase
            .from("messages")
            .select(MESSAGE_PAGE)
            .eq("channel_id", channelId)
            .eq("id", messageId)
            .is("parent_message_id", null)
            .maybeSingle(),
          QUERY_TIMEOUT_MS,
          "chat target message",
        );
        if (targetError) throw targetError;
        if (!isCurrent(channelId, request)) return false;
        if (!target) return recover();

        const [olderResponse, newerResponse] = await withTimeout(
          Promise.all([
            withTimeout(
              supabase
                .from("messages")
                .select(MESSAGE_PAGE)
                .eq("channel_id", channelId)
                .is("parent_message_id", null)
                .or(beforeMessage(target))
                .order("created_at", { ascending: false })
                .order("id", { ascending: false })
                .limit(24),
              QUERY_TIMEOUT_MS,
              "chat context before",
            ),
            withTimeout(
              supabase
                .from("messages")
                .select(MESSAGE_PAGE)
                .eq("channel_id", channelId)
                .is("parent_message_id", null)
                .or(beforeMessage(target, "after"))
                .order("created_at", { ascending: true })
                .order("id", { ascending: true })
                .limit(26),
              QUERY_TIMEOUT_MS,
              "chat context after",
            ),
          ]),
          HYDRATE_TIMEOUT_MS,
          "chat message context",
        );

        if (olderResponse.error || newerResponse.error)
          throw olderResponse.error || newerResponse.error;
        const older = olderResponse.data,
          newer = newerResponse.data;
        if (!isCurrent(channelId, request)) return false;
        const raw = [...(older || [])]
          .reverse()
          .concat([target], (newer || []).slice(0, 25));
        const enriched = shapeMessagePage(raw, userId);
        windowChannelRef.current = channelId;
        setMessages(mergeTimeline(enriched));
        setHasMore((older || []).length === 24);
        setHasNewer((newer || []).length > 25);
        void loadMissingQuotes(enriched, channelId, request);
        return true;
      } catch (fetchError) {
        if (isCurrent(channelId, request)) {
          console.error("[useChatMessages] focused fetch failed", fetchError);
          if (onUnavailable) return recover();
          setError(memberErrorMessage(fetchError));
        }
        return false;
      } finally {
        if (isCurrent(channelId, request)) {
          pendingPage.current = null;
          setLoading(false);
        }
      }
    },
    [userId, loadMissingQuotes, controlledRoom, activeChannelRef, isCurrent, startWindow],
  );

  const loadOlderMessages = useCallback(
    (channelId: string) => {
      const oldest = messages[0];
      if (hasMore && oldest?.channel_id === channelId)
        void fetchMessages(channelId, oldest);
    },
    [hasMore, messages, fetchMessages],
  );

  return {
    beginRoom,
    messages,
    setMessages,
    hasMore,
    hasNewer:
      hasNewer &&
      windowChannelRef.current === (channelId || activeChannelRef.current),
    loadingMore,
    loading,
    olderError,
    error,
    fetchMessages,
    fetchMessagesAround,
    loadOlderMessages,
  };
}
