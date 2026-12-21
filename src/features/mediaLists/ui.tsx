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
  SlidersHorizontal,
  Users,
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
export type Scope = Filter | "people";
export function ScopeMark({ scope }: { scope: Scope }) {
  return (
    <span className="ml-mark" aria-hidden>
      {scope === "people" ? <Users size={20} /> : <Icon kind={scope} size={20} />}
    </span>
  );
}

// The same nine choices work in the finder and the lists. Only a general
// search can switch to the club directory.
export function CategoryGrid({ value, onPick, onPeople }: {
  value: Scope;
  onPick: (kind: Filter) => void;
  onPeople?: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus();
  }, []);
  return (
    <div className="ml-category-grid" role="group" aria-label="Choose category" ref={box}
      onKeyDown={e => {
        if (e.altKey || e.metaKey || e.ctrlKey) return;
        const items = Array.from(e.currentTarget.querySelectorAll("button"));
        const from = items.indexOf(e.target as HTMLButtonElement);
        if (from < 0) return;
        const positions: Record<string, number> = {
          Home: 0, End: items.length - 1, ArrowLeft: from - 1, ArrowRight: from + 1,
          ArrowUp: from - 3, ArrowDown: Math.min(items.length - 1, from + 3),
        };
        const to = positions[e.key];
        if (typeof to !== "number") return;
        e.preventDefault();
        items[to]?.focus();
      }}>
      {(["all", ...kinds] as Filter[]).map(kind => (
        <button type="button" key={kind} data-media={kind} aria-pressed={kind === value}
          onClick={() => onPick(kind)}>
          <ScopeMark scope={kind} />
          {kind === "all" ? "All media" : labels[kind]}
          {kind === value && <Check className="ml-tick" size={16} aria-hidden />}
        </button>
      ))}
      {onPeople && (
        <button type="button" data-media="people" aria-pressed={value === "people"} onClick={onPeople}>
          <ScopeMark scope="people" />People
          {value === "people" && <Check className="ml-tick" size={16} aria-hidden />}
        </button>
      )}
    </div>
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
  const [expanded, expand] = useState(false);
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
    <div className="ml-filter-bar">
      <div className="filters" role="group" aria-label="Media categories" ref={ref}>
        {(["all", ...kinds] as Filter[]).map(k => (
          <button key={k} data-media={k} onClick={() => onPick(k)}
            aria-pressed={value === k} className={value === k ? "chosen" : ""}>
            <Icon kind={k} size={18} />
            {k === "all" ? "All media" : labels[k]}
          </button>
        ))}
      </div>
      <button className="ml-expand-filters" aria-label="Show all categories"
        aria-haspopup="dialog" onClick={() => expand(true)}>
        <SlidersHorizontal size={19} />
      </button>
      {expanded && (
        <Modal title="Categories" close={() => expand(false)}>
          <CategoryGrid value={value} onPick={k => { expand(false); onPick(k); }} />
        </Modal>
      )}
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
  toolbar,
  cancel,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  wide?: boolean;
  back?: () => void;
  busy?: boolean;
  dismissOutside?: boolean;
  toolbar?: ReactNode;
  cancel?: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const d = ref.current!;
    const trigger = document.activeElement;
    const old = document.body.style.overflow;
    d.showModal();
    document.body.style.overflow = "hidden";
    // Some mobile keyboards shrink only the visual viewport, leaving a
    // bottom sheet underneath the keyboard. Respect pan and pinch zoom.
    const viewport = window.visualViewport;
    function fitSheet() {
      if (!viewport) return;
      const { offsetTop, height, scale } = viewport;
      const occluded = window.innerHeight - height;
      if (scale !== 1 || occluded < 80) {
        d.removeAttribute("data-keyboard");
        return;
      }
      d.dataset.keyboard = "true";
      d.style.setProperty("--ml-top", offsetTop + "px");
      d.style.setProperty("--ml-bottom", Math.max(0, occluded - offsetTop) + "px");
      d.style.setProperty("--ml-room", height + "px");
    }
    fitSheet();
    viewport?.addEventListener("resize", fitSheet);
    viewport?.addEventListener("scroll", fitSheet);
    return () => {
      viewport?.removeEventListener("resize", fitSheet);
      viewport?.removeEventListener("scroll", fitSheet);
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
        if (!busy) (cancel ?? close)();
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
          {toolbar}
          <button type="button" className="round" aria-label="Close" disabled={busy} onClick={close}>
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
