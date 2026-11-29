import { useId, useRef } from "react";
import { Crosshair, Orbit, Zap } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { WEAPON_IDS, WEAPON_NAMES } from "@/lib/nexus/core/systems";
import type { CombatMetrics } from "@/lib/nexus/core/types";
import { CoreEquipmentArt } from "./CoreArtwork";
import "./runDetails.css";

const amount = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });
const percent = new Intl.NumberFormat(undefined, {
  style: "percent",
  maximumFractionDigits: 1,
});
const damageLabel = (damage: number) =>
  damage < 0.1 ? "<0.1" : amount.format(damage);

function shareLabel(share: number) {
  if (share < 0.001) return "<0.1%";
  if (share > 0.999 && share < 1) return ">99.9%";
  return percent.format(share);
}

export function CoreRunDetails({
  metrics,
  energy,
  open,
  onOpenChange,
}: {
  metrics: CombatMetrics;
  energy: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const label = useId();
  const opener = useRef<HTMLElement | null>(null);
  const weapons = WEAPON_IDS.filter((id) => metrics.damage[id] > 0).sort(
    (a, b) => metrics.damage[b] - metrics.damage[a],
  );
  const totalDamage = weapons.reduce(
    (total, id) => total + metrics.damage[id],
    0,
  );
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="nx-mode nc-shell nc-menu-dialog nc-run-report"
        onOpenAutoFocus={() => {
          opener.current =
            document.activeElement instanceof HTMLElement
              ? document.activeElement
              : null;
        }}
        onCloseAutoFocus={(event) => {
          if (opener.current?.isConnected) {
            event.preventDefault();
            opener.current.focus({ preventScroll: true });
          }
        }}
      >
        <DialogTitle>Run details</DialogTitle>
        <DialogDescription className="sr-only">
          Weapon damage and energy for this run.
        </DialogDescription>
        <div className="nc-report-body">
          <section
            className="nc-report-weapons"
            aria-labelledby={label}
            tabIndex={0}
          >
            <div className="nc-report-heading">
              <h3 id={label}>Weapon damage</h3>
              {totalDamage > 0 && <span>{damageLabel(totalDamage)} total</span>}
            </div>
            {weapons.length ? (
              <ol className="nc-report-list" role="list">
                {weapons.map((id) => {
                  const damage = metrics.damage[id];
                  const kills = metrics.kills[id];
                  const share = damage / totalDamage;
                  return (
                    <li key={id}>
                      <div className="nc-report-art" aria-hidden="true">
                        {id === "nova" ? (
                          <Orbit size={25} />
                        ) : (
                          <CoreEquipmentArt id={id} />
                        )}
                      </div>
                      <div className="nc-report-weapon">
                        <div className="nc-report-row">
                          <h4>{WEAPON_NAMES[id]}</h4>
                          <span>
                            <span className="sr-only">Share of damage </span>
                            {shareLabel(share)}
                          </span>
                        </div>
                        <div className="nc-report-track" aria-hidden="true">
                          <i style={{ width: `${share * 100}%` }} />
                        </div>
                        <p>
                          {damageLabel(damage)} damage · {amount.format(kills)}{" "}
                          {kills === 1 ? "kill" : "kills"}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            ) : (
              <p className="nc-report-empty">
                <Crosshair size={22} aria-hidden="true" />
                No weapon damage recorded.
              </p>
            )}
          </section>
          <section
            className="nc-report-energy"
            aria-labelledby={`${label}-energy`}
          >
            <h3 id={`${label}-energy`}>
              <Zap size={15} aria-hidden="true" />
              Energy
            </h3>
            <dl>
              <div>
                <dt>Earned</dt>
                <dd>{amount.format(metrics.energyEarned)}</dd>
              </div>
              <div>
                <dt>Spent</dt>
                <dd>{amount.format(metrics.energySpent)}</dd>
              </div>
              <div>
                <dt>Remaining</dt>
                <dd>{amount.format(energy)}</dd>
              </div>
            </dl>
          </section>
        </div>
        <button className="nc-button" onClick={() => onOpenChange(false)}>
          Done
        </button>
      </DialogContent>
    </Dialog>
  );
}
