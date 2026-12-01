import { useEffect, useId, useRef, useState, type PointerEvent } from "react";
import { assignmentPath, type Assignment, type Play } from "../../../supabase/functions/_shared/call-sheet/book";

const sx = (x: number) => 160 + x * 5.15;
interface Props {
  play: Play;
  selected?: string;
  onSelect?: (slot: string) => void;
  onMove?: (depth: number, bend: number) => void;
  preview?: number;
}
function TraceRunner({ path, color }: { path: string; color: string }) {
  const motion = useRef<SVGAnimateMotionElement>(null);
  useEffect(() => {
    if (!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) motion.current?.beginElement?.();
  }, []);
  return (
    <g aria-hidden="true" className="cs-trace-runner">
      <circle r="2.8" fill={color} stroke="#102920" strokeWidth="1" />
      <animateMotion ref={motion} path={path} dur="750ms" begin="indefinite" fill="freeze" />
    </g>
  );
}
export function PlayDiagram({ play, selected, onSelect, onMove, preview = 0 }: Props) {
  const id = useId().replace(/:/g, ""),
    svg = useRef<SVGSVGElement>(null);
  const coords = play.assignments.flatMap((a) => assignmentPath(a).map(([, , y]) => y));
  const near = Math.min(-9, Math.min(...coords) - 1),
    far = Math.max(12, Math.max(...coords) + 2);
  const scale = 174 / (far - near);
  const sy = (y: number) => 192 - (y - near) * scale;
  const [drag, setDrag] = useState<Pick<Assignment, "slot" | "depth" | "breakX"> | null>(null);
  const active = play.assignments.find((a) => a.slot === selected);
  function pointAt(e: PointerEvent<SVGCircleElement>, a: Assignment) {
    const matrix = svg.current?.getScreenCTM();
    if (!matrix) return null;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse());
    const x = Math.max(-26, Math.min(26, Math.round((p.x - 160) / 5.15))),
      y = Math.round(near + (192 - p.y) / scale);
    return {
      slot: a.slot,
      depth: Math.max(-6, Math.min(32, y - a.y)),
      breakX: Math.max(-26, Math.min(26, x - a.x)),
    };
  }
  const tracks = play.assignments.map((source) => {
    const a = drag?.slot === source.slot ? { ...source, ...drag } : source;
    const chosen = a.slot === selected,
      significant = a.read === 1 || a.task === "carry";
    const color = chosen
      ? "#ffd484"
      : significant
        ? "#b6f0d3"
        : play.unit === "defense" && a.task === "rush"
          ? "#c7dfc6"
          : "#a3c4af";
    const points = assignmentPath(a);
    const path = points.map(([, x, y], i) => (i ? "L" : "M") + sx(x) + " " + sy(y)).join(" ");
    const [, x, y] = points[points.length - 1];
    return { a, path, color, chosen, significant, x: sx(x), y: sy(y), moving: a.breakX !== 0 || a.depth !== 0 };
  });
  const yardLines = Array.from(
    { length: Math.floor(far / 5) - Math.ceil(near / 5) + 1 },
    (_, i) => (Math.ceil(near / 5) + i) * 5,
  );
  return (
    <svg ref={svg} viewBox="0 0 320 214" className="cs-chalk" aria-label={play.name + " assignments"} role="group">
      <defs>
        <pattern id={id + "grass"} width="6" height="6" patternUnits="userSpaceOnUse">
          <path d="M1 1h1m2 3h1" stroke="#a6b8a8" opacity=".085" strokeWidth=".7" />
        </pattern>
        <linearGradient id={id + "field"} x1="0" y1="0" x2="0" y2="1" gradientUnits="objectBoundingBox">
          <stop stopColor="#1f413b" />
          <stop offset="1" stopColor="#132a27" />
        </linearGradient>
      </defs>
      <rect width="320" height="214" rx="9" fill={"url(#" + id + "field)"} />
      <rect width="320" height="214" rx="9" fill={"url(#" + id + "grass)"} />
      {yardLines.map((y) => (
        <g key={y}>
          {y % 10 === 0 && (
            <rect x="6" width="308" y={sy(y + 5)} height={scale * 5} fill="#b4d3ae" opacity=".025" />
          )}
          {y !== 0 && (
            <path
              d={"M7 " + sy(y) + "H313"}
              stroke="#84a895"
              opacity={y % 10 === 0 ? 0.45 : 0.2}
              strokeWidth=".65"
            />
          )}
          {y > 0 && (
            <text x="10" y={sy(y) - 3} fontSize="6" fill="#9fb6a7" opacity=".85" fontFamily="monospace">
              +{y}
            </text>
          )}
        </g>
      ))}
      {Array.from({ length: Math.floor(far) - Math.ceil(near) + 1 }, (_, i) => Math.ceil(near) + i).map((y) => (
        <path
          key={y}
          d={"M100 " + sy(y) + "h3 M217 " + sy(y) + "h3"}
          stroke="#adc6b2"
          opacity=".37"
          strokeWidth=".6"
        />
      ))}
      <path d={`M6 ${sy(0)}H314`} stroke="#e3c178" strokeWidth="1" strokeDasharray="5 3" />
      <text x="9" y={sy(0) - 3} fill="#ddb968" fontSize="6" fontFamily="monospace">
        LOS
      </text>
      <g key={play.id + "-" + preview} className={preview > 0 ? "cs-drawing" : ""}>
        {tracks
          .filter((v) => v.moving)
          .map(({ a, path, color, chosen, significant, x, y }) => (
            <g key={a.slot}>
              <path
                d={path}
                pathLength="1"
                className="cs-route-line"
                stroke={color}
                fill="none"
                strokeWidth={chosen ? 2.5 : significant ? 2 : 1.45}
                opacity={chosen || significant ? 1 : 0.83}
              />
              {(!chosen || !onMove) && (
                <circle cx={x} cy={y} r="1.8" stroke={color} fill="#1d3730" strokeWidth="1" />
              )}
              {preview > 0 && <TraceRunner path={path} color={color} />}
            </g>
          ))}
      </g>
      {tracks.map(({ a, chosen, color }) => {
        const x = sx(a.x),
          y = sy(a.y);
        return (
          <g
            key={a.slot}
            aria-hidden="true"
            style={{ cursor: onSelect ? "pointer" : undefined }}
            onClick={() => onSelect?.(a.slot)}
          >
            <title>{a.slot + " · " + a.task}</title>
            <circle cx={x} cy={y} r="8" fill="transparent" />
            {chosen && <circle cx={x} cy={y} r="7" stroke={color} fill="none" strokeWidth="1" />}
            {play.unit === "defense" ? (
              <path
                d={`M${x - 3.3} ${y - 3.3}l6.6 6.6m0 -6.6l-6.6 6.6`}
                fill="none"
                stroke={chosen ? color : "#d4e1ce"}
                strokeWidth={chosen ? 2.2 : 1.7}
              />
            ) : a.slot === "C" ? (
              <rect
                x={x - 3.4}
                y={y - 3.4}
                width="6.8"
                height="6.8"
                rx=".8"
                fill={chosen ? color : "#e2ead7"}
                stroke="#173e32"
              />
            ) : (
              <circle cx={x} cy={y} r={chosen ? 4.5 : 3.8} fill={chosen ? color : "#e2ead7"} stroke="#173e32" />
            )}
            {(!["LT", "LG", "C", "RG", "RT", "T", "N"].includes(a.slot) || chosen) && (
              <text
                x={x}
                y={y - 8}
                textAnchor="middle"
                fill="#f2f4df"
                fontSize="7.5"
                fontFamily="monospace"
                stroke="#16332c"
                strokeWidth="1.8"
                paintOrder="stroke"
              >
                {a.slot}
              </text>
            )}
          </g>
        );
      })}
      {active && onMove && (
        <circle
          aria-hidden="true"
          cx={sx(active.x + (drag?.breakX ?? active.breakX))}
          cy={sy(active.y + (drag?.depth ?? active.depth))}
          r="8"
          fill="#f7c76a"
          fillOpacity=".22"
          stroke="#ffdf92"
          strokeDasharray="2 2"
          style={{ touchAction: "none", cursor: "grab" }}
          onPointerDown={(e) => {
            setDrag({ slot: active.slot, depth: active.depth, breakX: active.breakX });
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (drag?.slot === active.slot) {
              const point = pointAt(e, active);
              if (point) setDrag(point);
            }
          }}
          onPointerCancel={() => setDrag(null)}
          onPointerUp={(e) => {
            if (drag?.slot === active.slot) {
              const point = pointAt(e, active);
              if (point) onMove(point.depth, point.breakX);
            }
            setDrag(null);
          }}
        />
      )}
    </svg>
  );
}
