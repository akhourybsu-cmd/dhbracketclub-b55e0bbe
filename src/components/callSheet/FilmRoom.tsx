import { effectiveCoverage, starterBook } from "../../../supabase/functions/_shared/call-sheet/book";
import { changedOnDowns, isRedZoneSnap, isTakeaway } from "../../../supabase/functions/_shared/call-sheet/scorebook";
import { Field, type TraceMode } from "./BroadcastField";
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { broadcastCall, elapsedAt, nextPlaybackCue, playbackClock, playbackPhase, positionAt, recordedFrame, snapTiming } from "./playback";
import type { SnapTiming } from "./playback";
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  ScanLine,
  Film,
  Pause,
  Play,
  Repeat2,
  Maximize2,
  Minimize2,
} from "lucide-react";
import {
  clockLabel,
  downLabel,
  drives,
  fieldPosition,
  highlights,
  keyMatchup,
  periodName,
  readable,
} from "./filmData";
import type { FilmGame, FilmOverlay, PublicSnap } from "./filmData";
import { LineScore, Scorebook } from "./Reports";
import { FranchiseMark } from "./FranchiseMark";
import { FilmCalls, SnapBreakdown } from "./FilmCalls";
import { StadiumSoundControls, StadiumSoundButton } from "./StadiumSound";
import { useFilmSound } from "./useFilmSound";
import { useWatchMode } from "./useWatchMode";
import { broadcastResult } from "./broadcastResult";
import "./film.css";

export interface FilmRoomProps {
  game: FilmGame;
  initialSequence?: number;
  isGrowing?: boolean;
  spoilerSafe?: boolean;
  onReveal?: () => void;
  onSaveProgress?: (sequence: number) => void;
  onSaveClip?: (sequence: number) => void;
  onBuildVariation?: (concept: string) => void;
  ownerTeamId?: string;
  overlay?: FilmOverlay[];
  savedClips?: number[];
}
const ScoreStrip = memo(function ScoreStrip({
  game,
  snap,
  ended,
  decisionClock,
}: {
  game: FilmGame;
  snap: PublicSnap;
  ended: boolean;
  decisionClock?: number;
}) {
  const board = ended ? snap.after : snap.before;
  const clock = ended ? board.clock : (decisionClock ?? board.clock);
  return (
    <div className="csf-score-strip" aria-label="Broadcast scoreboard">
      <div className="csf-score-teams">
        {(["away", "home"] as const).map((side) => (
          <div
            key={side}
            style={{ "--csf-kit": game[side].color } as CSSProperties}
            data-ball={side === board.offense && board.phase !== "final"}
            data-score={ended && snap.scoringSide === side && snap.points > 0}
            aria-label={`${game[side].name}, ${board.score[side]} points${side === board.offense && board.phase !== "final" ? ", in possession" : ""}`}
          >
            <span aria-hidden="true">{side === board.offense && board.phase !== "final" ? "◆" : " "}</span>
            <abbr title={game[side].name}>
              <FranchiseMark team={{ ...game[side], abbr: game[side].abbreviation }} size={16} />
              {game[side].abbreviation}
            </abbr>
            <b key={board.score[side]}>{board.score[side]}</b>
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
        <strong>{clockLabel(clock)}</strong>
      </div>
      <div className="csf-score-spot">
        <b>{downLabel(board)}</b>
        <span>
          {fieldPosition(board)} · {snap.driveId > 0 ? `Drive ${snap.driveId}` : "Kickoff"}
        </span>
      </div>
    </div>
  );
});
function useSnapPlayback(
  key: string,
  playing: boolean,
  timing: SnapTiming,
  reduced: boolean,
  advance: () => void,
): { fraction: number; phase: ReturnType<typeof playbackPhase>; scrub: (frame: number) => void } {
  const [frame, setFrame] = useState<{ key: string; fraction: number; phase: ReturnType<typeof playbackPhase> }>(
    { key, fraction: 0, phase: "intro" },
  );
  const lastShown = useRef(frame);
  const time = useRef(0), seekRevision = useRef(0), onAdvance = useRef(advance);
  const startRecapHold = useRef<(() => void) | null>(null);
  onAdvance.current = advance;
  useLayoutEffect(() => {
    if (playing) lastShown.current = frame;
  }, [frame, playing]);
  useLayoutEffect(() => {
    if (frame.key === key && frame.phase === "recap") startRecapHold.current?.();
  }, [key, frame.key, frame.phase]);
  useEffect(() => {
    time.current = 0;
  }, [key]);
  useEffect(() => {
    if (!playing || document.hidden) return;
    const startedAt = performance.now();
    let phaseStart = startedAt;
    let startElapsed = elapsedAt(time.current, timing);
    let activePhase = playbackPhase(time.current);
    const revision = seekRevision.current;
    const stillAtSeek = () => seekRevision.current === revision;
    const elapsedNow = (now: number) => startElapsed + Math.max(0, now - phaseStart);
    let animation = 0;
    let timer = 0;
    let lastPaint = -1;
    let hiddenAt: number | undefined;
    const freezeOnHide = () => {
      if (document.hidden && hiddenAt === undefined) hiddenAt = performance.now();
    };

    function step(now: number) {
      if (document.hidden || !stillAtSeek()) return;
      let elapsed = elapsedNow(now);
      // A late frame may hold the last picture longer. Start the next phase when
      // it is actually shown so a busy device still gets the entire reading window.
      const boundary = activePhase === "intro" ? timing.intro
        : activePhase === "action" ? timing.intro + timing.action : undefined;
      const enteringRecap = activePhase === "action" && elapsed >= timing.intro + timing.action;
      if (boundary !== undefined && elapsed >= boundary) {
        startElapsed = boundary;
        elapsed = boundary;
        phaseStart = now;
        activePhase = activePhase === "intro" ? "action" : "recap";
      }
      if (enteringRecap) {
        // React may commit the recap well after this callback on a busy device.
        startRecapHold.current = () => {
          if (document.hidden || !stillAtSeek()) return;
          startRecapHold.current = null;
          phaseStart = performance.now();
          timer = window.setTimeout(() => step(performance.now()), timing.recap);
        };
      }
      const position = positionAt(elapsed, timing);
      const phase = playbackPhase(position);
      const paint = Math.floor(((now - startedAt + 0.5) * 60) / 1000);
      if (reduced || paint !== lastPaint || phase === "recap") {
        lastPaint = paint;
        const recorded = recordedFrame(position, reduced);
        setFrame((old) => {
          // Keep a manually chosen diagram until the next reduced-motion cue.
          const fraction = reduced && old.key === key ? Math.max(old.fraction, recorded) : recorded;
          return old.key === key && old.fraction === fraction && old.phase === phase ? old : { key, fraction, phase };
        });
      }
      if (enteringRecap) return;
      if (position >= 3) {
        onAdvance.current();
        return;
      }
      const cue = nextPlaybackCue(position, reduced);
      if (cue === null) {
        animation = requestAnimationFrame(step);
      } else {
        const delay = Math.max(1, Math.ceil(elapsedAt(cue, timing) - elapsed));
        timer = window.setTimeout(() => step(performance.now()), delay);
      }
    }
    step(startedAt);
    document.addEventListener("visibilitychange", freezeOnHide);
    return () => {
      document.removeEventListener("visibilitychange", freezeOnHide);
      const waitingForRecap = startRecapHold.current !== null;
      startRecapHold.current = null;
      // A scrub can set a new position before React commits the pause.
      if (stillAtSeek()) {
        let elapsed = waitingForRecap ? startElapsed : elapsedNow(hiddenAt ?? performance.now());
        // A pause can arrive before the next animation callback has displayed its phase.
        if (activePhase === "intro") elapsed = Math.min(elapsed, timing.intro);
        if (activePhase === "action") elapsed = Math.min(elapsed, timing.intro + timing.action);
        const shown = lastShown.current;
        time.current = !reduced && activePhase === "action" && shown.key === key && shown.phase === "action"
          ? 1 + shown.fraction
          : positionAt(elapsed, timing);
      }
      cancelAnimationFrame(animation);
      window.clearTimeout(timer);
    };
  }, [playing, key, timing, reduced]);
  // A discrete pause can overtake a queued animation render. Hold the frame the coach saw.
  const shown = playing ? frame : lastShown.current;
  return {
    fraction: shown.key === key ? shown.fraction : 0,
    phase: shown.key === key ? shown.phase : playbackPhase(0),
    scrub(next: number) {
      seekRevision.current++;
      const position = playbackClock(next);
      time.current = position;
      const selected: typeof frame = { key, fraction: recordedFrame(position, false), phase: playbackPhase(position) };
      lastShown.current = selected;
      setFrame(selected);
    },
  };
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
  isGrowing = false,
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
  const [seq, setSeq] = useState(() => all.find((s) => s.seq === initialSequence)?.seq ?? all[0]?.seq ?? 1),
    [seen, setSeen] = useState(seq),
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
  const [replay, setReplay] = useState(0),
    [ended, setEnded] = useState(false);
  const reduced = useReducedMotion(),
    clipList = useMemo(() => highlights(all), [all]);
  const playlist = condensed && clipList.length ? clipList : all,
    index = useMemo(() => playlist.findIndex((s) => s.seq === seq), [playlist, seq]);
  const snap = useMemo(() => all.find((s) => s.seq === seq) ?? all[0], [all, seq]);
  const priorSpoilerSetting = useRef(spoilerSafe);
  useLayoutEffect(() => {
    if (spoilerSafe && !priorSpoilerSetting.current) {
      setReleased(false);
      setPlaying(false);
      setView("field");
      setSeen(seq);
    }
    priorSpoilerSetting.current = spoilerSafe;
  }, [spoilerSafe, seq]);
  const hidden = spoilerSafe && !released;
  const visible = useMemo(() => (hidden ? all.filter((s) => s.seq <= seen) : all), [hidden, all, seen]);
  const officialFinal = useMemo(() => all.some((s) => s.after.phase === "final"), [all]);
  const move = useCallback((next: PublicSnap | undefined, paused = true) => {
    if (!next) return;
    if (paused) setPlaying(false);
    setEnded(false);
    setSeq(next.seq);
    setSeen((n) => Math.max(n, next.seq));
    onSaveProgress?.(next.seq);
    setReplay((v) => v + 1);
  }, [onSaveProgress]);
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
  const nextSnap = useMemo(() => playlist.find((event) => event.seq > seq), [playlist, seq]);
  const moreExpected = isGrowing && !officialFinal;
  const awaitingDrive = ended && !nextSnap && moreExpected;
  const finishSnap = () => {
    if (nextSnap) move(nextSnap, false);
    else setEnded(true);
  };
  // Do not burn playback time or wake the renderer while a drive is being recorded.
  // Once paused, newly published drives remain available for the viewer to start.
  useEffect(() => {
    if (!playing || !ended) return;
    if (document.hidden) {
      setPlaying(false);
    } else if (nextSnap) {
      move(nextSnap, false);
    } else if (!moreExpected) {
      setPlaying(false);
      if (!hidden && snap?.after.phase === "final") setView("scorebook");
    }
  }, [playing, ended, nextSnap, moreExpected, move, hidden, snap]);
  useEffect(() => {
    if (!playing) return;
    const onVisibility = () => {
      if (document.hidden) setPlaying(false);
    };
    onVisibility();
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [playing]);
  const timing = useMemo(() => snapTiming(snap, speed, short), [snap, speed, short]);
  const { fraction, scrub, phase } = useSnapPlayback(
    `${game.id}:${snap?.seq}:${replay}`,
    playing && !ended,
    timing,
    reduced,
    finishSnap,
  );
  useFilmSound(snap, replay, playing && !ended, phase, fraction);
  const watch = useWatchMode(view === "field" && !!snap);
  const t = ended ? 1 : fraction,
    complete = ended || phase === "recap";
  function next() {
    if (nextSnap) move(nextSnap, !playing);
    else if (complete) {
      setEnded(true);
      if (!moreExpected && !hidden && snap?.after.phase === "final") setView("scorebook");
    }
  }
  function start() {
    if (!snap) return;
    if (!playing && ended && !nextSnap && !moreExpected) move(snap, false);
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
            (!zone || (zone === "red" ? isRedZoneSnap(s) : s.counted && s.before.phase === "snap" && s.before.yard <= 20)) &&
            (!family || s.offenseConcept === family || s.defenseConcept === family) &&
            (!player || s.actors.some((a) => a.id === player)) &&
            (filter === "all" ||
              (filter === "score" && s.points > 0) ||
              (filter === "takeaway" && isTakeaway(s)) ||
              (filter === "downs" && changedOnDowns(s)) ||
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
  const owner = ownerTeamId === game.home.id ? "home" : ownerTeamId === game.away.id ? "away" : undefined;
  const trace = useMemo(
    () => owner ? overlay.find((o) => o.seq === snap?.seq)?.trace : undefined,
    [owner, overlay, snap?.seq],
  );
  const frozenDesign = trace ? (game.designs?.[trace.callId] ?? starterDesigns[trace.callId]) : undefined;
  const design = useMemo(
    () => (game.rulesVersion ?? 1) >= 4 && frozenDesign?.unit === "defense" &&
      "templateId" in frozenDesign && "shell" in frozenDesign
      ? effectiveCoverage(frozenDesign)
      : frozenDesign,
    [frozenDesign, game.rulesVersion],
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
  const liveCall = broadcastCall(snap, t);
  const result = complete ? broadcastResult(snap) : null;
  return (
    <section
      className="csf-film"
      ref={watch.screen}
      data-watch={watch.active}
      data-phase={ended ? "recap" : phase}
      data-waiting={playing && awaitingDrive}
      aria-label="Game film"
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget || view !== "field") return;
        if (e.key === "ArrowLeft") {
          e.preventDefault();
          move(playlist[Math.max(0, index - 1)]);
        }
        if (e.key === "ArrowRight") {
          e.preventDefault();
          next();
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
          <b>Week {game.week}</b>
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
          <div className="csf-broadcast-bar">
            {watch.active && <span>{game.away.abbreviation} at {game.home.abbreviation}</span>}
            {watch.active && <StadiumSoundButton />}
            <button type="button" ref={watch.control} onClick={watch.toggle} aria-pressed={watch.active}>
              {watch.active ? <Minimize2 aria-hidden /> : <Maximize2 aria-hidden />}
              {watch.active ? "Exit full view" : "Full view"}
            </button>
          </div>
          <ScoreStrip game={game} snap={snap} ended={complete} decisionClock={trace?.decisionClock} />
          <FilmCalls game={game} snap={snap} owner={owner} trace={trace} />
          <div className="csf-film-monitor">
            <div className="csf-film-camera">
              <span className={playing ? "is-playing" : undefined} aria-hidden="true" />
              {wide ? "ALL–22" : "SIDELINE"} <b>{playing && awaitingDrive ? "Awaiting next drive" : playing ? "REPLAY" : "PAUSED"}</b>
            </div>
            <Field game={game} snap={snap} wide={wide} fraction={t} traces={traces} design={design} />
          </div>
          <div className="csf-scrub-line" data-ruling={result?.tone}>
            <span className="csf-phase" key={snap.id + liveCall}>
              {result?.label ?? liveCall}
            </span>
            <input
              aria-label="Scrub this snap"
              aria-valuetext={`${Math.round(t * 100)} percent · ${liveCall}`}
              type="range"
              min="0"
              max="100"
              value={Math.round(t * 100)}
              style={{ "--csf-played": `${t * 100}%` } as CSSProperties}
              onPointerDown={() => setPlaying(false)}
              onChange={(e) => {
                setPlaying(false);
                setEnded(false);
                scrub(Number(e.target.value) / 100);
              }}
            />
            <span className="csf-snap-counter">#{snap.seq}</span>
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
              disabled={!nextSnap && (!complete || ended)}
              onClick={next}
            >
              <ArrowRight />
            </button>
            <button
              className="csf-speed"
              title={`Playback speed · ${speed}×`}
              aria-label="Playback speed"
              onClick={() => setSpeed((n) => (n === 4 ? 1 : n * 2))}
            >
              {speed}×
            </button>
            <button aria-label="Camera" aria-pressed={wide} onClick={() => setWide((v) => !v)}>
              <ScanLine />
              {wide ? "All-22" : "Sideline"}
            </button>
          </div>
          {watch.active && !complete && (
            <div className="csf-watch-guide" aria-label="Field key">
              <span><i />Line of scrimmage</span>
              <span><i />First down</span>
              <span><i />Ball carrier</span>
            </div>
          )}
          {complete && <SnapBreakdown key={snap.id} game={game} snap={snap} />}
          {complete && snap.outcome === "periodEnd" && (
            <Intermission game={game} snap={snap} overlay={owner ? overlay : []} onWatch={(s) => move(s)} />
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
              trace && design && <button onClick={() => onBuildVariation(trace.callId)}>Build variation</button>}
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
                  <option value="duel" disabled={!keyMatchup(snap)}>Key matchup</option>
                  {design && <option value="design">Called vs. actual</option>}
                </select>
              </label>
              {traces === "design" && design && (
                <span className="csf-film-legend">Gold dashes · your call / team colors · actual paths</span>
              )}
              <StadiumSoundControls />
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
                <option value="downs">Turnovers on downs</option>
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
