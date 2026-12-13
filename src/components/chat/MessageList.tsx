import {
  memo,
  useRef,
  useEffect,
  useCallback,
  useState,
  useLayoutEffect,
  useMemo,
} from "react";
import { MessageSquare, ChevronDown, SearchX } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { MessageBubble } from "./MessageBubble";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import "./message-timeline.css";
import { cn } from "@/lib/utils";
import type { Message, Channel } from "./types";
import { timelineArrivals } from "@/lib/chatTimeline";
import { chatMessagePreview } from "@/lib/chatExperience";

export interface TimelinePosition {
  top: number;
  atLatest: boolean;
  anchorId?: string;
  anchorOffset?: number;
  jump?: { id: string; n: number };
}

interface MessageListProps {
  messages: Message[];
  selectedChannel: Channel | null;
  userId: string | undefined;
  currentDisplayName?: string;
  onToggleReaction: (messageId: string, emoji: string) => void;
  onReply?: (msg: Message) => void;
  onReplyJump?: (msgId: string) => void;
  onTogglePin: (msg: Message) => void;
  onStartEditing: (msg: Message) => void;
  onDeleteMessage: (msgId: string) => void;
  onSaveEdit: (msgId: string, content: string) => void;
  editingMessageId: string | null;
  editContent: string;
  onEditContentChange: (content: string) => void;
  onCancelEdit: () => void;
  onLoadMore?: () => void;
  hasMore?: boolean;
  loadingMore?: boolean;
  hasNewer?: boolean;
  onLoadLatest?: () => void;
  loading?: boolean;
  olderError?: string | null;
  onAtLatestChange?: (atLatest: boolean) => void;
  savedPosition?: TimelinePosition;
  onPositionChange?: (position: TimelinePosition) => void;
  isSearchActive?: boolean;
  lastReadAt?: string | null;
  scrollToBottomTrigger?: number;
  /** Set of user IDs currently online in the user's club, surfaced
   *  as a green dot on each message's avatar (Discord-style). */
  onlineUserIds?: Set<string>;
  /** Bump `n` to scroll to `id` and briefly highlight it (jump-to-message). */
  jumpSignal?: { id: string; n: number } | null;
}

const groupInterval = 5 * 60 * 1000;
const dateFormatter = new Intl.DateTimeFormat(undefined, {
  month: "long", day: "numeric", year: "numeric",
});

function getDateLabel(date: Date) {
  const today = new Date();
  if (date.toDateString() === today.toDateString()) return "Today";
  today.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return "Yesterday";
  return dateFormatter.format(date);
}

function readingPosition(el: HTMLElement, atLatest: boolean, jump: TimelinePosition["jump"]): TimelinePosition {
  const position: TimelinePosition = { top: el.scrollTop, atLatest, jump };
  if (atLatest) return position;
  const top = el.getBoundingClientRect().top;
  const rows = el.querySelector("[data-chat-rows]")?.children;
  if (!rows?.length) return position;
  let lo = 0;
  let hi = rows.length;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (rows[mid].getBoundingClientRect().bottom <= top) lo = mid + 1;
    else hi = mid;
  }
  const first = rows[lo];
  if (first instanceof HTMLElement) {
    position.anchorId = first.dataset.messageId;
    position.anchorOffset = first.getBoundingClientRect().top - top;
  }
  return position;
}

function findMessageRow(el: HTMLElement, id: string) {
  return Array.from(el.querySelectorAll<HTMLElement>("[data-message-id]"))
    .find(row => row.dataset.messageId === id);
}

function restorePosition(el: HTMLElement, position: TimelinePosition) {
  if (position.atLatest) {
    el.scrollTop = el.scrollHeight;
    return;
  }
  const anchor = position.anchorId && findMessageRow(el, position.anchorId);
  let top = position.top;
  if (anchor && position.anchorOffset !== undefined) {
    const measured = el.scrollTop + anchor.getBoundingClientRect().top -
      el.getBoundingClientRect().top - position.anchorOffset;
    // WebKit rounds fractional geometry differently across mounts. Reuse the
    // saved pixel when the rows above the anchor have the same effective height.
    if (Math.abs(measured - top) > 1)
      top = Number.isInteger(position.top) ? Math.round(measured) : measured;
  }
  el.scrollTop = top;
}

// Keep typing indicators, search input and menu updates outside the message
// render path. Room changes still remount the list via ChatPage's channel key.
export const MessageList = memo(function MessageList({
  messages,
  selectedChannel,
  userId,
  currentDisplayName,
  onToggleReaction,
  onReply,
  onReplyJump,
  onTogglePin,
  onStartEditing,
  onDeleteMessage,
  onSaveEdit,
  editingMessageId,
  editContent,
  onEditContentChange,
  onCancelEdit,
  onLoadMore,
  hasMore,
  hasNewer,
  onLoadLatest,
  loadingMore,
  loading,
  olderError,
  onAtLatestChange,
  savedPosition,
  onPositionChange,
  isSearchActive,
  lastReadAt,
  scrollToBottomTrigger,
  onlineUserIds,
  jumpSignal,
}: MessageListProps) {
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const dividerRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const position = useRef<TimelinePosition>(savedPosition ?? { top: 0, atLatest: true });
  const handledJump = useRef(savedPosition?.jump);
  const initialized = useRef(false);
  const lastTrigger = useRef(scrollToBottomTrigger);
  const highlightTimer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(highlightTimer.current), []);
  const positionCallback = useRef(onPositionChange);
  positionCallback.current = onPositionChange;
  const [autoScroll, setAutoScroll] = useState(savedPosition?.atLatest ?? true);
  const autoScrollRef = useRef(autoScroll);
  const [newMsgCount, setNewMsgCount] = useState(0);
  const [openOverlayMessageId, setOpenOverlayMessageId] = useState<
    string | null
  >(null);
  const previousMessages = useRef<Message[]>([]);
  const [announcement, setAnnouncement] = useState("");
  const reducedMotion = useReducedMotion();
  const isMobile = useMediaQuery("(max-width: 767px), (hover: none) and (pointer: coarse)");
  const arrivals = useMemo(() => timelineArrivals(previousMessages.current, messages), [messages]);
  const pendingJump = jumpSignal &&
    (jumpSignal.id !== handledJump.current?.id || jumpSignal.n !== handledJump.current?.n);
  const newestArrival = !loading && !hasNewer && !pendingJump ? arrivals[arrivals.length - 1]?.id : null;

  const handleToggleOverlay = useCallback((msgId: string | null) => {
    setOpenOverlayMessageId(msgId);
  }, []);

  const followLatest = useCallback((value: boolean) => {
    autoScrollRef.current = value;
    setAutoScroll(value);
  }, []);
  const savePosition = useCallback((el: HTMLElement) => {
    position.current = readingPosition(el, autoScrollRef.current, handledJump.current);
    positionCallback.current?.(position.current);
  }, []);

  // Skip the date scan on scroll, overlay and inline edit updates. The
  // divider precedes the first unread post from another member.
  const { unreadDividerAfterIdx, unreadCount } = useMemo(() => {
    if (!lastReadAt || isSearchActive)
      return { unreadDividerAfterIdx: -1, unreadCount: 0 };
    const readAt = new Date(lastReadAt).getTime();
    const unreadDividerAfterIdx = messages.findIndex(
      (m) => m.user_id !== userId && new Date(m.created_at).getTime() > readAt,
    );
    let unreadCount = 0;
    if (unreadDividerAfterIdx >= 0) {
      for (let i = unreadDividerAfterIdx; i < messages.length; i++) {
        if (messages[i].user_id !== userId) unreadCount++;
      }
    }
    return { unreadDividerAfterIdx, unreadCount };
  }, [messages, lastReadAt, userId, isSearchActive]);
  const hasUnreadDivider = unreadDividerAfterIdx >= 0;

  // Each channel mounts its own lane. Place the first populated frame before
  // paint, even if the independently fetched read receipt is still pending.
  const placeTimeline = useCallback(() => {
    const el = scrollRef.current;
    if (!el || !el.clientHeight || !messages.length) return;
    if (!initialized.current && loading && position.current.anchorId &&
        !messages.some(message => message.id === position.current.anchorId)) return;
    const wantsLatest = scrollToBottomTrigger !== lastTrigger.current;
    lastTrigger.current = scrollToBottomTrigger;
    if (!jumpSignal) handledJump.current = undefined;
    const wantsJump = jumpSignal &&
      (jumpSignal.id !== handledJump.current?.id || jumpSignal.n !== handledJump.current?.n);
    const target = wantsJump && findMessageRow(el, jumpSignal.id);
    const prior = previousMessages.current;
    const firstFrame = !initialized.current;
    const changed = messages !== prior;
    const extendingHistory = changed && prior.length > 0 && messages[0].id !== prior[0].id &&
      messages.some(message => message.id === prior[0].id);
    const added = !firstFrame && changed ? arrivals : [];
    const ownSend = added.some(message => message.user_id === userId && message._optimistic);
    initialized.current = true;
    previousMessages.current = messages;

    if (target && jumpSignal) {
      handledJump.current = jumpSignal;
      followLatest(false);
      setNewMsgCount(0);
      el.scrollTop += target.getBoundingClientRect().top - el.getBoundingClientRect().top
        - Math.max(0, (el.clientHeight - target.offsetHeight) / 2);
      el.querySelector("[data-chat-jump]")?.removeAttribute("data-chat-jump");
      target.setAttribute("data-chat-jump", "");
      clearTimeout(highlightTimer.current);
      highlightTimer.current = setTimeout(() => target.removeAttribute("data-chat-jump"), 1500);
      savePosition(el);
      return;
    }
    if (wantsLatest || ownSend) {
      followLatest(true);
      el.scrollTop = el.scrollHeight;
      setNewMsgCount(0);
    } else if (firstFrame || (extendingHistory && !autoScrollRef.current)) {
      restorePosition(el, position.current);
    } else if (added.length && autoScrollRef.current) {
      el.scrollTop = el.scrollHeight;
    }
    const incoming = added.filter(message => message.user_id !== userId);
    if (incoming.length && !hasNewer && !wantsLatest && !wantsJump) {
      if (!autoScrollRef.current) setNewMsgCount(count => count + incoming.length);
      const newest = incoming[incoming.length - 1];
      setAnnouncement(`${newest.profiles?.display_name || "Club member"}: ${chatMessagePreview(newest.content, 120)}`);
    }
    if (firstFrame || extendingHistory || ownSend || wantsLatest) savePosition(el);
  }, [messages, arrivals, userId, jumpSignal, scrollToBottomTrigger, hasNewer, loading, followLatest, savePosition]);

  useLayoutEffect(placeTimeline, [placeTimeline]);

  useEffect(() => {
    onAtLatestChange?.(autoScroll && !hasNewer);
  }, [autoScroll, hasNewer, onAtLatestChange]);

  const placeRef = useRef(placeTimeline);
  placeRef.current = placeTimeline;
  useLayoutEffect(() => {
    const el = scrollRef.current;
    const content = contentRef.current;
    if (!el || !content) return;
    let hidden = !el.clientHeight;
    const observer = new ResizeObserver(() => {
      if (!el.clientHeight) {
        hidden = true;
        return;
      }
      if (hidden) {
        restorePosition(el, position.current);
        hidden = false;
      }
      placeRef.current();
      if (!initialized.current) return;
      if (autoScrollRef.current) {
        el.scrollTop = el.scrollHeight;
      } else if (Math.abs(position.current.top - el.scrollTop) <= 1) {
        // Keep the first visible message steady when an image loads or an
        // unread separator appears above it. A pending user scroll wins.
        restorePosition(el, position.current);
      }
    });
    observer.observe(el);
    observer.observe(content);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    let frame = 0;
    const handleScroll = () => {
      if (!el.clientHeight || !initialized.current) return;
      const nearBottom = !hasNewer && el.scrollHeight - el.scrollTop - el.clientHeight < 100;
      followLatest(nearBottom);
      // A channel switch or panel open can happen before an animation frame.
      // Keep the last visible position even when the pending paging check is cancelled.
      savePosition(el);
      if (nearBottom) setNewMsgCount(0);
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        if (el.clientHeight && el.scrollTop < 80 && hasMore && !loadingMore && !olderError)
          onLoadMore?.();
      });
    };
    el.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      el.removeEventListener("scroll", handleScroll);
      cancelAnimationFrame(frame);
    };
  }, [hasMore, loadingMore, hasNewer, onLoadMore, olderError, followLatest, savePosition]);

  const scrollToBottom = () => {
    if (hasNewer && onLoadLatest) {
      onLoadLatest();
      return;
    }
    const el = scrollRef.current;
    if (!el) return;
    followLatest(true);
    el.scrollTop = el.scrollHeight;
    savePosition(el);
    setNewMsgCount(0);
  };

  // Format dates at day breaks. Typing, hovering and opening actions reuse the
  // same grouped rows until the message window or its unread boundary changes.
  const rows = useMemo(() => {
    const dates = messages.map(message => new Date(message.created_at));
    const days = dates.map(date => date.toDateString());
    const startsGroup = messages.map((message, index) =>
      index === 0 || index === unreadDividerAfterIdx ||
      message.user_id !== messages[index - 1].user_id ||
      days[index] !== days[index - 1] ||
      dates[index].getTime() - dates[index - 1].getTime() >= groupInterval,
    );
    return messages.map((msg, index) => ({
      msg,
      dateLabel: days[index] !== days[index - 1] ? getDateLabel(dates[index]) : null,
      sameAuthor: !startsGroup[index],
      nextSameAuthor: index + 1 < messages.length && !startsGroup[index + 1],
    }));
  }, [messages, unreadDividerAfterIdx]);

  return (
    <div className="chat-timeline relative flex min-h-0 flex-1">
      <div
        ref={scrollRef}
        role="log"
        aria-label={`Messages in ${selectedChannel?.name || "this channel"}`}
        aria-live="off"
        aria-busy={loading}
        className="chat-message-scroll flex-1 overflow-y-auto overflow-x-hidden px-2 sm:px-4 relative"
        style={{
          minHeight: 0,
          overscrollBehavior: "contain",
          overflowAnchor: "none",
          WebkitOverflowScrolling: "touch",
          scrollbarGutter: "stable",
        }}
      >
        {/* Desktop reading lane: caps the conversation at a comfortable
          measure instead of letting bubbles span an ultrawide canvas. */}
        <div
          ref={contentRef}
          className="chat-reading-lane py-2 w-full lg:max-w-[760px] lg:mx-auto"
        >
          {olderError && (
            <button
              type="button"
              className="chat-history-retry"
              onClick={onLoadMore}
            >
              Couldn’t load earlier messages · Retry
            </button>
          )}
          {loading && messages.length === 0 && (
            <div
              className="chat-message-skeleton"
              role="status"
              aria-label="Loading messages"
            >
              {[1, 2, 3, 4, 5].map((n) => (
                <div key={n} data-own={n % 3 === 0}>
                  <span />
                  <span />
                </div>
              ))}
            </div>
          )}
          {/* Floating pill so loading older history never pushes the conversation down. */}
          {loadingMore && (
            <div className="sticky top-2 z-10 h-0 flex justify-center pointer-events-none">
              <span className="text-[10px] text-muted-foreground font-medium bg-card/95 border border-border/40 rounded-full px-3 py-1 shadow-sm">
                Loading older messages…
              </span>
            </div>
          )}

          {/* Empty state for no messages */}
          {messages.length === 0 && !loading && !isSearchActive && (
            <div className="chat-conversation-empty text-center py-20">
              <div
                className="w-14 h-14 rounded-2xl mx-auto mb-3 flex items-center justify-center"
                style={{
                  background:
                    "linear-gradient(135deg, hsl(var(--muted) / 0.4), hsl(var(--muted) / 0.15))",
                }}
              >
                <MessageSquare className="w-6 h-6 text-muted-foreground/65" />
              </div>
              <p className="text-sm text-foreground font-semibold">
                Make the first move.
              </p>
              <p className="text-[13px] text-muted-foreground mt-1">
                {selectedChannel?.description ||
                  `Start something in #${selectedChannel?.name || "this channel"}.`}
              </p>
            </div>
          )}

          {/* Empty state for search with no results */}
          {isSearchActive && messages.length === 0 && (
            <div className="text-center py-20">
              <div
                className="w-14 h-14 rounded-2xl mx-auto mb-3 flex items-center justify-center"
                style={{
                  background:
                    "linear-gradient(135deg, hsl(var(--muted) / 0.4), hsl(var(--muted) / 0.15))",
                }}
              >
                <SearchX className="w-6 h-6 text-muted-foreground/65" />
              </div>
              <p className="text-sm text-muted-foreground/60 font-medium">
                No messages found
              </p>
              <p className="text-[11px] text-muted-foreground/70 mt-1">
                Try a different search term
              </p>
            </div>
          )}

          <div data-chat-rows>
          {rows.map(({ msg, dateLabel, sameAuthor, nextSameAuthor }, idx) => {
            const senderGap = !sameAuthor && idx > 0 && !dateLabel && idx !== unreadDividerAfterIdx;
            return (
              <div key={msg.id} data-message-id={msg.id}>
                {dateLabel && (
                  <div
                    className={cn(
                      "chat-date-divider flex items-center gap-3",
                      idx === 0 ? "py-3" : "pt-5 pb-3",
                    )}
                  >
                    <div className="flex-1 h-px bg-border/10" />
                    <span className="text-[9px] font-semibold uppercase tracking-[0.14em] text-muted-foreground/50 px-2">
                      {dateLabel}
                    </span>
                    <div className="flex-1 h-px bg-border/10" />
                  </div>
                )}

                {/* New messages divider */}
                {hasUnreadDivider && idx === unreadDividerAfterIdx && (
                  <div
                    ref={dividerRef}
                    className="flex items-center gap-3 py-4"
                  >
                    <div className="flex-1 h-px bg-primary/25" />
                    <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-primary/80 bg-primary/10 px-3 py-1 rounded-full">
                      {unreadCount === 1
                        ? "1 New Message"
                        : `${unreadCount} New Messages`}
                    </span>
                    <div className="flex-1 h-px bg-primary/25" />
                  </div>
                )}

                {/* Sender block spacer */}
                {senderGap && <div className="h-4" />}

                <MessageBubble
                  msg={msg}
                  keyboardEntry={idx === rows.length - 1}
                  isMobile={isMobile}
                  animateArrival={msg.id === newestArrival}
                  isOwn={msg.user_id === userId}
                  sameAuthor={sameAuthor}
                  nextSameAuthor={nextSameAuthor}
                  currentUserId={userId}
                  currentDisplayName={currentDisplayName}
                  isAuthorOnline={!!onlineUserIds?.has(msg.user_id)}
                  onToggleReaction={onToggleReaction}
                  onReply={onReply}
                  onReplyJump={onReplyJump}
                  onTogglePin={onTogglePin}
                  onStartEditing={onStartEditing}
                  onDeleteMessage={onDeleteMessage}
                  onSaveEdit={onSaveEdit}
                  editingMessageId={editingMessageId === msg.id ? msg.id : null}
                  editContent={editingMessageId === msg.id ? editContent : ""}
                  onEditContentChange={onEditContentChange}
                  onCancelEdit={onCancelEdit}
                  isOverlayOpen={openOverlayMessageId === msg.id}
                  onToggleOverlay={handleToggleOverlay}
                />
              </div>
            );
          })}
          </div>
          <div ref={messagesEndRef} />
        </div>
      </div>
      <span id="chat-message-keyboard-help" className="sr-only">
        Use Up and Down to move through messages. Enter opens message actions.
      </span>
      <span className="sr-only" role="status" aria-live="polite">
        {announcement}
      </span>

      {/* Scroll-to-bottom FAB */}
      <AnimatePresence>
        {(!autoScroll || hasNewer) && (
          <motion.button
            initial={reducedMotion ? false : { opacity: 0, scale: 0.95, y: 5 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, y: reducedMotion ? 0 : 5 }}
            transition={{ duration: reducedMotion ? 0 : 0.15 }}
            onClick={scrollToBottom}
            aria-label={
              newMsgCount > 0
                ? `Jump to ${newMsgCount} new message${newMsgCount === 1 ? "" : "s"}`
                : "Jump to latest message"
            }
            // 44×44 on mobile (HIG floating-action minimum), tighter
            // 40×40 on lg+ since pointer-precision is higher on desktop.
            className="chat-latest-button absolute bottom-3 right-4 h-11 min-w-11 gap-2 rounded-full bg-primary px-3 text-primary-foreground shadow-lg flex items-center justify-center hover:bg-primary/90 transition-colors z-20"
            style={{ touchAction: "manipulation" }}
          >
            <ChevronDown className="w-5 h-5" />
            <span className="text-xs font-semibold">
              {newMsgCount ? `${newMsgCount} new` : "Latest"}
            </span>
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
});
