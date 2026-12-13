import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { CREATURES, fieldPlateUrl, MESOMON_ASSETS } from "@/lib/mesomon/assets";
import { ArrowRight, ChevronsRight, Shield, Gem } from "lucide-react";
import { hasIncomingDoublePulse, resonanceEligibility, tinctureRecovery } from "@/lib/mesomon/battle";
import { battleBeatDuration, getBattleBeat } from "@/lib/mesomon/battlePlayback";
import { MOVES, SPECIES } from "@/lib/mesomon/data/species";
import { isDirection, keyboardAction } from "@/lib/mesomon/input";
import type { BattleAction, BattleState, MesomonSaveV1, MoveId, SpeciesId } from "@/lib/mesomon/types";
import "./battlePanel.css";

interface BattlePanelProps {
  save: MesomonSaveV1;
  battle: BattleState;
  paused: boolean;
  onBeat: (turn: number, index: number) => void;
  onAction: (action: BattleAction) => void;
  onContinue: () => void;
}

/** The arrow pad follows the visible layout, including moves reflowed by rotation. */
function navigateCommands(event: KeyboardEvent<HTMLDivElement>) {
  const direction = keyboardAction(event.key);
  if (direction === "confirm" && event.repeat) {
    event.preventDefault();
    event.stopPropagation();
    return;
  }
  if (!direction || !isDirection(direction) || !(event.target instanceof HTMLButtonElement)) return;
  event.preventDefault();
  event.stopPropagation();
  const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("button:enabled"));
  const current = event.target.getBoundingClientRect();
  const vertical = direction === "up" || direction === "down";
  const sign = direction === "left" || direction === "up" ? -1 : 1;
  let closest: HTMLButtonElement | undefined;
  let shortest = Infinity;
  for (const button of buttons) {
    const box = button.getBoundingClientRect();
    const dx = box.left + box.width / 2 - (current.left + current.width / 2);
    const dy = box.top + box.height / 2 - (current.top + current.height / 2);
    const forward = sign * (vertical ? dy : dx);
    const cross = Math.abs(vertical ? dx : dy);
    if (forward < 1 || (!vertical && cross > current.height / 2)) continue;
    const distance = forward + cross * 2;
    if (distance < shortest) { closest = button; shortest = distance; }
  }
  closest?.focus();
}

// The same twelve-pixel stamps mark commands and the moves that follow.
// A silhouette reads at arm’s length even without its affinity color.
const stamps: Record<MoveId, string> = {
  "brine-snap": "M1 7h2V5h2V3h3V2h3v3h-1v2H8v2H6v1H3V9H1z M4 8h2V7h1V6h1V5h1V4H7v1H6v1H5v1H4z",
  reedstep: "M2 10V7h1V5h1V4h2V3h2V2h3v3h-1v2H9v1H7v1H5v1H3v1H1v-1z M4 8h1V7h2V6h1V5H6v1H5v1H4z",
  "resonant-cry": "M1 4h1V3h1v2H2v2h1v2H2V8H1z M5 4h2V3h1v6H7V8H4V7H3V5h2z M9 3h1v1h1v4h-1v1H9V7h1V5H9z",
  "tidal-veil": "M1 3h3V2h4v1h3v4h-1v1H9v1H8v1H7v1H5v-1H4V9H3V8H2V7H1z M3 4v2h2V5h2v1h2V4H7V3H5v1z",
  "bank-break": "M1 9h1V7h1V5h1V3h2V2h1v2h1v2h1v1h1v2h1v1H1z M4 7h1V6h1V4H5v1H4z",
  "mud-wrap": "M1 3h3V2h4v1h3v4h-1v1H9v1H8v1H7v1H5v-1H4V9H3V8H2V7H1z M3 4v1h3V4z M7 4v1h2V4z M5 6v1h3V6z",
  "lantern-dust": "M6 1h1v2h1v1h1v1h2v1H9v1H8v1H7v2H6V8H5V7H4V6H2V5h2V4h1V3h1z M1 1h2v2H1z M2 9h2v2H2z M9 9h2v2H9z",
  "quick-tackle": "M1 2h2v1h1v1h1v1h1v2H5v1H4v1H3v1H1V8h1V7h1V5H2V4H1z M6 2h2v1h1v1h1v1h1v2h-1v1H9v1H8v1H6V8h1V7h1V5H7V4H6z",
  "splinter-swipe": "M1 9V7h1V5h1V4h1V3h2v1H5v1H4v2H3v1H2v1z M4 10V8h1V6h1V5h1V4h2v1H8v1H7v2H6v1H5v1z M8 10V8h1V7h2v1h-1v1H9v1z",
  "rift-lash": "M7 1h3v1H9v1H8v1H7v1h3v1H9v1H8v1H7v1H6v1H5v1H3v-1h1V9h1V7H2V6h1V5h1V4h1V3h1V2h1z",
};

function MoveStamp({ id }: { id: MoveId }) {
  return <svg className="mm-move-stamp" data-affinity={MOVES[id].affinity} viewBox="0 0 12 12"
    aria-hidden="true" shapeRendering="crispEdges">
    <path fill="currentColor" fillRule="evenodd" d={stamps[id]} />
  </svg>;
}

function moveHint(id: MoveId, boss: boolean) {
  const move = MOVES[id];
  if (move.kind === "calm") return boss ? "Drain stability" : "Lower agitation";
  switch (id) {
    case "tidal-veil": return "Guard all hits";
    case "mud-wrap": return "Shield first hit";
    case "reedstep": return boss ? "Chance to dodge" : "May dodge & calm";
    case "quick-tackle": return "Priority strike";
    case "bank-break": return "Slow, heavy strike";
    default: return `${move.affinity} strike`;
  }
}

function VitalBar({ species, value, max, label, active, delta, side }: {
  species: SpeciesId;
  value: number;
  max: number;
  label: "HP" | "Stability";
  active: boolean;
  delta: number;
  side: "ally" | "foe";
}) {
  const name = SPECIES[species].name;
  const low = side === "ally" && value > 0 && value <= max / 4;
  return (
    <div className="mm-fighter" data-side={side} data-acting={active || undefined}
      data-hit={delta < 0 || undefined} data-low={low || undefined}>
      <span className="mm-fighter-sprite" aria-hidden="true" style={{
        backgroundImage: `url("${MESOMON_ASSETS.creatures}")`,
        backgroundPosition: `${side === "ally" ? -128 : -64}px -${CREATURES.indexOf(species) * 32}px`,
      }} />
      <div className="mm-fighter-title">
        <strong>{name}</strong>
        {delta !== 0 && <b className="mm-vital-change" data-direction={delta > 0 ? "gain" : "loss"} aria-hidden="true">
          {delta > 0 ? "+" : "−"}{Math.abs(delta)}
        </b>}
      </div>
      <div className="mm-battle-meter" role="meter" aria-label={`${name} ${label}`}
        aria-valuemin={0} aria-valuemax={max} aria-valuenow={value}
        aria-valuetext={`${value} of ${max} ${label}${low ? ", low HP" : ""}`}>
        {delta < 0 && <span key={value} aria-hidden="true" style={{ width: `${100 * (value - delta) / max}%` }} />}
        <i style={{ width: `${max > 0 ? (100 * value) / max : 0}%` }} />
      </div>
      <span className="mm-vital-number">{low ? "Low HP" : label} <b>{value}</b>/{max}</span>
    </div>
  );
}

export function BattlePanel({ save, battle, paused, onBeat, onAction, onContinue }: BattlePanelProps) {
  const [tab, setTab] = useState<"moves" | "switch" | "pack" | "log">("moves");
  const panel = useRef<HTMLDivElement>(null);
  const lastCommand = useRef<{ allyId: string; action: MoveId | "guard" } | null>(null);
  const beat = getBattleBeat(battle);
  const index = battle.playback?.index;
  const turn = battle.turn;
  const delay = battleBeatDuration(battle, save.settings.battleSpeed, save.settings.manualBattle);
  useEffect(() => {
    if (index === undefined || !delay || paused) return;
    const timer = window.setTimeout(() => onBeat(turn, index), delay);
    return () => window.clearTimeout(timer);
  }, [index, turn, delay, paused, onBeat]);

  const choosing = !beat && battle.phase === "choosing";
  const stage = beat ? "playback" : choosing ? "commands" : "result";
  useLayoutEffect(() => {
    if (!paused && document.activeElement === document.body)
      panel.current?.querySelector<HTMLElement>("[data-battle-default]")?.focus({ preventScroll: true });
  }, [stage, paused]);

  const activeIndex = beat?.activeIndex ?? battle.activeIndex;
  const ally = battle.allies[activeIndex];
  const enemy = battle.enemy;
  const boss = enemy.speciesId === "rift-wretch";
  const previous = index !== undefined ? battle.playback?.beats[index - 1] : undefined;
  const hp = beat?.allyVitality[activeIndex] ?? ally.vitality;
  const enemyValue = boss ? beat?.stability ?? battle.stability : beat?.enemyVitality ?? enemy.vitality;
  const enemyBefore = boss ? previous?.stability : previous?.enemyVitality;
  const hpBefore = previous?.activeIndex === activeIndex ? previous.allyVitality[activeIndex] : undefined;
  const previousCommand = lastCommand.current;
  const preferred = previousCommand?.allyId === ally.id ? previousCommand.action : undefined;
  const focusCommand = preferred && (preferred === "guard" || ally.moves.includes(preferred)) ? preferred : ally.moves[0];
  const potions = Math.max(0, (save.inventory.tincture ?? 0) - battle.usedTinctures);
  const healing = tinctureRecovery(ally);
  const canHeal = potions > 0 && healing > 0;
  const eligibility = resonanceEligibility(battle, save.inventory["crystal-bud"] ?? 0);

  const doublePulse = choosing && hasIncomingDoublePulse(battle);
  const agitationDelta = previous && beat ? beat.agitation - previous.agitation : 0;

  function onPanelKey(event: KeyboardEvent<HTMLDivElement>) {
    if (choosing && !paused && tab !== "moves" && keyboardAction(event.key) === "cancel") {
      event.stopPropagation();
      event.preventDefault();
      setTab("moves");
      return;
    }
    if (event.target instanceof HTMLOListElement && ["ArrowUp", "ArrowDown"].includes(event.key)) {
      // Keep the field controls from hijacking arrow scrolling in the log.
      event.stopPropagation();
      return;
    }
    navigateCommands(event);
  }

  return (
    <div className="mm-battle-panel" ref={panel} onKeyDown={onPanelKey}
      data-battle-stage={stage} data-motion={save.settings.reducedMotion ? "reduced" : "full"}>
      <div className="mm-battle-vitals" role="group" aria-label="Combatants">
        <VitalBar species={ally.speciesId} value={hp} max={ally.maxVitality} label="HP" side="ally"
          active={beat?.side === "ally" && beat.kind !== "impact"}
          delta={hpBefore === undefined ? 0 : hp - hpBefore} />
        <VitalBar species={enemy.speciesId} value={enemyValue}
          max={boss ? battle.maxStability : enemy.maxVitality} label={boss ? "Stability" : "HP"} side="foe"
          active={beat?.side === "enemy" && beat.kind !== "impact"}
          delta={enemyBefore === undefined ? 0 : enemyValue - enemyBefore} />
      </div>
      {beat && index !== undefined ? (
        <div className="mm-turn-readout" data-side={beat.side} data-beat-kind={beat.kind}>
          <div role="status" aria-live="polite" aria-atomic="true">
            <small>
              Turn {turn}
              {!boss && ` · Agitation ${beat.agitation}`}
              {agitationDelta !== 0 && <b className="mm-agitation-drop"> ↓{Math.abs(agitationDelta)}</b>}
            </small>
            <div className="mm-beat-source" key={index} aria-hidden="true">
              {beat.cue && beat.cue in stamps && <MoveStamp id={beat.cue as MoveId} />}
              {beat.side === "field" ? "Field" : SPECIES[beat.side === "ally" ? ally.speciesId : enemy.speciesId].name}
            </div>
            <p className="mm-battle-log">{beat.text}</p>
          </div>
          <button type="button" className="mm-beat-next" disabled={paused} data-battle-default
            onClick={() => onBeat(turn, index)}>Next <ChevronsRight aria-hidden="true" size={17} /></button>
        </div>
      ) : !choosing ? (
        <div className="mm-battle-result" aria-live="polite" data-outcome={battle.phase}>
          <div className="mm-outcome-crest" aria-hidden="true">
            <img src={fieldPlateUrl(battle.phase === "resonated" || battle.phase === "escaped" ? enemy.speciesId : ally.speciesId)} alt="" />
            {battle.phase === "resonated" && <Gem size={19} />}
          </div>
          <h2>{battle.phase === "resonated" ? `${SPECIES[enemy.speciesId].name} accepted the bond`
            : battle.phase === "lost" ? "Back to the tide stairs"
            : battle.phase === "escaped" ? "You stepped away"
            : boss ? "Pushed back" : "The way is clear"}</h2>
          {battle.phase !== "escaped" && <p>{battle.phase === "lost" ? "Your companions can rest on the dry landing."
            : boss ? "The tear is still open above the basin." : battle.log.at(-1) ||
              (battle.phase === "resonated" ? "A new crystal rests in Tavian’s cuff." : `${SPECIES[enemy.speciesId].name} retreats.`)}</p>}
          <button className="mm-primary" disabled={paused} data-battle-default onClick={onContinue}>
            Continue <ArrowRight size={16} aria-hidden="true" />
          </button>
        </div>
      ) : (
        <fieldset className="mm-battle-controls" aria-label="Battle commands" disabled={paused}>
          <p className="mm-battle-log mm-command-prompt" data-warning={doublePulse || undefined} role="status">
            <span>Turn {turn + 1}</span>
            {!boss && <span>Agitation {battle.agitation}</span>}
            {battle.mudbound > 1 && <span>Mudbound</span>}
            {doublePulse && <strong>Double pulse next · Try Guard</strong>}
          </p>
          <div className="mm-command-body">
          {tab === "moves" ? (
            <>
              <div className="mm-moves">
                {ally.moves.map((id) => {
                  const move = MOVES[id];
                  return <button
                    key={id}
                    data-battle-default={id === focusCommand || undefined}
                    data-move-kind={move.kind}
                    title={`${move.affinity} · ${move.description}`}
                    onClick={() => {
                      lastCommand.current = { allyId: ally.id, action: id };
                      onAction({ type: "move", moveId: id });
                    }}
                  >
                    <MoveStamp id={id} />
                    <span><strong>{move.name}</strong><small>{moveHint(id, boss)}</small></span>
                  </button>;
                })}
              </div>
              <div className="mm-battle-utility">
                <button data-rebound={doublePulse || undefined} data-battle-default={focusCommand === "guard" || undefined} onClick={() => {
                  lastCommand.current = { allyId: ally.id, action: "guard" };
                  onAction({ type: "guard" });
                }}><Shield size={14} aria-hidden="true" /> Guard</button>
                <button
                  data-ready={eligibility.eligible || undefined}
                  disabled={!eligibility.eligible}
                  aria-describedby="mm-resonance-reason"
                  onClick={() => onAction({ type: "resonate" })}
                >
                  <Gem size={14} aria-hidden="true" /> Resonate
                </button>
              </div>
              <p id="mm-resonance-reason" className="mm-resonance-reason">{eligibility.reason}</p>
            </>
          ) : tab === "switch" ? (
            <div className="mm-switch-list">
              {battle.allies.map((member, index) => (
                <button
                  key={member.id}
                  disabled={index === battle.activeIndex || member.vitality <= 0}
                  onClick={() => {
                    onAction({ type: "switch", index });
                    setTab("moves");
                  }}
                >
                  <img src={fieldPlateUrl(member.speciesId)} alt="" />
                  <span>
                    {SPECIES[member.speciesId].name}
                    <small>
                      {member.vitality}/{member.maxVitality} Vitality
                    </small>
                  </span>
                  {member.vitality === 0 ? "Resting" : index === battle.activeIndex ? "Active" : "Call"}
                </button>
              ))}
            </div>
          ) : tab === "log" ? (
            <ol className="mm-turn-history" aria-label="Recent battle actions" tabIndex={0}>
              {battle.log.map((message, index) => (
                <li key={index}>{message}</li>
              ))}
            </ol>
          ) : (
            <div className="mm-pack">
              <button
                disabled={!canHeal}
                onClick={() => {
                  onAction({ type: "item", itemId: "tincture" });
                  setTab("moves");
                }}
              >
                <span>Healing tincture <small>{potions === 0 ? "None left"
                  : !canHeal ? "HP full" : `Restore ${healing} HP`}</small></span>
                <b>×{potions}</b>
              </button>
              {battle.enemy.speciesId !== "rift-wretch" && (
                <button onClick={() => onAction({ type: "flee" })}>
                  Give them space
                </button>
              )}
            </div>
          )}
          </div>
          <div className="mm-battle-tabs" role="group" aria-label="Battle actions">
            {(["moves", "switch", "pack", "log"] as const).map((value) => (
              <button
                key={value}
                data-battle-default={(tab !== "moves" && tab === value) || undefined}
                aria-pressed={tab === value}
                onClick={() => setTab(value)}
              >
                {value === "moves"
                  ? "Moves"
                  : value === "switch"
                    ? "Switch"
                    : value === "pack"
                      ? "Satchel"
                      : "Log"}
              </button>
            ))}
          </div>
        </fieldset>
      )}
    </div>
  );
}
