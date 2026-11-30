import {
  useRef,
  useEffect,
  useLayoutEffect,
  useCallback,
  useState,
  useId,
  forwardRef,
  useImperativeHandle,
} from "react";
import { flushSync } from "react-dom";
import { chatToast as toast } from "@/lib/chatToast";
import {
  ArrowUp,
  Plus,
  Image,
  Camera,
  X,
  Loader2,
  ImagePlay,
  Paperclip,
  FileText,
  Smile,
  Type,
  Bold,
  Italic,
  Strikethrough,
  Code2,
  EyeOff,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";
import { UserAvatar } from "./UserAvatar";
import { supabase } from "@/integrations/supabase/client";
import {
  validateImageFile,
  validateAttachmentFile,
  sanitizeUploadError,
  FILE_ACCEPT,
  mimeForExt,
} from "@/lib/uploadValidation";
import { buildPrivateAttachmentUrl, PRIVATE_BUCKET } from "@/lib/chatAttachments";
import { QUERY_TIMEOUT_MS, withTimeout } from "@/lib/asyncGuards";
import { GifPicker } from "./GifPicker";
import { EmojiPicker } from "./EmojiPicker";
import { isGifProviderConfigured } from "@/lib/gifProvider";
import { SLASH_COMMAND_NAMES } from "@/lib/chatSlashCommands";
import { useIsMobile } from "@/hooks/use-mobile";
import { ChatBottomSheet } from "./ChatBottomSheet";
import { ComposerPopover } from "./ComposerPopover";
import { shouldSendOnEnter } from "@/lib/chatTimeline";
import "./composer.css";

export interface MentionMember {
  id: string;
  display_name: string;
  avatar_url: string | null;
  role?: "admin" | "member";
}

export interface MessageComposerHandle {
  focus: () => void;
}

interface StagedAttachment {
  id: string;
  file: File;
  ext: string;
  uploadedUrl?: string;
  failed?: boolean;
}

export interface PendingImage extends StagedAttachment {
  previewUrl: string;
  releasePreview: () => void;
}

export interface PendingFile extends StagedAttachment {
  name: string;
}

export interface AttachmentDraft {
  images: PendingImage[];
  files: PendingFile[];
  transfer?: "uploading" | "sending";
  postFailed?: boolean;
}

const MAX_ATTACHMENTS = 4;
const MAX_FILE_SIZE = 10 * 1024 * 1024;
// A 10 MB file can take over a minute on a phone.
const UPLOAD_TIMEOUT_MS = 120_000;

function imagePreview(item: StagedAttachment): PendingImage {
  const previewUrl = URL.createObjectURL(item.file);
  let released = false;
  return {
    ...item,
    previewUrl,
    releasePreview() {
      if (!released) URL.revokeObjectURL(previewUrl);
      released = true;
    },
  };
}

function ImageDraftPreview({ image }: { image: PendingImage }) {
  const [unavailable, setUnavailable] = useState(false);
  const name = image.file.name || "Attached image";
  if (unavailable) {
    return <div role="img" aria-label={`${name}, preview unavailable`} className="chat-image-draft-fallback">
      <Image size={19} aria-hidden="true" />
      <span>{image.ext.toUpperCase()}</span>
    </div>;
  }
  return <img src={image.previewUrl} alt={name} className="size-full object-cover"
    onError={() => setUnavailable(true)} />;
}

async function uploadAttachment(item: PendingFile | PendingImage, userId: string) {
  if (item.uploadedUrl) return item.uploadedUrl;
  const path = `${userId}/${item.id}.${item.ext}`;
  const bucket = supabase.storage.from(PRIVATE_BUCKET);
  const needsMime = "previewUrl" in item || !item.file.type || item.file.type === "application/octet-stream";
  const type = needsMime ? mimeForExt(item.ext) : item.file.type;
  // Storage sends a multipart Blob. Its own MIME determines the stored
  // content type even when upload({ contentType }) supplies a fallback.
  const body = type && type !== item.file.type ? item.file.slice(0, item.file.size, type) : item.file;
  const { error } = await withTimeout(bucket.upload(path, body, {
    cacheControl: "3600", upsert: false, contentType: type,
  }), UPLOAD_TIMEOUT_MS, "Chat attachment upload");
  if (error) {
    if (!item.failed) throw error;
    // A previous upload can commit before its acknowledgement is lost.
    // Verify our unique original object before attaching it on retry.
    const { data } = await withTimeout(bucket.info(path), QUERY_TIMEOUT_MS, "Verify attachment");
    if ((data?.size ?? data?.metadata?.size) !== item.file.size) throw error;
  }
  return buildPrivateAttachmentUrl(path, "name" in item ? item.name : undefined);
}

const FORMAT_ACTIONS = [
  {
    label: "Bold",
    icon: Bold,
    before: "**",
    after: "**",
    placeholder: "bold text",
  },
  {
    label: "Italic",
    icon: Italic,
    before: "*",
    after: "*",
    placeholder: "italic text",
  },
  {
    label: "Strikethrough",
    icon: Strikethrough,
    before: "~~",
    after: "~~",
    placeholder: "struck text",
  },
  {
    label: "Inline code",
    icon: Code2,
    before: "`",
    after: "`",
    placeholder: "code",
  },
  {
    label: "Spoiler",
    icon: EyeOff,
    before: "||",
    after: "||",
    placeholder: "spoiler",
  },
] as const;

const SLASH_COMMAND_HINTS: Record<string, string> = {
  shrug: "Add a shrug to your message",
  tableflip: "Flip the table",
  unflip: "Put the table back",
  me: "Write an action in italics",
};

interface MessageComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSend: (imageUrls?: string[]) => boolean | void | Promise<boolean | void>;
  onTyping?: () => void;
  onStopTyping?: () => void;
  disabled?: boolean;
  placeholder?: string;
  compact?: boolean;
  autoFocus?: boolean;
  members?: MentionMember[];
  userId?: string;
  attachmentDraft?: AttachmentDraft;
  onAttachmentDraftChange?: (
    update: (draft: AttachmentDraft) => AttachmentDraft,
  ) => void;
}

export const MessageComposer = forwardRef<
  MessageComposerHandle,
  MessageComposerProps
>(
  (
    {
      value,
      onChange,
      onSend,
      onTyping,
      onStopTyping,
      disabled,
      placeholder,
      compact,
      autoFocus,
      members = [],
      userId,
      attachmentDraft,
      onAttachmentDraftChange,
    },
    ref,
  ) => {
    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const containerRef = useRef<HTMLDivElement>(null);
    const toolsButtonRef = useRef<HTMLButtonElement>(null);
    const emojiButtonRef = useRef<HTMLButtonElement>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const cameraInputRef = useRef<HTMLInputElement>(null);
    const docInputRef = useRef<HTMLInputElement>(null);
    const dragDepth = useRef(0);

    const [inputFocused, setInputFocused] = useState(false);
    const [composing, setComposing] = useState(false);
    const compositionEndedAt = useRef(-Infinity);
    const [mentionQuery, setMentionQuery] = useState<string | null>(null);
    const [mentionIndex, setMentionIndex] = useState(0);
    const [mentionStart, setMentionStart] = useState(0);

    const [showAttachMenu, setShowAttachMenu] = useState(false);
    const [showGifPicker, setShowGifPicker] = useState(false);
    const [showEmoji, setShowEmoji] = useState(false);
    const [showFormatting, setShowFormatting] = useState(false);
    const [commandIndex, setCommandIndex] = useState(0);
    const [localDraft, setLocalDraft] = useState<AttachmentDraft>({
      images: [],
      files: [],
    });
    const draft = attachmentDraft || localDraft;
    const pendingImages = draft.images,
      pendingFiles = draft.files;
    const updateDraft = onAttachmentDraftChange || setLocalDraft;
    const attachmentBusy = Boolean(draft.transfer);
    const stagedCount = pendingImages.length + pendingFiles.length;
    const readyCount = [...pendingImages, ...pendingFiles].filter(item => item.uploadedUrl).length;
    const failedCount = [...pendingImages, ...pendingFiles].filter(item => item.failed).length;
    const [submitting, setSubmitting] = useState(false);
    const sendLock = useRef(false);
    const suggestionId = useId();
    const [commandsDismissed, setCommandsDismissed] = useState(false);
    const [isDragging, setIsDragging] = useState(false);
    const gifEnabled = isGifProviderConfigured();
    const isMobile = useIsMobile();

    const closeAccessories = useCallback(() => {
      setShowAttachMenu(false);
      setShowEmoji(false);
      setShowFormatting(false);
    }, []);

    const toggleAccessory = useCallback(
      (accessory: "attach" | "emoji" | "format") => {
        setShowAttachMenu((current) =>
          accessory === "attach" ? !current : false,
        );
        setShowEmoji((current) => (accessory === "emoji" ? !current : false));
        setShowFormatting((current) =>
          accessory === "format" ? !current : false,
        );
      },
      [],
    );

    useImperativeHandle(ref, () => ({
      focus: () => textareaRef.current?.focus({ preventScroll: true }),
    }), []);

    // WebKit versions without field-sizing need an explicit height. CSS owns
    // the min/max in both paths, including the shorter software-keyboard layout.
    const resize = useCallback(() => {
      const el = textareaRef.current;
      if (!el || window.CSS?.supports?.("field-sizing", "content")) return;
      el.style.height = "auto";
      el.style.height = `${el.scrollHeight}px`;
    }, []);

    useLayoutEffect(resize, [value, compact, resize]);

    useLayoutEffect(() => {
      const field = textareaRef.current?.parentElement;
      if (!field || window.CSS?.supports?.("field-sizing", "content")) return;
      let width = field.getBoundingClientRect().width;
      const observer = new ResizeObserver(([entry]) => {
        if (!entry || width === entry.contentRect.width) return;
        width = entry.contentRect.width;
        resize();
      });
      observer.observe(field);
      return () => observer.disconnect();
    }, [resize]);

    useEffect(() => {
      if (autoFocus) textareaRef.current?.focus({ preventScroll: true });
    }, [autoFocus]);

    useEffect(() => {
      if (!showAttachMenu && !showEmoji && !showFormatting) return;
      const handler = (e: MouseEvent) => {
        if (
          containerRef.current &&
          !containerRef.current.contains(e.target as Node) &&
          !(e.target as HTMLElement).closest(
            '[data-chat-composer-layer], [role="dialog"]',
          )
        ) {
          closeAccessories();
        }
      };
      const dismiss = (event: KeyboardEvent) => {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          closeAccessories();
          textareaRef.current?.focus({ preventScroll: true });
        }
      };
      document.addEventListener("mousedown", handler);
      document.addEventListener("keydown", dismiss);
      return () => {
        document.removeEventListener("mousedown", handler);
        document.removeEventListener("keydown", dismiss);
      };
    }, [closeAccessories, showAttachMenu, showEmoji, showFormatting]);

    const detectMention = useCallback(() => {
      const el = textareaRef.current;
      if (!el || el.selectionStart !== el.selectionEnd || members.length === 0) {
        setMentionQuery(null);
        return;
      }
      const cursor = el.selectionStart;
      const text = el.value;
      let i = cursor - 1;
      while (i >= 0 && text[i] !== "@" && !/\s/u.test(text[i]))
        i--;
      if (
        i >= 0 &&
        text[i] === "@" &&
        (i === 0 || /\s/u.test(text[i - 1]))
      ) {
        setMentionQuery(text.slice(i + 1, cursor));
        setMentionStart(i);
        setMentionIndex(0);
      } else {
        setMentionQuery(null);
      }
    }, [members]);

    const suggestionsVisible = inputFocused && !composing && !showAttachMenu && !showEmoji && !showFormatting && !showGifPicker;
    const filteredMembers =
      suggestionsVisible && mentionQuery !== null
        ? members
            .filter((m) =>
              m.display_name.toLowerCase().includes(mentionQuery.toLowerCase()),
            )
            .slice(0, 6)
        : [];

    // Apply the controlled value before restoring selection. Doing both in
    // the originating gesture keeps the iOS keyboard and caret in this field.
    const applyTextEdit = useCallback((next: string, start: number, end = start) => {
      flushSync(() => onChange(next));
      const el = textareaRef.current;
      if (!el) return;
      el.focus({ preventScroll: true });
      el.setSelectionRange(start, end);
      if (next.trim()) onTyping?.();
    }, [onChange, onTyping]);

    const insertMention = useCallback((member: MentionMember) => {
      const el = textareaRef.current;
      if (!el) return;
      // Completing @Jor|dan replaces the whole token and keeps punctuation
      // or an existing separator intact.
      const before = value.slice(0, mentionStart);
      const after = value.slice(el.selectionEnd).replace(/^[\p{L}\p{M}\p{N}_’'-]+/u, "");
      const mention = "@" + member.display_name;
      const separator = !after || after.startsWith("@") ? " " : "";
      const caret = before.length + mention.length + (after.startsWith(" ") ? 1 : separator.length);
      applyTextEdit(before + mention + separator + after, caret);
      setMentionQuery(null);
    }, [value, mentionStart, applyTextEdit]);

    const insertAtCursor = useCallback((text: string) => {
      const el = textareaRef.current;
      const start = el?.selectionStart ?? value.length;
      const end = el?.selectionEnd ?? start;
      applyTextEdit(value.slice(0, start) + text + value.slice(end), start + text.length);
    }, [value, applyTextEdit]);

    const wrapSelection = useCallback((before: string, after: string, placeholder: string) => {
      const el = textareaRef.current;
      const start = el?.selectionStart ?? value.length;
      const end = el?.selectionEnd ?? start;
      const selected = value.slice(start, end) || placeholder;
      const next = value.slice(0, start) + before + selected + after + value.slice(end);
      applyTextEdit(next, start + before.length, start + before.length + selected.length);
    }, [value, applyTextEdit]);

    const slashQuery =
      suggestionsVisible && !commandsDismissed && value.startsWith("/") && !/\s/.test(value.slice(1))
        ? value.slice(1).toLowerCase()
        : null;
    const matchingCommands =
      slashQuery === null
        ? []
        : SLASH_COMMAND_NAMES.filter((name) =>
            name.startsWith(slashQuery),
          ).slice(0, 5);

    const activeSuggestion = filteredMembers.length > 0
      ? `${suggestionId}-mention-${mentionIndex}`
      : matchingCommands.length > 0
        ? `${suggestionId}-command-${commandIndex}`
        : undefined;

    useLayoutEffect(() => {
      if (!activeSuggestion) return;
      const option = document.getElementById(activeSuggestion);
      const list = option?.closest<HTMLElement>('[role="listbox"]');
      if (!list || !option) return;
      const row = option.getBoundingClientRect();
      const bounds = list.getBoundingClientRect();
      if (row.top < bounds.top) list.scrollTop -= bounds.top - row.top;
      else if (row.bottom > bounds.bottom) list.scrollTop += row.bottom - bounds.bottom;
    }, [activeSuggestion]);

    const insertSlashCommand = useCallback(
      (name: string) => {
        const command = `/${name} `;
        applyTextEdit(command, command.length);
        setCommandIndex(0);
      },
      [applyTextEdit],
    );

    const intake = (files: File[], kind: "image" | "file" | "mixed" = "mixed") => {
      if (disabled || attachmentBusy || sendLock.current) return;
      const images: PendingImage[] = [], documents: PendingFile[] = [];
      const available = MAX_ATTACHMENTS - stagedCount;
      for (const file of files) {
        const photo = validateImageFile(file, { maxBytes: MAX_FILE_SIZE, label: file.name || "Image" });
        const isPhoto = kind === "image" || (kind === "mixed" && (file.type.startsWith("image/") || photo.ok));
        const validation = isPhoto ? photo : validateAttachmentFile(file, { maxBytes: MAX_FILE_SIZE });
        if (!validation.ok || !validation.ext) {
          toast.error(validation.error || "Unsupported attachment");
          continue;
        }
        if (images.length + documents.length >= available) {
          toast.error(`A message can have up to ${MAX_ATTACHMENTS} attachments.`);
          break;
        }
        const item = { id: crypto.randomUUID(), file, ext: validation.ext };
        if (isPhoto) images.push(imagePreview(item));
        else documents.push({ ...item, name: file.name || `file.${item.ext}` });
      }
      if (!images.length && !documents.length) return;
      // Commit this batch before another picker/paste gesture can reserve
      // the same remaining slots. Blob URLs are created once per gesture.
      flushSync(() => updateDraft(previous => ({
        ...previous, postFailed: false,
        images: [...previous.images, ...images], files: [...previous.files, ...documents],
      })));
      setShowAttachMenu(false);
    };

    // Paste an image straight into the composer (screenshots, copied images).
    // Text paste falls through to the browser's default behavior untouched.
    const handlePaste = (e: React.ClipboardEvent) => {
      if (disabled) return;
      const items = e.clipboardData?.items;
      if (!items) return;
      const files: File[] = [];
      for (const it of Array.from(items)) {
        if (it.kind === "file") {
          const f = it.getAsFile();
          if (f) files.push(f);
        }
      }
      if (files.length > 0) {
        e.preventDefault(); // don't also drop a stray filename into the text
        intake(files);
      }
    };

    // Drag-and-drop files onto the composer (desktop). dragDepth tracks
    // enter/leave across nested children so the overlay doesn't flicker.
    const dragHasFiles = (e: React.DragEvent) =>
      Array.from(e.dataTransfer?.types || []).includes("Files");
    const handleDragEnter = (e: React.DragEvent) => {
      if (disabled || attachmentBusy || !dragHasFiles(e)) return;
      e.preventDefault();
      dragDepth.current += 1;
      setIsDragging(true);
    };
    const handleDragOver = (e: React.DragEvent) => {
      if (!dragHasFiles(e)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = disabled || attachmentBusy ? "none" : "copy";
    };
    const handleDragLeave = () => {
      dragDepth.current -= 1;
      if (dragDepth.current <= 0) {
        dragDepth.current = 0;
        setIsDragging(false);
      }
    };
    const handleDrop = (e: React.DragEvent) => {
      if (!dragHasFiles(e) && !e.dataTransfer?.files.length) return;
      e.preventDefault();
      dragDepth.current = 0;
      setIsDragging(false);
      const dropped = Array.from(e.dataTransfer?.files || []);
      if (dropped.length) intake(dropped);
    };

    const removePendingImage = (image: PendingImage) => {
      if (attachmentBusy || sendLock.current) return;
      image.releasePreview();
      updateDraft(previous => ({
        ...previous, postFailed: false, images: previous.images.filter(item => item.id !== image.id),
      }));
    };

    const removePendingFile = (file: PendingFile) => {
      if (attachmentBusy || sendLock.current) return;
      updateDraft(previous => ({
        ...previous, postFailed: false, files: previous.files.filter(item => item.id !== file.id),
      }));
    };

    const localImages = useRef<PendingImage[]>([]);
    localImages.current = attachmentDraft ? [] : pendingImages;
    useEffect(() => () => localImages.current.forEach(image => image.releasePreview()), []);

    // Picking a GIF sends it immediately (no compose step) — matches
    // iMessage/WhatsApp behavior. Tenor URLs are public CDN, so they
    // bypass the upload path entirely.
    const handleGifSelected = useCallback(
      async (url: string) => {
        if (disabled || attachmentBusy || sendLock.current) return false;
        sendLock.current = true;
        try {
          return (await onSend([url])) !== false;
        } finally {
          sendLock.current = false;
        }
      },
      [disabled, attachmentBusy, onSend],
    );

    const handleSend = async () => {
      const hasText = value.trim().length > 0;
      const items = [...pendingImages, ...pendingFiles];
      if ((!hasText && !items.length) || composing || disabled || attachmentBusy || sendLock.current) return;
      if (items.length && !userId) {
        toast.error("Sign in to send attachments.");
        return;
      }
      sendLock.current = true;
      setSubmitting(true);
      setMentionQuery(null);
      textareaRef.current?.focus({ preventScroll: true });
      try {
        let urls: string[] | undefined;
        if (items.length && userId) {
          updateDraft(previous => ({ ...previous, transfer: "uploading", postFailed: false }));
          // Each successful upload is recorded as it settles. A failure in one
          // transfer never invalidates a sibling, including after a room switch.
          const uploaded = await Promise.all(items.map(async item => {
            if (item.uploadedUrl) return item.uploadedUrl;
            let url: string | undefined;
            try {
              url = await uploadAttachment(item, userId);
            } catch (error) {
              sanitizeUploadError(error, "Attachment upload failed");
            }
            const record = <T extends StagedAttachment>(candidate: T) =>
              candidate.id === item.id ? { ...candidate, uploadedUrl: url, failed: !url } : candidate;
            updateDraft(previous => ({
              ...previous, images: previous.images.map(record), files: previous.files.map(record),
            }));
            return url;
          }));
          urls = uploaded.filter((url): url is string => Boolean(url));
          if (urls.length !== items.length) return;
          updateDraft(previous => ({ ...previous, transfer: "sending" }));
        }
        const sent = await onSend(urls);
        if (sent === false) {
          if (items.length) updateDraft(previous => ({ ...previous, postFailed: true }));
          return;
        }
        if (items.length) {
          const sentIds = new Set(items.map(item => item.id));
          pendingImages.forEach(image => image.releasePreview());
          updateDraft(previous => ({
            ...previous, postFailed: false,
            images: previous.images.filter(item => !sentIds.has(item.id)),
            files: previous.files.filter(item => !sentIds.has(item.id)),
          }));
        }
      } catch {
        if (items.length) updateDraft(previous => ({ ...previous, postFailed: true }));
        toast.error("Couldn’t send. Your draft is ready to retry.");
      } finally {
        if (items.length) updateDraft(previous => ({ ...previous, transfer: undefined }));
        setSubmitting(false);
        sendLock.current = false;
      }
    };

    const handleKeyDown = (e: React.KeyboardEvent) => {
      // Safari may emit compositionend just before the Enter that confirmed
      // the candidate. Leave that same keystroke to the input method.
      if (composing || e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
      const sinceComposition = e.timeStamp - compositionEndedAt.current;
      if (e.key === "Enter" && sinceComposition >= 0 && sinceComposition < 30) {
        e.preventDefault();
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        closeAccessories();
        setMentionQuery(null);
        setCommandsDismissed(true);
        return;
      }
      if (mentionQuery !== null && filteredMembers.length > 0) {
        if (e.key === "ArrowDown") {
          e.preventDefault();
          setMentionIndex((prev) => (prev + 1) % filteredMembers.length);
          return;
        }
        if (e.key === "ArrowUp") {
          e.preventDefault();
          setMentionIndex(
            (prev) =>
              (prev - 1 + filteredMembers.length) % filteredMembers.length,
          );
          return;
        }
        if ((e.key === "Enter" || e.key === "Tab") && !e.shiftKey) {
          e.preventDefault();
          insertMention(filteredMembers[mentionIndex] ?? filteredMembers[0]);
          return;
        }
      }
      if (matchingCommands.length > 0) {
        if (e.key === "ArrowDown") {
          e.preventDefault();
          setCommandIndex((prev) => (prev + 1) % matchingCommands.length);
          return;
        }
        if (e.key === "ArrowUp") {
          e.preventDefault();
          setCommandIndex(
            (prev) =>
              (prev - 1 + matchingCommands.length) % matchingCommands.length,
          );
          return;
        }
        if ((e.key === "Enter" || e.key === "Tab") && !e.shiftKey) {
          e.preventDefault();
          insertSlashCommand(matchingCommands[commandIndex] ?? matchingCommands[0]);
          return;
        }
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        wrapSelection("**", "**", "bold text");
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "i") {
        e.preventDefault();
        wrapSelection("*", "*", "italic text");
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "e") {
        e.preventDefault();
        wrapSelection("`", "`", "code");
        return;
      }
      if (
        shouldSendOnEnter(
          {
            key: e.key,
            shiftKey: e.shiftKey,
            isComposing: e.nativeEvent.isComposing,
            keyCode: e.nativeEvent.keyCode,
          },
          isMobile || window.matchMedia("(pointer: coarse)").matches,
        )
      ) {
        e.preventDefault();
        void handleSend();
      }
    };

    const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      onChange(e.target.value);
      setCommandsDismissed(false);
      setCommandIndex(0);
      if (e.target.value.trim()) onTyping?.();
      else onStopTyping?.();
      detectMention();
    };

    const canSend =
      (value.trim().length > 0 ||
        pendingImages.length > 0 ||
        pendingFiles.length > 0) &&
      !disabled &&
      !composing &&
      !submitting && !attachmentBusy;

    const toolTray = showAttachMenu && (
      <div className="chat-compose-tray">
        {[
          { label: "Photos", icon: Image, action: () => fileInputRef.current?.click() },
          { label: "Camera", icon: Camera, action: () => cameraInputRef.current?.click() },
          { label: "File", icon: Paperclip, action: () => docInputRef.current?.click() },
          { label: "Emoji", icon: Smile, action: () => setShowEmoji(true) },
          ...(gifEnabled ? [{ label: "GIF", icon: ImagePlay, action: () => setShowGifPicker(true) }] : []),
          {
            label: "Formatting",
            icon: Type,
            action: () => {
              flushSync(() => setShowFormatting(true));
              textareaRef.current?.focus({ preventScroll: true });
            },
          },
        ].map(({ label, icon: Icon, action }) => (
          <button
            key={label}
            type="button"
            data-tool={label.toLowerCase()}
            onClick={() => {
              setShowAttachMenu(false);
              action();
            }}
          >
            <span aria-hidden="true">
              <Icon size={20} strokeWidth={1.9} />
            </span>
            {label}
          </button>
        ))}
      </div>
    );

    return (
      <div
        ref={containerRef}
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={cn(
          "chat-composer relative flex max-h-[min(55dvh,22rem)] w-full flex-col overflow-y-auto overscroll-contain bg-background lg:mx-auto lg:max-w-[792px]",
          compact ? "px-3 pt-1.5 pb-1.5" : "px-2.5 sm:px-3 pt-1.5",
        )}
        style={{
          paddingBottom: compact
            ? undefined
            : "calc(0.375rem + env(safe-area-inset-bottom, 0px))",
          paddingLeft: `max(${compact ? "0.75rem" : "0.625rem"}, env(safe-area-inset-left, 0px))`,
          paddingRight: `max(${compact ? "0.75rem" : "0.625rem"}, env(safe-area-inset-right, 0px))`,
        }}
      >
        {/* Drag-and-drop overlay */}
        <AnimatePresence>
          {isDragging && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-1 z-50 flex flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-primary/50 bg-background/85 backdrop-blur-sm pointer-events-none"
            >
              <Paperclip className="w-5 h-5 text-primary" />
              <span className="text-[12px] font-semibold text-primary">
                Drop to attach
              </span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Discoverable formatting controls for the markdown features the
            renderer already supports. Keyboard shortcuts mirror common chat
            and editor conventions. */}
        <AnimatePresence initial={false}>
          {showFormatting && (
            <motion.div
              initial={{ height: 0, opacity: 0, y: 4 }}
              animate={{ height: "auto", opacity: 1, y: 0 }}
              exit={{ height: 0, opacity: 0, y: 4 }}
              className="mb-1.5 overflow-hidden"
            >
              <div className="chat-format-strip" role="group" aria-label="Text formatting">
                {FORMAT_ACTIONS.map((action) => {
                  const Icon = action.icon;
                  return (
                    <button
                      key={action.label}
                      type="button"
                      onClick={() =>
                        wrapSelection(
                          action.before,
                          action.after,
                          action.placeholder,
                        )
                      }
                      className="flex h-11 min-w-11 flex-1 items-center justify-center rounded-lg text-muted-foreground/65 transition-colors hover:bg-background hover:text-foreground"
                      title={action.label}
                      aria-label={action.label}
                    >
                      <Icon className="h-4 w-4" />
                    </button>
                  );
                })}
                <button
                  type="button"
                  className="chat-format-close"
                  onClick={() => {
                    setShowFormatting(false);
                    textareaRef.current?.focus({ preventScroll: true });
                  }}
                  aria-label="Close formatting"
                >
                  <X size={16} />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        <div role="status" aria-label="Attachment status" aria-live="polite" aria-atomic="true" className="chat-attachment-status">
          {stagedCount > 0 && (
            draft.transfer === "uploading" ? `Uploading attachments · ${readyCount}/${stagedCount} ready` :
            draft.transfer === "sending" ? "Sending attachments…" :
            failedCount ? `${failedCount === 1 ? "One attachment couldn’t upload." : `${failedCount} attachments couldn’t upload.`} Send again to retry.` :
            draft.postFailed ? "Attachments are ready. Send again to retry." : null
          )}
        </div>
        {/* Image preview strip */}
        <AnimatePresence>
          {pendingImages.length > 0 && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="mb-2"
            >
              <div className="flex gap-2 overflow-x-auto rounded-2xl bg-muted/10 border border-border/10 p-2">
                {pendingImages.map((img, i) => (
                  <div
                    key={img.id}
                    className="relative flex-shrink-0 w-[72px] h-[72px] rounded-xl overflow-hidden border border-border/20 bg-muted/20"
                  >
                    <ImageDraftPreview image={img} />
                    <button
                      aria-label={`Remove image ${img.file.name || i + 1}`}
                      type="button"
                      disabled={attachmentBusy}
                      onClick={() => removePendingImage(img)}
                      className="chat-remove-image"
                    >
                      <X className="w-3 h-3" />
                    </button>
                    {img.failed && !attachmentBusy && <span className="chat-attachment-failed">Upload failed</span>}
                    {attachmentBusy && !img.uploadedUrl && (
                      <div className="absolute inset-0 bg-background/60 flex items-center justify-center">
                        <Loader2 className="w-4 h-4 animate-spin text-primary" />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* File preview strip (non-image attachments) */}
        <AnimatePresence>
          {pendingFiles.length > 0 && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="mb-2"
            >
              <div className="flex max-h-32 flex-col gap-1.5 overflow-y-auto overscroll-contain">
                {pendingFiles.map((f) => (
                  <div
                    key={f.id}
                    className="relative flex items-center gap-2.5 rounded-xl bg-muted/10 border border-border/10 pl-2.5 pr-12 py-2"
                  >
                    <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0">
                      <FileText className="w-4 h-4 text-primary/80" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[12px] font-semibold text-foreground/90 truncate">
                        {f.name}
                      </p>
                      <p className="text-[10px] text-muted-foreground/60 uppercase tracking-wide">
                        {f.failed && !attachmentBusy ? "Upload failed" : f.ext}
                      </p>
                    </div>
                    {attachmentBusy ? (
                      <Loader2 className="absolute right-2.5 w-4 h-4 animate-spin text-primary" />
                    ) : (
                      <button
                        type="button"
                        onClick={() => removePendingFile(f)}
                        className="chat-remove-file"
                        aria-label="Remove file"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="chat-composer-line chat-compose-bar">
          {/* Attach button */}
          {!compact && (
            <div className="relative flex-shrink-0">
              <button
                ref={toolsButtonRef}
                disabled={attachmentBusy || submitting || disabled}
                onClick={() => toggleAccessory("attach")}
                aria-label={
                  showAttachMenu ? "Close attachment menu" : "Add attachment"
                }
                aria-expanded={showAttachMenu}
                aria-haspopup="dialog"
                title="Add to message"
                type="button"
                className="chat-compose-control chat-compose-tools"
              >
                <Plus className="w-5 h-5" />
              </button>

              <AnimatePresence>
                {showAttachMenu && !isMobile && (
                  <ComposerPopover
                    anchor={toolsButtonRef}
                    onDismiss={() => setShowAttachMenu(false)}
                    width={292}
                    label="Add to message"
                  >
                    {toolTray}
                  </ComposerPopover>
                )}
              </AnimatePresence>
            </div>
          )}

          {/* Hidden file inputs */}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files) intake(Array.from(e.target.files), "image");
              e.target.value = "";
            }}
          />
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              if (e.target.files) intake(Array.from(e.target.files), "image");
              e.target.value = "";
            }}
          />
          <input
            ref={docInputRef}
            type="file"
            accept={FILE_ACCEPT}
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files) intake(Array.from(e.target.files), "file");
              e.target.value = "";
            }}
          />

          <div className="relative min-w-0 flex-1">
            {/* Slash-command suggestions */}
            <AnimatePresence>
              {matchingCommands.length > 0 && mentionQuery === null && (
                <ComposerPopover
                  anchor={textareaRef}
                  id={suggestionId}
                  role="listbox"
                  label="Message commands"
                >
                  <div className="border-b border-border/10 px-3 py-2 text-[9px] font-extrabold uppercase tracking-[0.14em] text-muted-foreground/55">
                    Commands
                  </div>
                  {matchingCommands.map((name, index) => (
                    <button
                      key={name}
                      id={`${suggestionId}-command-${index}`}
                      role="option"
                      aria-selected={index === commandIndex}
                      type="button"
                      tabIndex={-1}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => insertSlashCommand(name)}
                      className={cn(
                        "flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors",
                        index === commandIndex
                          ? "bg-primary/10"
                          : "hover:bg-muted/35",
                      )}
                    >
                      <span className="rounded-md bg-muted/40 px-1.5 py-1 font-mono text-[11px] font-bold text-primary">
                        /{name}
                      </span>
                      <span className="truncate text-[11px] text-muted-foreground/70">
                        {SLASH_COMMAND_HINTS[name]}
                      </span>
                    </button>
                  ))}
                </ComposerPopover>
              )}
            </AnimatePresence>

            {/* Mention autocomplete dropdown */}
            <AnimatePresence>
              {mentionQuery !== null && filteredMembers.length > 0 && (
                <ComposerPopover
                  anchor={textareaRef}
                  id={suggestionId}
                  role="listbox"
                  label="Mention a member"
                >
                  {filteredMembers.map((member, i) => (
                    <button
                      key={member.id}
                      id={`${suggestionId}-mention-${i}`}
                      type="button"
                      role="option"
                      aria-selected={i === mentionIndex}
                      tabIndex={-1}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => insertMention(member)}
                      className={cn(
                        "w-full flex items-center gap-2.5 px-3.5 py-2.5 text-left text-sm transition-colors",
                        i === mentionIndex
                          ? "bg-primary/10 text-primary"
                          : "hover:bg-muted/40 text-foreground/80",
                      )}
                    >
                      <UserAvatar
                        userId={member.id}
                        name={member.display_name}
                        avatarUrl={member.avatar_url}
                        size={24}
                      />
                      <span className="font-medium truncate">
                        {member.display_name}
                      </span>
                    </button>
                  ))}
                </ComposerPopover>
              )}
            </AnimatePresence>

            <textarea
              ref={textareaRef}
              value={value}
              aria-label="Message"
              aria-autocomplete="list"
              aria-controls={activeSuggestion ? suggestionId : undefined}
              aria-activedescendant={activeSuggestion}
              enterKeyHint={
                isMobile || window.matchMedia("(pointer: coarse)").matches
                  ? "enter"
                  : "send"
              }
              onChange={handleChange}
              onKeyDown={handleKeyDown}
              onFocus={() => { setInputFocused(true); detectMention(); }}
              onBlur={() => { setInputFocused(false); onStopTyping?.(); }}
              onCompositionStart={() => setComposing(true)}
              onCompositionEnd={(event) => {
                compositionEndedAt.current = event.timeStamp;
                setComposing(false);
                detectMention();
              }}
              onSelect={detectMention}
              onPaste={handlePaste}
              placeholder={placeholder || "Message"}
              rows={1}
              className={cn(
                "chat-mobile-input chat-composer-textarea w-full resize-none focus-visible:outline-none",
                compact && "chat-compose-compact",
              )}
              autoComplete="off"
            />
          </div>

          {/* Emoji picker button */}
          {!compact && (
            <div className="relative hidden md:block flex-shrink-0">
              <button
                ref={emojiButtonRef}
                onClick={() => toggleAccessory("emoji")}
                aria-label="Emoji"
                aria-expanded={showEmoji}
                type="button"
                aria-haspopup="dialog"
                title="Emoji"
                className="chat-compose-control chat-compose-emoji"
              >
                <Smile className="w-[22px] h-[22px]" />
              </button>
              <AnimatePresence>
                {showEmoji && !isMobile && (
                  <ComposerPopover
                    anchor={emojiButtonRef}
                    onDismiss={() => setShowEmoji(false)}
                    align="end"
                    width={324}
                    label="Emoji"
                  >
                    <EmojiPicker
                      onSelect={(emoji) => {
                        setShowEmoji(false);
                        insertAtCursor(emoji);
                      }}
                    />
                  </ComposerPopover>
                )}
              </AnimatePresence>
            </div>
          )}

          {/* Keep the keyboard open while sending. */}
          <button
            onClick={handleSend}
            onMouseDown={(e) => {
              e.preventDefault(); /* keep keyboard open: don't transfer focus */
            }}
            disabled={!canSend}
            aria-label={submitting || attachmentBusy ? "Sending message" : "Send message"}
            aria-busy={submitting || attachmentBusy}
            type="button"
            className="chat-send-button chat-compose-submit"
          >
            {submitting || attachmentBusy ? (
              <Loader2 size={19} className="animate-spin" aria-hidden="true" />
            ) : (
              <ArrowUp size={21} strokeWidth={2.6} aria-hidden="true" />
            )}
          </button>
        </div>

        {/* GIF picker — portaled bottom-sheet, only when configured */}
        {gifEnabled && showGifPicker && (
          <GifPicker
            open={showGifPicker}
            onClose={() => setShowGifPicker(false)}
            onSelect={handleGifSelected}
          />
        )}
        {isMobile && (
          <>
            <ChatBottomSheet
              open={showAttachMenu}
              onOpenChange={(open) =>
                open ? toggleAccessory("attach") : setShowAttachMenu(false)
              }
              title="Add to message"
            >
              {toolTray}
            </ChatBottomSheet>
            <ChatBottomSheet
              open={showEmoji}
              onOpenChange={(open) =>
                open ? toggleAccessory("emoji") : setShowEmoji(false)
              }
              title="Emoji"
            >
              <div className="flex justify-center">
                <EmojiPicker
                  onSelect={(emoji) => {
                    setShowEmoji(false);
                    insertAtCursor(emoji);
                  }}
                />
              </div>
            </ChatBottomSheet>
          </>
        )}
      </div>
    );
  },
);

MessageComposer.displayName = "MessageComposer";
