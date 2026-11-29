import { describe, expect, it } from "vitest";
import { ENDLESS } from "@/lib/nexus/core/catalog";
import { activateAbility, buyUpgrade, createRun, startWave, stats, stepRun } from "@/lib/nexus/core/engine";
import { rewardBreakdown } from "@/lib/nexus/core/economy";
import { readCoreRun, saveCoreRun } from "@/lib/nexus/core/persistence";
import { ARMORY, loadoutError } from "@/lib/nexus/core/progression";
import { simulateCore } from "@/lib/nexus/core/simulator";
import { upgradeCap, upgradeCost } from "@/lib/nexus/core/systems";
import type { AuxiliaryId, CoreEnemy } from "@/lib/nexus/core/types";

function arena(...weapons: AuxiliaryId[]) {
  const run = startWave(createRun(ENDLESS, {}, "counter-weapons", 73, { weapons, module: null }), ENDLESS);
  run.toSpawn = [];
  run.fireCd = 60;
  return run;
}

function target(id: number, x: number, hp: number, kind: CoreEnemy["kind"] = "drone"): CoreEnemy {
  return { id, x, y: 0, kind, hp, maxHp: 200, speed: 0, damage: 1, radius: 9, bounty: 1, attackCd: 5, slowed: 0 };
}

describe("counter weapons", () => {
  it("shoves nearby enemies outward with separate tank and boss resistance", () => {
    const run = arena("repulsor");
    run.enemies = [target(1, 100, 200), target(2, -100, 200, "tank"), target(3, 90, 200, "boss"), target(4, 250, 200)];
    const next = stepRun(run, ENDLESS);
    const { repulsorDamage, repulsorPush, repulsorRadius } = stats(run, ENDLESS);
    expect(next.enemies.map(e => e.x)).toEqual([100 + repulsorPush, -100 - repulsorPush * 0.5, 90 + repulsorPush * 0.2, 250]);
    expect(next.metrics!.damage.repulsor).toBeCloseTo(repulsorDamage * 2.5);
    expect(next.effects).toContainEqual(expect.objectContaining({ kind: "repulsor", value: repulsorRadius }));
    expect(stepRun(next, ENDLESS).metrics!.shots.repulsor).toBe(1);
  });

  it("cannot pin an enemy forever, even when Overdrive and stasis keep the ring firing", () => {
    const s = arena("repulsor");
    s.loadout!.module = "stasis";
    s.research.reactor = 30;
    s.upgrades = { repulsor: 8, frost: 8 };
    s.enemies = [{ ...target(1, 41, 1e7, "tank"), maxHp: 1e7, speed: 14, attackCd: 0 }];
    let run = activateAbility(s, ENDLESS, "overdrive");
    for (let i = 0; i < 1000; i++) run = stepRun(run, ENDLESS);
    expect(run.metrics!.shots.repulsor).toBeGreaterThan(20);
    expect(run.metrics!.shieldAbsorbed).toBeGreaterThan(0);
  });

  it("holds fire on healthy enemies, waits for the 35% threshold and lands one bounded shot", () => {
    const run = arena("finisher");
    run.enemies = [target(1, 100, 71), target(2, 400, 1)];
    const waiting = stepRun(run, ENDLESS);
    expect(waiting.metrics!.shots.finisher).toBe(0);
    waiting.enemies[0].hp = 70;
    const shot = stepRun(waiting, ENDLESS);
    expect(shot.metrics!.shots.finisher).toBe(1);
    expect(shot.enemies[0].hp).toBe(70 - stats(run, ENDLESS).finisherDamage);
    const boss = arena("finisher");
    boss.enemies = [{ ...target(1, 90, 100_000, "boss"), maxHp: 1_000_000 }];
    expect(stepRun(boss, ENDLESS).metrics!.damage.finisher).toBeCloseTo(stats(boss, ENDLESS).finisherDamage * 0.75);
  });

  it("avoids wasting a finisher on a target already downed by an incoming pulse", () => {
    const run = arena("finisher");
    run.enemies = [target(1, 110, 5), target(2, 120, 12), target(3, 125, 60)];
    run.projectiles = [{ id: 90, x: 0, y: 0, target: 1, damage: 10, critical: false }];
    const next = stepRun(run, ENDLESS);
    expect(next.metrics!.kills.finisher).toBe(1);
    expect(next.metrics!.damage.finisher).toBe(12);
    expect(next.enemies.map(e => e.id)).toEqual([1, 3]);
    expect(next.effects).toContainEqual(expect.objectContaining({ kind: "finisher", x: 120 }));
  });

  it.each(["repulsor", "finisher"] as const)("charges a mounted %s, supports Overdrive, and disables it in old tickets", id => {
    const run = arena(id);
    run.energy = 1_000_000;
    run.enemies = [target(1, 80, 70)];
    const fired = stepRun(run, ENDLESS);
    const cd = id === "repulsor" ? "repulsorCd" : "finisherCd";
    expect(activateAbility(fired, ENDLESS, "overdrive")[cd]).toBe(fired[cd]! / 2);
    let upgraded = run;
    for (let level = 1; level < upgradeCap(id, 7); level++) {
      const before = upgraded;
      upgraded = buyUpgrade(before, ENDLESS, id);
      expect(upgraded.energy).toBe(before.energy - upgradeCost(id, level));
      expect(upgraded.upgrades[id]).toBe(level + 1);
    }
    expect(buyUpgrade(upgraded, ENDLESS, id)).toBe(upgraded);
    expect(() => createRun(ENDLESS, {}, "old", 42, { weapons: [id], module: null }, 6)).toThrow(/ruleset/);
    expect(upgradeCap(id, 6)).toBe(0);
    const unmounted = arena();
    expect(buyUpgrade(unmounted, ENDLESS, id)).toBe(unmounted);
    expect(loadoutError({ weapons: [id], module: null }, [])).toMatch(/Unlock/);
  });

  it("restores weapon cooldowns, rejects incompatible equipment, and resumes original v6 checkpoints", () => {
    const run = arena("repulsor", "finisher");
    run.enemies = [target(5, 80, 30), target(6, 170, 50)];
    const fired = stepRun(run, ENDLESS);
    saveCoreRun(fired, "counter", "club");
    expect(stepRun(readCoreRun("counter", "club")!, ENDLESS)).toEqual(stepRun(fired, ENDLESS));
    saveCoreRun({ ...fired, balanceVersion: 6 }, "counter", "club");
    expect(readCoreRun("counter", "club")).toBeNull();
    const older = createRun(ENDLESS, {}, "unchanged", 2, { weapons: ["arc"], module: null }, 6);
    localStorage.setItem("nexus_core_run_v2:counter:club", JSON.stringify(older, (key, value) =>
      ["repulsor", "finisher", "repulsorCd", "finisherCd"].includes(key) ? undefined : value));
    const restored = readCoreRun("counter", "club");
    expect(restored).toMatchObject({ balanceVersion: 6, loadout: older.loadout, metrics: { shots: { repulsor: 0, finisher: 0 } } });
    const newer = createRun(ENDLESS, {}, older.id, older.seed, older.loadout, 7);
    expect(stepRun(startWave(restored!, ENDLESS), ENDLESS)).toEqual({
      ...stepRun(startWave(newer, ENDLESS), ENDLESS), balanceVersion: 6,
    });
  });

  it("lets a hands-off first run pay for the ring and a second equipped run beat the first", () => {
    const ring = ARMORY.find(a => a.id === "repulsor")!;
    for (const seed of [42, 7961, 15880]) {
      const starter = simulateCore(ENDLESS, "idle", seed, {}, 180);
      const armed = simulateCore(ENDLESS, "idle", seed, {}, 180, { weapons: ["repulsor"], module: null });
      const reward = rewardBreakdown({ phase: "defeat", cleared: starter.waves, balanceVersion: 7 }, ENDLESS);
      expect(starter.finished).toBe(true);
      expect(starter.waves).toBeGreaterThanOrEqual(ring.waves);
      expect(reward.total).toBeGreaterThanOrEqual(ring.cost);
      expect(armed.waves).toBeGreaterThan(starter.waves);
    }
  });
});
