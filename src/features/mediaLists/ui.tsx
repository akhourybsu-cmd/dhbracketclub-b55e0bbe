import { useClub } from "@/contexts/ClubContext";
import { allowedArtwork } from "../../../supabase/functions/media-lists/providers.ts";
import { requestArtwork } from "./coverFallback";
import { useState, useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import {
  ArrowLeft,
  BookOpen,
  Clapperboard,
  Gamepad2,
  Music2,
  Disc3,
  Podcast,
  Tv,
  LayoutGrid,
  Video as VideoIcon,
  Star,
  X,
  ImageOff,
  Plus,
  Check,
} from "lucide-react";
import {
  alternateImage,
  fromMedia,
  labels,
  singular,
  type Media,
  type Filter,
  type Person,
  type Rating,
  kinds,
  scoreLabel,
} from "./model";
const icons = {
  movie: Clapperboard,
  tv: Tv,
  book: BookOpen,
  game: Gamepad2,
  song: Music2,
  album: Disc3,
  podcast: Podcast,
  video: VideoIcon,
  all: LayoutGrid,
};
export function Icon({ kind, size = 16 }: { kind: Filter; size?: number }) {
  const I = icons[kind];
  return <I size={size} strokeWidth={1.9} aria-hidden />;
}
export function Category({ kind }: { kind: Media["kind"] }) {
  return (
    <span className="inline">
      <Icon kind={kind} />
      {singular[kind]}
    </span>
  );
}
export function Filters({
  value,
  onPick,
}: {
  value: Filter;
  onPick: (f: Filter) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = ref.current,
      b = box?.querySelector<HTMLElement>(".chosen");
    if (!box || !b) return;
    if (
      b.offsetLeft < box.scrollLeft ||
      b.offsetLeft + b.offsetWidth > box.scrollLeft + box.clientWidth
    )
      box.scrollLeft = b.offsetLeft - box.clientWidth / 2 + b.clientWidth / 2;
  }, [value]);
  return (
    <div className="filters" role="group" aria-label="Media categories" ref={ref}>
      {(["all", ...kinds] as Filter[]).map((k) => (
        <button
          key={k}
          onClick={() => onPick(k)}
          aria-pressed={value === k}
          className={value === k ? "chosen" : ""}
        >
          <Icon kind={k} size={18} />
          {k === "all" ? "All media" : labels[k]}
        </button>
      ))}
    </div>
  );
}
export function Avatar({ p, size = 40 }: { p: Person; size?: number }) {
  const [failed, unavailable] = useState("");
  if (p.avatar && p.avatar !== failed)
    return (
      <img
        alt=""
        className="avatar dh-photo"
        style={{ width: size, height: size }}
        src={p.avatar}
        referrerPolicy="no-referrer"
        onError={() => unavailable(p.avatar!)}
      />
    );
  return (
    <span
      className="avatar dh-initial"
      aria-hidden
      style={{
        width: size,
        height: size,
        fontSize: Math.max(13, Math.round(size * 0.36)),
      }}
    >
      {p.name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((a) => a[0])
        .join("")
        .toUpperCase()}
    </span>
  );
}
type CoverProps = {
  m: Media;
  styleName?: string;
  onStatus?: (ok: boolean) => void;
};

export function Cover(props: CoverProps) {
  const clubId = useClub().club?.id;
  // Never reuse a pending request or its loaded state across releases or clubs.
  const key = JSON.stringify([clubId, props.m.id, props.m.image]);
  return <CoverImage key={key} {...props} clubId={clubId} />;
}

function CoverImage({ m, styleName = "", onStatus, clubId }: CoverProps & { clubId?: string }) {
  const [step, advance] = useState(0);
  const [relayed, setRelay] = useState<string | null>();
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [{ category, id, sources }] = useState(() => {
    const item = fromMedia(m);
    const trusted = /^\/everlist\/[a-z0-9_-]+\.webp$/i.test(m.image) || allowedArtwork(item);
    const sources = trusted ? [...new Set([m.image, alternateImage(m)])] : [];
    return { category: item.category, id: item.external_id, sources };
  });
  const candidate = sources[step];
  const needsRelay = !candidate && status !== "error";
  const failed = status === "error" || (needsRelay && (!clubId || relayed === null));
  useEffect(() => {
    // Only time out the eager editor preview. Offscreen thumbnails may not
    // have started loading yet, so they should never cause speculative calls.
    if (!styleName || status !== "loading" || !candidate) return;
    const timeout = window.setTimeout(() => advance(step + 1), 6000);
    return () => window.clearTimeout(timeout);
  }, [styleName, status, candidate, step]);
  useEffect(() => {
    if (needsRelay && clubId) return requestArtwork(clubId, category, id, setRelay);
  }, [clubId, category, id, needsRelay]);
  useEffect(() => {
    if (failed) onStatus?.(false);
  }, [failed, onStatus]);

  const classes = [styleName, m.kind === "video" && "video-cover", id.startsWith("steam:") && "steam-cover"].filter(Boolean).join(" ");
  const src = candidate || relayed;
  if (failed) return (
    <span className={"missing cover-error " + classes} title="Cover unavailable">
      <ImageOff size={18} aria-label="Cover unavailable" />
    </span>
  );
  if (!src) return <span className={"missing cover-loading " + classes} aria-hidden />;
  return (
    <img
      key={src}
      className={`cover-${status} ${classes}`}
      alt=""
      src={src}
      onLoad={() => {
        setStatus("ready");
        onStatus?.(true);
      }}
      onError={() => {
        if (candidate) advance(step + 1);
        else setStatus("error");
      }}
      loading={styleName ? "eager" : "lazy"}
      decoding="async"
      referrerPolicy="no-referrer"
    />
  );
}
export function Metadata({ m, full = false }: { m: Media; full?: boolean }) {
  const parts = [
    singular[m.kind],
    m.year,
    full || !m.year ? m.by : "",
    full ? m.album : "",
  ].filter(Boolean);
  return <span className="metadata">{parts.join(" · ")}</span>;
}
export function Score({ value }: { value: string }) {
  return (
    <span className="score">
      <Star size={15} fill="currentColor" strokeWidth={1.7} aria-hidden />
      {value}
    </span>
  );
}
export function Tile({
  m,
  score,
  r,
  onOpen,
  onRate,
}: {
  m: Media;
  score?: string;
  r?: Rating;
  onOpen: () => void;
  onRate: () => void;
}) {
  const square = m.kind === "song" || m.kind === "album" || m.kind === "podcast";
  return (
    <div className="tile">
      <button onClick={onOpen} className="tile-open">
        <span className={"poster " + (square ? "square" : m.kind === "video" ? "landscape" : m.id.startsWith("game-steam:") ? "banner" : "")}>
          <Cover m={m} />
          {score && <Score value={score} />}
        </span>
        <span className="tile-title">{m.title}</span>
        <span className="tile-meta">
          <Icon kind={m.kind} size={15} />
          {singular[m.kind]}
          {m.year ? " · " + m.year : ""}
        </span>
      </button>
      <button
        className={"quick " + (r ? "rated" : "")}
        onClick={onRate}
        aria-label={
          r
            ? "Edit " + m.title + ", rated " + scoreLabel(r.score)
            : "Rank " + m.title
        }
        title={r ? "Edit score" : "Rank this"}
      >
        {r ? <Check size={19} /> : <Plus size={19} />}
      </button>
    </div>
  );
}
export function Modal({
  title,
  close,
  children,
  wide = false,
  back,
  busy = false,
  dismissOutside = true,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  wide?: boolean;
  back?: () => void;
  busy?: boolean;
  dismissOutside?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const d = ref.current!;
    const trigger = document.activeElement;
    const old = document.body.style.overflow;
    d.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = old;
      d.close();
      if (trigger instanceof HTMLElement && trigger.isConnected)
        trigger.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      className={wide ? "wide" : ""}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
      onClick={(e) => {
        if (!busy && dismissOutside && e.target === ref.current) close();
      }}
    >
      <div className="sheet">
        <div className="sheet-head">
          {back && (
            <button type="button" className="round" aria-label="Back" disabled={busy} onClick={back}>
              <ArrowLeft size={19} />
            </button>
          )}
          <h2>{title}</h2>
          <button type="button" className="round" aria-label="Close" disabled={busy} onClick={close}>
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
