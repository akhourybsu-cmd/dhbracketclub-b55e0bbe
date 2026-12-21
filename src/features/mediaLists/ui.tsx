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
  Star,
  X,
  ImageOff,
  Plus,
  Check,
} from "lucide-react";
import {
  alternateImage,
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
export function Cover({
  m,
  styleName = "",
  onStatus,
}: {
  m: Media;
  styleName?: string;
  onStatus?: (ok: boolean) => void;
}) {
  const [broken, set] = useState("");
  const [retry, reload] = useState("");
  const alt = alternateImage(m);
  if (broken === m.image)
    return (
      <span className={"missing " + styleName} title="Cover unavailable">
        <ImageOff size={18} aria-label="Cover unavailable" />
      </span>
    );
  return (
    <img
      className={styleName}
      alt=""
      src={retry === m.image ? alt : m.image}
      onLoad={() => onStatus?.(true)}
      onError={() => {
        if (alt !== m.image && retry !== m.image) {
          reload(m.image);
          return;
        }
        set(m.image);
        onStatus?.(false);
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
        <span
          className={"poster " + (square ? "square" : "")}
          style={square ? { backgroundImage: 'url("' + m.image + '")' } : undefined}
        >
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
