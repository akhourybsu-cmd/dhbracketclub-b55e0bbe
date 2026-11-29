import type { CSSProperties } from "react";
import { Orbit, Zap } from "lucide-react";

const abilities = {
  nova: {
    name: "Nova burst",
    short: "Nova",
    description: "Damage + knockback",
    Icon: Orbit,
  },
  overdrive: {
    name: "Overdrive",
    short: "Overdrive",
    description: "Rapid fire · 6s",
    Icon: Zap,
  },
};
type Ability = keyof typeof abilities;

export function CoreBattleAbility({
  ability,
  inWave,
  cooldown,
  duration,
  active = 0,
  onCast,
}: {
  ability: Ability;
  inWave: boolean;
  cooldown: number;
  duration: number;
  active?: number;
  onCast: (ability: Ability) => void;
}) {
  const { name, short, description, Icon } = abilities[ability];
  const ready = inWave && cooldown <= 0;
  const seconds = Math.ceil(cooldown);
  const status =
    active > 0
      ? "ACTIVE"
      : seconds > 0
        ? `${seconds}s`
        : ready
          ? "READY"
          : "WAIT";
  const availability =
    seconds > 0
      ? `ready in ${seconds} seconds`
      : ready
        ? "ready"
        : "available next wave";

  return (
    <button
      className="nc-ability"
      data-ready={ready}
      data-active={active > 0 || undefined}
      disabled={!ready}
      onClick={() => onCast(ability)}
      aria-label={`${name} ${availability}${active > 0 ? `, active for ${Math.ceil(active)} seconds` : ""}`}
      style={
        {
          "--nc-charge": `${Math.max(0, 1 - cooldown / duration) * 100}%`,
        } as CSSProperties
      }
    >
      <Icon size={22} aria-hidden />
      <span>
        <strong>{name}</strong>
        <small>{description}</small>
      </span>
      <span className="nc-ability-compact" aria-hidden>
        {ready ? short : status}
      </span>
      <span>{status}</span>
    </button>
  );
}
