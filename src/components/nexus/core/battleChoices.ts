import { UPGRADES } from "@/lib/nexus/core/catalog";
import { upgradeBlocked } from "@/lib/nexus/core/engine";
import { nextWeaponGoal } from "@/lib/nexus/core/weaponGoal";
import { upgradeAvailable } from "@/lib/nexus/core/progression";
import { upgradeCap, upgradeCost } from "@/lib/nexus/core/systems";
import type { CoreProfile, CoreRun, CoreScenario, UpgradeId } from "@/lib/nexus/core/types";

export interface BattleChoice {
  id: UpgradeId;
  role: "Firepower" | "Defense" | "Weapon";
  recommended: boolean;
}

export function quickBattleChoices(run: CoreRun, scenario: CoreScenario, maxHp: number): BattleChoice[] {
  const level = (id: UpgradeId) => run.upgrades[id] ?? 0;
  const eligible = (id: UpgradeId) => upgradeAvailable(run, id)
    && !upgradeBlocked(id, scenario) && level(id) < upgradeCap(id, run.balanceVersion);
  const lowestRank = (ids: UpgradeId[]) => ids.filter(eligible)
    .sort((a, b) => level(a) - level(b) || upgradeCost(a, level(a)) - upgradeCost(b, level(b)))[0];

  // Offer a second target once groups appear. Keep a worthwhile purchase on
  // screen while energy builds instead of continually substituting cheap items.
  const targetGoal = run.wave >= 10 ? 2 : run.wave >= 3 ? 1 : 0;
  const attackPool: UpgradeId[] = ["damage", "haste"];
  if (run.wave >= 4) attackPool.push("range");
  if (run.wave >= 8) attackPool.push("critical");

  const firepower = level("multishot") < targetGoal && eligible("multishot")
    ? "multishot"
    : lowestRank(attackPool) ?? lowestRank(["multishot", "range", "critical"]);
  const needsRepair = run.hp < maxHp * 0.45;
  const defense = needsRepair && eligible("hull")
    ? "hull"
    : lowestRank(["hull", "shield", "armor", "regen"]);
  const auxiliary = lowestRank(run.loadout?.weapons ?? []);
  // Specialize gradually. Keeping auxiliaries as highly ranked as the main gun
  // consumes the early budget before the core can afford basic firepower.
  const auxiliaryGoal = Math.min(level("damage"), 1 + level("damage") / 2);
  const pickWeapon = auxiliary && run.wave >= 4 && level(auxiliary) < auxiliaryGoal;
  const priority = (needsRepair && defense) || (pickWeapon && auxiliary) || firepower || auxiliary || defense;
  const choices: BattleChoice[] = [];
  if (firepower) choices.push({ id: firepower, role: "Firepower", recommended: priority === firepower });
  if (defense) choices.push({ id: defense, role: "Defense", recommended: priority === defense });
  if (auxiliary) choices.push({ id: auxiliary, role: "Weapon", recommended: priority === auxiliary });
  return choices;
}

export const battleUpgrade = new Map(UPGRADES.map(upgrade => [upgrade.id, upgrade]));

export function firstWeaponTarget(profile: CoreProfile | null | undefined, run: CoreRun, reward: number) {
  if (!profile || run.loadout?.weapons.length || profile.loadout.weapons.length || (run.balanceVersion ?? 0) < 7 || run.scenarioId !== "endless") return null;
  const goal = nextWeaponGoal(profile, run.balanceVersion!);
  // If the weapon could already be bought or equipped before launch, the
  // player's next wave record is a more useful target than ending this run.
  if (goal?.stage !== "progress") return null;
  const first = goal.weapon;
  const waves = Math.min(first.waves, profile.totalWaves + run.cleared);
  const credits = Math.min(first.cost, profile.credits + reward);
  return {
    name: first.name,
    label: waves < first.waves ? `${waves}/${first.waves} waves` : `${credits}/${first.cost} credits`,
    progress: Math.min(waves / first.waves, credits / first.cost),
    ready: waves >= first.waves && credits >= first.cost,
  };
}
