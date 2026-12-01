import { useId } from "react";
import { useLeagueCrest, jerseyInk } from "@/lib/callSheet/crest";

export type CrestSymbol = "shield" | "bolt" | "star" | "wing" | "mountain" | "anchor";
export type CrestFrame = "shield" | "round" | "diamond";
export type CrestPattern = "solid" | "stripe" | "chevron";
export type HelmetStripe = "single" | "double" | "none";

export interface FranchiseAppearance {
  abbr: string;
  color: string;
  awayColor?: string;
  crest?: string;
  crestFrame?: string;
  crestPattern?: string;
  helmetStripe?: string;
  crestPath?: string | null;
  numberStyle?: string;
  fieldMark?: string;
}

const silhouettes: Record<CrestSymbol, string> = {
  shield: "M19 17h26v8l-13 9-13-9zm5 4v2l8 6 8-6v-2l-8 5z",
  bolt: "M32 12h12l-9 10h9L22 37l6-12h-9z",
  star: "M32 12l4.5 7.5 9 1-6.5 6 1.5 8.5-8.5-4-8.5 4 1.5-8.5-6.5-6 9-1z",
  wing: "M12 15l37 4-9 5-17-4 14 6-7 4-10-7 7 9-4 3z",
  mountain: "M13 32l13-17 5 7 6-12 16 22zm12-11-5 7 6-3 4 1zm12-4-4 9 5-3 6 4z",
  anchor:
    "M30 20a5 5 0 1 1 4 0v7h4v3h-4v2c4-1 6-3 8-6l-3-1 8-3-1 9-2-2c-3 5-7 8-12 10-5-2-9-5-12-10l-2 2-1-9 8 3-3 1c2 3 4 5 8 6v-2h-4v-3h4zm2-6a2 2 0 1 0 0 4 2 2 0 0 0 0-4z",
};

const frames: Record<CrestFrame, string> = {
  shield: "M5 7 32 3l27 4v22c0 15-11 23-27 32C16 52 5 44 5 29z",
  round: "M32 3a29 29 0 1 1 0 58 29 29 0 1 1 0-58z",
  diamond: "M32 2 61 32 32 62 3 32z",
};

function UploadedMark({ team, size, path }: { team: FranchiseAppearance; size: number; path: string }) {
  const image = useLeagueCrest(path, size);
  return image.data ? (
    <img src={image.data} width={size} height={size} className="csf-franchise-mark" alt="" />
  ) : (
    <PaintedMark team={team} size={size} />
  );
}

export function FranchiseMark({ team, size = 48 }: { team: FranchiseAppearance; size?: number }) {
  return team.crestPath ? (
    <UploadedMark team={team} size={size} path={team.crestPath} />
  ) : (
    <PaintedMark team={team} size={size} />
  );
}

function PaintedMark({ team, size = 48 }: { team: FranchiseAppearance; size?: number }) {
  const uid = useId().replace(/:/g, "");
  const shape = frames[team.crestFrame as CrestFrame] ?? frames.shield;
  const symbol = silhouettes[team.crest as CrestSymbol] ?? silhouettes.shield;
  const ink = jerseyInk(team.color);
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className="csf-franchise-mark"
    >
      <defs>
        <clipPath id={uid}>
          <path d={shape} />
        </clipPath>
      </defs>
      <path d={shape} fill={team.color} stroke="#161b21" strokeWidth="3" />
      <g clipPath={"url(#" + uid + ")"}>
        {team.crestPattern === "stripe" && <path d="M-5 55 41 0h14L8 65z" fill={ink} opacity=".22" />}
        {team.crestPattern === "chevron" && (
          <path d="m0 30 32-14 32 14v8L32 24 0 38z" fill={ink} opacity=".22" />
        )}
        <path d={symbol} fill={ink} fillRule="evenodd" />
        <text
          x="32"
          y="49"
          textAnchor="middle"
          fill={ink}
          fontSize="12"
          fontWeight="900"
          fontFamily="system-ui,sans-serif"
          letterSpacing=".3"
        >
          {team.abbr.slice(0, 4)}
        </text>
      </g>
      <path fill="none" d={shape} stroke={ink} opacity=".8" strokeWidth="1.3" />
    </svg>
  );
}

export function UniformSample({ team, away = false }: { team: FranchiseAppearance; away?: boolean }) {
  const color = (away ? team.awayColor : team.color) ?? "#fff";
  const ink = jerseyInk(color);
  return (
    <svg
      viewBox="0 0 110 62"
      className="csf-uniform"
      aria-label={away ? "Away uniform" : "Home uniform"}
      role="img"
    >
      <path
        d="m54 13 12-7q7 7 14 0l12 7 14 7-8 14-8-4v27H56V30l-9 4-7-14z"
        fill={color}
        stroke="#161b21"
        strokeWidth="2"
      />
      <path d="m66 7 7 8 7-8M48 22l10-6m39 6-9-6" fill="none" stroke={ink} strokeWidth="2" />
      <text
        x="73"
        y="43"
        fill={ink}
        textAnchor="middle"
        fontFamily={team.numberStyle === "slab" ? "Georgia,serif" : "system-ui"}
        stroke={ink}
        strokeWidth={team.numberStyle === "outline" ? 1.2 : 0}
        fillOpacity={team.numberStyle === "outline" ? 0 : 1}
        fontWeight="900"
        fontSize="23"
      >
        12
      </text>
      <path
        d="M7 40C2 23 10 13 23 13c12 0 20 8 21 19H30l4 7-8 7z"
        fill={color}
        stroke="#161b21"
        strokeWidth="2"
      />
      {team.helmetStripe !== "none" && (
        <path
          d="M16 15c8 0 14 7 16 15"
          stroke={ink}
          strokeWidth={team.helmetStripe === "double" ? 4.5 : 2}
          fill="none"
        />
      )}
      {team.helmetStripe === "double" && (
        <path d="M16 15c8 0 14 7 16 15" stroke={color} strokeWidth="1.5" fill="none" />
      )}
      <path d="m31 34 11 9 4-1-1-8m-14 3 10 2" stroke="#86909d" strokeWidth="2" fill="none" />
    </svg>
  );
}

// A side-on equipment plate for the matchup program. The shell, stripe and
// initials come from the franchise's kit, even when two teams share a color.
export function FranchiseHelmet({
  team,
  away = false,
  faceLeft = false,
}: {
  team: FranchiseAppearance;
  away?: boolean;
  faceLeft?: boolean;
}) {
  const id = useId().replace(/:/g, "");
  const fill = away ? team.awayColor || team.color : team.color;
  const ink = jerseyInk(fill);
  const shape =
    "M16 71C8 52 11 32 25 20 39 7 62 4 81 10c20 5 33 19 37 38l-12 6-18-1-7 9 4 16-11 14-28-3-12-12z";
  return (
    <svg viewBox="0 0 146 104" focusable="false" aria-hidden="true" className="csf-helmet-plate">
      <defs>
        <linearGradient id={id + "-gloss"} x1="0" y1="0" x2=".32" y2="1" gradientUnits="objectBoundingBox">
          <stop stopColor="white" stopOpacity=".44" />
          <stop offset=".32" stopColor="white" stopOpacity=".04" />
          <stop offset=".62" stopColor="#000" stopOpacity=".04" />
          <stop offset="1" stopColor="#07110b" stopOpacity=".49" />
        </linearGradient>
        <clipPath id={id + "-shape"}>
          <path d={shape} />
        </clipPath>
      </defs>
      <g transform={faceLeft ? "translate(146 0) scale(-1 1)" : undefined}>
        <path d="M71 71q7 13 22 12l7-7-7-24-19-2z" fill="#151b19" stroke="#89988b" strokeWidth="2" />
        <path d={shape} fill={fill} stroke="#101814" strokeWidth="2.3" />
        <g clipPath={"url(#" + id + "-shape)"}>
          {team.helmetStripe !== "none" && (
            <path
              d="M42 4q42-8 67 45"
              fill="none"
              stroke={ink}
              strokeWidth={team.helmetStripe === "double" ? 8 : 5}
            />
          )}
          {team.helmetStripe === "double" && (
            <path d="M42 4q42-8 67 45" fill="none" stroke={fill} strokeWidth="3" />
          )}
          <path d={shape} fill={"url(#" + id + "-gloss)"} />
          <path d="M17 56q-1-26 22-37" fill="none" stroke="#fff" opacity=".48" strokeWidth="1.4" />
          <path d="M18 73q23 15 52 16" fill="none" stroke="#fff" opacity=".3" strokeWidth="1.5" />
        </g>
        <path d="M78 41l6-4m0 9 5-4" stroke="#151b19" strokeWidth="3" strokeLinecap="round" />
        <circle cx="66" cy="73" r="5" fill="#131d19" stroke="#a5ae9f" strokeWidth="1.3" />
        <g stroke="#17201b" strokeWidth="6" fill="none" strokeLinejoin="round" strokeLinecap="round">
          <path d="m79 67 37 5 20-2-3 14-32 3-22-8m23-24 23 5 11 10m-19-11-3 25" />
        </g>
        <g stroke="#b5beb3" strokeWidth="2.6" fill="none" strokeLinejoin="round" strokeLinecap="round">
          <path d="m79 67 37 5 20-2-3 14-32 3-22-8m23-24 23 5 11 10m-19-11-3 25" />
        </g>
        <circle cx="79" cy="67" r="3.6" fill="#d8d7c6" stroke="#424b41" strokeWidth="1.4" />
        <text
          x="49"
          y="54"
          textAnchor="middle"
          transform={faceLeft ? "translate(98 0) scale(-1 1)" : undefined}
          fontFamily="system-ui,sans-serif"
          fontStyle="italic"
          fontWeight="900"
          fontSize="14"
          letterSpacing="-1"
          fill={ink}
        >
          {team.abbr.slice(0, 4)}
        </text>
      </g>
    </svg>
  );
}
