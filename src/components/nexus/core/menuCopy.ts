import type { UnlockId } from "@/lib/nexus/core/types";

/** One visible action per system. The info panel carries its detailed rules. */
export const EQUIPMENT_BRIEF: Record<UnlockId, string> = {
  repulsor: "Pushes nearby enemies away from the hull.",
  orbit: "Blades circle the core and cut through close attackers.",
  arc: "Lightning jumps from one enemy to the next.",
  rail: "Pierces armor and enemies lined up behind the target.",
  finisher: "Fires at enemies down to their last 35% hull.",
  mortar: "Drops a shell on the largest group.",
  laser: "Holds a beam on one target, growing stronger over time.",
  venom: "Poisons enemies through their armor.",
  flak: "Bursts around the fastest enemy in range.",
  capacitor: "Nova and Overdrive recharge 15% faster.",
  thorns: "Strikes back when an enemy hits the core.",
  repair: "Adds 20% hull and repairs 2.5 hull per second.",
  siphon: "Earns 10% more battle energy.",
  stasis: "Slows enemies inside the inner ring by 10%.",
};
