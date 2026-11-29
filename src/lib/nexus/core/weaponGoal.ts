import { AUXILIARIES, equipmentRuleset } from "./progression";
import type { CoreProfile } from "./types";

type Weapon = (typeof AUXILIARIES)[number];

export interface WeaponGoal {
  weapon: Weapon;
  stage: "equip" | "unlock" | "progress";
  credits: number;
  waves: number;
}

export function nextWeaponGoal(profile: CoreProfile, ruleset = 6): WeaponGoal | null {
  const weapons = AUXILIARIES.filter(item => equipmentRuleset(item.id) <= ruleset)
    .sort((a, b) => a.waves - b.waves || a.cost - b.cost);
  const owned = (item: Weapon) => profile.unlocks.includes(item.id);

  if (!profile.loadout.weapons.length) {
    const weapon = weapons.find(owned);
    if (weapon) return { weapon, stage: "equip", credits: weapon.cost, waves: weapon.waves };
  }

  const locked = weapons.filter(item => !owned(item));
  const ready = locked.find(item => profile.credits >= item.cost && profile.totalWaves >= item.waves);
  const weapon = ready ?? locked[0];
  if (!weapon) return null;
  return {
    weapon,
    stage: ready ? "unlock" : "progress",
    credits: Math.min(profile.credits, weapon.cost),
    waves: Math.min(profile.totalWaves, weapon.waves),
  };
}
