import { useId, useState } from "react";
import { ArrowLeftRight, Check, Lock, Orbit } from "lucide-react";
import {
  ARMORY,
  AUXILIARIES,
  MODULES,
  POWER_BUDGET,
  equipmentRuleset,
  loadoutError,
  loadoutPower,
} from "@/lib/nexus/core/progression";
import type {
  AuxiliaryId,
  CoreLoadout,
  CoreProfile,
  ModuleId,
  UnlockId,
} from "@/lib/nexus/core/types";
import { CoreIcon } from "./CoreUI";
import { CoreHardpointDialog } from "./CoreHardpointDialog";
import { CoreUnlockReveal } from "./CoreUnlockReveal";
import { CoreEquipmentArt } from "./CoreArtwork";
import { CoreDetails } from "./CoreDetails";
import {
  CoreBayArtwork,
  CoreBayHeading,
  CoreSelectionDeck,
} from "./CoreSelectionDeck";
import { CoreFeedback } from "./CoreMotion";
import type { CoreFeedbackEvent } from "@/hooks/useCoreFeedback";
import { EQUIPMENT_BRIEF } from "./menuCopy";

export function CoreLoadoutEditor({
  profile,
  ruleset = 6,
  value,
  onChange,
  onUnlock,
  purchasing,
  disabled = false,
  focusId,
  feedback,
  onFeedback,
}: {
  profile: CoreProfile;
  ruleset: number;
  value: CoreLoadout;
  onChange: (value: CoreLoadout) => void;
  onUnlock: (id: UnlockId) => Promise<boolean>;
  purchasing: UnlockId | null;
  disabled?: boolean;
  focusId?: string | null;
  feedback?: CoreFeedbackEvent | null;
  onFeedback?: (label: string) => void;
}) {
  const requirementId = useId();
  const equipmentTabsId = useId();
  const weapons = AUXILIARIES.filter(
    (a) =>
      equipmentRuleset(a.id) <= ruleset ||
      value.weapons.includes(a.id as AuxiliaryId),
  );
  const supports = MODULES.filter(
    (a) => equipmentRuleset(a.id) <= ruleset || a.id === value.module,
  );
  const firstWeapon =
    weapons.find((a) => profile.unlocks.includes(a.id)) || weapons[0];
  const focus = ARMORY.find((a) => a.id === focusId);
  const [tab, setTab] = useState<"weapons" | "support">(
    focus?.kind === "module" ? "support" : "weapons",
  );
  const [choices, setChoices] = useState({
    weapons: focus?.kind === "weapon" ? focus.id : value.weapons[0] || "",
    support: focus?.kind === "module" ? focus.id : value.module || "repair",
  });
  const [inspected, setInspected] = useState<(typeof ARMORY)[number] | null>(
    null,
  );
  const [acquired, setAcquired] = useState<(typeof ARMORY)[number] | null>(
    null,
  );
  const [exchange, setExchange] = useState<AuxiliaryId | null>(null);
  const items = tab === "weapons" ? weapons : supports;
  const item =
    items.find((a) => a.id === choices[tab]) ||
    (tab === "weapons" ? firstWeapon : items[0]);
  const power = loadoutPower(value),
    weapon = item.kind === "weapon",
    owned = profile.unlocks.includes(item.id);
  const selected = weapon
    ? value.weapons.includes(item.id as AuxiliaryId)
    : value.module === item.id;
  const fitting = weapon ? `${item.power} power` : "Support module";
  const availability = selected
    ? "Equipped"
    : owned
      ? "Owned"
      : `${item.waves} career waves`;
  const next: CoreLoadout = weapon
    ? {
        ...value,
        weapons: selected
          ? value.weapons.filter((w) => w !== item.id)
          : [...value.weapons, item.id as AuxiliaryId],
      }
    : { ...value, module: selected ? null : (item.id as ModuleId) };
  const needsSwap =
    weapon && !selected && !!loadoutError(next, undefined, ruleset);
  const wavesLeft = Math.max(0, item.waves - profile.totalWaves);
  const creditsLeft = Math.max(0, item.cost - profile.credits);
  const shortages = [
    wavesLeft > 0 && `${wavesLeft} more ${wavesLeft === 1 ? "wave" : "waves"}`,
    creditsLeft > 0 &&
      `${creditsLeft} more ${creditsLeft === 1 ? "credit" : "credits"}`,
  ]
    .filter(Boolean)
    .join(" · ");
  const moduleName = MODULES.find((a) => a.id === value.module)?.name;
  const available = weapons.filter(
    (a) => !value.weapons.includes(a.id as AuxiliaryId),
  );
  const suggested =
    available.find(
      (a) =>
        profile.unlocks.includes(a.id) &&
        loadoutPower(value) + a.power <= POWER_BUDGET,
    ) ||
    available.find((a) => profile.unlocks.includes(a.id)) ||
    available[0];

  function equip() {
    if (needsSwap) {
      setExchange(item.id as AuxiliaryId);
      return;
    }
    onChange(next);
    onFeedback?.(selected ? "SYSTEM REMOVED" : "SYSTEM EQUIPPED");
  }

  async function purchase() {
    if (owned || disabled || wavesLeft || creditsLeft) return;
    if (await onUnlock(item.id)) {
      setTab(tab);
      setChoices((previous) => ({ ...previous, [tab]: item.id }));
      setAcquired(item);
    }
  }

  return (
    <section className="nc-loadout-editor" aria-label="Nexus loadout">
      <div className="nc-loadout-summary nc-panel">
        <div>
          <CoreIcon name="Crosshair" size={17} />
          <strong>Pulse cannon</strong>
          <small>FIRES AUTOMATICALLY</small>
        </div>
        <div
          className="nc-power-budget"
          aria-label={`${power} of ${POWER_BUDGET} power used`}
        >
          <strong>
            {power}
            <small> / {POWER_BUDGET}</small>
          </strong>
          <span>POWER</span>
          <div>
            {Array.from({ length: POWER_BUDGET }, (_, i) => (
              <i key={i} data-active={i < power} />
            ))}
          </div>
        </div>
      </div>
      <div className="nc-loadout-slots" aria-label="Auxiliary slots">
        {[0, 1].map((i) => {
          const equipped = ARMORY.find((a) => a.id === value.weapons[i]);
          return (
            <button
              key={i}
              type="button"
              disabled={disabled}
              data-equipped={!!equipped}
              aria-label={`Hardpoint ${i + 1}: ${equipped?.name || "Empty"}`}
              onClick={() => {
                setTab("weapons");
                setChoices((prev) => ({
                  ...prev,
                  weapons: equipped?.id || suggested?.id || firstWeapon.id,
                }));
              }}
            >
              {equipped ? (
                <CoreEquipmentArt id={equipped.id} />
              ) : (
                <CoreIcon name="Crosshair" size={22} />
              )}
              <span>
                <small>HARDPOINT {i + 1}</small>
                <strong>{equipped?.name || "Empty"}</strong>
              </span>
            </button>
          );
        })}
      </div>
      <div
        className="nc-menu-tabs"
        role="tablist"
        aria-label="Loadout equipment"
        onKeyDown={(event) => {
          let nextTab: typeof tab;
          switch (event.key) {
            case "ArrowLeft":
            case "ArrowRight":
              nextTab = tab === "weapons" ? "support" : "weapons";
              break;
            case "Home":
              nextTab = "weapons";
              break;
            case "End":
              nextTab = "support";
              break;
            default:
              return;
          }
          event.preventDefault();
          setTab(nextTab);
          document.getElementById(`${equipmentTabsId}-${nextTab}`)?.focus();
        }}
      >
        {(["weapons", "support"] as const).map((id) => (
          <button
            key={id}
            role="tab"
            type="button"
            disabled={disabled}
            id={`${equipmentTabsId}-${id}`}
            tabIndex={tab === id ? 0 : -1}
            aria-controls={`${equipmentTabsId}-content`}
            aria-selected={tab === id}
            onClick={() => setTab(id)}
          >
            <span>
              {id === "weapons" ? "Weapons" : "Support"}{" "}
              <small>
                {id === "weapons"
                  ? `${value.weapons.length}/2 slots`
                  : value.module
                    ? "1/1 slot"
                    : "0/1 slot"}
              </small>
            </span>
            {id === "weapons" && (
              <span className="nc-compact-power">
                {power}/{POWER_BUDGET} power
              </span>
            )}
          </button>
        ))}
      </div>
      <div
        className="contents"
        role="tabpanel"
        id={`${equipmentTabsId}-content`}
        aria-labelledby={`${equipmentTabsId}-${tab}`}
      >
        <CoreSelectionDeck
          label="Inspect loadout equipment"
          disabled={disabled}
          value={item.id}
          onChange={(id) => setChoices((prev) => ({ ...prev, [tab]: id }))}
          items={items.map((a) => ({
            ...a,
            icon: undefined,
            locked: !profile.unlocks.includes(a.id),
            installed:
              a.kind === "weapon"
                ? value.weapons.includes(a.id as AuxiliaryId)
                : value.module === a.id,
          }))}
        >
          <CoreBayArtwork id={item.id} />
          <CoreBayHeading
            name={item.name}
            role={`${fitting} · ${availability}`}
            specification
            brief={EQUIPMENT_BRIEF[item.id]}
            onInfo={() => setInspected(item)}
          />
          <div className="nc-bay-actions">
            <div className="nc-bay-action-row">
              {owned ? (
                <button
                  type="button"
                  className="nc-button"
                  aria-label={
                    needsSwap
                      ? `Choose hardpoint for ${item.name}`
                      : `${selected ? "Unequip" : "Equip"} ${item.name}`
                  }
                  aria-pressed={selected}
                  disabled={disabled}
                  onClick={equip}
                >
                  {selected ? (
                    <>
                      <Check size={16} /> Equipped · Remove
                    </>
                  ) : needsSwap ? (
                    <>
                      <ArrowLeftRight size={16} /> Choose hardpoint
                    </>
                  ) : !weapon && moduleName ? (
                    `Replace ${moduleName}`
                  ) : (
                    "Equip"
                  )}
                </button>
              ) : (
                <button
                  type="button"
                  className="nc-button nc-unlock-choice"
                  aria-label={`Unlock ${item.name} for ${item.cost} credits`}
                  aria-describedby={shortages ? requirementId : undefined}
                  disabled={disabled || !!shortages}
                  onClick={purchase}
                >
                  {wavesLeft > 0 ? <Lock size={15} /> : <Orbit size={15} />}
                  <span>
                    {purchasing === item.id
                      ? "Unlocking…"
                      : `Unlock · ${item.cost} credits`}
                    {shortages && <small id={requirementId}>{shortages}</small>}
                  </span>
                </button>
              )}
            </div>
          </div>
          {feedback?.label === "SYSTEM EQUIPPED" ||
          feedback?.label === "SYSTEM REMOVED" ? (
            <span role="status" className="sr-only">
              {feedback.label}
            </span>
          ) : (
            <CoreFeedback event={feedback || null} />
          )}
        </CoreSelectionDeck>
      </div>
      <CoreDetails item={inspected} onClose={() => setInspected(null)}>
        {inspected && !profile.unlocks.includes(inspected.id) && (
          <p className="nc-menu-note">
            {inspected.cost} credits · {inspected.waves} lifetime waves
          </p>
        )}
      </CoreDetails>
      <CoreUnlockReveal
        item={acquired}
        onClose={() => setAcquired(null)}
        replace={needsSwap}
        onEquip={() => {
          setAcquired(null);
          equip();
        }}
      />
      <CoreHardpointDialog
        weapon={exchange}
        loadout={value}
        ruleset={ruleset}
        onClose={() => setExchange(null)}
        onChange={(replacement) => {
          onChange(replacement);
          onFeedback?.("SYSTEM EQUIPPED");
        }}
      />
    </section>
  );
}
