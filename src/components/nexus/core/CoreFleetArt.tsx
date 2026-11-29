import { memo } from "react";
import { ENEMIES } from "@/lib/nexus/core/catalog";
import type { CoreEnemy, EnemyType } from "@/lib/nexus/core/types";

// Each hull faces left in its local coordinate system. The battlefield and
// the field guide share the same cut, armor plates and running lights.
const fleet: Record<EnemyType, { hull: string; plates: string; lights: string }> = {
  drone: {
    hull: "M-16 0-5-11 5-10 13-5 9 0 13 5 5 10-5 11Z",
    plates: "M-12 0 0-7 8-5 1-1ZM-5 8 2 3 9 5 2 8Z",
    lights: "M-7 0-1-3 2 0-1 3Z",
  },
  runner: {
    hull: "M-18 0 14-12 7-3 15 0 7 3 14 12Z",
    plates: "M-13 0 10-8 2-2ZM-11 1 9 7 5 3Z",
    lights: "M-9 0 4-2 2 0 4 2Z",
  },
  swarm: {
    hull: "M-12 0-6-4 0-13 4-6 12-7 8 0 12 7 4 6 0 13-6 4Z",
    plates: "M-7-2-1-10 1-4ZM-7 2-1 10 1 4Z",
    lights: "M-7 0 1-3 4 0 1 3Z",
  },
  tank: {
    hull: "M-13-6-10-13 12-13 16-7 16 7 12 13-10 13-13 6-17 3-17-3Z",
    plates: "M-10-10H10L13-5H-11ZM-11 5H13L10 10H-10Z",
    lights: "M-10-2H3V2H-10ZM8-3h3v6H8Z",
  },
  splitter: {
    hull: "M-17-2-5-13 3-11 1-5 13-11 11-2 6 0 11 2 13 11 1 5 3 11-5 13-17 2-9 0Z",
    plates: "M-13-3-4-10-2-7-8-2ZM-13 3-4 10-2 7-8 2Z",
    lights: "M-9-2-3-7-5-2ZM-9 2-3 7-5 2Z",
  },
  boss: {
    hull: "M-18 0-11-6-15-11-5-15 4-12 13-14 16-8 10-4 16-3 16 3 10 4 16 8 13 14 4 12-5 15-15 11-11 6Z",
    plates: "M-12-10-4-12 4-9 12-10 10-6-4-5ZM-12 10-4 12 4 9 12 10 10 6-4 5Z",
    lights: "M-10 0-4-4 3 0-4 4ZM6-2h7v4H6Z",
  },
};

function HullArt({ kind }: { kind: EnemyType }) {
  const model = fleet[kind];
  return <>
    <path d={model.hull} fill="#172432" stroke="currentColor" strokeWidth="2.1" strokeLinejoin="round" />
    <path d={model.plates} fill="currentColor" opacity=".78" />
    <path d={model.lights} fill="#fff5d6" />
  </>;
}

export const FleetSymbols = memo(function FleetSymbols({ prefix }: { prefix: string }) {
  return <defs>{(Object.keys(fleet) as EnemyType[]).map(kind =>
    <symbol key={kind} id={prefix + kind} viewBox="-20 -20 40 40">
      <HullArt kind={kind} />
    </symbol>)}</defs>;
});

export function EnemyPortrait({ kind }: { kind: EnemyType }) {
  return <svg viewBox="-22 -22 44 44" width="44" height="44" aria-hidden="true" style={{ color: ENEMIES[kind].color }}>
    <g transform="rotate(34)"><HullArt kind={kind} /></g>
  </svg>;
}

export function EnemyContact({ enemy, prefix }: { enemy: CoreEnemy; prefix: string }) {
  const { x, y, radius, kind, hp, maxHp } = enemy;
  const size = Math.max(24, radius * 2.3 + 10);
  const half = size / 2;
  return <g transform={`translate(${x} ${y})`} color={ENEMIES[kind].color} data-contact={kind} aria-hidden="true">
    <g className="nc-contact-glyph">
      {(enemy.venomTime || 0) > 0 && <circle r={half + 2} fill="#a5ec4b" fillOpacity=".08" stroke="#a5ec4b" strokeDasharray="3 5" strokeWidth="2" />}
      <g transform={`rotate(${Math.atan2(y, x) * 180 / Math.PI})`}>
        {(kind === "runner" || kind === "drone") && <path d={`M${half * .47} ${-size * .12}l${size * .36} ${size * .07}-${size * .36} ${size * .05}Z`} fill="currentColor" opacity=".57" />}
        <use href={`#${prefix}${kind}`} x={-half} y={-half} width={size} height={size} />
      </g>
      {hp < maxHp && <g transform={`translate(${-half} ${-half - 5})`}>
        <rect width={size} height="3.2" rx="1.6" fill="#283342" />
        <rect width={size * Math.max(0, hp / maxHp)} height="3.2" rx="1.6" fill="currentColor" />
      </g>}
    </g>
  </g>;
}
