import { useId } from "react";
import { CoreFieldPlate, CoreHull } from "./CoreFieldArt";
import { EnemyContact, FleetSymbols } from "./CoreFleetArt";
import { distance, stats } from "@/lib/nexus/core/engine";
import { CoreMunitions, CoreOrbitals, CoreWeaponEffects } from "./CoreWeaponEffects";
import type { CoreRun, CoreScenario } from "@/lib/nexus/core/types";

export function CoreArena({
  run,
  scenario,
  showcase = false,
}: {
  run: CoreRun;
  scenario: CoreScenario;
  showcase?: boolean;
}) {
  const id = useId().replace(/:/g, "");
  const v = stats(run, scenario);
  const danger = run.hp / v.maxHp < 0.3;
  const lastShot = run.projectiles[run.projectiles.length - 1];
  const target = (lastShot && run.enemies.find(enemy => enemy.id === lastShot.target && enemy.hp > 0))
    ?? run.enemies.reduce<(typeof run.enemies)[number] | undefined>((best, enemy) => {
      if (enemy.hp <= 0 || distance(enemy) > v.range) return best;
      if (!best) return enemy;
      if (run.targeting === "strongest") return enemy.hp > best.hp ? enemy : best;
      if (run.targeting === "fastest") return enemy.speed > best.speed ? enemy : best;
      return distance(enemy) < distance(best) ? enemy : best;
    }, undefined);
  const angle = target ? (Math.atan2(target.y, target.x) * 180) / Math.PI : -90;
  const bounds = (run.balanceVersion ?? 0) >= 5 ? 456 : 500;
  const recoil = run.effects.reduce((peak, effect) =>
    effect.kind === "shot" ? Math.max(peak, effect.life / effect.maxLife) : peak, 0);
  return (
    <svg
      viewBox={`${-bounds} ${-bounds} ${bounds * 2} ${bounds * 2}`}
      className={`nc-arena ${showcase ? "nc-arena-showcase" : ""}`}
      role="img"
      aria-label={
        showcase
          ? "A nexus core surrounded by approaching enemies"
          : `Battlefield: ${run.enemies.length} enemies approaching your central core. Hull ${Math.ceil(run.hp)} of ${v.maxHp}.`
      }
    >
      <CoreFieldPlate id={id} />
      <FleetSymbols prefix={id} />
      <circle
        r={v.range}
        fill="hsl(174 90% 65% / .025)"
        stroke="hsl(174 90% 65% / .3)"
        strokeDasharray="4 8"
      />
      {v.slow > 0 && (
        <circle
          r="165"
          fill="hsl(200 95% 70% / .035)"
          stroke="hsl(200 95% 70% / .3)"
          strokeDasharray="10 16"
        />
      )}
      <CoreOrbitals count={v.orbit} time={run.time} hitRadius={v.orbitHitRadius} />
      {target && <g transform={`translate(${target.x} ${target.y})`} aria-hidden="true" data-lock-on={target.id}>
        <path d="M-17-7v-8h8m18 0h8v8m0 14v8H9m-18 0h-8v-8" fill="none" stroke="#b1d3cf" strokeWidth="1.5" opacity=".7"
          transform={`scale(${Math.max(1, target.radius / 12)})`} />
      </g>}
      {run.enemies.map(enemy => <EnemyContact key={enemy.id} enemy={enemy} prefix={id} />)}
      <CoreMunitions run={run} />
      <CoreHull id={id} angle={angle} shield={run.shield / Math.max(1, v.maxShield)}
        danger={danger} overdrive={run.overdriveTime > 0} recoil={recoil} />
      <CoreWeaponEffects effects={run.effects} aim={angle} repulsorRadius={v.repulsorRadius} />
    </svg>
  );
}
