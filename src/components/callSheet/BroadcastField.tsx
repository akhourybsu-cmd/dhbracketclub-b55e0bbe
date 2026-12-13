import { memo, useEffect, useId, useRef, useState } from "react";
import { assignmentPath } from "../../../supabase/functions/_shared/call-sheet/book";
import { jerseyInk } from "@/lib/callSheet/crest";
import { downLabel, fieldPosition, stadiumX, trackAt } from "./filmData";
import type { CallDesign, FilmGame, FilmTeam, PublicSnap } from "./filmData";
import { ballFrame, broadcastCamera } from "./broadcastFrame";
import { StadiumSurface } from "./StadiumSurface";
import "./broadcast-field.css";

export type TraceMode = "off" | "paths" | "rush" | "duel" | "design";
type Actor = PublicSnap["actors"][number];

// The rounded home helmet and angular road helmet stay distinct even with
// identical team colors. Keep the number upright whichever way the team faces.
const Jersey = memo(function Jersey({
  team, home, number, facing, id,
}: {
  team: FilmTeam;
  home: boolean;
  number: number;
  facing: number;
  id: string;
}) {
  const jersey = home ? team.color : (team.awayColor ?? team.color);
  const ink = jerseyInk(jersey);
  const trim = home ? "#fff0b8" : "#c3e4ff";
  const shell = home
    ? "M-1.16 0Q-1.16-1.12.01-1.12Q1.12-1.12 1.12 0Q1.12 1.12.01 1.12Q-1.16 1.12-1.16 0"
    : "M-.83-1.06H.75L1.12-.7V.7L.75 1.06H-.83L-1.1.73V-.73Z";
  return (
    <>
      <g transform={`scale(${facing} 1)`}>
        <path d="M-.8-1.3H.41L.76-.66V.66L.41 1.3H-.8L-1.1.92V-.92Z" fill={jersey} stroke="#07171c" strokeWidth=".22" />
        <path d="M.76-.61H1.31V.61H.76" fill="#07171c" stroke={trim} strokeWidth=".13" />
        <path d={shell} fill={jersey} stroke={trim} strokeWidth=".21" />
        <path d={shell} fill={`url(#${id}visor)`} />
        {team.helmetStripe && team.helmetStripe !== "none" && (
          <path d={team.helmetStripe === "double" ? "M-.52-.88h.4m.24 0h.4" : "M-.39-.88h.78"} stroke={ink} strokeWidth=".16" />
        )}
      </g>
      <text
        textAnchor="middle" y=".49" fill={ink}
        stroke={team.numberStyle === "outline" ? "#486259" : jersey}
        strokeWidth=".14" paintOrder="stroke"
        fontFamily={team.numberStyle === "slab" ? "Georgia, serif" : "monospace"}
        fontSize="1.42" fontWeight="900" letterSpacing="-.08"
      >
        {number}
      </text>
    </>
  );
});

const Markings = memo(function Markings({ snap, design }: { snap: PublicSnap; design?: CallDesign }) {
  const los = stadiumX(snap.before, snap.before.yard);
  const first = stadiumX(snap.before, snap.before.lineToGain);
  const centerY = snap.ball.path[0]?.[2] ?? 26.65;
  const facing = snap.before.direction;
  return (
    <g>
      {snap.before.phase === "snap" && snap.actors.length > 0 && (
        <>
          <path d={`M${los} 0v53.3`} stroke="#133757" strokeWidth=".64" />
          <path d={`M${los} 0v53.3`} stroke="#90ddff" strokeWidth=".35" />
          <path d={`M${first} 0v53.3`} stroke="#634117" strokeWidth=".57" opacity=".74" />
          <path d={`M${first} 0v53.3`} stroke="#ffce59" strokeWidth=".4" strokeDasharray="1.3 .37" />
          {[0, 53.3].map((y, i) => (
            <g key={y} transform={`translate(0 ${y}) scale(1 ${i ? -1 : 1})`}>
              <path d={`M${first - 1.12} -.74h2.24L${first} 1.23Z`} fill="#ffbb42" stroke="#503923" strokeWidth=".18" />
              <rect x={los - .92} y="-2.23" width="1.84" height="2.16" fill="#06121b" stroke="#ff914b" strokeWidth=".23" />
              <text transform={`translate(${los} -1.15) scale(1 ${i ? -1 : 1})`} textAnchor="middle" y=".59" fontSize="1.7" fill="#fff2ca" fontWeight="900">
                {snap.before.down}
              </text>
            </g>
          ))}
          <g transform={`translate(${los} 39) scale(${facing} 1)`} opacity=".83">
            <path d="M-14 -1.92H-3L-.64 0-3 1.92H-14l1.8-1.92Z" fill="#091923" stroke="#f5d48b" strokeWidth=".16" />
            <path d="M-12-1.74-10.42 0-12 1.74" stroke="#efb75e" strokeWidth=".48" fill="none" />
            <text transform={`translate(-6.5 0) scale(${facing} 1)`} textAnchor="middle" y=".8" fontFamily="monospace" fontSize="2.3" fontWeight="900" fill="#fff7d4">
              {snap.before.down}&amp;{snap.before.lineToGain >= 100 ? "G" : snap.before.toGo}
            </text>
          </g>
        </>
      )}
      {design?.assignments.filter((a) => a.depth || a.breakX).map((a) => {
        const pts = assignmentPath(a).map(([, lateral, forward], i) => {
          const x = Math.max(0, Math.min(100, los + facing * forward));
          const y = Math.max(.45, Math.min(52.85, centerY + facing * lateral));
          return (i ? "L" : "M") + x + " " + y;
        }).join(" ");
        return (
          <path key={a.slot} d={pts} fill="none" stroke="#f8d16f" strokeWidth=".38" strokeDasharray=".9 .45">
            <title>{a.slot} · {a.task} · called path</title>
          </path>
        );
      })}
    </g>
  );
});

function trail(path: Actor["path"], fraction: number, pos: number[]) {
  return path.filter((p) => p[0] < fraction).map((p) => p[1] + "," + p[2]).concat(pos.join(",")).join(" ");
}

// Derive the stride from the player's position on the tape. Stand still before
// the snap and at the whistle, with no separate animation clock under pause.
function stride(actor: Actor, fraction: number) {
  if (fraction <= 0 || fraction >= 1) return 0;
  const i = actor.path.findIndex(([t]) => t >= fraction);
  if (i <= 0) return 0;
  const [t, x, y] = actor.path[i], [at, a, b] = actor.path[i - 1];
  const speed = Math.hypot(x - a, y - b) / (t - at || 1);
  return Math.min(.47, speed * .037) * Math.sin(fraction * 65 + actor.number);
}

function Football({ frame, fraction }: { frame: ReturnType<typeof ballFrame>; fraction: number }) {
  const { ball, tail, lift, control, holder, direction } = frame;
  if (!ball) return null;
  const loose = control?.kind === "loose";
  const heading = loose ? fraction * 3400
    : tail ? Math.atan2(ball[1] - tail[1], ball[0] - tail[0]) * 180 / Math.PI : -25;
  const radius = 1.24 + lift * 1.23;
  return (
    <g aria-hidden="true">
      {tail && (
        <line x1={tail[0]} y1={tail[1]} x2={ball[0]} y2={ball[1]} stroke="#ffe2a1" strokeWidth=".47" strokeLinecap="round" opacity=".87" />
      )}
      <g className="csf-football" transform={`translate(${ball[0]} ${ball[1]})`}>
        {holder && (
          <g transform={`scale(${direction} 1)`}>
            <circle r="1.94" stroke="#091819" strokeWidth=".55" fill="none" />
            <circle r="1.94" stroke="#ffce5d" strokeWidth=".33" fill="none" />
            <path d="M1.91-1.01 3.12 0 1.91 1.01Z" stroke="#17201c" fill="#ffcf57" strokeWidth=".16" />
          </g>
        )}
        {(loose || tail) && <circle r={radius} fill={loose ? "#ff7838" : "#ffdc7a"} fillOpacity=".26" stroke="#fff4c6" strokeWidth=".17" strokeDasharray={loose ? ".62 .4" : undefined} />}
        <ellipse cx=".15" cy={.51 + 1.89 * lift} rx={.83 - .23 * lift} ry=".31" fill="#081917" opacity=".62" />
        <g transform={`rotate(${heading}) scale(${1 + .47 * lift})`}>
          <path d="M-1.12 0Q0-1.17 1.12 0Q0 1.17-1.12 0" fill="#9c3c19" stroke="#fff3c8" strokeWidth=".21" />
          <path d="M-.35-.05h.64m-.41-.17v.29m.21-.29v.29" stroke="#fff3d8" strokeWidth=".13" />
        </g>
      </g>
    </g>
  );
}

export function Field({
  game, snap, fraction, wide, traces, design,
}: {
  game: FilmGame;
  snap: PublicSnap;
  fraction: number;
  wide: boolean;
  traces: TraceMode;
  design?: CallDesign;
}) {
  const id = useId().replace(/:/g, "");
  const frame = ballFrame(snap, fraction);
  const { ball, control, holder, direction } = frame;
  const field = useRef<SVGSVGElement>(null);
  const [aspect, setAspect] = useState(1.16);
  useEffect(() => {
    if (!field.current || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width > 0 && height > 0) setAspect(width / height);
    });
    observer.observe(field.current);
    return () => observer.disconnect();
  }, []);
  const vb = broadcastCamera(snap, ball, aspect, wide);
  const possession = game[holder?.side ?? snap.before.offense];
  const carrier = holder && (possession.players?.[holder.id]?.split(" ").pop() || holder.position);
  const live = ball && control?.kind !== "dead" && fraction < 1;
  const neutral = control?.kind === "loose";
  const directionLabel = direction > 0 ? "right" : "left";
  const label = neutral ? "Loose ball" : `${possession.abbreviation}${holder ? " · #" + holder.number + " " + carrier : ""}`;
  // Paint paths behind both squads. Draw the carrier last so the marker stays
  // attached to the right uniform even in a tackle or at the exchange.
  const actors = holder ? [...snap.actors.filter((a) => a !== holder), holder] : snap.actors;
  const paths = [];
  const players = actors.map((actor) => {
    const pos = trackAt(actor.path, fraction);
    if (!pos) return null;
    const featured = traces === "duel" && [
      snap.participants.rusher ?? snap.participants.tackler,
      snap.participants.runner ?? snap.participants.qb,
    ].includes(actor.id);
    const offense = actor.side === snap.before.offense;
    const draw = featured ||
      (traces === "design" && design && offense === (design.unit === "offense")) ||
      traces === "paths" || (traces === "rush" && /rush|blitz|pressure/i.test(actor.role));
    const team = game[actor.side], home = actor.side === "home";
    if (draw) {
      paths.push(
        <polyline key={actor.id} points={trail(actor.path, fraction, pos)} fill="none" stroke={home ? "#fff2c1" : "#a3daff"}
          strokeWidth=".28" opacity=".82" strokeDasharray={home ? undefined : ".65 .4"} />,
      );
    }
    const facing = (offense ? 1 : -1) * snap.before.direction;
    const step = stride(actor, fraction);
    return (
      <g key={actor.id} transform={`translate(${pos[0]} ${pos[1]})`}>
        <title>{team.players?.[actor.id] ?? actor.position} · #{actor.number}{fraction === 1 && " · " + actor.role}</title>
        <ellipse cx=".23" cy=".72" rx="1.29" ry="1.07" fill="#031b14" opacity=".51" />
        {featured && <circle r="1.72" fill="none" stroke="#ffeab7" strokeWidth=".23" />}
        <path d={`M${-facing + step} -.54h${-.5 * facing}M${-facing - step} .54h${-.5 * facing}`} stroke="#091823" strokeWidth=".52" strokeLinecap="round" />
        <Jersey id={id} team={team} home={home} number={actor.number} facing={facing} />
      </g>
    );
  });

  return (
    <>
      <svg
        ref={field} viewBox={vb.join(" ")}
        className={`csf-field ${wide ? "is-wide" : "is-tight"}`}
        aria-label={`${wide ? "All-22" : "Sideline"} field. ${downLabel(snap.before)}, ${fieldPosition(snap.before)}.${live ? " " + label + (neutral ? "." : " attacking " + directionLabel + ".") : ""}`}
        role="img"
      >
        <StadiumSurface game={game} id={id} />
        <Markings snap={snap} design={traces === "design" ? design : undefined} />
        {paths}
        {traces !== "off" && ball && (
          <polyline points={trail(snap.ball.path, fraction, ball)} fill="none" stroke="#fff3cb" strokeWidth=".21" strokeDasharray=".3 .38" />
        )}
        {players}
        <Football frame={frame} fraction={fraction} />
      </svg>
      {live && (
        <div className="csf-field-possession" key={holder?.id ?? control?.kind} aria-hidden="true">
          {!neutral && direction < 0 && <i>◀</i>}
          <span>{label}</span>
          {!neutral && direction > 0 && <i>▶</i>}
        </div>
      )}
    </>
  );
}
