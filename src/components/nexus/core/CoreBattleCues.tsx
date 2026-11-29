import {
  ArrowUpFromLine, ChevronRight, Focus, HeartCrack, Orbit,
  ScanLine, Shield, ShieldAlert, Target, Zap,
} from "lucide-react";
import type { CoreFeedbackEvent } from "@/hooks/useCoreFeedback";
import type { CoreRun } from "@/lib/nexus/core/types";
import { nextWaveTarget } from "@/lib/nexus/core/career";
import type { firstWeaponTarget } from "./battleChoices";
import "./battleCues.css";

const impactMarkers = {
  hull: { Icon: HeartCrack, label: "Hull hit" },
  shield: { Icon: Shield, label: "Barrier hit" },
  contact: { Icon: Focus, label: "Impact" },
};
const noticeIcons = {
  nova: Orbit, overdrive: Zap, upgrade: ArrowUpFromLine,
  siege: ShieldAlert, wave: ScanLine,
};

export function CoreBattleCues({
  run,
  bestWave = 0,
  firstWeapon,
  feedback = null,
  onReviewRewards,
}: {
  run: CoreRun;
  bestWave?: number;
  firstWeapon: ReturnType<typeof firstWeaponTarget>;
  feedback?: CoreFeedbackEvent | null;
  onReviewRewards: () => void;
}) {
  const boss = run.enemies.find((e) => e.kind === "boss" && e.hp > 0);
  // The spawn queue also covers special siege sectors and campaign finales.
  const siege = !!boss || run.toSpawn.includes("boss");
  const waveIntro = run.phase === "wave" && run.wave > 1 && run.waveTime < 1.6;
  const contact = run.effects.find(e => e.kind === "breach" && (e.value ?? 0) > 0)
    ?? run.effects.find(e => e.kind === "breach");
  // An older checkpoint can contain a contact without the damage breakdown.
  const hit = contact?.value == null
    ? (run.shield > 0 ? "shield" : "contact")
    : (contact.value > 0 ? "hull" : "shield");
  const { Icon: HitIcon, label: hitLabel } = impactMarkers[hit];
  const cue = feedback ? (feedback.kind ?? "upgrade") : siege ? "siege" : "wave";
  const CueIcon = noticeIcons[cue];
  const target = nextWaveTarget(bestWave, run.cleared);
  return (
    <>
      {firstWeapon ? (
        firstWeapon.ready ? (
          <button className="nc-run-target nc-run-weapon-goal nc-goal-ready" onClick={onReviewRewards}
            aria-label={`${firstWeapon.name} available after collection. Review run rewards`}>
            <strong>{firstWeapon.name}</strong>
            <span>Review rewards <ChevronRight size={12} aria-hidden /></span>
          </button>
        ) : (
          <div className="nc-run-target nc-run-weapon-goal" aria-label={`${firstWeapon.name}, ${firstWeapon.label}`}>
            <strong>{firstWeapon.name}</strong>
            <span>{firstWeapon.label}</span>
            <progress value={firstWeapon.progress} max={1} aria-label="First weapon progress" />
          </div>
        )
      ) : (run.balanceVersion || 0) >= 4 && (
        <div
          className="nc-run-target"
          aria-label={`Next objective: clear wave ${target.wave}${target.credits ? ` for a ${target.credits} credit milestone bonus` : " for a new best"}`}
        >
          <div>
            <Target size={10} aria-hidden />
            <span>TARGET {String(target.wave).padStart(2, "0")}</span>
          </div>
          <progress value={run.cleared} max={target.wave} aria-label="Wave target progress" />
        </div>
      )}
      {contact && (
        <div className="nc-impact-vignette" data-hit={hit} key={contact.id} role="img" aria-label={hitLabel}>
          <span aria-hidden><HitIcon size={12} strokeWidth={2.2} />{hitLabel}</span>
        </div>
      )}
      <div className="nc-battle-readout">
        {(feedback || waveIntro) && (
          <div className={`nc-battle-notice ${cue === "siege" ? "nc-boss-intro" : ""}`}
            key={feedback ? `action-${feedback.id}` : `wave-${run.wave}`}
            data-cue={cue}
            role="status">
            <CueIcon size={15} strokeWidth={2} aria-hidden />
            {feedback ? <strong>{feedback.label}</strong> : <>
              <strong>Wave {String(run.wave).padStart(2, "0")}</strong>
              {siege && <small>SIEGE INBOUND</small>}
            </>}
          </div>
        )}
        {boss && (
          <div className="nc-boss-track"
            aria-label={`Siege boss: ${Math.ceil((100 * boss.hp) / boss.maxHp)} percent hull`}>
            <div>
              <ShieldAlert size={12} aria-hidden />
              <span>SIEGE BOSS</span>
            </div>
            <progress value={boss.hp} max={boss.maxHp} aria-label="Siege boss hull" />
          </div>
        )}
      </div>
    </>
  );
}
