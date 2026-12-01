import { useId, useRef, useState, type PointerEvent } from "react";
import { assignmentPath, type Assignment, type Play } from "../../../supabase/functions/_shared/call-sheet/book";

const sx = (x: number) => 160 + x * 5.35;
interface Props {
  play: Play;
  selected?: string;
  onSelect?: (slot: string) => void;
  onMove?: (depth: number, bend: number) => void;
  preview?: number;
}
export function PlayDiagram({ play, selected, onSelect, onMove, preview = 0 }: Props) {
  const id = useId().replace(/:/g, "");
  const svg = useRef<SVGSVGElement>(null);
  const near = Math.min(-10, ...play.assignments.map((a) => a.y + a.depth));
  const far = Math.max(40, ...play.assignments.map((a) => a.y + a.depth));
  const scale = 187 / (far - near);
  const sy = (y: number) => 204 - (y - near) * scale;
  const [drag, setDrag] = useState<Pick<Assignment, "slot" | "depth" | "breakX"> | null>(null);
  const active = play.assignments.find((a) => a.slot === selected);
  function pointAt(e: PointerEvent<SVGCircleElement>, a: Assignment) {
    if (!svg.current) return null;
    const matrix = svg.current.getScreenCTM();
    if (!matrix) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse());
    const x = Math.max(-26, Math.min(26, Math.round((p.x - 160) / 5.35)));
    const y = Math.round(near + (204 - p.y) / scale);
    return {
      slot: a.slot,
      depth: Math.max(-6, Math.min(32, y - a.y)),
      breakX: Math.max(-26, Math.min(26, x - a.x)),
    };
  }
  return (
    <svg ref={svg} viewBox="0 0 320 224" className="cs-chalk" aria-label={play.name + " assignments"} role="group">
      <defs>
        <pattern id={id + "t"} width="12" height="12" patternUnits="userSpaceOnUse">
          <path d="M0 12H12 M12 0V12" stroke="#c2d9c8" opacity=".09" />
        </pattern>
      </defs>
      <rect width="320" height="224" rx="10" fill="#173b34" />
      <rect width="320" height="224" rx="10" fill={"url(#" + id + "t)"} />
      {[0, 5, 10, 15, 20, 25, 30, 35, 40].map((y) => (
        <g key={y} opacity={y % 10 === 0 ? 0.5 : 0.25}>
          <path d={"M8 " + sy(y) + "H312"} stroke="#a3c7b2" strokeDasharray={y % 10 === 0 ? undefined : "2 7"} />
        </g>
      ))}
      <path d={`M8 ${sy(0)}H312`} stroke="#caa55c" strokeDasharray="5 3" />
      <text x="9" y="212" fill="#acccbd" fontSize="8" letterSpacing="1.2">
        LINE OF SCRIMMAGE
      </text>
      <g key={preview} className={preview > 0 ? "cs-drawing" : ""}>
        {play.assignments.map((source) => {
          const a = drag?.slot === source.slot ? { ...source, ...drag } : source;
          const chosen = a.slot === selected,
            color = chosen ? "#ffce74" : a.read === 1 ? "#f5e5b5" : "#a6c9b8";
          const startX = sx(a.x),
            startY = sy(a.y);
          const path = assignmentPath(a)
            .map(([, x, y], i) => (i === 0 ? "M" : "L") + sx(x) + " " + sy(y))
            .join(" ");
          return (
            <g key={a.slot}>
              {(a.depth !== 0 || a.breakX !== 0) && (
                <path
                  d={path}
                  stroke={color}
                  fill="none"
                  strokeWidth={chosen ? 2.6 : 1.5}
                  opacity={chosen ? 1 : 0.72}
                  className="cs-route-line"
                />
              )}
              <g onClick={() => onSelect?.(a.slot)} style={{ cursor: onSelect ? "pointer" : undefined }}>
                <title>{a.slot + " · " + a.task}</title>
                <circle
                  cx={startX}
                  cy={startY}
                  r={chosen ? 7 : 5.1}
                  fill={chosen ? "#f3c574" : "#e6f3dc"}
                  stroke="#14352e"
                />
                {(!["LT", "LG", "C", "RG", "RT", "T", "N"].includes(a.slot) || chosen) && (
                  <text
                    x={startX}
                    y={startY - 8}
                    textAnchor="middle"
                    fill="#f4f5d7"
                    fontSize="8"
                    paintOrder="stroke"
                    stroke="#173b34"
                    strokeWidth="2"
                  >
                    {a.slot}
                  </text>
                )}
              </g>
            </g>
          );
        })}
      </g>
      {active && onMove && (
        <circle
          aria-hidden="true"
          cx={sx(active.x + (drag?.breakX ?? active.breakX))}
          cy={sy(active.y + (drag?.depth ?? active.depth))}
          r="8"
          fill="#f4cf83"
          fillOpacity=".35"
          stroke="#ffe5a1"
          strokeDasharray="2 2"
          style={{ touchAction: "none", cursor: "grab" }}
          onPointerDown={(e) => {
            setDrag({ slot: active.slot, depth: active.depth, breakX: active.breakX });
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerCancel={() => setDrag(null)}
          onPointerMove={(e) => {
            if (drag?.slot === active.slot) {
              const point = pointAt(e, active);
              if (point) setDrag(point);
            }
          }}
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
