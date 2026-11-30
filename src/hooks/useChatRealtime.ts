import { useEffect, useMemo, useRef, useCallback, useState } from "react";
import { withTimeout, QUERY_TIMEOUT_MS } from "@/lib/asyncGuards";
import { applyReactionEvent, rememberReactionRemoval, type ReactionEvent } from "@/lib/chatReactions";
import { mergeTimeline } from "@/lib/chatTimeline";
import { supabase } from "@/integrations/supabase/client";
import type { Message } from "@/components/chat/types";
import type { MentionMember } from "@/components/chat/MessageComposer";

type RealtimeMessage = Omit<
  Message,
  "profiles" | "reply_count" | "reactions" | "reply_to" | "_optimistic"
>;
type ReplyReference = {
  id: string;
  content: string;
  user_id: string;
  profiles?: { display_name: string } | null;
};

interface UseChatRealtimeOptions {
  channelId: string | undefined;
  userId: string | undefined;
  members: MentionMember[];
  onReconnect?: () => void;
  followLatest?: boolean;
  activeChannelRef?: React.RefObject<string | null>;
  play: (sound: string) => void;
  setMessages: React.Dispatch<React.SetStateAction<Message[]>>;
  /** Pending local intents and deleted row receipts shared with the mutation hook. */
  reactionEchoRef?: React.RefObject<Set<string>>;
}

export function useChatRealtime({
  channelId,
  userId,
  members,
  play,
  setMessages,
  reactionEchoRef,
  onReconnect,
  followLatest = true,
  activeChannelRef,
}: UseChatRealtimeOptions) {
  const [connection, setConnection] = useState<
    "connecting" | "live" | "reconnecting"
  >("connecting");
  const localReactionSignals = useRef(new Set<string>());
  const reactionSignals = reactionEchoRef ?? localReactionSignals;
  const reconnectRef = useRef(onReconnect);
  reconnectRef.current = onReconnect;
  const followRef = useRef(followLatest);
  followRef.current = followLatest;
  // Use refs for values that change frequently but shouldn't cause re-subscribe
  const membersRef = useRef(members);
  membersRef.current = members;

  useEffect(() => {
    if (!channelId || !userId) return;
    let alive = true,
      subscribed = false,
      reconnecting = false;
    setConnection("connecting");
    const apply: typeof setMessages = (update) => {
      if (
        alive &&
        (!activeChannelRef || activeChannelRef.current === channelId)
      )
        setMessages(update);
    };
    const channel = supabase
      .channel(`chat-${channelId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: `channel_id=eq.${channelId}`,
        },
        async (payload) => {
          const newMsg = payload.new as RealtimeMessage;
          // Legacy thread children (parent_message_id set) never appear in the
          // channel timeline — the fetch excludes them and inline replies use
          // reply_to_id instead. Ignore them here too.
          if (!alive || newMsg.parent_message_id || !followRef.current) return;
          if (newMsg.user_id === userId) {
            apply((prev) => {
              const existing = prev.find(message => message.id === newMsg.id);
              if (existing) {
                if (!existing._optimistic) return prev;
                return mergeTimeline(prev, [{ ...existing, ...newMsg, _optimistic: false }]);
              }
              const own = membersRef.current.find(
                (member) => member.id === userId,
              );
              return mergeTimeline(prev, [
                {
                  ...newMsg,
                  profiles: {
                    display_name: own?.display_name || "You",
                    avatar_url: own?.avatar_url || null,
                  },
                  reply_count: 0,
                  reactions: [],
                  reactionRows: [],
                },
              ]);
            });
            return;
          }
          const cached = membersRef.current.find(
            (m) => m.id === newMsg.user_id,
          );
          const profiles = cached
            ? {
                display_name: cached.display_name,
                avatar_url: cached.avatar_url,
              }
            : (
                await withTimeout(
                  supabase
                    .from("profiles")
                    .select("display_name, avatar_url")
                    .eq("id", newMsg.user_id)
                    .single(),
                  QUERY_TIMEOUT_MS,
                  "message author",
                ).catch(() => ({ data: null }))
              ).data;
          // Resolve the inline-reply reference (if any) for the quoted preview.
          let replyTo = null;
          if (newMsg.reply_to_id) {
            const { data: ref } = await withTimeout(
              supabase
                .from("messages")
                .select("id, content, user_id, profiles:user_id(display_name)")
                .eq("id", newMsg.reply_to_id)
                .maybeSingle(),
              QUERY_TIMEOUT_MS,
              "reply reference",
            ).catch(() => ({ data: null }));
            if (ref) {
              const reply = ref as unknown as ReplyReference;
              replyTo = {
                id: reply.id,
                content: reply.content,
                user_id: reply.user_id,
                display_name: reply.profiles?.display_name,
              };
            }
          }
          if (!alive || !followRef.current || (activeChannelRef && activeChannelRef.current !== channelId)) return;
          apply((prev) =>
            prev.some(message => message.id === newMsg.id) ? prev : mergeTimeline(prev, [
              {
                ...newMsg,
                profiles,
                reply_count: 0,
                reactions: [],
                reactionRows: [],
                reply_to: replyTo,
              },
            ]),
          );
          play("ping");
        },
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "messages",
          filter: `channel_id=eq.${channelId}`,
        },
        (payload) => {
          const updated = payload.new as Pick<
            Message,
            "id" | "content" | "edited_at" | "is_pinned"
          >;
          apply((prev) =>
            prev.map((m) =>
              m.id === updated.id
                ? {
                    ...m,
                    content: updated.content,
                    edited_at: updated.edited_at,
                    is_pinned: updated.is_pinned,
                  }
                : m,
            ),
          );
        },
      )
      .on(
        "postgres_changes",
        { event: "DELETE", schema: "public", table: "messages" },
        (payload) => {
          apply((prev) => prev.filter((m) => m.id !== payload.old.id));
        },
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "message_reactions" },
        (payload) => {
          const row = payload.new as ReactionEvent;
          apply(previous => applyReactionEvent(previous, row, true, userId, reactionSignals.current));
        },
      )
      .on(
        "postgres_changes",
        { event: "DELETE", schema: "public", table: "message_reactions" },
        payload => {
          if (!alive || (activeChannelRef && activeChannelRef.current !== channelId)) return;
          const row = payload.old as ReactionEvent;
          if (row.id) rememberReactionRemoval(reactionSignals.current, row.id);
          apply(previous => applyReactionEvent(previous, row, false, userId, reactionSignals.current));
        },
      )
      .subscribe((status) => {
        if (!alive) return;
        if (status === "SUBSCRIBED") {
          setConnection("live");
          if (subscribed || reconnecting) reconnectRef.current?.();
          subscribed = true;
          reconnecting = false;
        } else if (["CHANNEL_ERROR", "TIMED_OUT", "CLOSED"].includes(status)) {
          reconnecting = true;
          setConnection("reconnecting");
        }
      });

    const onVisible = () => {
      if (document.visibilityState === "visible" && subscribed)
        reconnectRef.current?.();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive = false;
      document.removeEventListener("visibilitychange", onVisible);
      supabase.removeChannel(channel);
    };
  }, [channelId, userId, play, reactionSignals, setMessages, activeChannelRef]);
  return { connection };
}

// Renew active input at most once per two seconds. A missed stop, an offline
// tab, or a sleeping phone expires on each viewer's own monotonic clock.
const TYPING_HEARTBEAT_MS = 2000;
const TYPING_IDLE_MS = 3000;
const TYPING_EXPIRE_MS = 6000;

type TypingRoom = { channelId: string; userId: string };
type TypingSession = TypingRoom & { start: () => void; stop: () => void };
type TypingSnapshot = TypingRoom & { ids: string[] };

export function useChatTyping(
  channelId: string | undefined,
  userId: string | undefined,
  members: MentionMember[] = [],
) {
  const session = useRef<TypingSession | null>(null);
  const [snapshot, setSnapshot] = useState<TypingSnapshot | null>(null);

  useEffect(() => {
    if (!channelId || !userId) return;
    const channel = supabase.channel(`typing-${channelId}`, {
      config: { presence: { key: userId } },
    });
    let alive = true;
    let live = false;
    let syncBeforeJoin = false;
    let typing = false;
    let announced = false;
    let lastSent = -Infinity;
    let pulse = 0;
    let idleTimer: ReturnType<typeof setTimeout> | undefined;
    let expiryTimer: ReturnType<typeof setTimeout> | undefined;
    const peers = new Map<string, { heartbeat: string; expiresAt: number }>();

    const updateIndicators = () => {
      clearTimeout(expiryTimer);
      const now = performance.now();
      const ids: string[] = [];
      let nextExpiry = Infinity;
      for (const [id, peer] of peers) {
        if (peer.expiresAt <= now) continue;
        ids.push(id);
        nextExpiry = Math.min(nextExpiry, peer.expiresAt);
      }
      ids.sort();
      setSnapshot(previous => {
        if (previous?.channelId === channelId && previous.userId === userId &&
            previous.ids.length === ids.length && previous.ids.every((id, i) => id === ids[i])) return previous;
        return { channelId, userId, ids };
      });
      if (Number.isFinite(nextExpiry)) {
        expiryTimer = setTimeout(updateIndicators, Math.ceil(nextExpiry - now));
      }
    };

    const syncPeers = () => {
      if (!alive) return;
      if (!live) {
        syncBeforeJoin = true;
        return;
      }
      const state = channel.presenceState<{ typing?: boolean; pulse?: number }>();
      for (const id of peers.keys()) {
        if (!Object.prototype.hasOwnProperty.call(state, id)) peers.delete(id);
      }
      for (const [id, records] of Object.entries(state)) {
        if (id === userId) continue;
        const active = records.filter(record => record.typing === true);
        if (!active.length) {
          peers.delete(id);
          continue;
        }
        // Other people joining also trigger presence sync. Only a new
        // heartbeat from this member can extend their typing indicator.
        const heartbeat = active.map(record => `${record.presence_ref}/${record.pulse ?? ""}`).sort().join(",");
        if (peers.get(id)?.heartbeat !== heartbeat) {
          peers.set(id, { heartbeat, expiresAt: performance.now() + TYPING_EXPIRE_MS });
        }
      }
      updateIndicators();
    };

    const announce = () => {
      const now = performance.now();
      if (!typing || !live || now - lastSent < TYPING_HEARTBEAT_MS) return;
      lastSent = now;
      announced = true;
      void channel.track({ typing: true, pulse: ++pulse }).catch(() => {});
    };
    const stop = () => {
      clearTimeout(idleTimer);
      typing = false;
      lastSent = -Infinity;
      if (announced && live) void channel.track({ typing: false }).catch(() => {});
      announced = false;
    };
    const start = () => {
      if (document.visibilityState !== "visible") return;
      typing = true;
      clearTimeout(idleTimer);
      idleTimer = setTimeout(stop, TYPING_IDLE_MS);
      announce();
    };
    const onVisibility = () => {
      if (document.visibilityState !== "visible") stop();
    };

    session.current = { channelId, userId, start, stop };
    channel.on("presence", { event: "sync" }, syncPeers).subscribe(status => {
      if (!alive) return;
      live = status === "SUBSCRIBED";
      if (live) {
        announce();
        // The channel can still hold its old state on reconnect. Wait for a
        // presence sync unless this join already received one before its ack.
        if (syncBeforeJoin) syncPeers();
        syncBeforeJoin = false;
      } else {
        syncBeforeJoin = false;
        announced = false;
        lastSent = -Infinity;
        peers.clear();
        updateIndicators();
      }
    });
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", stop);
    window.addEventListener("pagehide", stop);
    return () => {
      alive = false;
      stop();
      clearTimeout(expiryTimer);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", stop);
      window.removeEventListener("pagehide", stop);
      session.current = null;
      void supabase.removeChannel(channel);
    };
  }, [channelId, userId]);

  const broadcastTyping = useCallback(() => {
    const room = session.current;
    if (room && room.channelId === channelId && room.userId === userId) room.start();
  }, [channelId, userId]);
  const stopTyping = useCallback(() => {
    const room = session.current;
    if (room && room.channelId === channelId && room.userId === userId) room.stop();
  }, [channelId, userId]);
  const typingUsers = useMemo(() => {
    if (!snapshot || snapshot.channelId !== channelId || snapshot.userId !== userId) return [];
    const ids = new Set(snapshot.ids);
    return [...new Set(members.filter(member => ids.has(member.id)).map(member => member.display_name))];
  }, [snapshot, channelId, userId, members]);

  return { typingUsers, broadcastTyping, stopTyping };
}
