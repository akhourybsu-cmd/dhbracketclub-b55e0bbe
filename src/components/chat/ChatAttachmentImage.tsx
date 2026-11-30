import { useState } from "react";
import { ImageOff, RotateCw } from "lucide-react";
import { cn } from "@/lib/utils";
import { attachmentDisplayName } from "@/lib/chatAttachments";
import { useAttachmentSource, useAttachmentVisibility } from "./useAttachmentSource";
import "./chat-media.css";

interface ChatAttachmentImageProps {
  url: string;
  className?: string;
  alt?: string;
  onOpen?: (trigger: HTMLButtonElement) => void;
}

export function ChatAttachmentImage({ url, className, alt, onOpen }: ChatAttachmentImageProps) {
  const { visible, ref } = useAttachmentVisibility();
  const source = useAttachmentSource(url, visible);
  const [broken, setBroken] = useState<string | null>(null);
  const label = attachmentDisplayName(url) || alt || "Shared image";
  const frame = cn("chat-attachment-frame", className);
  const decodeKey = `${url}:${source.revision}`;
  if (source.failed || broken === decodeKey) {
    return (
      <button ref={ref} type="button" className={frame} aria-label={`Retry image: ${label}`}
        onClick={event => { event.stopPropagation(); source.retry(); }}>
        <span className="chat-media-fallback"><ImageOff aria-hidden="true" /> Image unavailable <span><RotateCw aria-hidden="true" /> Retry</span></span>
      </button>
    );
  }
  if (!source.src) return <span ref={ref} className={frame} aria-busy="true" aria-label={`Loading ${label}`} />;
  const image = <img src={source.src} alt={label} loading="lazy" decoding="async" draggable={false}
    onError={() => setBroken(decodeKey)} />;
  return onOpen ? (
    <button ref={ref} type="button" className={frame} aria-label={`Open image: ${label}`}
      onClick={event => { event.stopPropagation(); onOpen(event.currentTarget); }}>{image}</button>
  ) : (
    <a ref={ref} className={frame} href={source.src} target="_blank" rel="noopener noreferrer"
      onClick={event => event.stopPropagation()}>{image}</a>
  );
}
