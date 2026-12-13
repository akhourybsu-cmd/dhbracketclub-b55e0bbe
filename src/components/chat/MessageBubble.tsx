import { useState, useRef, useCallback, useEffect, Fragment, memo, useMemo } from 'react';
import { flushSync } from 'react-dom';
import { Anchor as PopoverAnchor } from '@radix-ui/react-popover';
import { Popover, PopoverContent } from '@/components/ui/popover';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { motion, AnimatePresence, type MotionValue, useMotionValue, useTransform, useReducedMotion, useDragControls } from 'framer-motion';
import { cn } from '@/lib/utils';
import { tokenizeChatInline } from '@/lib/chatMarkdown';
import { format } from 'date-fns';
import {
  Pin, Reply, Trash2, Pencil, Check, X, MoreHorizontal, Loader2, Flag, SmilePlus, Copy,
  Share2, ThumbsUp,
} from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { chatToast as toast } from '@/lib/chatToast';
import { UserAvatar } from './UserAvatar';
import type { Message } from './types';
import { QUICK_EMOJIS } from './types';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { parseMessageLinks } from '@/lib/linkParser';
import { LinkPreviewCard } from './LinkPreviewCard';
import { ChatAttachmentImage } from './ChatAttachmentImage';
import { ChatAttachmentFile } from './ChatAttachmentFile';
import { ChatImageLightbox } from './ChatImageLightbox';
import { EmojiPicker } from './EmojiPicker';
import { isPrivateAttachmentUrl, isImageAttachmentUrl } from '@/lib/chatAttachments';
import { isDraftInviteMessage } from '@/lib/draftInvite';
import { isPickemShareMessage } from '@/lib/pickemShare';
import { isDailyFindShareMessage } from '@/lib/dailyFind';
import { buildChatMessagePermalink, chatMessagePreview } from '@/lib/chatExperience';
import { ChatBottomSheet } from './ChatBottomSheet';

/* ═══ URL auto-linking + inline image preview ═══ */
const URL_RE = /((?:https?|lovable-private):\/\/[^\s<]+)/g;
const IMAGE_EXT_RE = /\.(jpg|jpeg|png|gif|webp|avif|svg|heic|heif)(?:[?#].*)?$/i;
const LEGACY_FILE_EXT_RE = /\.(?:pdf|txt|csv|json|zip|docx?|xlsx?|pptx?|mp4|mov|webm|mp3|wav|m4a)(?:[?#].*)?$/i;
const LEGACY_STORAGE_RE = /\/storage\/v1\/object\/public\/chat-attachments\//i;

function isImageUrl(url: string): boolean {
  // Private bucket URLs are images only when their path is an image extension;
  // non-image private URLs are file attachments (rendered as download cards).
  if (isPrivateAttachmentUrl(url)) return isImageAttachmentUrl(url);
  return IMAGE_EXT_RE.test(url) || (LEGACY_STORAGE_RE.test(url) && !LEGACY_FILE_EXT_RE.test(url));
}

function isFileAttachmentUrl(url: string): boolean {
  return isPrivateAttachmentUrl(url) ? !isImageAttachmentUrl(url) : LEGACY_STORAGE_RE.test(url) && LEGACY_FILE_EXT_RE.test(url);
}

// Strip both image and file attachment URLs from the visible text so the raw
// sentinel never renders as a link — attachments render in their own strips.
function stripAttachmentUrls(text: string): string {
  return text.replace(URL_RE, match => (isImageUrl(match) || isFileAttachmentUrl(match)) ? '' : match).replace(/\n{2,}/g, '\n').trim();
}

const MENTION_RE = /@([\w\s]+?)(?=\s@|\s|$)/g;

/* ═══ Markdown layer ═══
 *
 * Layered on TOP of the existing URL + mention pipeline so the
 * established behaviour stays exactly the same — markdown just
 * pre-wraps plain-text segments with styling spans before they're
 * passed to the URL/mention renderer.
 *
 * Order of operations (Discord-style):
 *   1. Extract triple-backtick code blocks (block-level, opaque)
 *   2. On the remaining text:
 *      a. Inline tokens — `code`, **bold**, *italic*, ~~strike~~
 *      b. URLs (existing)
 *      c. @mentions (existing)
 *
 * Code blocks are completely opaque to URL/mention parsing — content
 * inside triple-backticks renders verbatim, which matches Discord.
 */

const CODE_BLOCK_RE = /```([a-zA-Z0-9_-]*)\r?\n?([\s\S]*?)```/g;

function renderInlineTokens(text: string, currentDisplayName?: string, keyPrefix = ''): React.ReactNode[] {
  const tokens = tokenizeChatInline(text);
  return tokens.map((t, i) => {
    const k = `${keyPrefix}-tok-${i}`;
    switch (t.type) {
      case 'code':
        return (
          <code key={k} className="px-1 py-0.5 rounded text-[12.5px] font-mono bg-black/[0.08] dark:bg-black/40 text-foreground/95">
            {t.value}
          </code>
        );
      case 'bold':
        return <strong key={k} className="font-extrabold">{renderUrlsAndMentions(t.value, currentDisplayName, k)}</strong>;
      case 'italic':
        return <em key={k} className="italic">{renderUrlsAndMentions(t.value, currentDisplayName, k)}</em>;
      case 'strike':
        return <span key={k} className="line-through opacity-75">{renderUrlsAndMentions(t.value, currentDisplayName, k)}</span>;
      case 'spoiler':
        return <Spoiler key={k}>{renderUrlsAndMentions(t.value, currentDisplayName, k)}</Spoiler>;
      case 'text':
      default:
        return <Fragment key={k}>{renderUrlsAndMentions(t.value, currentDisplayName, k)}</Fragment>;
    }
  });
}

// Renders URLs + mentions on a plain-text leaf — exactly what the
// previous `renderContent` did, just extracted so the markdown layer
// can call it for each text token.
function renderUrlsAndMentions(text: string, currentDisplayName?: string, keyPrefix = ''): React.ReactNode {
  const urlParts = text.split(URL_RE);
  if (urlParts.length === 1) return renderMentions(text, currentDisplayName);
  return urlParts.map((part, i) =>
    i % 2 === 1 ? (
      <a key={`${keyPrefix}-url-${i}`} href={part} target="_blank" rel="noopener noreferrer"
        className="text-primary underline underline-offset-2 hover:text-primary/80 break-all"
        onClick={e => e.stopPropagation()}>{part}</a>
    ) : (
      <Fragment key={`${keyPrefix}-txt-${i}`}>{renderMentions(part, currentDisplayName, i)}</Fragment>
    )
  );
}

// Click/tap-to-reveal spoiler (Discord ||text||). Blurred + black fill until
// revealed; stays revealed once opened. stopPropagation so revealing a spoiler
// doesn't also trigger the bubble's tap handlers.
function Spoiler({ children }: { children: React.ReactNode }) {
  const [revealed, setRevealed] = useState(false);
  return (
    <span
      role="button"
      tabIndex={0}
      aria-label={revealed ? undefined : 'Spoiler — click to reveal'}
      onClick={(e) => { if (!revealed) { e.stopPropagation(); setRevealed(true); } }}
      onKeyDown={(e) => { if (!revealed && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); setRevealed(true); } }}
      className={cn(
        'rounded px-1 -mx-0.5 transition-all duration-150 align-baseline',
        revealed
          ? 'bg-foreground/[0.06]'
          : 'bg-foreground/80 text-transparent select-none cursor-pointer blur-[1px] hover:bg-foreground/70',
      )}
      style={revealed ? undefined : { textShadow: '0 0 8px rgba(0,0,0,0.55)' }}
    >
      {children}
    </span>
  );
}

function renderContent(text: string, currentUserId?: string, currentDisplayName?: string) {
  // Step 1: split out triple-backtick code blocks (block-level,
  // opaque). Everything inside ``` is rendered verbatim — no URL,
  // mention, or inline-mark parsing happens inside a code block.
  const segments: Array<{ kind: 'code' | 'text'; content: string; lang?: string }> = [];
  let cursor = 0;
  const re = new RegExp(CODE_BLOCK_RE.source, 'g');
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    if (m.index > cursor) segments.push({ kind: 'text', content: text.slice(cursor, m.index) });
    segments.push({ kind: 'code', content: m[2] ?? '', lang: m[1] || undefined });
    cursor = re.lastIndex;
  }
  if (cursor < text.length) segments.push({ kind: 'text', content: text.slice(cursor) });

  // No code blocks AND no inline-mark candidates → take the original
  // fast path so we don't change behaviour for the most common case
  // (plain text + maybe a URL + maybe a mention).
  if (segments.length === 1 && segments[0].kind === 'text' && !/[*~`|]/.test(text)) {
    return renderUrlsAndMentions(text, currentDisplayName, 'root');
  }

  return segments.map((seg, i) => {
    if (seg.kind === 'code') {
      return (
        <pre
          key={`cb-${i}`}
          className="my-1.5 rounded-md bg-black/[0.06] dark:bg-black/55 border border-border/20 px-3 py-2 overflow-x-auto"
        >
          {seg.lang && (
            <div className="text-[9px] font-bold uppercase tracking-[0.15em] text-muted-foreground/65 mb-1">{seg.lang}</div>
          )}
          <code className="text-[12.5px] font-mono leading-snug whitespace-pre-wrap break-words text-foreground/95">
            {seg.content.replace(/\n$/, '')}
          </code>
        </pre>
      );
    }
    return <Fragment key={`txt-${i}`}>{renderInlineTokens(seg.content, currentDisplayName, `s${i}`)}</Fragment>;
  });
}

function renderMentions(text: string, currentDisplayName?: string, keyPrefix: number = 0): React.ReactNode {
  const parts: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  const re = new RegExp(MENTION_RE.source, 'g');

  while ((match = re.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const mentionName = match[1].trim();
    const isCurrentUser = currentDisplayName && mentionName.toLowerCase() === currentDisplayName.toLowerCase();
    parts.push(
      <span
        key={`${keyPrefix}-mention-${match.index}`}
        className={cn(
          "inline-block rounded px-1 py-0.5 font-semibold text-[12px]",
          isCurrentUser
            ? "bg-primary/20 text-primary"
            : "bg-primary/10 text-primary/80"
        )}
      >
        @{mentionName}
      </span>
    );
    lastIndex = re.lastIndex;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }

  return parts.length > 0 ? parts : text;
}

function extractImageUrls(text: string): string[] {
  const matches = text.match(URL_RE);
  if (!matches) return [];
  return matches.filter(isImageUrl);
}

function extractFileUrls(text: string): string[] {
  const matches = text.match(URL_RE);
  if (!matches) return [];
  return matches.filter(isFileAttachmentUrl);
}

/* ═══ Bubble corner rounding logic ═══ */
function getBubbleCorners(isOwn: boolean, isFirst: boolean, isLast: boolean, isSingle: boolean): string {
  if (isSingle) return 'rounded-2xl';
  const base = 'rounded-2xl';
  if (isOwn) {
    if (isFirst) return `${base} rounded-br-md`;
    if (isLast) return `${base} rounded-tr-md`;
    return `${base} rounded-tr-md rounded-br-md`;
  } else {
    if (isFirst) return `${base} rounded-bl-md`;
    if (isLast) return `${base} rounded-tl-md`;
    return `${base} rounded-tl-md rounded-bl-md`;
  }
}

interface MessageBubbleProps {
  msg: Message;
  isOwn: boolean;
  sameAuthor: boolean;
  nextSameAuthor?: boolean;
  currentUserId?: string;
  currentDisplayName?: string;
  onToggleReaction: (messageId: string, emoji: string) => void;
  /** Start an inline reply to this message (populates the composer). */
  onReply?: (msg: Message) => void;
  /** Jump to (scroll + highlight) the message this one is replying to. */
  onReplyJump?: (msgId: string) => void;
  onTogglePin: (msg: Message) => void;
  onStartEditing: (msg: Message) => void;
  onDeleteMessage: (msgId: string) => void;
  onSaveEdit: (msgId: string, content: string) => void;
  editingMessageId: string | null;
  editContent: string;
  onEditContentChange: (content: string) => void;
  onCancelEdit: () => void;
  isOverlayOpen?: boolean;
  keyboardEntry?: boolean;
  isMobile: boolean;
  animateArrival: boolean;
  onToggleOverlay?: (msgId: string | null) => void;
  /** Optional — set true to render a green presence dot on this
   *  message's avatar. The parent passes this from a shared
   *  useClubPresence subscription so all bubbles agree. */
  isAuthorOnline?: boolean;
}

const SWIPE_THRESHOLD = 60;
const INTERACTIVE_CONTENT = 'button, a, input, textarea, video, audio, [role="button"], .chat-file, .chat-attachment-grid';

function SwipeReplyCue({ dragX, reduced }: { dragX: MotionValue<number>; reduced: boolean }) {
  const opacity = useTransform(dragX, [12, SWIPE_THRESHOLD], [0, 1]);
  const scale = useTransform(dragX, [12, SWIPE_THRESHOLD - 1, SWIPE_THRESHOLD], [0.65, 0.88, 1.05]);
  return (
    <motion.div aria-hidden="true" className="chat-swipe-reply" style={{ opacity, scale: reduced ? 1 : scale }}>
      <Reply size={17} />
    </motion.div>
  );
}

function MessageBubbleInner({
  msg, isOwn, sameAuthor, nextSameAuthor,
  currentUserId, currentDisplayName,
  onToggleReaction, onReply, onReplyJump, onTogglePin,
  onStartEditing, onDeleteMessage, onSaveEdit,
  editingMessageId, editContent, onEditContentChange, onCancelEdit,
  isOverlayOpen, onToggleOverlay, keyboardEntry,
  isAuthorOnline, isMobile, animateArrival,
}: MessageBubbleProps) {
  const showOverlay = !!isOverlayOpen;
  const setShowOverlay = useCallback((open: boolean) => {
    onToggleOverlay?.(open ? msg.id : null);
  }, [msg.id, onToggleOverlay]);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showReactPicker, setShowReactPicker] = useState(false);
  const [showReportConfirm, setShowReportConfirm] = useState(false);
  const [reporting, setReporting] = useState(false);
  const bubbleWrapperRef = useRef<HTMLDivElement>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  const handOffFocus = useRef(false);
  const editRef = useRef<HTMLTextAreaElement>(null);

  const dragX = useMotionValue(0);
  const dragControls = useDragControls();
  const swiped = useRef(false);
  const reduceMotion = useReducedMotion();

  // Subtle entrance: own messages rise a touch more (they came from the
  // composer below); received slide in from the same direction but
  // gentler. Both use a snappy spring so it never feels delayed.
  const enterInitial = reduceMotion || !animateArrival
    ? false
    : { opacity: 0, y: isOwn ? 8 : 6, scale: 0.97 };
  const enterAnimate = { opacity: 1, y: 0, scale: 1 };
  const enterTransition = reduceMotion
    ? { duration: 0 }
    : { type: 'spring' as const, damping: 28, stiffness: 420, mass: 0.6 };

  const tinyHaptic = useCallback(() => {
    if (!reduceMotion) navigator.vibrate?.(4);
  }, [reduceMotion]);

  useEffect(() => {
    const el = editRef.current;
    if (!el || editingMessageId !== msg.id) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  }, [editContent, editingMessageId, msg.id]);

  // Dismiss on deliberate scrolling. WebKit also scrolls when a keyboard
  // action moves focus, which must leave the newly opened menu available.
  useEffect(() => {
    if (!showOverlay || isMobile) return;
    const timeline = rowRef.current?.closest('.chat-message-scroll');
    const close = () => setShowOverlay(false);
    timeline?.addEventListener('wheel', close, { passive: true });
    return () => timeline?.removeEventListener('wheel', close);
  }, [showOverlay, isMobile, setShowOverlay]);

  const isBeingEdited = editingMessageId === msg.id;
  const isFirstInBlock = !sameAuthor;
  const isLastInBlock = !nextSameAuthor;
  const isSingle = isFirstInBlock && isLastInBlock;

  const openOverlay = useCallback(() => {
    if (isBeingEdited || msg._optimistic) return;
    setShowOverlay(true);
    tinyHaptic();
  }, [isBeingEdited, msg._optimistic, setShowOverlay, tinyHaptic]);

  const handleContextMenu = useCallback((e: React.MouseEvent) => {
    if (isBeingEdited || (e.target as Element).closest(INTERACTIVE_CONTENT)) return;
    e.preventDefault();
    openOverlay();
  }, [isBeingEdited, openOverlay]);

  const handleTap = useCallback(() => {
    if (isBeingEdited) return;
    if (showOverlay) setShowOverlay(false);
    else openOverlay();
  }, [isBeingEdited, showOverlay, openOverlay, setShowOverlay]);

  const handleReaction = useCallback((emoji: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    onToggleReaction(msg.id, emoji);
    setShowOverlay(false);
    tinyHaptic();
  }, [msg.id, onToggleReaction, setShowOverlay, tinyHaptic]);

  const handleCopy = useCallback(async (e?: React.MouseEvent) => {
    e?.stopPropagation();
    setShowOverlay(false);
    // Copy the human-readable text — strip our attachment sentinel URLs.
    const text = stripAttachmentUrls(msg.content);
    try {
      await navigator.clipboard.writeText(text || msg.content);
      toast.success('Copied to clipboard');
    } catch {
      toast.error('Could not copy');
    }
  }, [msg.content, setShowOverlay]);

  const handleShare = useCallback(async (e?: React.MouseEvent) => {
    e?.stopPropagation();
    setShowOverlay(false);
    const permalink = buildChatMessagePermalink(window.location.origin, msg.channel_id, msg.id);
    const author = msg.profiles?.display_name || 'A club member';
    try {
      if (navigator.share) {
        await navigator.share({
          title: `Message from ${author}`,
          text: chatMessagePreview(msg.content, 180),
          url: permalink,
        });
        return;
      }
      await navigator.clipboard.writeText(permalink);
      toast.success('Message link copied');
    } catch (shareError) {
      if (shareError instanceof DOMException && shareError.name === 'AbortError') return;
      try {
        await navigator.clipboard.writeText(permalink);
        toast.success('Message link copied');
      } catch {
        toast.error('Could not share message');
      }
    }
  }, [msg.channel_id, msg.content, msg.id, msg.profiles?.display_name, setShowOverlay]);

  const confirmDelete = () => {
    onDeleteMessage(msg.id);
    setShowDeleteConfirm(false);
    setShowOverlay(false);
  };

  const confirmReport = async () => {
    if (reporting) return;
    setReporting(true);
    try {
      const { error } = await supabase.from('message_reports')
        .insert({ message_id: msg.id, reporter_id: currentUserId, reason: 'flagged_by_member' });
      if (error?.code === '23505') toast.success("You've already reported this message.");
      else if (error) toast.error("Couldn't submit report.");
      else toast.success('Report sent to admins.');
    } catch {
      toast.error("Couldn't submit report.");
    } finally {
      setReporting(false);
      setShowReportConfirm(false);
    }
  };

  const imageUrls = useMemo(() => extractImageUrls(msg.content), [msg.content]);
  const fileUrls = useMemo(() => extractFileUrls(msg.content), [msg.content]);
  const [lightbox, setLightbox] = useState<{ index: number; trigger: HTMLButtonElement } | null>(null);
  const liked = !!msg.reactions?.some(reaction => reaction.emoji === "👍" && reaction.user_reacted);
  const likeLabel = liked ? "Remove like" : "Like message";
  const parsedLinks = useMemo(() => parseMessageLinks(msg.content), [msg.content]);
  // Real external links only (not our own image/file attachments), de-duplicated
  // by URL and capped so a message full of links can't spam a wall of preview
  // cards (matches Discord's behavior).
  const previewLinks = useMemo(() => {
    const seen = new Set<string>();
    const out: typeof parsedLinks = [];
    for (const l of parsedLinks) {
      if (l.contentType === 'image' || l.contentType === 'file' || isFileAttachmentUrl(l.url) || seen.has(l.url)) continue;
      seen.add(l.url);
      out.push(l);
      if (out.length >= 3) break;
    }
    return out;
  }, [parsedLinks]);
  const visibleText = stripAttachmentUrls(msg.content);
  const deliveryTime = format(new Date(msg.created_at), 'h:mm a');
  const bubbleCorners = getBubbleCorners(isOwn, isFirstInBlock, isLastInBlock, isSingle);

  function focusRow(event: Event) {
    event.preventDefault();
    rowRef.current?.focus({ preventScroll: true });
  }

  function restoreMessageFocus(event: Event) {
    if (handOffFocus.current) event.preventDefault();
    else focusRow(event);
    handOffFocus.current = false;
  }

  const actionPanel = () => {
    const commands: { label: string; icon: typeof Reply; run: () => void; movesFocus?: boolean }[] = [
      ...(onReply ? [{ label: 'Reply', icon: Reply, movesFocus: true, run: () => onReply(msg) }] : []),
      { label: 'More emoji', icon: SmilePlus, movesFocus: true, run: () => setShowReactPicker(true) },
      { label: msg.is_pinned ? 'Unpin' : 'Pin', icon: Pin, run: () => onTogglePin(msg) },
      ...(visibleText ? [{ label: 'Copy text', icon: Copy, run: handleCopy }] : []),
      { label: 'Share message', icon: Share2, run: handleShare },
      ...(isOwn ? [
        { label: 'Edit message', icon: Pencil, movesFocus: true, run: () => onStartEditing(msg) },
        { label: 'Delete message', icon: Trash2, movesFocus: true, run: () => setShowDeleteConfirm(true) },
      ] : [{ label: 'Report message', icon: Flag, movesFocus: true, run: () => setShowReportConfirm(true) }]),
    ];
    return (
      <div className="chat-action-panel">
        <div className="chat-quick-reactions" role="group" aria-label="Quick reactions">
          {QUICK_EMOJIS.map(emoji => (
            <button key={emoji} type="button" onClick={event => handleReaction(emoji, event)}
              aria-label={emoji === "👍" ? likeLabel : `React with ${emoji}`} title={emoji === "👍" ? likeLabel : undefined}
              aria-pressed={msg.reactions?.some(reaction => reaction.emoji === emoji && reaction.user_reacted) ?? false}>
              {emoji === "👍" ? <span className="chat-like-choice"><ThumbsUp aria-hidden="true" />{liked ? "Liked" : "Like"}</span> : emoji}
            </button>
          ))}
        </div>
        <div className="chat-action-grid">
          {commands.map(({ label, icon: Icon, run, movesFocus }) => (
            <button key={label} type="button" onClick={() => {
              // Release the modal focus trap within the gesture so iOS can open the keyboard.
              handOffFocus.current = !!movesFocus;
              flushSync(() => setShowOverlay(false));
              void run();
            }}
              className={Icon === Trash2 ? 'text-destructive' : undefined}>
              <Icon aria-hidden="true" /> {label}
            </button>
          ))}
        </div>
      </div>
    );
  };
  return (
    <>
      <motion.div
        ref={rowRef}
        className={cn(
          "chat-message group relative",
          sameAuthor ? "py-[1px]" : "pt-1",
          msg._optimistic && "opacity-90"
        )}
        data-own={isOwn}
        data-end-group={isLastInBlock}
        data-actions-open={showOverlay || undefined}
        tabIndex={keyboardEntry ? 0 : -1}
        data-chat-message-focus
        role="article"
        aria-label={`Message from ${isOwn ? 'you' : msg.profiles?.display_name || 'a club member'}`}
        aria-describedby="chat-message-keyboard-help"
        onKeyDown={event => {
          if (event.target !== event.currentTarget || isBeingEdited) return;
          if (event.key === 'Enter' || (event.shiftKey && event.key === 'F10')) {
            event.preventDefault();
            openOverlay();
          }
          if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
            event.preventDefault();
            const row = event.currentTarget.closest('[data-message-id]');
            const neighbor = event.key === 'ArrowUp' ? row?.previousElementSibling : row?.nextElementSibling;
            neighbor?.querySelector<HTMLElement>('[data-chat-message-focus]')?.focus();
          }
        }}
        style={{ x: dragX, touchAction: isMobile ? "pan-y pinch-zoom" : undefined }}
        initial={enterInitial}
        animate={enterAnimate}
        transition={enterTransition}
        drag={isMobile && !!onReply && !isBeingEdited && !msg._optimistic ? "x" : false}
        dragControls={dragControls}
        dragListener={false}
        onPointerDown={event => {
          if (!isMobile || !onReply || isBeingEdited || msg._optimistic || !event.isPrimary) return;
          if ((event.target as Element).closest(INTERACTIVE_CONTENT)) return;
          swiped.current = false;
          dragControls.start(event);
        }}
        dragDirectionLock
        dragConstraints={{ left: 0, right: SWIPE_THRESHOLD + 10 }}
        dragElastic={0.15}
        dragSnapToOrigin
        dragMomentum={false}
        onDrag={(_, info) => {
          const ready = info.offset.x >= SWIPE_THRESHOLD && dragX.get() >= SWIPE_THRESHOLD;
          if (ready && !swiped.current) tinyHaptic();
          swiped.current = ready;
        }}
        onDragEnd={(event, info) => {
          if (event.type !== "pointercancel" && swiped.current && info.offset.x >= SWIPE_THRESHOLD) onReply?.(msg);
          swiped.current = false;
        }}
        onContextMenu={handleContextMenu}
      >
        {isMobile && onReply && <SwipeReplyCue dragX={dragX} reduced={!!reduceMotion} />}

        {/* Row container: flex left or right */}
        <div className={cn("flex items-end gap-2", isOwn ? "justify-end" : "justify-start")}>
          {/* Avatar for other users — only on last message of block */}
          {!isOwn && (
            <div className="w-7 flex-shrink-0">
              {isLastInBlock ? (
                <UserAvatar userId={msg.user_id} name={msg.profiles?.display_name || '?'} avatarUrl={msg.profiles?.avatar_url} size={28} isOnline={isAuthorOnline} />
              ) : (
                <div className="w-7" />
              )}
            </div>
          )}

          {/* Bubble column */}
          <div ref={bubbleWrapperRef} className="chat-message-column relative max-w-[80%] min-w-[60px]">
            {/* Sender name — first message of other user's block */}
            {!isOwn && isFirstInBlock && (
              <div className="flex items-baseline gap-2 mb-0.5 pl-1">
                <span className="chat-message-author text-[12px] font-semibold truncate">
                  {msg.profiles?.display_name || 'Unknown'}
                </span>
                <span className="chat-message-time text-[10px] text-muted-foreground/45 font-medium flex-shrink-0">
                  {deliveryTime}
                </span>
              </div>
            )}

            {/* Bubble + reactions wrapper */}
            <div className="relative">
              {/* The bubble */}
              <div
                onClick={event => {
                  if (!event.currentTarget.contains(event.target as Node)) return;
                  if ((event.target as Element).closest(INTERACTIVE_CONTENT)) return;
                  if (window.getSelection()?.isCollapsed === false) return;
                  handleTap();
                }}
                className={cn(
                  bubbleCorners,
                  "chat-message-bubble px-3.5 py-2.5 relative",
                  isOwn
                    ? "text-foreground/95"
                    : "border border-border/10 text-foreground/90"
                )}
                style={{
                  backgroundColor: isOwn
                    ? 'hsl(var(--chat-own-bg))'
                    : 'hsl(var(--chat-incoming))'
                }}
              >
                {msg.reply_to && !isBeingEdited && (
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); onReplyJump?.(msg.reply_to!.id); }}
                    className="chat-quote"
                    title="Jump to message"
                  >
                    <Reply size={14} aria-hidden="true" />
                    <span className="min-w-0">
                      <strong className="block truncate">{msg.reply_to.display_name || 'Club member'}</strong>
                      <span className="block truncate">{chatMessagePreview(msg.reply_to.content, 80)}</span>
                    </span>
                  </button>
                )}
                {isBeingEdited ? (
                  <div className="flex items-start gap-2">
                    <textarea
                      ref={editRef}
                      value={editContent}
                      onChange={e => onEditContentChange(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && e.nativeEvent.keyCode!==229 && !isMobile) { e.preventDefault(); onSaveEdit(msg.id, editContent); }
                        if (e.key === 'Escape') onCancelEdit();
                      }}
                      aria-label="Edit message"
                      className="chat-mobile-input min-w-0 flex-1 resize-none text-[13px] bg-background/30 border border-border/25 rounded-lg px-2 py-1.5 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary/20"
                      rows={1}
                      autoFocus
                      style={{ minHeight: 28, maxHeight: 120 }}
                    />
                    <button type="button" aria-label="Save edit" onClick={() => onSaveEdit(msg.id, editContent)} className="min-h-11 min-w-11 flex items-center justify-center p-1 rounded-lg bg-primary/15 text-primary hover:bg-primary/25 transition-colors">
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <button type="button" aria-label="Cancel edit" onClick={onCancelEdit} className="min-h-11 min-w-11 flex items-center justify-center p-1 rounded-lg hover:bg-muted/50 transition-colors">
                      <X className="w-3.5 h-3.5 text-muted-foreground/70" />
                    </button>
                  </div>
                ) : (
                  <div>
                    <div className={cn(
                      "chat-message-copy text-[13px] leading-[1.55] break-words whitespace-pre-wrap",
                      (((imageUrls.length > 0 || fileUrls.length > 0) && !visibleText) || isDraftInviteMessage(msg.content) || isPickemShareMessage(msg.content) || isDailyFindShareMessage(msg.content)) && "hidden"
                    )}>
                      {renderContent(visibleText, currentUserId, currentDisplayName)}
                      {msg.is_pinned && <Pin aria-label="Pinned" className="inline-block ml-1.5 h-3 w-3 text-muted-foreground" />}
                      {msg.edited_at && <span className="text-[9px] text-muted-foreground/50 ml-1.5">(edited)</span>}
                    </div>
                    {previewLinks.length > 0 && !msg._optimistic && (
                      <div className="space-y-1.5 mt-1.5">
                        {previewLinks.map((link, i) => (
                          <LinkPreviewCard key={`${link.url}-${i}`} link={link} messageId={msg.id} authorId={msg.user_id} authorName={msg.profiles?.display_name} />
                        ))}
                      </div>
                    )}
                    {imageUrls.length > 0 && (
                      <div className={cn("chat-attachment-grid", visibleText && "mt-1.5")} data-multiple={imageUrls.length > 1}>
                        {imageUrls.map((url, i) => (
                          <ChatAttachmentImage key={url + i} url={url} alt={`Shared image ${i + 1} of ${imageUrls.length}`}
                            onOpen={trigger => setLightbox({ index: i, trigger })} />
                        ))}
                      </div>
                    )}
                    {fileUrls.length > 0 && (
                      <div className="flex flex-col gap-1.5 mt-1.5">
                        {fileUrls.map((url, i) => (
                          <ChatAttachmentFile key={i} url={url} />
                        ))}
                      </div>
                    )}

                  </div>
                )}
              </div>

              {/* Reactions — in-flow below bubble with slight overlap, never overflows into next message */}
              {msg.reactions && msg.reactions.length > 0 && (
                <div className={cn(
                  "chat-reaction-list relative z-10 flex flex-wrap",
                  isOwn ? "justify-end pr-1" : "justify-start pl-1"
                )}>
                  <AnimatePresence initial={false}>
                    {msg.reactions.map(r => (
                      <motion.button
                        key={r.emoji}
                        layout={reduceMotion ? false : "position"}
                        initial={reduceMotion ? false : { opacity: 0, scale: 0.6, y: -2 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.6, y: -2 }}
                        transition={reduceMotion ? { duration: 0 } : { type: 'spring', damping: 22, stiffness: 480 }}
                        type="button"
                        aria-pressed={r.user_reacted}
                        aria-label={`${r.emoji}, ${r.count} reaction${r.count === 1 ? '' : 's'}`}
                        onClick={(e) => handleReaction(r.emoji, e)}
                        className={cn(
                          "chat-reaction relative inline-flex min-h-11 min-w-11 items-center gap-1 px-2 lg:px-1.5 rounded-full text-[11px] border shadow-sm backdrop-blur-sm transition-colors duration-150 active:scale-90",
                          r.user_reacted
                            ? "border-primary/30 bg-primary/15 text-primary"
                            : "border-border/30 bg-background/95 text-foreground/80 hover:bg-background"
                        )}
                      >
                        <span className="chat-reaction-face">{r.emoji} <span>{r.count}</span></span>
                      </motion.button>
                    ))}
                  </AnimatePresence>
                </div>
              )}
            </div>

            {/* Timestamp for own messages — last in block */}
            {isOwn && (isLastInBlock || msg._optimistic) && !isBeingEdited && (
              <div className="chat-delivery flex justify-end items-center gap-1 mt-1 pr-1">
                <span className="chat-message-time text-[10px] text-muted-foreground/40 font-medium">
                  {deliveryTime}
                </span>
                <span aria-label={msg._optimistic ? 'Sending' : 'Sent'}>
                  {msg._optimistic
                    ? <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" />
                    : <Check className="h-3 w-3 text-primary" />}
                </span>
              </div>
            )}

          </div>
          {msg._optimistic && (
            <div className="chat-message-tools invisible" aria-hidden="true">
              {/* Reserve the final width without offering actions before acknowledgement. */}
              {!isMobile && <>{onReply && <span />}<span /><span /></>}
              <span />
            </div>
          )}
          {!isBeingEdited && !msg._optimistic && (
            <div className="chat-message-tools" role="group" aria-label="Message shortcuts">
              {!isMobile && (
                <>
                  {onReply && <button type="button" tabIndex={-1} aria-label="Quick reply" title="Reply" onClick={() => onReply(msg)}>
                    <Reply aria-hidden="true" />
                  </button>}
                  <button type="button" tabIndex={-1} aria-label={likeLabel} title={likeLabel} aria-pressed={liked}
                    onClick={event => handleReaction("👍", event)}><ThumbsUp aria-hidden="true" /></button>
                  <button type="button" tabIndex={-1} aria-label="Add a reaction" title="Add a reaction" onClick={() => setShowReactPicker(true)}>
                    <SmilePlus aria-hidden="true" />
                  </button>
                </>
              )}
              <button type="button" tabIndex={-1} aria-label="More message actions" title="Message actions" aria-haspopup="dialog" aria-expanded={showOverlay} onClick={openOverlay}>
                <MoreHorizontal aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      </motion.div>

      {lightbox && imageUrls.length > 0 && (
        <ChatImageLightbox urls={imageUrls} index={lightbox.index} trigger={lightbox.trigger} onClose={() => setLightbox(null)} />
      )}
      {showOverlay && !isMobile && (
        <Popover open onOpenChange={setShowOverlay}>
          <PopoverAnchor virtualRef={bubbleWrapperRef} />
          <PopoverContent
            side="top"
            align={isOwn ? 'end' : 'start'}
            sideOffset={6}
            collisionPadding={8}
            aria-label="Message actions"
            className="chat-message-popover z-[60] w-72 rounded-2xl p-2"
            onInteractOutside={() => { handOffFocus.current = true; }}
            onCloseAutoFocus={restoreMessageFocus}
          >
            {actionPanel()}
          </PopoverContent>
        </Popover>
      )}
      {showReactPicker && !isMobile && (
        <Dialog open onOpenChange={setShowReactPicker}>
          <DialogContent onCloseAutoFocus={focusRow} className="w-fit border-0 bg-transparent p-0 pt-8 shadow-none">
            <DialogTitle className="sr-only">Choose a reaction</DialogTitle>
            <DialogDescription className="sr-only">Select an emoji to react to this message.</DialogDescription>
            <EmojiPicker autoFocusSearch onSelect={emoji => { handleReaction(emoji); setShowReactPicker(false); }} />
          </DialogContent>
        </Dialog>
      )}
      {isMobile && showOverlay && (
        <ChatBottomSheet mobileOnly={false} open={showOverlay} onOpenChange={setShowOverlay} title="Message actions" onCloseAutoFocus={restoreMessageFocus} description={chatMessagePreview(msg.content, 80)}>
          {actionPanel()}
        </ChatBottomSheet>
      )}
      {isMobile && showReactPicker && (
        <ChatBottomSheet mobileOnly={false} open={showReactPicker} onOpenChange={setShowReactPicker} onCloseAutoFocus={focusRow} title="Choose a reaction">
          <div className="flex justify-center"><EmojiPicker onSelect={emoji => { handleReaction(emoji); setShowReactPicker(false); }} /></div>
        </ChatBottomSheet>
      )}

      {/* Delete confirmation dialog */}
      {showDeleteConfirm && <AlertDialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
        <AlertDialogContent onCloseAutoFocus={focusRow}>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete message?</AlertDialogTitle>
            <AlertDialogDescription>This message will be permanently removed from the conversation.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>}

      {/* Report confirmation dialog */}
      {showReportConfirm && <AlertDialog open={showReportConfirm} onOpenChange={setShowReportConfirm}>
        <AlertDialogContent onCloseAutoFocus={focusRow}>
          <AlertDialogHeader>
            <AlertDialogTitle>Report this message?</AlertDialogTitle>
            <AlertDialogDescription>An admin will be notified to review it. You can only report each message once.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={reporting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmReport}
              disabled={reporting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {reporting ? 'Sending…' : 'Report'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>}
    </>
  );
}

export const MessageBubble = memo(MessageBubbleInner, (prev, next) => {
  return (
    prev.msg.id === next.msg.id &&
    prev.msg.content === next.msg.content &&
    prev.msg.edited_at === next.msg.edited_at &&
    prev.msg.is_pinned === next.msg.is_pinned &&
    prev.msg.reactions === next.msg.reactions &&
    prev.msg.reply_to === next.msg.reply_to &&
    prev.msg.reply_count === next.msg.reply_count &&
    prev.msg._optimistic === next.msg._optimistic &&
    prev.isMobile === next.isMobile &&
    prev.onReply === next.onReply &&
    prev.onReplyJump === next.onReplyJump &&
    prev.onToggleReaction === next.onToggleReaction &&
    prev.onTogglePin === next.onTogglePin &&
    prev.onStartEditing === next.onStartEditing &&
    prev.onDeleteMessage === next.onDeleteMessage &&
    prev.onSaveEdit === next.onSaveEdit &&
    prev.onEditContentChange === next.onEditContentChange &&
    prev.onCancelEdit === next.onCancelEdit &&
    prev.onToggleOverlay === next.onToggleOverlay &&
    prev.isOwn === next.isOwn &&
    prev.keyboardEntry === next.keyboardEntry &&
    prev.currentUserId===next.currentUserId &&
    prev.currentDisplayName===next.currentDisplayName &&
    prev.msg.profiles?.display_name===next.msg.profiles?.display_name &&
    prev.msg.profiles?.avatar_url===next.msg.profiles?.avatar_url &&
    prev.sameAuthor === next.sameAuthor &&
    prev.nextSameAuthor === next.nextSameAuthor &&
    prev.editingMessageId === next.editingMessageId &&
    prev.editContent === next.editContent &&
    prev.isOverlayOpen === next.isOverlayOpen &&
    prev.isAuthorOnline === next.isAuthorOnline
  );
});
