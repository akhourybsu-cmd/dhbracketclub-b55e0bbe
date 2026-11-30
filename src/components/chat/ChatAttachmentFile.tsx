import { useState } from "react";
import { ExternalLink, File, FileArchive, FileText, Film, Loader2, Music, RotateCw } from "lucide-react";
import { attachmentDisplayName, pathFromPrivateUrl } from "@/lib/chatAttachments";
import { useAttachmentSource, useAttachmentVisibility } from "./useAttachmentSource";
import "./chat-media.css";

export function ChatAttachmentFile({ url }: { url: string }) {
  const path = pathFromPrivateUrl(url) || url.split(/[?#]/)[0];
  const ext = path.match(/\.([a-z0-9]+)$/i)?.[1]?.toLowerCase() || "";
  const legacyName = !pathFromPrivateUrl(url) && path.split("/").pop();
  const name = attachmentDisplayName(url) || legacyName || `Attachment${ext ? "." + ext : ""}`;
  const isVideo = ["mp4", "mov", "webm"].includes(ext);
  const isAudio = ["mp3", "wav", "m4a"].includes(ext);
  const playable = isAudio || isVideo;
  const Icon = isVideo ? Film : isAudio ? Music : ext === "zip" ? FileArchive : ext ? FileText : File;
  const { visible, ref } = useAttachmentVisibility();
  const [decodeError, setDecodeError] = useState<string | null>(null);
  const source = useAttachmentSource(url, visible);
  const mediaKey = url + ":" + source.revision;
  const retry = () => source.retry();
  const header = (
    <>
      <span className="chat-file-icon"><Icon aria-hidden="true" /></span>
      <span className="chat-file-label"><strong>{name}</strong><small>{ext.toUpperCase() || "File"}{source.failed && " · Retry"}</small></span>
      {source.src ? <ExternalLink aria-hidden="true" /> : source.failed ? <RotateCw aria-hidden="true" /> : <Loader2 className="motion-safe:animate-spin" aria-hidden="true" />}
    </>
  );
  return (
    <div ref={ref} className="chat-file" onClick={event => event.stopPropagation()}>
      {source.src ? (
        <a className="chat-file-row" href={source.src} target="_blank" rel="noopener noreferrer" aria-label={`Open ${name} in a new tab`}>{header}</a>
      ) : source.failed ? (
        <button type="button" className="chat-file-row" onClick={retry} aria-label={`Retry opening ${name}`}>
          {header}<span className="sr-only">File unavailable</span>
        </button>
      ) : <div className="chat-file-row" aria-busy="true" aria-label={`Loading ${name}`}>{header}</div>}
      {playable && (
        <div className={isVideo ? "chat-video-frame" : "chat-audio-frame"}>
          {source.src && decodeError !== mediaKey ? (
            isVideo
              ? <video key={mediaKey} src={source.src} controls playsInline preload="none" aria-label={name} onError={() => setDecodeError(mediaKey)} />
              : <audio key={mediaKey} src={source.src} controls preload="none" aria-label={name} onError={() => setDecodeError(mediaKey)} />
          ) : source.failed || decodeError === mediaKey ? (
            <button type="button" className="chat-media-retry" onClick={retry}><RotateCw aria-hidden="true" />Retry playback</button>
          ) : <span role="status" className="sr-only">Preparing {isVideo ? "video" : "audio"}</span>}
        </div>
      )}
    </div>
  );
}
