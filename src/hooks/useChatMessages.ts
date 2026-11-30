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
  "*, profiles:user_id(display_name, avatar_url), message_reactions(emoji, user_id)" as const;

type MessageRow = Omit<Message, "profiles"> & {
  profiles?: { display_name: string; avatar_url: string | null } | null;
  message_reactions: { emoji: string; user_id: string }[];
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
  const olderRequestRef = useRef(false);
  // Track the active channel to discard stale fetch results
  const localChannelRef = useRef<string | null>(null);
  const activeChannelRef = externalActiveRef || localChannelRef;
  const windowChannelRef = useRef<string | null>(null);
  if (!externalActiveRef && channelId !== undefined)
    localChannelRef.current = channelId;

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
        if (
          activeChannelRef.current !== channelId ||
          requestRef.current !== request
        )
          return;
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
    [activeChannelRef],
  );

  const fetchMessages = useCallback(
    async (
      channelId: string,
      before?: Pick<Message, "id" | "created_at">,
      preserveHistory = false,
    ) => {
      if (
        !userId ||
        (externalActiveRef && externalActiveRef.current !== channelId)
      )
        return false;
      // Track which channel this fetch is for
      if (!before) {
        if (!externalActiveRef) localChannelRef.current = channelId;
        setError(null);
        setLoading(true);
        requestRef.current++;
      }
      const request = requestRef.current;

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
        if (
          activeChannelRef.current !== channelId ||
          request !== requestRef.current
        )
          return false;

        const enriched = shapeMessagePage([...data].reverse(), userId);
        windowChannelRef.current = channelId;
        if (before) {
          setMessages((prev) => mergeTimeline(enriched, prev));
        } else {
          // Keep messages delivered by realtime while this page was loading.
          setMessages((prev) =>
            preserveHistory
              ? mergeTimeline(prev, enriched)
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
        console.error("[useChatMessages] fetch failed", error);
        if (
          !before &&
          activeChannelRef.current === channelId &&
          request === requestRef.current
        ) {
          setError(memberErrorMessage(error));
        } else if (
          before &&
          activeChannelRef.current === channelId &&
          request === requestRef.current
        ) {
          setOlderError(memberErrorMessage(error));
        }
        return false;
      } finally {
        if (
          !before &&
          activeChannelRef.current === channelId &&
          request === requestRef.current
        )
          setLoading(false);
      }
    },
    [userId, loadMissingQuotes, externalActiveRef, activeChannelRef],
  );

  /**
   * Load a focused window around one message. This makes notification and
   * search deep links reliable even when the target is older than the newest
   * 50-message page.
   */
  const fetchMessagesAround = useCallback(
    async (channelId: string, messageId: string): Promise<boolean> => {
      if (
        !userId ||
        (externalActiveRef && externalActiveRef.current !== channelId)
      )
        return false;
      if (!externalActiveRef) localChannelRef.current = channelId;
      setError(null);
      setLoading(true);
      const request = ++requestRef.current;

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
        if (!target || activeChannelRef.current !== channelId) return false;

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
        if (activeChannelRef.current !== channelId) return false;
        const raw = [...(older || [])]
          .reverse()
          .concat([target], (newer || []).slice(0, 25));
        const enriched = shapeMessagePage(raw, userId);
        if (
          activeChannelRef.current !== channelId ||
          request !== requestRef.current
        )
          return false;
        windowChannelRef.current = channelId;
        setMessages(mergeTimeline(enriched));
        setHasMore((older || []).length === 24);
        setHasNewer((newer || []).length > 25);
        void loadMissingQuotes(enriched, channelId, request);
        return true;
      } catch (fetchError) {
        console.error("[useChatMessages] focused fetch failed", fetchError);
        if (
          activeChannelRef.current === channelId &&
          request === requestRef.current
        )
          setError(memberErrorMessage(fetchError));
        return false;
      } finally {
        if (
          activeChannelRef.current === channelId &&
          request === requestRef.current
        )
          setLoading(false);
      }
    },
    [userId, loadMissingQuotes, externalActiveRef, activeChannelRef],
  );

  const loadOlderMessages = useCallback(
    (channelId: string) => {
      if (olderRequestRef.current || !hasMore || messages.length === 0) return;
      olderRequestRef.current = true;
      setLoadingMore(true);
      fetchMessages(channelId, messages[0]).finally(() => {
        olderRequestRef.current = false;
        setLoadingMore(false);
      });
    },
    [hasMore, messages, fetchMessages],
  );

  return {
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
