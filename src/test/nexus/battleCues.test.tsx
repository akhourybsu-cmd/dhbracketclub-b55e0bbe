import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { CoreBattleCues } from "@/components/nexus/core/CoreBattleCues";
import { ENDLESS } from "@/lib/nexus/core/catalog";
import { createRun } from "@/lib/nexus/core/engine";
import type { CoreEffect } from "@/lib/nexus/core/types";

afterEach(cleanup);

function currentWave() {
  const run = createRun(ENDLESS, {}, "battle-cues", 42);
  run.phase = "wave";
  run.wave = 3;
  return run;
}

const common = { firstWeapon: null, onReviewRewards: () => {} };
const contact: CoreEffect = { kind: "breach", id: 1, x: 10, y: 20, life: .24, maxLife: .3 };

describe("live battle readouts", () => {
  it("identifies a siege from the incoming units on a special wave", () => {
    const run = currentWave();
    run.toSpawn = ["runner", "boss"];
    const { rerender } = render(<CoreBattleCues {...common} run={run} />);
    expect(screen.getByRole("status")).toHaveTextContent("Wave 03");
    expect(screen.getByRole("status")).toHaveTextContent("SIEGE INBOUND");
    expect(screen.getByRole("status")).toHaveAttribute("data-cue", "siege");
    rerender(<CoreBattleCues {...common} run={{ ...run, wave: 5, toSpawn: ["runner"] }} />);
    expect(screen.getByRole("status")).toHaveAttribute("data-cue", "wave");
    rerender(<CoreBattleCues {...common} run={{ ...run, waveTime: 4 }} />);
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("shows one confirmation at a time alongside rapidly changing battle state", () => {
    const run = currentWave();
    const { rerender } = render(<CoreBattleCues {...common} run={run} />);
    for (const [kind, label] of [
      ["upgrade", "Weapon power · Lv 2"], ["nova", "Nova released"], ["overdrive", "Overdrive online"],
    ] as const) {
      rerender(<CoreBattleCues {...common} run={run} feedback={{ kind, label, id: 1 }} />);
      expect(screen.getByRole("status")).toHaveTextContent(label);
      expect(screen.getByRole("status")).toHaveAttribute("data-cue", kind);
    }
  });

  it("distinguishes a fully absorbed blow, a hull breach, and a legacy contact without replaying earlier damage", () => {
    const run = currentWave();
    run.damageTaken = 15;
    run.shield = 0;
    const { container, rerender } = render(<CoreBattleCues {...common} run={run} />);
    const hit = () => container.querySelector("[data-hit]");
    expect(hit()).toBeNull();
    rerender(<CoreBattleCues {...common} run={{ ...run, effects: [{ ...contact, value: 0 }] }} />);
    expect(hit()).toHaveAttribute("data-hit", "shield");
    expect(hit()).toHaveTextContent("Barrier hit");
    rerender(<CoreBattleCues {...common} run={{ ...run, effects: [{ ...contact, value: 0 }, { ...contact, id: 2, value: 4 }] }} />);
    expect(hit()).toHaveAttribute("data-hit", "hull");
    expect(hit()).toHaveTextContent("Hull hit");
    rerender(<CoreBattleCues {...common} run={{ ...run, effects: [contact] }} />);
    expect(hit()).toHaveAttribute("data-hit", "contact");
    rerender(<CoreBattleCues {...common} run={run} />);
    expect(hit()).toBeNull();
  });
});
