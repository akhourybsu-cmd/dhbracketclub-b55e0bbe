import { memo } from "react";
import type { FilmGame } from "./filmData";

// Scenery uses the same yard grid as the recording. Only the camera moves.
// Keep the two end zones fixed when the offense changes ends.
export const StadiumSurface = memo(function StadiumSurface({ game, id }: { game: FilmGame; id: string }) {
  return (
    <g aria-hidden="true">
      <defs>
        <pattern id={id + "turf"} width="10" height="53.3" patternUnits="userSpaceOnUse">
          <rect width="10" height="53.3" fill="#196043" />
          <rect width="5" height="53.3" fill="#216c4d" />
          <path d="M.1 0V53.3M9.9 0V53.3" stroke="#c2e3b7" strokeWidth=".12" opacity=".75" />
          <path d="M5 0V53.3" stroke="#badcbc" strokeWidth=".13" />
          {[1, 2, 3, 4, 6, 7, 8, 9].map((x) => (
            <path key={x} d={`M${x} 0v.86M${x} 22.9v.67M${x} 29.73v.67M${x} 52.44v.86`} stroke="#d8e8ce" strokeWidth=".15" />
          ))}
        </pattern>
        <pattern id={id + "grass"} width="3.91" height="3.6" patternUnits="userSpaceOnUse">
          <path d="M.2 .6h.18M1.2 .8h.23M3 .4h.3M1.9 1.4h.4M.6 2.3h.42M2.4 3h.4M3.5 1.9h.23M1.2 3.4h.26" stroke="#f0ffb1" strokeWidth=".13" opacity=".16" />
          <path d="M.3 1.3h.7M2.1 .4h.33M1.4 1.94h.46M3.2 2.7h.53M.13 3.17h.38M2.4 2.3h.2" stroke="#061c1c" strokeWidth=".17" opacity=".28" />
        </pattern>
        <pattern id={id + "end"} width="2" height="2" patternTransform="rotate(35)" patternUnits="userSpaceOnUse">
          <rect width=".68" height="2" fill="#fff4d9" opacity=".1" />
        </pattern>
        <radialGradient id={id + "lamps"} cx="52%" cy="47%" r="62%">
          <stop stopColor="#d0ed78" stopOpacity=".12" />
          <stop offset=".65" stopColor="#11372d" stopOpacity=".01" />
          <stop offset="1" stopColor="#001223" stopOpacity=".49" />
        </radialGradient>
        <linearGradient id={id + "visor"} x1="0%" y1="0%" x2="28%" y2="100%">
          <stop stopColor="#ffffed" stopOpacity=".62" />
          <stop offset=".36" stopColor="#ffffff" stopOpacity="0" />
          <stop offset="1" stopColor="#001022" stopOpacity=".48" />
        </linearGradient>
        <pattern id={id + "stands"} width="12" height="4" patternUnits="userSpaceOnUse">
          <rect width="12" height="4" fill="#0e1d29" />
          <path d="M0 .1H12M0 2.1H12" stroke="#213843" strokeWidth=".25" />
          <path d="M.5 1h1m2 0h1.5m1.2 0h1m1.7 0h2M1 3h2m1.1 0h1m2 0h1.9m1 0h1" stroke="#304753" strokeWidth=".88" strokeLinecap="round" />
          <path d="M.4 .7h1M3.4 .7h.8M9 1h1M2 3h.8m5 0h1M10 2.8h1" stroke="#dfcca0" strokeWidth=".47" opacity=".42" />
          <path d="M2 .7h.8M8 .7h.7M4.3 2.7h.8" stroke={game.home.color} strokeWidth=".68" />
        </pattern>
        <pattern id={id + "bench"} width="10" height="5" patternUnits="userSpaceOnUse">
          <rect x="1" y="1.2" width="6.4" height="1.15" rx=".25" fill="#081625" />
          <path d="M1 1H7.5M1 1.7H7.5" stroke="#a9b8ae" strokeWidth=".4" />
          <rect x="8" y=".6" width="1.5" height="1.43" rx=".2" fill="#eb743b" />
          <path d="M8 .65h1.5" stroke="#ffddab" strokeWidth=".28" />
          <path d="M.7 3h.82m.84 .6h.7m1.7-.5h.75m.9 0h.75m1.9 .5h.78" stroke="#102322" strokeWidth="1.26" strokeLinecap="round" />
          <path d="M.8 2.8h.6m1.1 .6h.5m1.9-.5h.46m1.17 0h.53m2.11 .5h.51" stroke="#dddac4" strokeWidth=".71" strokeLinecap="round" />
        </pattern>
      </defs>
      <rect x="-80" y="-70" width="260" height="195" fill={`url(#${id}stands)`} />
      <rect x="-14" y="-8.7" width="128" height="70.7" rx="3.3" fill="#142c32" stroke="#617068" strokeWidth=".55" />
      <rect x="-11" y="-1" width="122" height="55.3" fill="#306555" />
      <rect width="100" height="53.3" fill={`url(#${id}turf)`} />
      <rect width="100" height="53.3" fill={`url(#${id}grass)`} />
      <rect width="100" height="53.3" fill={`url(#${id}lamps)`} />
      {(["home", "away"] as const).map((side, i) => (
        <g key={side}>
          <g transform={`translate(${i ? 105 : -5} 26.65) rotate(${i ? 90 : -90})`}>
            <rect x="-26.65" y="-5" width="53.3" height="10" fill={game[side].color} />
            <rect x="-26.65" y="-5" width="53.3" height="10" fill="#09141a" opacity=".39" />
            <rect x="-26.65" y="-5" width="53.3" height="10" fill={`url(#${id}end)`} />
            <path d="M-26 -4h52M-26 4h52" stroke="#fff1c5" strokeWidth=".21" opacity=".7" />
            <path d="M-22 -2v4m2-4v4m2-4v4M22 -2v4m-2-4v4m-2-4v4" stroke="#fff1c5" strokeWidth=".81" opacity=".57" />
            <text y="2.21" textAnchor="middle" fill="#fff5db" stroke="#09141a" strokeWidth=".36" paintOrder="stroke" fontFamily="Impact, sans-serif" fontSize="6.4" fontWeight="900" letterSpacing="1.2">
              {game[side].abbreviation}
            </text>
            <path d="M-3.08 -5h6.16M0-5v-2" stroke="#ffc766" strokeWidth=".26" />
            <path d="M-3.08 -5v-1.7M3.08 -5v-1.7" stroke="#ffe79c" strokeWidth=".53" strokeLinecap="round" />
          </g>
          <g transform={i ? "translate(0 -7.2)" : "translate(0 60.5) scale(1 -1)"}>
            <rect x="20" width="60" height="4.7" fill={game[side].color} opacity=".61" />
            <rect x="20" width="60" height="4.7" fill={`url(#${id}bench)`} />
            <path d="M-5 5.7H105" stroke="#c9d6bf" strokeWidth=".16" strokeDasharray="2 1" />
            <path d="M-4 1.15H16M84 1.15H104" stroke="#ffdea3" opacity=".78" strokeWidth=".53" strokeDasharray="1 .3" />
          </g>
        </g>
      ))}
      <rect x="-10" width="120" height="53.3" fill="none" stroke="#f5f2d8" strokeWidth=".52" />
      {[0, 100].map((x) => (
        <g key={x}>
          <path d={`M${x} 0v53.3`} stroke="#f5efd1" strokeWidth=".44" />
          {[0, 53.3].map((y) => (
            <rect key={y} x={x - 0.33} y={y - 0.49} width=".66" height=".98" fill="#ff8243" />
          ))}
        </g>
      ))}
      {[10, 20, 30, 40, 50, 60, 70, 80, 90].map((x) => (
        <g key={x} fill="#e2ead4" opacity=".86" fontFamily="monospace" fontWeight="900" textAnchor="middle" fontSize="3.1">
          {[0, 1].map((top) => (
            <g key={top} transform={`translate(${x} ${top ? 5.8 : 47.5}) rotate(${top ? 180 : 0})`}>
              <text y="1" letterSpacing=".36">{Math.min(x, 100 - x)}</text>
              {x !== 50 && <path transform={`scale(${(x < 50 ? -1 : 1) * (top ? -1 : 1)} 1)`} d="M2.5 -.58 3.6 0l-1.1 .58Z" />}
            </g>
          ))}
        </g>
      ))}
      <g transform="translate(50 26.65)" opacity=".64">
        <path d="M-7 -5.1H7V.4Q7 4 0 6.2Q-7 4 -7 .4Z" fill={game.home.color} stroke="#f9dfa7" strokeWidth=".4" />
        <path d="M-6.2 -4.35H6.2V.4Q6.2 3.5 0 5.4Q-6.2 3.5 -6.2 .4Z" fill="#081a24" opacity=".62" />
        <g stroke="#ffebc2" fill="none" strokeWidth=".72">
          {game.home.fieldMark === "stripes" ? (
            <path d="m-5 -2 3 3m0-3 3 3m0-3 3 3" />
          ) : game.home.fieldMark === "chevrons" ? (
            <path d="m-4 -2 2 2-2 2m3-4 2 2-2 2m3-4 2 2-2 2" />
          ) : (
            <text textAnchor="middle" y=".84" stroke="none" fill="#fff1d2" fontSize="3.25" fontWeight="900" fontStyle="italic">
              {game.home.abbreviation}
            </text>
          )}
        </g>
      </g>
    </g>
  );
});
