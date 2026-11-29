import { ChevronRight } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  ARMORY,
  POWER_BUDGET,
  loadoutError,
  loadoutPower,
} from "@/lib/nexus/core/progression";
import type { AuxiliaryId, CoreLoadout } from "@/lib/nexus/core/types";
import { CoreEquipmentArt } from "./CoreArtwork";

/** Offer only legal single-slot exchanges; two power-hungry weapons can require clearing both. */
export function CoreHardpointDialog({
  weapon,
  loadout,
  ruleset,
  onChange,
  onClose,
}: {
  weapon: AuxiliaryId | null;
  loadout: CoreLoadout;
  ruleset: number;
  onChange: (value: CoreLoadout) => void;
  onClose: () => void;
}) {
  const name = (id: AuxiliaryId) =>
    ARMORY.find((item) => item.id === id)?.name ?? id;
  const alternatives = weapon
    ? loadout.weapons
        .map((equipped, index) => ({
          removed: [equipped],
          value: {
            ...loadout,
            weapons: loadout.weapons.map((id, slot) =>
              slot === index ? weapon : id,
            ),
          },
        }))
        .filter((option) => !loadoutError(option.value, undefined, ruleset))
    : [];
  if (weapon && !alternatives.length) {
    alternatives.push({
      removed: loadout.weapons,
      value: { ...loadout, weapons: [weapon] },
    });
  }

  return (
    <Dialog
      open={!!weapon}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="nx-mode nc-shell nc-menu-dialog nc-hardpoint-dialog">
        <DialogTitle>Equip {weapon && name(weapon)}</DialogTitle>
        <DialogDescription>
          Choose what to take off. It stays in your armory.
        </DialogDescription>
        {alternatives.map(({ removed, value }) => (
          <button
            type="button"
            className="nc-swap-option"
            key={removed.join("-")}
            onClick={() => {
              onChange(value);
              onClose();
            }}
          >
            <CoreEquipmentArt id={removed[0]} />
            <span>
              <strong>Replace {removed.map(name).join(" + ")}</strong>
              <small>
                {loadoutPower(value)} / {POWER_BUDGET} power after swap
              </small>
            </span>
            <ChevronRight size={18} aria-hidden="true" />
          </button>
        ))}
        <button
          type="button"
          className="nc-button nc-button-secondary"
          onClick={onClose}
        >
          Keep loadout
        </button>
      </DialogContent>
    </Dialog>
  );
}
