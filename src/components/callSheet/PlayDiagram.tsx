import { useId, useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import { assignmentPath, type Assignment, type Play } from "../../../supabase/functions/_shared/call-sheet/book";

const sx = (x: number) => 160 + x * 5.15;
interface Props {
  play: Play;
  selected?: string;
  onSelect?: (slot: string) => void;
  onMove?: (depth: number, bend: number) => void;
  preview?: number;
}
type FieldPoint = [progress: number, x: number, y: number];

function TraceRunner({ points, color, featured }: { points: FieldPoint[]; color: string; featured: boolean }) {
  const motion = useRef<SVGAnimateTransformElement>(null);
  useLayoutEffect(() => {
    if (!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) motion.current?.beginElement?.();
  }, []);
  return (
    <g aria-hidden="true" className="cs-trace-runner">
      {featured && <circle r="5.3" fill="#102920" stroke={color} strokeWidth=".9" />}
      <circle r={featured ? 3.3 : 2.6} fill={color} stroke="#102920" strokeWidth=".8" />
      <animateTransform
        ref={motion}
        attributeName="transform"
        type="translate"
        values={points.map(([, x, y]) => x + " " + y).join(";")}
        keyTimes={points.map(([t]) => t).join(";")}
        calcMode="linear"
        dur="950ms"
        begin="indefinite"
        fill="freeze"
      />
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
  const pointer = useRef<{ id: number; slot: string; x: number; y: number } | null>(null);
  const editable = Boolean(onMove);
  useLayoutEffect(() => {
    pointer.current = null;
    setDrag(null);
  }, [play.id, selected, editable]);
  function dragTarget(e: PointerEvent<SVGCircleElement>, a: Assignment) {
    const start = pointer.current;
    const matrix = svg.current?.getScreenCTM();
    if (!start || start.id !== e.pointerId || start.slot !== a.slot || !matrix) return null;
    const inverse = matrix.inverse();
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(inverse);
    const origin = new DOMPoint(start.x, start.y).matrixTransform(inverse);
    // Preserve the finger's offset within the grip, even when it lands near its edge.
    const bend = a.breakX + Math.round((p.x - origin.x) / 5.15);
    return {
      slot: a.slot,
      depth: Math.max(-6, Math.min(32, a.depth + Math.round((origin.y - p.y) / scale))),
      breakX: Math.max(-26, -26 - a.x, Math.min(26, 26 - a.x, bend)),
    };
  }
  function endDrag() {
    pointer.current = null;
    setDrag(null);
  }
  const tracks = play.assignments.map((source) => {
    const a = drag?.slot === source.slot ? { ...source, ...drag } : source;
    const chosen = a.slot === selected,
      significant = a.read === 1 || a.task === "carry" || (play.unit === "defense" && a.slot === "M");
    const color = chosen
      ? "#ffd484"
      : significant
        ? "#b6f0d3"
        : play.unit === "defense" && a.task === "rush"
          ? "#c7dfc6"
          : "#a3c4af";
    const points = assignmentPath(a).map<FieldPoint>(([t, x, y]) => [t, sx(x), sy(y)]);
    const path = points.map(([, x, y], i) => (i ? "L" : "M") + x + " " + y).join(" ");
    const [, x, y] = points[points.length - 1];
    const moving = points.some(([, px, py]) => px !== points[0][1] || py !== points[0][2]);
    return { source, a, path, points, color, chosen, significant, x, y, moving };
  });
  const handle = tracks.find((track) => track.chosen);
  const active = handle?.source;
  const yardLines = Array.from(
    { length: Math.floor(far / 5) - Math.ceil(near / 5) + 1 },
    (_, i) => (Math.ceil(near / 5) + i) * 5,
  );
  return (
    <svg ref={svg} viewBox="0 0 320 214" className="cs-chalk" aria-label={(play.name || "New call") + " assignments"} role="group">
      <defs>
        <pattern id={id + "grass"} width="6" height="6" patternUnits="userSpaceOnUse">
          <path d="M1 1h1m2 3h1" stroke="#a6b8a8" opacity=".085" strokeWidth=".7" />
        </pattern>
        <radialGradient id={id + "field"} cx=".46" cy=".39" r=".76">
          <stop stopColor="#286452" />
          <stop offset=".76" stopColor="#19493d" />
          <stop offset="1" stopColor="#10312d" />
        </radialGradient>
        <pattern id={id + "stripe"} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(30)">
          <path d="M1 0v6" stroke="#f4e4b2" strokeWidth="2.2" opacity=".32" />
        </pattern>
      </defs>
      <rect width="320" height="214" rx="9" fill={"url(#" + id + "field)"} />
      <rect width="320" height="214" rx="9" fill={"url(#" + id + "grass)"} />
      <path d="M0 0H6V214H0ZM314 0H320V214H314Z" fill={"url(#" + id + "stripe)"} />
      <path d="M6 0V214 M314 0V214" stroke="#e2efce" strokeWidth="1.4" opacity=".66" />
      {yardLines.map((y) => (
        <g key={y}>
          {y % 10 === 0 && (
            <rect x="6" width="308" y={sy(y + 5)} height={scale * 5} fill="#b4d3ae" opacity=".055" />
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
            <g fontSize="7" fill="#e2efce" opacity=".76" fontWeight="bold" fontFamily="monospace">
              <text x="9" y={sy(y) - 3}>+{y}</text>
              <text x="311" textAnchor="end" y={sy(y) - 3}>+{y}</text>
            </g>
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
          .map(({ a, path, points, color, chosen, significant, x, y }) => (
            <g key={a.slot}>
              {(chosen || significant) && (
                <path d={path} stroke="#071f1e" strokeWidth="4.5" strokeLinejoin="round" opacity=".5" fill="none" />
              )}
              <path
                d={path}
                pathLength="1"
                className="cs-route-line"
                stroke={color}
                fill="none"
                strokeLinejoin="round"
                strokeLinecap="round"
                strokeWidth={chosen ? 2.5 : significant ? 2 : 1.45}
                opacity={chosen || significant ? 1 : 0.83}
              />
              {(!chosen || !onMove) && (
                <circle cx={x} cy={y} r="2.2" stroke={color} fill="#1d3730" strokeWidth="1.2" />
              )}
              {preview > 0 && (chosen || significant) && points.slice(1).map(([t, px, py]) => (
                <rect
                  key={t}
                  className="cs-trace-landmark"
                  x={px - 2}
                  y={py - 2}
                  width="4"
                  height="4"
                  transform={`rotate(45 ${px} ${py})`}
                  fill="#18352a"
                  stroke={color}
                  strokeWidth="1.2"
                />
              ))}
              {preview > 0 && <TraceRunner points={points} color={color} featured={chosen || significant} />}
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
            {chosen && (
              <circle className="cs-assignment-ring" cx={x} cy={y} r="7" stroke={color} fill="none" strokeWidth="1.25" />
            )}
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
      {handle && active && onMove && (
        <g key={active.slot} transform={`translate(${handle.x} ${handle.y})`}>
          <circle r="8" fill="#123127" opacity=".8" />
          <path d="M-4 0h8M0 -4v8" stroke="#ffdf92" strokeWidth="1.6" strokeLinecap="round" />
          <circle
            r="7"
            className="cs-route-grip"
            data-dragging={drag?.slot === active.slot}
            fill="#f7c76a"
            fillOpacity=".22"
            stroke="#ffdf92"
            strokeDasharray="2 2"
          />
          {drag && (
            <g transform={`translate(${Math.min(320 - handle.x - 90, Math.max(6 - handle.x, -42))} ${handle.y < 56 ? 26 : -34})`} pointerEvents="none">
              <rect width="84" height="17" rx="4" fill="#0c211e" stroke="#ffe0a2" />
              <text x="42" y="11.5" textAnchor="middle" fill="#ffe0a2" fontSize="8" fontFamily="monospace">
                {drag.depth} yd · {drag.breakX === 0 ? "straight" : Math.abs(drag.breakX) + (drag.breakX < 0 ? " left" : " right")}
              </text>
            </g>
          )}
          <circle
            aria-hidden="true"
            r="15"
            fill="transparent"
            style={{ touchAction: "none", cursor: drag ? "grabbing" : "grab" }}
            onPointerDown={(e) => {
              if (pointer.current || e.button > 0) return;
              pointer.current = { id: e.pointerId, slot: active.slot, x: e.clientX, y: e.clientY };
              setDrag({ slot: active.slot, depth: active.depth, breakX: active.breakX });
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              const point = dragTarget(e, active);
              if (point && (point.depth !== drag?.depth || point.breakX !== drag?.breakX)) setDrag(point);
            }}
            onPointerCancel={(e) => {
              if (pointer.current?.id === e.pointerId) endDrag();
            }}
            onLostPointerCapture={(e) => {
              if (pointer.current?.id === e.pointerId) endDrag();
            }}
            onPointerUp={(e) => {
              if (pointer.current?.id !== e.pointerId) return;
              const point = dragTarget(e, active);
              endDrag();
              if (point && (point.depth !== active.depth || point.breakX !== active.breakX)) {
                onMove(point.depth, point.breakX);
              }
            }}
          />
        </g>
      )}
    </svg>
  );
}
