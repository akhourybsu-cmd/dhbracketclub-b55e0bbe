import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { CoreMunitions, CoreOrbitals, CoreWeaponEffects } from "@/components/nexus/core/CoreWeaponEffects";
import { createRun } from "@/lib/nexus/core/engine";
import { ENDLESS } from "@/lib/nexus/core/catalog";
import type { CoreEffect, CoreEnemy } from "@/lib/nexus/core/types";
import { SYSTEMS } from "@/lib/nexus/core/systems";

const { reducedMotion } = vi.hoisted(() => ({ reducedMotion: vi.fn(() => false) }));
vi.mock("framer-motion", () => ({ useReducedMotion: reducedMotion }));
afterEach(() => { reducedMotion.mockReturnValue(false); cleanup(); });

function effect(kind: CoreEffect["kind"], extra: Partial<CoreEffect> = {}): CoreEffect {
  return { kind, id: 1, life: .2, maxLife: .4, x: 40, y: 95, ...extra };
}
function impacts(...events: CoreEffect[]) {
  return <svg><CoreWeaponEffects effects={events.map((e, index) => ({ ...e, id: index + 1 }))}
    aim={90} repulsorRadius={120} /></svg>;
}

describe("Nexus weapon signatures", () => {
  it("draws each coil segment between its real contacts, including a chain that starts away from the core", () => {
    const { container } = render(impacts(effect("arc", { fromX: -80, fromY: 0 })));
    expect(container.querySelector('[data-shot="arc"] path')).toHaveAttribute("d", expect.stringMatching(/^M-80 0L.+ 40 95$/));
  });

  it("orients the pulse bolt toward a retargeted enemy and pins the mortar warning to its committed position and radius", () => {
    const run = createRun(ENDLESS, {}, "visuals", 42);
    run.projectiles = [{ id: 40, x: 100, y: 0, target: 3, critical: true, damage: 10 }];
    const target: CoreEnemy = { id: 3, kind: "drone", x: 100, y: -10, hp: 30, maxHp: 30, speed: 20,
      damage: 2, radius: 9, bounty: 2, attackCd: 1, slowed: 0 };
    run.enemies = [target];
    run.shells = [{ id: 7, x: 36, y: -70, delay: .25, damage: 88, radius: 62 }];
    const { container } = render(<svg><CoreMunitions run={run} /></svg>);
    expect(container.querySelector('[data-munition="critical"]')).toHaveAttribute("transform", "translate(100 0) rotate(-90)");
    expect(container.querySelector('[data-munition="mortar"]')).toHaveAttribute("transform", "translate(36 -70)");
    expect(container.querySelector('[data-munition="mortar"] circle')).toHaveAttribute("r", "62");
  });

  it("keeps stationary coverage and payout information visible in reduced motion", () => {
    reducedMotion.mockReturnValue(true);
    const { container, rerender } = render(impacts(effect("repulsor", { value: 133 }),
      effect("nova"), effect("kill", {value: 17}), effect("shot")));
    expect(container.querySelector('[data-shot="shot"]')).toBeNull();
    expect(container.querySelector(".nc-repulsor-sweep")).toBeNull();
    expect(container.querySelector('[data-shot="repulsor"] circle')).toHaveAttribute("r", "133");
    expect(container.querySelector('[data-shot="nova"] circle')).toHaveAttribute("r", String(SYSTEMS.novaRange));
    expect(container.querySelector('[data-shot="kill"] text')).toHaveTextContent("+17");
    rerender(impacts());
    expect(container.querySelector('[data-shot]')).toBeNull();
  });

  it("shows an orbital at each actual blade position and no ring for an unequipped bay", () => {
    const { container, rerender } = render(<svg><CoreOrbitals count={2} hitRadius={24} time={0} /></svg>);
    expect(container.querySelector('[data-weapon-layer="orbit"] > g')).toHaveAttribute("transform", `translate(${SYSTEMS.orbitalRadius} 0) rotate(0)`);
    expect(container.querySelectorAll('[data-weapon-layer="orbit"] > g')).toHaveLength(2);
    rerender(<svg><CoreOrbitals count={0} hitRadius={24} time={4} /></svg>);
    expect(container.querySelector('[data-weapon-layer="orbit"]')).toBeNull();
  });
});
