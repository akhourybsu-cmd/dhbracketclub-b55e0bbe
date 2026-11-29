import { useReducedMotion } from "framer-motion";
import type { CoreEffect, CoreRun } from "@/lib/nexus/core/types";
import { SYSTEMS } from "@/lib/nexus/core/systems";

const degrees = (y: number, x: number) => Math.atan2(y, x) * 180 / Math.PI;

export function CoreOrbitals({ count, time, hitRadius }: { count: number; time: number; hitRadius: number }) {
  if (!count) return null;
  return <g aria-hidden="true" data-weapon-layer="orbit" fill="none">
    <circle r={SYSTEMS.orbitalRadius} stroke="#ab88e2" opacity=".25" strokeDasharray="3 9" />
    {Array.from({ length: count }, (_, i) => {
      const angle = time * 1.8 + i * Math.PI * 2 / count;
      const x = Math.cos(angle) * SYSTEMS.orbitalRadius;
      const y = Math.sin(angle) * SYSTEMS.orbitalRadius;
      return <g key={i} transform={`translate(${x} ${y}) rotate(${angle * 180 / Math.PI})`}>
        <circle r={hitRadius} fill="#aa72ee" fillOpacity=".06" />
        <path d="M-8-12 0-8 9-18 7 2 0 15-5 4Z" fill="#332441" stroke="#b498d4" strokeWidth="2.4" />
        <path d="M-1-5 6-12 3 2 0 7-2 1Z" fill="#f2d5ff" />
      </g>;
    })}
  </g>;
}

export function CoreMunitions({ run }: { run: CoreRun }) {
  const reduced = useReducedMotion();
  const targets = run.projectiles.length ? new Map(run.enemies.map(enemy => [enemy.id, enemy])) : undefined;
  return <g aria-hidden="true" pointerEvents="none">
    {run.shells?.map(shell => (
      <g key={shell.id} data-munition="mortar" transform={`translate(${shell.x} ${shell.y})`} fill="none" stroke="#f6a770">
        <circle r={shell.radius} fill="#ae6227" fillOpacity=".055" strokeOpacity=".57" strokeWidth="2" strokeDasharray="13 8 3 8" />
        <circle r={reduced ? 12 : Math.min(shell.radius, 9 + shell.delay * 36)} strokeWidth="2" />
        <path d="M-17 0h9m16 0h9M0-17v9m0 16v9" strokeWidth="3" />
      </g>
    ))}
    {run.projectiles.map(shot => {
      const target = targets?.get(shot.target);
      const angle = target ? degrees(target.y - shot.y, target.x - shot.x) : degrees(shot.y, shot.x);
      const color = shot.critical ? "#ffd37f" : "#78ecdf";
      return <g key={shot.id} data-munition={shot.critical ? "critical" : "pulse"}
        transform={`translate(${shot.x} ${shot.y}) rotate(${angle})`}>
        {!reduced && <path d="M-28 0-5-3 0 0-5 3Z" fill={color} opacity=".43" />}
        <path d={shot.critical ? "M-13 0-4-6 5 0-4 6Z" : "M-10 0-4-3.5 4 0-4 3.5Z"} fill={color} />
        <path d="M-4 0h5" stroke="#f5fffc" strokeWidth="2.8" strokeLinecap="round" />
      </g>;
    })}
  </g>;
}

function ArcStrike({ effect }: { effect: CoreEffect }) {
  const x = effect.fromX ?? 0, y = effect.fromY ?? 0;
  const dx = effect.x - x, dy = effect.y - y;
  const length = Math.max(1, Math.hypot(dx, dy));
  const offset = Math.min(10, length * .12) * (effect.id % 2 ? 1 : -1);
  const sx = -dy / length * offset, sy = dx / length * offset;
  const path = `M${x} ${y}L${x + dx * .32 + sx} ${y + dy * .32 + sy} ${x + dx * .57 - sx} ${y + dy * .57 - sy} ${effect.x} ${effect.y}`;
  return <g data-shot="arc" fill="none" strokeLinejoin="round">
    <path d={path} stroke="#9368d8" strokeWidth="7" />
    <path d={path} stroke="#f2e1ff" strokeWidth="2.6" />
  </g>;
}

function Impact({ effect: e, reduced, aim, repulsorRadius }: {
  effect: CoreEffect; reduced: boolean; aim: number; repulsorRadius: number;
}) {
  const life = Math.max(0, Math.min(1, e.life / e.maxLife));
  const progress = reduced ? .68 : 1 - life;
  const center = `translate(${e.x} ${e.y})`;
  const alpha = reduced ? .85 : .18 + life * .82;
  const angle = degrees(e.y, e.x);
  // Keep rays clear of the hull artwork. The endpoint always comes from the engine.
  const length = Math.hypot(e.x, e.y);
  const muzzle = length > 0 ? Math.min(34, length) / length : 0;
  const ray = { x1: e.x * muzzle, y1: e.y * muzzle, x2: e.x, y2: e.y };
  switch (e.kind) {
    case "repulsor": {
      const reach = e.value ?? repulsorRadius;
      return <g className="nc-repulsor-shot" data-shot="repulsor" stroke="#6cebd2" fill="none" opacity={alpha}>
        {!reduced && <circle className="nc-repulsor-sweep" r={43 + (reach - 43) * progress}
          strokeWidth={2 + life * 4} />}
        <circle r={reach} strokeWidth="3" strokeDasharray="19 11 3 11" />
        {[0, 90, 180, 270].map(a => <path key={a} d="M-6 6 0 0 6 6" transform={`rotate(${a}) translate(0 ${-reach})`} strokeWidth="3" />)}
      </g>;
    }
    case "finisher":
      return <g data-shot="finisher" fill="none" stroke="#ffd791" opacity={alpha}>
        <line {...ray} strokeWidth="3" strokeDasharray="17 9" />
        <g transform={center} strokeWidth="3">
          <path d="M-13-4v-9h9 M4-13h9v9 M13 4v9H4 M-4 13h-9V4" />
          <path d="M0-5 5 0 0 5-5 0Z" fill="#fff1c5" stroke="none" />
        </g>
      </g>;
    case "laser":
      return <g data-shot="laser" opacity={alpha} strokeLinecap="round">
        <line {...ray} stroke="#e75b94" strokeWidth={5 + Math.min(e.value ?? 0, 4)} opacity=".65" />
        <line {...ray} stroke="#ffdfec" strokeWidth="2.6" />
        <path d="M-9-2-3-5 0-11 3-5 9-2 2 3 0 10-3 3Z" transform={center} fill="#ffbcd7" />
      </g>;
    case "venom":
      return <g data-shot="venom" opacity={alpha}>
        <line {...ray} stroke="#9ed975" strokeWidth="4" strokeDasharray="2 13" strokeLinecap="round" />
        <g transform={center} fill="#c8eea7" stroke="#426e32" strokeWidth="1.5">
          <circle cx="-6" cy="0" r="4.4" /><circle cx="4" cy="-5" r="3.8" /><circle cx="5" cy="5" r="3" />
        </g>
      </g>;
    case "rail":
      return <g data-shot="rail" opacity={alpha}>
        <line {...ray} stroke="#c8874b" strokeWidth="8" strokeOpacity=".65" />
        <line {...ray} stroke="#fff2c3" strokeWidth="2.8" />
        <path d="M-16-5 0 0-16 5-10 0Z" transform={`${center} rotate(${angle})`} fill="#ffd389" />
      </g>;
    case "arc":
      return <g opacity={alpha}><ArcStrike effect={e} /></g>;
    case "flak": {
      const radius = e.value ?? 48;
      const outer = reduced ? radius : radius * (.25 + .75 * progress);
      return <g data-shot="flak" transform={center} opacity={alpha} fill="#ccf1ff">
        <path d="M-7 0-2-2 0-8 3-2 8 0 2 3 0 8-2 2Z" />
        {[0, 60, 120, 180, 240, 300].map(a => <path key={a}
          transform={`rotate(${a}) translate(${outer} 0)`} d="M-10-2 0 0-7 3Z" />)}
      </g>;
    }
    case "mortar": {
      const radius = e.value ?? 85;
      return <g data-shot="mortar" transform={center} fill="none" opacity={alpha}>
        <circle r={radius * (.18 + .82 * progress)} fill="#d99055" fillOpacity=".1" stroke="#f2a771" strokeWidth="4.5" />
        <circle r={radius * (.1 + .55 * progress)} stroke="#ffdb96" strokeWidth="3" strokeDasharray="14 10 4 14" />
      </g>;
    }
    case "nova":
      return <g data-shot="nova" fill="none" opacity={alpha}>
        <circle r={SYSTEMS.novaRange * (reduced ? 1 : .1 + .9 * progress)} stroke="#9aede2" strokeWidth="5" />
        {!reduced && <circle r={SYSTEMS.novaRange * (.06 + .82 * progress)} stroke="#76accb" strokeWidth="2.5" strokeDasharray="24 13" />}
      </g>;
    case "shot":
      return reduced ? null : <path data-shot="shot" d="M48-4 55-2 68 0 55 2 48 4Z"
        transform={`rotate(${aim})`} fill="#d6ffed" opacity={alpha} />;
    case "kill":
      return <g data-shot="kill" transform={center} opacity={alpha}>
        {!reduced && <path d="M-11-8-6-5m15-4-5 5m-12 11 4-4m10 4-4-3" stroke="#d5a26a"
          strokeWidth="2" transform={`scale(${1 + progress})`} />}
        <text y={-19 - (reduced ? 0 : progress * 13)} textAnchor="middle" fontSize="16" fontWeight="700"
          fill="#ffe0a3" stroke="#20242d" strokeWidth="3" paintOrder="stroke">+{e.value}</text>
      </g>;
    case "breach":
      return <path data-shot="breach" transform={`${center} rotate(${angle})`} opacity={alpha}
        d="M7-10-3 0 7 10m8-18L7 0l8 8" stroke={e.value === 0 ? "#91ddf3" : "#ffa398"} strokeWidth="3.6" fill="none" />;
    case "hit":
      return <path data-shot="hit" transform={center} opacity={alpha} d="M-7 0-2-2 0-7 2-2 7 0 2 2 0 7-2 2Z" fill="#d9fcf3" />;
  }
}

export function CoreWeaponEffects({ effects, aim, repulsorRadius }: { effects: CoreEffect[]; aim: number; repulsorRadius: number }) {
  const reduced = Boolean(useReducedMotion());
  return <g aria-hidden="true" pointerEvents="none">
    {effects.map(effect => <Impact key={effect.id} effect={effect} reduced={reduced} aim={aim} repulsorRadius={repulsorRadius} />)}
  </g>;
}
