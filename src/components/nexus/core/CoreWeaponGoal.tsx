import { useId } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, CircleCheck } from "lucide-react";
import type { WeaponGoal } from "@/lib/nexus/core/weaponGoal";
import { CoreEquipmentArt } from "./CoreArtwork";
import "./weaponGoal.css";

export function CoreWeaponGoal({ goal }: { goal: WeaponGoal }) {
  const { weapon, stage } = goal;
  const description = useId();
  const verb = stage === "progress" ? "View" : stage === "unlock" ? "Unlock" : "Equip";
  return (
    <Link
      to={`/nexus/loadout/endless?item=${weapon.id}`}
      className="nc-weapon-goal"
      data-stage={stage}
      aria-label={`${verb} ${weapon.name}`}
      aria-describedby={description}
    >
      <CoreEquipmentArt id={weapon.id} />
      <span className="nc-weapon-goal-copy">
        <small>{stage === "progress" ? "Next weapon" : stage === "unlock" ? "Ready to unlock" : "Ready to equip"}</small>
        <strong>{weapon.name}</strong>
        {stage === "progress" ? (
          <span id={description} className="nc-weapon-gates">
            <span>{goal.waves}/{weapon.waves} waves<progress value={goal.waves} max={weapon.waves} aria-label="Lifetime waves banked" /></span>
            <span>{goal.credits}/{weapon.cost} credits<progress value={goal.credits} max={weapon.cost} aria-label="Available credits" /></span>
          </span>
        ) : (
          <span id={description} className="nc-weapon-goal-ready">
            <CircleCheck size={12} aria-hidden="true" /> {stage === "equip" ? "Owned" : `${weapon.cost} credits`} · {weapon.role}
          </span>
        )}
      </span>
      <ChevronRight size={16} aria-hidden="true" />
    </Link>
  );
}
