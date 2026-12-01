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
