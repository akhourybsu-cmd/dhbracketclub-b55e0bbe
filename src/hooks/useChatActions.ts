import { useCallback, useState, useRef, useEffect, useLayoutEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useSoundEffect } from "@/hooks/useSoundEffect";
import { chatToast as toast } from "@/lib/chatToast";
import type { Message } from "@/components/chat/types";
import { memberData } from "@/lib/memberData";
import { applyReactionEvent, pendingReactionKey, rememberReactionRemoval, withOwnReaction } from "@/lib/chatReactions";
import { notifyReaction } from "@/lib/chatNotifications";

function readOwnReaction(messageId: string, emoji: string, userId: string) {
  return memberData(supabase.from("message_reactions").select("id")
    .eq("message_id", messageId).eq("user_id", userId).eq("emoji", emoji).maybeSingle(),
  "Check saved reaction");
}

async function sendReactionNotice(messageId: string, emoji: string, userId: string, message?: Message) {
  try {
    const recipient = message ? { user_id: message.user_id, channel_id: message.channel_id } :
      await memberData(supabase.from("messages").select("user_id, channel_id").eq("id", messageId).maybeSingle(), "Reaction recipient");
    if (!recipient?.user_id || recipient.user_id === userId) return;
    const sender = await memberData(supabase.from("profiles").select("display_name").eq("id", userId).maybeSingle(), "Reaction sender");
    await notifyReaction({
      messageId, channelId: recipient.channel_id, authorId: recipient.user_id,
      reactorId: userId, reactorDisplayName: sender?.display_name || "Club member", emoji,
    });
  } catch { /* Optional notification. */ }
}

type ReactionIntent = { messageId: string; emoji: string; desired: boolean; task: Promise<void> };
interface UseChatActionsOptions {
  /** Setter for the main messages array — used by optimistic
   *  reaction toggling so the UI updates in the same frame as the
   *  tap. */
  setMessages?: React.Dispatch<React.SetStateAction<Message[]>>;
  messages?: Message[];
  clubId?: string;
  activeChannelRef?: React.RefObject<string | null>;
  /** Pending intents and recently deleted row IDs, shared with realtime. */
  reactionEchoRef?: React.RefObject<Set<string>>;
}

export function useChatActions(
  userId: string | undefined,
  opts: UseChatActionsOptions = {},
) {
  const { play } = useSoundEffect();
  const { setMessages, activeChannelRef, reactionEchoRef, clubId } = opts;
  const messagesRef = useRef(opts.messages || []);
  messagesRef.current = opts.messages || messagesRef.current;
  const pendingReactions = useRef(new Map<string, ReactionIntent>());
  const localSignals = useRef(new Set<string>());
  const signals = reactionEchoRef ?? localSignals;
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  // Edit state
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editContent, setEditContent] = useState("");

  const updateReactionRows = useCallback((transform: (rows: Message[]) => Message[]) => {
    messagesRef.current = transform(messagesRef.current);
    setMessages?.(transform);
  }, [setMessages]);

  // A reconnect may hydrate an older server snapshot while a tap is still
  // saving. Overlay only this member's pending choice before the next paint.
  useLayoutEffect(() => {
    if (!setMessages || !opts.messages || !pendingReactions.current.size) return;
    const pending = [...pendingReactions.current.values()].filter(intent => {
      const message = opts.messages?.find(item => item.id === intent.messageId);
      return message && !!message.reactions?.find(chip => chip.emoji === intent.emoji)?.user_reacted !== intent.desired;
    });
    if (!pending.length) return;
    updateReactionRows(rows => rows.map(message => {
      let next = message;
      for (const intent of pending) {
        if (intent.messageId === message.id) next = withOwnReaction(next, intent.emoji, intent.desired);
      }
      return next;
    }));
  }, [opts.messages, setMessages, updateReactionRows]);

  const toggleReaction = useCallback(
    async (messageId: string, emoji: string) => {
      if (!userId || !emoji) return;
      const message = messagesRef.current.find(item => item.id === messageId);
      if (setMessages && (!message || message._optimistic ||
        (activeChannelRef && activeChannelRef.current !== message.channel_id))) return;
      if (clubId && message?.club_id && clubId !== message.club_id) return;
      const reactionClub = clubId ?? message?.club_id;
      const stillVisible = () => mounted.current &&
        (!activeChannelRef || activeChannelRef.current === message?.channel_id);
      const showOwn = (present: boolean) => {
        if (!stillVisible()) return;
        updateReactionRows(rows => rows.map(item =>
          item.id === messageId ? withOwnReaction(item, emoji, present) : item));
      };
      const key = pendingReactionKey(messageId, emoji);
      play("tap");
      const running = pendingReactions.current.get(key);
      if (running) {
        running.desired = !running.desired;
        showOwn(running.desired);
        return running.task;
      }

      let confirmed = !!message?.reactions?.find(chip => chip.emoji === emoji)?.user_reacted;
      const intent: ReactionIntent = { messageId, emoji, desired: !confirmed, task: Promise.resolve() };
      pendingReactions.current.set(key, intent);
      signals.current.add(key);
      showOwn(intent.desired);

      const record = (present: boolean, id?: string) => {
        if (!present && id) rememberReactionRemoval(signals.current, id);
        if (!stillVisible()) return;
        const event = { id, message_id: messageId, user_id: userId, emoji };
        updateReactionRows(rows => applyReactionEvent(rows, event, present, userId, signals.current));
      };

      intent.task = (async () => {
        let notify = false;
        try {
          if (!setMessages) {
            // Headless callers lack a timeline snapshot. Apply all taps that
            // happened during this read relative to the actual saved state.
            confirmed = !!(await readOwnReaction(messageId, emoji, userId));
            if (confirmed) intent.desired = !intent.desired;
          }
          while (intent.desired !== confirmed) {
            const desired = intent.desired;
            if (desired) {
              const inserted = await memberData(supabase.from("message_reactions")
                .upsert({ club_id: reactionClub, message_id: messageId, user_id: userId, emoji }, {
                  onConflict: "message_id,user_id,emoji", ignoreDuplicates: true,
                }).select("id").maybeSingle(), "Save reaction");
              const saved = inserted ?? await readOwnReaction(messageId, emoji, userId);
              if (!saved) throw new Error("Reaction changed on another device.");
              record(true, saved.id);
              notify = !!inserted;
            } else {
              const known = messagesRef.current.find(item => item.id === messageId)
                ?.reactionRows?.find(row => row.user_id === userId && row.emoji === emoji);
              const removed = await memberData(supabase.from("message_reactions").delete()
                .eq("message_id", messageId).eq("user_id", userId).eq("emoji", emoji)
                .select("id"), "Remove reaction");
              const removedId = removed?.[0]?.id ?? known?.id;
              if (removedId) record(false, removedId);
              notify = false;
            }
            confirmed = desired;
          }
        } catch (error) {
          // A lost acknowledgement can mean the write already committed.
          // Read the unique member/emoji receipt before offering to retry.
          if (error instanceof Error && /network|fetch|timeout|timed out|connection|offline/i.test(error.message)) {
            try {
              const saved = await readOwnReaction(messageId, emoji, userId);
              confirmed = !!saved;
              record(confirmed, saved?.id);
            } catch { /* Keep the last confirmed contribution until reconnect. */ }
          }
          if (intent.desired !== confirmed && stillVisible()) toast.error("Couldn’t save that reaction. Try again.");
          notify = false;
        } finally {
          pendingReactions.current.delete(key);
          signals.current.delete(key);
          if (stillVisible()) {
            updateReactionRows(rows => rows.map(item => {
              if (item.id !== messageId) return item;
              // A second device may have changed the same reaction while
              // the HTTP reply was in flight. Its row receipt also counts.
              const saved = item.reactionRows?.some(row => row.user_id === userId && row.emoji === emoji);
              return withOwnReaction(item, emoji, saved ?? confirmed);
            }));
          }
        }

        if (!notify || !confirmed) return;
        void sendReactionNotice(messageId, emoji, userId, message);
      })();
      return intent.task;
    },
    [userId, play, setMessages, updateReactionRows, activeChannelRef, signals, clubId],
  );

  const togglePin = useCallback(
    async (msg: Message): Promise<boolean> => {
      if (!userId) return false;
      play("tap");
      const wasPinned = msg.is_pinned;
      setMessages?.((prev) =>
        prev.map((message) =>
          message.id === msg.id
            ? { ...message, is_pinned: !wasPinned }
            : message,
        ),
      );
      const { error } = await supabase.rpc("toggle_message_pin", {
        p_message_id: msg.id,
      });
      if (error) {
        setMessages?.((prev) =>
          prev.map((message) =>
            message.id === msg.id
              ? { ...message, is_pinned: wasPinned }
              : message,
          ),
        );
        toast.error("Failed to pin message");
        return false;
      } else {
        toast.success(wasPinned ? "Unpinned" : "Pinned");
        return true;
      }
    },
    [userId, play, setMessages],
  );

  const deleteMessage = useCallback(
    async (msgId: string) => {
      // DB cascades handle legacy thread replies and reactions automatically.
      // Remove in the same frame, then restore in chronological order on error.
      const removed = messagesRef.current.find(
        (message) => message.id === msgId,
      );
      setMessages?.((prev) => {
        return prev.filter((message) => message.id !== msgId);
      });
      const { error } = await supabase
        .from("messages")
        .delete()
        .eq("id", msgId);
      if (!error) return;
      if (
        removed &&
        (!opts.activeChannelRef ||
          opts.activeChannelRef.current === removed.channel_id)
      ) {
        const restore = removed;
        setMessages?.((prev) =>
          prev.some((message) => message.id === msgId)
            ? prev
            : [...prev, restore].sort(
                (a, b) =>
                  new Date(a.created_at).getTime() -
                  new Date(b.created_at).getTime(),
              ),
        );
      }
      toast.error("Could not delete message");
    },
    [setMessages, opts.activeChannelRef],
  );

  const startEditing = useCallback((msg: Message) => {
    setEditingMessageId(msg.id);
    setEditContent(
      msg.content.replace(/lovable-private:\/\/[^\s]+/gi, "").trim(),
    );
  }, []);

  const handleSaveEdit = useCallback(
    async (msgId: string, content: string) => {
      const previous = messagesRef.current.find(
        (message) => message.id === msgId,
      );
      const attachments =
        previous?.content.match(/lovable-private:\/\/[^\s]+/gi) || [];
      const nextContent = [content.trim(), ...attachments]
        .filter(Boolean)
        .join("\n");
      if (!nextContent) return;
      play("tap");
      const editedAt = new Date().toISOString();
      setMessages?.((prev) =>
        prev.map((message) => {
          if (message.id !== msgId) return message;
          return { ...message, content: nextContent, edited_at: editedAt };
        }),
      );
      const { error } = await supabase
        .from("messages")
        .update({ content: nextContent, edited_at: editedAt })
        .eq("id", msgId);
      if (error) {
        if (previous) {
          const restore = previous;
          setMessages?.((prev) =>
            prev.map((message) =>
              message.id === msgId
                ? {
                    ...message,
                    content: restore.content,
                    edited_at: restore.edited_at,
                  }
                : message,
            ),
          );
        }
        toast.error("Could not edit message");
        return;
      }
      setEditingMessageId(null);
      setEditContent("");
      toast.success("Message edited");
    },
    [play, setMessages],
  );

  const cancelEdit = useCallback(() => {
    setEditingMessageId(null);
    setEditContent("");
  }, []);

  return {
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
  };
}
