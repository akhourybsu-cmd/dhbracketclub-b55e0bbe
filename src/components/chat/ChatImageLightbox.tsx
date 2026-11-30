import { useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { ChevronLeft, ChevronRight, ExternalLink, ImageOff, Loader2, RotateCw, X } from "lucide-react";
import { attachmentDisplayName } from "@/lib/chatAttachments";
import { useAttachmentSource } from "./useAttachmentSource";
import "./chat-media.css";

interface Props {
  urls: string[];
  index: number;
  trigger: HTMLElement;
  onClose: () => void;
}

export function ChatImageLightbox({ urls, index, trigger, onClose }: Props) {
  const [page, setPage] = useState(index);
  const current = Math.min(page, urls.length - 1);
  const url = urls[current];
  const source = useAttachmentSource(url);
  const [broken, setBroken] = useState<string | null>(null);
  const decodeKey = `${url}:${source.revision}`;
  const start = useRef<{ x: number; y: number } | null>(null);
  const label = attachmentDisplayName(url) || `Shared image ${current + 1} of ${urls.length}`;
  const go = (delta: number) => setPage((current + delta + urls.length) % urls.length);

  return (
    <Dialog.Root open onOpenChange={open => { if (!open) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="chat-gallery-overlay" />
        <Dialog.Content className="chat-gallery" aria-describedby={undefined}
          onCloseAutoFocus={event => { event.preventDefault(); trigger.focus({ preventScroll: true }); }}
          onKeyDown={event => {
            if (urls.length < 2) return;
            if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
              event.preventDefault();
              go(event.key === "ArrowRight" ? 1 : -1);
            }
          }}>
          <Dialog.Title className="sr-only">Image viewer</Dialog.Title>
          <header className="chat-gallery-head">
            <Dialog.Close aria-label="Close image viewer"><X /></Dialog.Close>
            <span aria-live="polite" aria-atomic="true">{current + 1} / {urls.length}</span>
            {source.src && <a href={source.src} target="_blank" rel="noopener noreferrer" aria-label="Open original image in a new tab"><ExternalLink /></a>}
          </header>
          <div className="chat-gallery-stage"
            onClick={event => { if (event.target === event.currentTarget) onClose(); }}
            onTouchStart={event => { const touch = event.touches[0]; start.current = event.touches.length === 1 ? { x: touch.clientX, y: touch.clientY } : null; }}
            onTouchCancel={() => { start.current = null; }}
            onTouchEnd={event => {
              const origin = start.current;
              start.current = null;
              if (!origin || urls.length < 2 || !event.changedTouches.length) return;
              const dx = event.changedTouches[0].clientX - origin.x;
              if (Math.abs(dx) >= 60 && Math.abs(dx) > 1.5 * Math.abs(event.changedTouches[0].clientY - origin.y)) go(dx < 0 ? 1 : -1);
            }}>
            {source.failed || broken === decodeKey ? (
              <button type="button" className="chat-media-fallback" onClick={source.retry}><ImageOff /> Image unavailable <span><RotateCw /> Retry</span></button>
            ) : source.src ? (
              <img key={decodeKey} src={source.src} alt={label} draggable={false} onError={() => setBroken(decodeKey)} />
            ) : <span role="status"><Loader2 className="motion-safe:animate-spin" /><span className="sr-only">Loading image</span></span>}
          </div>
          {urls.length > 1 && (
            <footer className="chat-gallery-nav">
              <button type="button" onClick={() => go(-1)} aria-label="Previous image"><ChevronLeft /></button>
              <button type="button" onClick={() => go(1)} aria-label="Next image"><ChevronRight /></button>
            </footer>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
