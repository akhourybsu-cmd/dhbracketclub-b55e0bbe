import { assignmentPath, starterBook } from "../../../supabase/functions/_shared/call-sheet/book";
import type { CallDesign } from "./filmData";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Eye,
  Film,
  Pause,
  Play,
  Repeat2,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  clockLabel,
  downLabel,
  drives,
  fieldPosition,
  highlights,
  periodName,
  readable,
  stadiumX,
  trackAt,
} from "./filmData";
import type { FilmGame, FilmOverlay, PublicSnap } from "./filmData";
import { LineScore, Scorebook } from "./Reports";
import { FranchiseMark } from "./FranchiseMark";
import { jerseyInk } from "@/lib/callSheet/crest";
import "./film.css";

export interface FilmRoomProps {
  game: FilmGame;
  initialSequence?: number;
  spoilerSafe?: boolean;
  onReveal?: () => void;
  onSaveProgress?: (sequence: number) => void;
  onSaveClip?: (sequence: number) => void;
  onBuildVariation?: (concept: string) => void;
  ownerTeamId?: string;
  overlay?: FilmOverlay[];
  savedClips?: number[];
}
type TraceMode = "off" | "paths" | "rush" | "duel" | "design";
function Field({
  game,
  snap,
  fraction,
  wide,
  traces,
  design,
}: {
  game: FilmGame;
  snap: PublicSnap;
  fraction: number;
  wide: boolean;
  traces: TraceMode;
  design?: CallDesign;
}) {
  const stripe = useId().replace(/:/g, ""),
    los = stadiumX(snap.before, snap.before.yard);
  const ball = trackAt(snap.ball.path, fraction);
  const control = snap.ball.control?.reduce(
    (last, c) => (c.t <= fraction ? c : last),
    undefined as NonNullable<PublicSnap["ball"]["control"]>[number] | undefined,
  );
  const field = useRef<SVGSVGElement>(null),
    [aspect, setAspect] = useState(1.16);
  useEffect(() => {
    if (!field.current || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width > 0 && height > 0) setAspect(width / height);
    });
    observer.observe(field.current);
    return () => observer.disconnect();
  }, []);
  const span = Math.max(60, Math.min(84, aspect * 56));
  const frameHeight = Math.min(59.3, span / aspect);
  const centerY = Math.max(
    frameHeight / 2 - 3,
    Math.min(56.3 - frameHeight / 2, (ball?.[1] ?? 26.65) * 0.72 + 26.65 * 0.28),
  );
  const center = Math.max(span / 2 - 11, Math.min(111 - span / 2, (ball?.[0] ?? los) * 0.7 + los * 0.3));
  const vb = wide
    ? "-11 -3 122 59.3"
    : `${center - span / 2} ${centerY - frameHeight / 2} ${span} ${frameHeight}`;
  return (
    <svg
      ref={field}
      viewBox={vb}
      className={`csf-field ${wide ? "is-wide" : "is-tight"}`}
      aria-label={`${wide ? "All-22" : "Sideline"} field. ${downLabel(snap.before)}, ${fieldPosition(snap.before)}.`}
      role="img"
    >
      <defs>
        <pattern id={stripe} width="10" height="53.3" patternUnits="userSpaceOnUse">
          <rect width="10" height="53.3" fill="#1c493d" />
          <rect width="5" height="53.3" fill="#204f41" />
          <path d="M0 0V53.3 M5 0V53.3" fill="none" stroke="#adc8aa" strokeWidth=".15" />
          {[1, 2, 3, 4, 6, 7, 8, 9].map((x) => (
            <path key={x} d={`M${x} 0v.7m0 22.9v.6m0 4.9v.6m0 23v.6`} stroke="#cedcc6" strokeWidth=".17" />
          ))}
        </pattern>
      </defs>
      <rect x="-15" y="-5" width="130" height="64" fill="#17332d" />
      <rect width="100" height="53.3" fill={`url(#${stripe})`} />
      {(["home", "away"] as const).map((side, i) => (
        <g key={side}>
          <rect x={i ? 100 : -10} width="10" height="53.3" fill={game[side].color} />
          <rect x={i ? 100 : -10} width="10" height="53.3" fill="#09141a" opacity=".45" />
          <text
            transform={`translate(${i ? 104 : -4} 26.65) rotate(${i ? 90 : -90})`}
            textAnchor="middle"
            fill="#f7f2dd"
            fontSize="4"
            fontWeight="900"
            letterSpacing="1"
          >
            {game[side].abbreviation}
          </text>
        </g>
      ))}
      <rect x="-10" width="120" height="53.3" fill="none" stroke="#e5ecce" strokeWidth=".55" />
      {[10, 20, 30, 40, 50, 60, 70, 80, 90].map((x) => (
        <g
          key={x}
          fill="#afc8ac"
          fontFamily="monospace"
          fontStyle="italic"
          fontWeight="bold"
          textAnchor="middle"
          fontSize="2.1"
        >
          <text x={x} y="6">
            {Math.min(x, 100 - x)}
          </text>
          <text transform={`translate(${x} 47) rotate(180)`}>{Math.min(x, 100 - x)}</text>
        </g>
      ))}
      <g transform="translate(50 26.65)" opacity=".37" stroke="#dddcc0" fill="none" strokeWidth=".52">
        {game.home.fieldMark === "stripes" ? (
          <path d="m-6 -2 4 4m0-4 4 4m0-4 4 4" />
        ) : game.home.fieldMark === "chevrons" ? (
          <path d="m-5 -2 2 2-2 2m4-4 2 2-2 2m4-4 2 2-2 2" />
        ) : (
          <text
            textAnchor="middle"
            y="1.1"
            stroke="none"
            fill="#d9ddbf"
            fontSize="3.4"
            fontWeight="900"
            fontStyle="italic"
          >
            {game.home.abbreviation}
          </text>
        )}
      </g>
      {[0, 1].map((i) => (
        <g key={i} transform={`translate(0 ${i ? 54.5 : -1.3})`}>
          <path d="M-9 0H109" stroke="#6d7867" strokeWidth=".16" />
          {[16, 27, 38, 49, 60, 71, 82].map((x) => (
            <g key={x}>
              <rect x={x} y="-.45" width="6" height=".9" fill={i ? game.home.color : game.away.color} />
              <path d={`M${x} -.5h6`} stroke="#d4c9a9" strokeWidth=".18" />
            </g>
          ))}
        </g>
      ))}
      {snap.before.phase === "snap" && (
        <g>
          <path d={`M${los} 0v53.3`} stroke="#c1d9ff" strokeWidth=".37" />
          <path
            d={`M${stadiumX(snap.before, snap.before.lineToGain)} 0v53.3`}
            stroke="#ffca5e"
            strokeWidth=".42"
            strokeDasharray="1.2 .45"
          />
        </g>
      )}
      {traces === "design" &&
        design &&
        design.assignments
          .filter((a) => a.depth || a.breakX)
          .map((a) => {
            const centerY = snap.ball.path[0]?.[2] ?? 26.65;
            const pts = assignmentPath(a)
              .map(([, lateral, forward], i) => {
                const x = Math.max(0, Math.min(100, los + snap.before.direction * forward));
                const y = Math.max(0.45, Math.min(52.85, centerY + snap.before.direction * lateral));
                return (i ? "L" : "M") + x + " " + y;
              })
              .join(" ");
            return (
              <path
                key={a.slot}
                d={pts}
                fill="none"
                stroke="#f8d16f"
                strokeWidth=".38"
                strokeDasharray=".9 .45"
              >
                <title>
                  {a.slot} · {a.task} · called path
                </title>
              </path>
            );
          })}
      {traces !== "off" && ball && (
        <polyline
          points={snap.ball.path
            .filter((p) => p[0] < fraction)
            .map((p) => p[1] + "," + p[2])
            .concat(ball.join(","))
            .join(" ")}
          fill="none"
          stroke="#fff3cb"
          strokeWidth=".21"
          strokeDasharray=".3 .38"
        />
      )}
      {snap.actors.map((a) => {
        const pos = trackAt(a.path, fraction);
        if (!pos) return null;
        const featured =
          traces === "duel" &&
          [
            snap.participants.rusher ?? snap.participants.tackler,
            snap.participants.runner ?? snap.participants.qb,
          ].includes(a.id);
        const draw =
          featured ||
          (traces === "design" &&
            !!design &&
            a.side ===
              (design.unit === "offense"
                ? snap.before.offense
                : snap.before.offense === "home"
                  ? "away"
                  : "home")) ||
          traces === "paths" ||
          (traces === "rush" && /rush|blitz|pressure/i.test(a.role));
        const home = a.side === "home",
          team = game[a.side],
          jersey = home ? team.color : (team.awayColor ?? team.color);
        return (
          <g key={a.id}>
            <title>
              {game[a.side].players?.[a.id] ?? a.position} · #{a.number} · {a.role}
            </title>
            {(featured || control?.holder === a.id) && (
              <circle cx={pos[0]} cy={pos[1]} r="1.65" fill="none" stroke="#ffcc73" strokeWidth=".22" />
            )}
            {draw && (
              <polyline
                points={a.path
                  .filter((p) => p[0] < fraction)
                  .map((p) => `${p[1]},${p[2]}`)
                  .concat(pos.join(","))
                  .join(" ")}
                fill="none"
                stroke={home ? "#fff2c1" : "#a3daff"}
                strokeWidth=".28"
                opacity=".82"
                strokeDasharray={home ? undefined : ".65 .4"}
              />
            )}
            <g transform={`translate(${pos[0]} ${pos[1]})`}>
              {home ? (
                <circle r="1.12" fill={jersey} stroke="#f4e6b6" strokeWidth=".27" />
              ) : (
                <rect
                  x="-1.09"
                  y="-1.09"
                  width="2.18"
                  height="2.18"
                  rx=".38"
                  fill={jersey}
                  stroke="#cedcff"
                  strokeWidth=".26"
                />
              )}
              {team.helmetStripe && team.helmetStripe !== "none" && (
                <path
                  d={team.helmetStripe === "double" ? "M-.48 -.88h.36m.21 0h.36" : "M-.34 -.89h.68"}
                  stroke={jerseyInk(jersey)}
                  strokeWidth=".16"
                />
              )}
              <text
                textAnchor="middle"
                y=".44"
                fill={jerseyInk(jersey)}
                stroke={team.numberStyle === "outline" ? "#486259" : jersey}
                strokeWidth=".17"
                paintOrder="stroke"
                fontFamily={team.numberStyle === "slab" ? "Georgia, serif" : "monospace"}
                fontSize="1.35"
                fontWeight="900"
              >
                {a.number}
              </text>
            </g>
          </g>
        );
      })}
      {ball && (
        <g transform={`translate(${ball[0]} ${ball[1]})`}>
          <circle r="1.4" fill="none" stroke="#fcebb8" opacity=".68" strokeWidth=".15" />
          <ellipse
            rx=".73"
            ry=".42"
            fill="#b46635"
            stroke="#fff4d4"
            strokeWidth=".2"
            transform="rotate(-25)"
          />
        </g>
      )}
    </svg>
  );
}
function ScoreStrip({ game, snap, ended }: { game: FilmGame; snap: PublicSnap; ended: boolean }) {
  const board = ended ? snap.after : snap.before;
  return (
    <div className="csf-score-strip" aria-label="Broadcast scoreboard">
      <div className="csf-score-teams">
        {(["away", "home"] as const).map((side) => (
          <div
            key={side}
            style={{ borderLeftColor: game[side].color }}
            aria-label={`${game[side].name}, ${board.score[side]} points${side === board.offense ? ", in possession" : ""}`}
          >
            <span aria-hidden="true">{side === board.offense ? "◆" : " "}</span>
            <abbr title={game[side].name}>
              <FranchiseMark team={{ ...game[side], abbr: game[side].abbreviation }} size={16} />
              {game[side].abbreviation}
            </abbr>
            <b>{board.score[side]}</b>
            <span className="csf-to" aria-label={`${board.timeouts[side]} timeouts`}>
              {[1, 2, 3].map((n) => (
                <i className={n <= board.timeouts[side] ? "lit" : ""} key={n} />
              ))}
            </span>
          </div>
        ))}
      </div>
      <div className="csf-score-clock">
        <b>{board.phase === "final" ? "FINAL" : periodName(board.period)}</b>
        <strong>{clockLabel(board.clock)}</strong>
      </div>
      <div className="csf-score-spot">
        <b>{downLabel(board)}</b>
        <span>
          {fieldPosition(board)} · {snap.driveId > 0 ? `Drive ${snap.driveId}` : "Kickoff"}
        </span>
      </div>
    </div>
  );
}
function useSnapPlayback(
  key: string,
  playing: boolean,
  duration: number,
  reduced: boolean,
  advance: () => void,
  stop: () => void,
) {
  const [fraction, setFraction] = useState(0);
  const time = useRef(0),
    handlers = useRef({ advance, stop });
  handlers.current = { advance, stop };
  useEffect(() => {
    time.current = 0;
    setFraction(0);
  }, [key]);
  useEffect(() => {
    if (!playing) return;
    let id = 0,
      previous = performance.now(),
      painted = 0;
    function step(now: number) {
      time.current = Math.min(1, time.current + Math.min(160, now - previous) / duration);
      previous = now;
      if (now - painted >= 1000 / 30 || time.current === 1) {
        painted = now;
        setFraction(reduced ? (time.current < 0.45 ? 0 : time.current < 0.85 ? 0.65 : 1) : time.current);
      }
      if (time.current === 1) handlers.current.advance();
      else id = requestAnimationFrame(step);
    }
    function hidden() {
      if (document.hidden) handlers.current.stop();
    }
    id = requestAnimationFrame(step);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      cancelAnimationFrame(id);
      document.removeEventListener("visibilitychange", hidden);
    };
  }, [playing, key, duration, reduced]);
  return [
    fraction,
    (next: number) => {
      time.current = Math.max(0, Math.min(1, next));
      setFraction(time.current);
    },
  ] as const;
}
function useReducedMotion() {
  const [value, setValue] = useState(
    () =>
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  useEffect(() => {
    const m = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (!m) return;
    const change = () => setValue(m.matches);
    m.addEventListener?.("change", change);
    return () => m.removeEventListener?.("change", change);
  }, []);
  return value;
}

export function FilmRoom(props: FilmRoomProps) {
  return <FilmSession key={props.game.id} {...props} />;
}
function FilmSession({
  game,
  initialSequence = 1,
  spoilerSafe = false,
  onReveal,
  onSaveProgress,
  onSaveClip,
  onBuildVariation,
  ownerTeamId,
  overlay = [],
  savedClips = [],
}: FilmRoomProps) {
  const all = game.events;
  const initial = all.find((s) => s.seq === initialSequence)?.seq ?? all[0]?.seq ?? 1;
  const [seq, setSeq] = useState(initial),
    [seen, setSeen] = useState(initial),
    [released, setReleased] = useState(false);
  const [playing, setPlaying] = useState(false),
    [wide, setWide] = useState(false),
    [speed, setSpeed] = useState(1),
    [short, setShort] = useState(false),
    [condensed, setCondensed] = useState(false);
  const [view, setView] = useState<"field" | "feed" | "scorebook">("field"),
    [traces, setTraces] = useState<TraceMode>("off"),
    [filter, setFilter] = useState("all"),
    [player, setPlayer] = useState(""),
    [family, setFamily] = useState(""),
    [zone, setZone] = useState(""),
    [down, setDown] = useState("");
  const [sound, setSound] = useState(false),
    [level, setLevel] = useState(() => {
      try {
        const stored = localStorage.getItem("csf:film:audioLevel");
        const n = Number(stored);
        return stored !== null && Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0.2;
      } catch {
        return 0.2;
      }
    }),
    [replay, setReplay] = useState(0),
    [ended, setEnded] = useState(false);
  const audio = useRef<AudioContext | null>(null),
    lastTone = useRef("");
  const reduced = useReducedMotion(),
    clipList = useMemo(() => highlights(all), [all]);
  const playlist = condensed && clipList.length ? clipList : all,
    index = playlist.findIndex((s) => s.seq === seq);
  const snap = all.find((s) => s.seq === seq) ?? all[0];
  const hidden = spoilerSafe && !released;
  const visible = useMemo(() => (hidden ? all.filter((s) => s.seq <= seen) : all), [hidden, all, seen]);
  const officialFinal = all.some((s) => s.after.phase === "final");
  function move(next: PublicSnap | undefined, paused = true, completed = false) {
    if (!next) return;
    if (paused) setPlaying(false);
    setEnded(completed);
    setSeq(next.seq);
    setSeen((n) => Math.max(n, next.seq));
    onSaveProgress?.(next.seq);
    setReplay((v) => v + 1);
  }
  const priorEntry = useRef(initialSequence);
  useEffect(() => {
    if (priorEntry.current === initialSequence) return;
    const requested = all.find((e) => e.seq === initialSequence);
    if (!requested) return;
    priorEntry.current = initialSequence;
    if (requested.seq !== seq) {
      setSeq(requested.seq);
      setSeen((n) => Math.max(n, requested.seq));
      setPlaying(false);
      setEnded(false);
      setView("field");
      setReplay((n) => n + 1);
    }
  }, [initialSequence, all, seq]);
  function advance() {
    if (index < 0 || index >= playlist.length - 1) {
      setEnded(true);
      setPlaying(false);
      if (!hidden && snap?.after.phase === "final") setView("scorebook");
      return;
    }
    move(playlist[index + 1], false);
  }
  const span = condensed ? 4200 : short ? 2300 : 3450;
  const [fraction, scrub] = useSnapPlayback(
    `${game.id}:${snap?.seq}:${replay}`,
    playing,
    span / speed,
    reduced,
    advance,
    () => setPlaying(false),
  );
  const t = ended ? 1 : short ? Math.min(1, 0.09 + fraction * 0.99) : fraction,
    complete = t >= 0.96;
  useEffect(
    () => () => {
      if (audio.current) void audio.current.close().catch(() => {});
    },
    [],
  );
  useEffect(() => {
    if (
      !snap ||
      !playing ||
      !sound ||
      !audio.current ||
      t < 0.82 ||
      !(snap.points > 0 || snap.turnover) ||
      lastTone.current === snap.id
    )
      return;
    lastTone.current = snap.id;
    const ctx = audio.current,
      note = ctx.createOscillator(),
      gain = ctx.createGain();
    note.frequency.value = snap.points > 0 ? 440 : 240;
    note.frequency.exponentialRampToValueAtTime(snap.points > 0 ? 660 : 180, ctx.currentTime + 0.17);
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, level * 0.15), ctx.currentTime + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.22);
    note.connect(gain);
    gain.connect(ctx.destination);
    note.start();
    note.stop(ctx.currentTime + 0.23);
    note.onended = () => {
      note.disconnect();
      gain.disconnect();
    };
  }, [t, snap, sound, level, playing]);
  function start() {
    if (!snap) return;
    if (ended) move(snap, false);
    setPlaying((v) => !v);
  }
  function reveal() {
    setReleased(true);
    onReveal?.();
    setPlaying(false);
    setView("scorebook");
  }
  const clips =
    view !== "feed"
      ? []
      : visible.filter(
          (s) =>
            (!down || s.before.down === Number(down)) &&
            (!zone || (zone === "red" ? s.before.yard >= 80 : s.before.yard <= 20)) &&
            (!family || s.offenseConcept === family || s.defenseConcept === family) &&
            (!player || s.actors.some((a) => a.id === player)) &&
            (filter === "all" ||
              (filter === "score" && s.points > 0) ||
              (filter === "takeaway" && s.turnover) ||
              (filter === "saved" && savedClips.includes(s.seq))),
        );
  const actors = new Map(
    (view === "feed" ? visible : []).flatMap((s) =>
      s.actors.map(
        (a) =>
          [
            a.id,
            `${game[a.side].abbreviation} #${a.number} · ${game[a.side].players?.[a.id] ?? a.position}`,
          ] as const,
      ),
    ),
  );
  const starterDesigns = useMemo(
    () => (game.starterVersion === 1 ? Object.fromEntries(starterBook().plays.map((p) => [p.id, p])) : {}),
    [game.starterVersion],
  );
  const visibleDrives = view === "feed" ? drives(visible) : [],
    quarters = view === "feed" ? [...new Set(visible.map((s) => s.before.period))] : [];
  if (!snap)
    return (
      <section className="csf-film">
        <h2>Film room</h2>
        <p>The recorder will open when this fixture has published snaps.</p>
      </section>
    );
  const trace = overlay.find((o) => o.seq === snap.seq)?.trace;
  const design = trace ? (game.designs?.[trace.callId] ?? starterDesigns[trace.callId]) : undefined;
  return (
    <section
      className="csf-film"
      aria-label="Game film"
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === "ArrowLeft") {
          e.preventDefault();
          move(playlist[Math.max(0, index - 1)]);
        }
        if (e.key === "ArrowRight") {
          e.preventDefault();
          move(playlist[index + 1]);
        }
        if (e.key === " ") {
          e.preventDefault();
          start();
        }
      }}
      tabIndex={0}
    >
      <header className="csf-film-head">
        <div>
          <span className="csf-film-tag">
            <i />
            DH FOOTBALL NETWORK
          </span>
          <h2>
            {game.away.abbreviation} <small>at</small> {game.home.abbreviation}
          </h2>
        </div>
        <div className="csf-film-venue">
          <b>{game.week === 0 ? "Exhibition" : `Week ${game.week}`}</b>
          <span>{game.home.venue ?? game.home.name}</span>
        </div>
      </header>
      <nav className="csf-film-tabs" aria-label="Film room views">
        {(["field", "feed", "scorebook"] as const).map((v) => (
          <button
            key={v}
            aria-pressed={v === view}
            onClick={() => {
              if (v === "scorebook" && hidden) {
                reveal();
                return;
              }
              setView(v);
              if (v !== "field") setPlaying(false);
            }}
          >
            {v === "field"
              ? "Broadcast"
              : v === "feed"
                ? "Play by play"
                : hidden
                  ? "Reveal scorebook"
                  : "Scorebook"}
          </button>
        ))}
      </nav>
      {view === "field" && (
        <>
          <ScoreStrip game={game} snap={snap} ended={complete} />
          <div className="csf-film-monitor">
            <div className="csf-film-camera">
              {wide ? "ALL–22" : "SIDELINE"} <span>•</span> {playing ? "REPLAY" : "PAUSED"}
            </div>
            <Field game={game} snap={snap} wide={wide} fraction={t} traces={traces} design={design} />
            <div className="csf-play-meter">
              <i style={{ width: `${t * 100}%` }} />
            </div>
          </div>
          <div className="csf-transport">
            <button
              title="Previous snap"
              aria-label="Previous snap"
              disabled={index <= 0}
              onClick={() => move(playlist[index - 1])}
            >
              <ArrowLeft />
            </button>
            <button className="csf-film-primary" onClick={start}>
              {playing ? <Pause /> : <Play />}
              {playing ? "Pause" : "Play"}
            </button>
            <button
              title="Next snap"
              aria-label="Next snap"
              disabled={index === playlist.length - 1}
              onClick={() => move(playlist[index + 1])}
            >
              <ArrowRight />
            </button>
            <button aria-label="Playback speed" onClick={() => setSpeed((n) => (n === 4 ? 1 : n * 2))}>
              {speed}×
            </button>
            <button aria-label="Camera" aria-pressed={wide} onClick={() => setWide((v) => !v)}>
              <Eye />
              {wide ? "All-22" : "Sideline"}
            </button>
          </div>
          <div className="csf-film-call" aria-live="polite" aria-atomic="true">
            <span className="csf-film-tag">
              SNAP {snap.seq} · {periodName(snap.before.period)} {clockLabel(snap.before.clock)}
            </span>
            <strong>
              {(!hidden && !playing) || complete
                ? snap.commentary
                : `${game[snap.before.offense].name} · ${downLabel(snap.before)}`}
            </strong>
            {((!hidden && !playing) || complete) && snap.evidence.length > 0 && (
              <p>{snap.evidence.join(" ")}</p>
            )}
            {trace && (
              <p>
                <b>My call · {trace.label}</b> {trace.reason}
              </p>
            )}
          </div>
          {snap.outcome === "periodEnd" && (
            <Intermission game={game} snap={snap} overlay={overlay} onWatch={(s) => move(s)} />
          )}
          <div className="csf-control-row">
            <button
              onClick={() => {
                setView("feed");
                setPlaying(false);
              }}
            >
              <Film />
              Find a snap
            </button>
            {onSaveClip && (
              <button
                aria-pressed={savedClips.includes(seq)}
                onClick={() => {
                  onSaveClip(seq);
                }}
              >
                <Bookmark />
                {savedClips.includes(seq) ? "Saved" : "Save clip"}
              </button>
            )}
            {onBuildVariation &&
              ownerTeamId &&
              [game.home.id, game.away.id].includes(ownerTeamId) &&
              trace && <button onClick={() => onBuildVariation(trace.callId)}>Build variation</button>}
          </div>
          <details className="csf-film-details">
            <summary>Viewing controls</summary>
            <div className="csf-control-row">
              <button onClick={() => move(all[0])}>
                <Repeat2 />
                From kickoff
              </button>
              <button aria-pressed={short} onClick={() => setShort((v) => !v)}>
                Skip huddles
              </button>
              <button
                aria-pressed={condensed}
                disabled={!clipList.length}
                onClick={() => {
                  setCondensed((v) => !v);
                  if (!condensed) move(clipList[0]);
                  else move(snap);
                }}
              >
                Highlights
              </button>
              <label>
                Traces
                <select value={traces} onChange={(e) => setTraces(e.target.value as typeof traces)}>
                  <option value="off">Off</option>
                  <option value="paths">Actual paths</option>
                  <option value="rush">Rush lanes</option>
                  {(snap.participants.qb || snap.participants.runner) &&
                    (snap.participants.rusher || snap.participants.tackler) && (
                      <option value="duel">Key matchup</option>
                    )}
                  {design && <option value="design">Called vs. actual</option>}
                </select>
              </label>
              <label>
                Scrub this snap
                <input
                  aria-label="Scrub this snap"
                  type="range"
                  min="0"
                  max="100"
                  value={Math.round(fraction * 100)}
                  onChange={(e) => {
                    setPlaying(false);
                    setEnded(false);
                    scrub(Number(e.target.value) / 100);
                  }}
                />
              </label>
              {traces === "design" && design && (
                <span className="csf-film-legend">Gold dashes · your call / team colors · actual paths</span>
              )}
              {typeof AudioContext !== "undefined" && (
                <>
                  <button
                    aria-pressed={sound}
                    onClick={() => {
                      if (!sound) {
                        audio.current ??= new AudioContext();
                        void audio.current.resume().catch(() => {});
                      }
                      setSound((v) => !v);
                    }}
                  >
                    {sound ? <Volume2 /> : <VolumeX />}Sound
                  </button>
                  <label>
                    Crowd volume
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step=".05"
                      value={level}
                      onChange={(e) => {
                        const value = Number(e.target.value);
                        setLevel(value);
                        try {
                          localStorage.setItem("csf:film:audioLevel", String(value));
                        } catch {
                          /* Device storage can be disabled. */
                        }
                      }}
                    />
                  </label>
                </>
              )}
              {officialFinal && <button onClick={reveal}>Show final result</button>}
            </div>
          </details>
        </>
      )}
      {view === "feed" && (
        <>
          <div className="csf-feed-filters">
            <label>
              Quarter
              <select
                value=""
                onChange={(e) => {
                  const n = Number(e.target.value);
                  if (n) {
                    setCondensed(false);
                    move(visible.find((s) => s.before.period === n));
                    setView("field");
                  }
                }}
              >
                <option value="">Jump to…</option>
                {quarters.map((n) => (
                  <option key={n} value={n}>
                    {periodName(n)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Drive
              <select
                value=""
                onChange={(e) => {
                  const d = visibleDrives.find((d) => d.first.driveId === Number(e.target.value));
                  if (d) {
                    setCondensed(false);
                    move(d.first);
                    setView("field");
                  }
                }}
              >
                <option value="">Jump to…</option>
                {visibleDrives.map((d) => (
                  <option key={d.first.driveId} value={d.first.driveId}>
                    {d.first.driveId} · {game[d.first.before.offense].abbreviation}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Result
              <select value={filter} onChange={(e) => setFilter(e.target.value)}>
                <option value="all">All snaps</option>
                <option value="score">Scoring</option>
                <option value="takeaway">Takeaways</option>
                <option value="saved">Bookmarked</option>
              </select>
            </label>
            <label>
              Down
              <select value={down} onChange={(e) => setDown(e.target.value)}>
                <option value="">Any</option>
                {[1, 2, 3, 4].map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
            <label>
              Field zone
              <select value={zone} onChange={(e) => setZone(e.target.value)}>
                <option value="">All</option>
                <option value="red">Red zone</option>
                <option value="own">Own 20</option>
              </select>
            </label>
            <label>
              Personnel
              <select value={player} onChange={(e) => setPlayer(e.target.value)}>
                <option value="">All players</option>
                {Array.from(actors, ([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Concept
              <select value={family} onChange={(e) => setFamily(e.target.value)}>
                <option value="">Any family</option>
                {[
                  ...new Set(visible.flatMap((s) => [s.offenseConcept, s.defenseConcept]).filter(Boolean)),
                ].map((c) => (
                  <option key={c} value={c}>
                    {readable(c)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <ul className="csf-clip-list">
            {clips.map((s) => (
              <li key={s.id}>
                <button
                  onClick={() => {
                    setCondensed(false);
                    move(s);
                    setView("field");
                  }}
                >
                  <Play />
                  <span>
                    {periodName(s.before.period)} {clockLabel(s.before.clock)}{" "}
                    <small>{downLabel(s.before)}</small>
                  </span>
                  <b>{hidden && s.seq === seen && !complete ? "At the line" : s.commentary}</b>
                </button>
              </li>
            ))}
          </ul>
          {!clips.length && <p>No recorded snaps match these filters.</p>}
        </>
      )}
      {view === "scorebook" && (
        <Scorebook
          game={game}
          onClip={(s) => {
            setCondensed(false);
            move(s);
            setView("field");
          }}
        />
      )}
    </section>
  );
}
function Intermission({
  game,
  snap,
  overlay,
  onWatch,
}: {
  game: FilmGame;
  snap: PublicSnap;
  overlay: FilmOverlay[];
  onWatch: (s: PublicSnap) => void;
}) {
  const tape = game.events.filter((s) => s.seq <= snap.seq);
  const key = highlights(
    tape.filter((s) => s.before.period === snap.before.period),
    1,
  )[0];
  const calls = overlay.filter((o) => o.seq <= snap.seq && o.trace);
  const rules = calls.filter((o) => o.trace!.reason.startsWith("rule:"));
  return (
    <section className="csf-intermission">
      <h3>{snap.before.period === 2 ? "Halftime desk" : "End of " + periodName(snap.before.period)}</h3>
      <LineScore game={{ ...game, events: tape }} />
      {key && (
        <button className="csf-time-link" onClick={() => onWatch(key)}>
          <Play />
          {periodName(key.before.period)} {clockLabel(key.before.clock)} · {key.commentary}
        </button>
      )}
      {snap.before.period === 2 && calls.length > 0 && (
        <p>
          Your sheet called {calls.length} plays in the first half. {rules.length} followed a situational
          rule.
          {rules.length > 0 && ` Most recent: ${rules[rules.length - 1].trace!.label}.`}
        </p>
      )}
    </section>
  );
}
export default FilmRoom;
