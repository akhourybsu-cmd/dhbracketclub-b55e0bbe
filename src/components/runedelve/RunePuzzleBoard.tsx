import { useMemo, useRef, type CSSProperties } from "react";
import { useRunePuzzleMotion } from "@/hooks/useRunePuzzleMotion";
import {
  ArrowUpRight,
  Check,
  ChevronUp,
  CircleDot,
  Footprints,
  Scan,
  DoorOpen,
  Gem,
  KeyRound,
  LockKeyhole,
  Orbit,
  Snowflake,
} from "lucide-react";
import { RuneSigil } from "./RuneSigil";
import { RuneEnemyArt, RuneHeroArt } from "./RuneArtwork";
import {
  movePuzzle,
  PUZZLE_DIRECTIONS,
  puzzleGuardianCalm,
  puzzleAreaIndex,
  puzzlePassageDestination,
  puzzleNeighbor,
  puzzleOpenGates,
  puzzleSigilsFilled,
} from "@/lib/runedelve/puzzles/engine";
import type { HeroClass } from "@/lib/runedelve/classConfig";
import type {
  PuzzleDirection,
  PuzzleRoom,
  PuzzleState,
} from "@/lib/runedelve/puzzles/types";
import "./runePuzzles.css";
import "./runeChamberBoard.css";

const COLOR_NAMES = {
  red: "Ember",
  blue: "Aether",
  green: "Verdant",
  gold: "Golden",
};
/** Gate bars disappear to reveal the steps when the last sigil is restored. */
function PortalArch({ open }: { open: boolean }) {
  return (
    <svg viewBox="0 0 52 52" fill="none" aria-hidden="true">
      <path d="M6 44V24a20 20 0 0 1 40 0v20H6Z" fill="#0b1013" stroke="currentColor" strokeWidth="2" />
      <path d="M12 42V24a14 14 0 0 1 28 0v18" fill={open ? "#193d3c" : "#13191c"} stroke="currentColor" strokeWidth="1.5" />
      <path d="m9 18 5 2m1-12 4 5m7-9v6m11-2-4 5m10 5-5 2M6 29h6m28 0h6M6 37h6m28 0h6" stroke="currentColor" opacity=".78" />
      {open ? (
        <g stroke="currentColor" strokeLinejoin="round">
          <path d="m24 16 2-4 2 4 4 2-4 2-2 4-2-4-4-2Z" fill="currentColor" />
          <path d="M20 32h12l2 3H18l2-3Zm-3 5h18l3 4H14l3-4ZM12 43h28l4 4H8l4-4Z" fill="#244340" strokeWidth="1.4" />
        </g>
      ) : (
        <g stroke="currentColor" strokeWidth="2">
          <path d="M17 15v21l2 4 1-4V13m5-3v25l1 5 1-5V10m5 3v23l1 4 2-4V15" fill="currentColor" opacity=".65" />
          <path d="M12 24h28M13 31h26M5 45h42" />
        </g>
      )}
    </svg>
  );
}

export function RunePuzzleBoard({
  room,
  state,
  avatar,
  disabled,
  motionPaused = disabled,
  hint,
  coachedCell,
  walkTarget,
  onDirection,
  onDistantTap,
}: {
  room: PuzzleRoom;
  state: PuzzleState;
  avatar: HeroClass;
  disabled?: boolean;
  motionPaused?: boolean;
  hint?: PuzzleDirection | null;
  coachedCell?: number;
  walkTarget?: number | null;
  onDirection: (direction: PuzzleDirection) => void;
  onDistantTap?: (cell: number) => void;
}) {
  const { motion, sequence, paused: motionSuppressed } = useRunePuzzleMotion(
    room, state, motionPaused,
  );
  const start = useRef<{
    x: number;
    y: number;
    pointerId: number;
    cell: number | null;
  } | null>(null);
  const gates = new Set(puzzleOpenGates(room, state));
  const area = puzzleAreaIndex(state.player);
  const areaOffset = area * 36;
  const calm = puzzleGuardianCalm(room, state);
  const portalOpen = puzzleSigilsFilled(room, state) === room.sigils.length;
  const legalSteps = useMemo(() => PUZZLE_DIRECTIONS.flatMap((direction) => {
    const cell = puzzleNeighbor(room, state.player, direction);
    if (cell == null) return [];
    const outcome = movePuzzle(room, state, direction);
    if (!outcome.moved) return [];
    const stone = state.stones.find((item) => item.cell === cell);
    const landing = stone && outcome.state.stones.find((item) => item.id === stone.id)?.cell;
    const slide = landing !== undefined && landing !== puzzleNeighbor(room, cell, direction);
    return [{ cell, direction, stone, landing, slide }];
  }), [room, state]);
  const hintedCell = hint ? puzzleNeighbor(room, state.player, hint) : -1;
  const tap = (cell: number) => {
    if (disabled) return;
    const direction = PUZZLE_DIRECTIONS.find(
      (d) => puzzleNeighbor(room, state.player, d) === cell,
    );
    if (direction) onDirection(direction);
    else if (cell !== state.player || walkTarget != null) onDistantTap?.(cell);
  };
  return (
    <div className="rp-board-frame" data-area-index={area} data-chamber-chapter={room.chapter}>
      <div
        key={area}
        className="rp-board"
        role="group"
        aria-label="Rune chamber. Tap floor to walk, tap an adjacent runestone to push, or swipe one step."
        tabIndex={0}
        data-testid="puzzle-board"
        data-puzzle-room={room.id}
        data-area-index={area}
        data-motion-active={!!motion}
        data-motion-kind={motion?.kind}
        data-motion-sequence={sequence}
        data-motion-paused={motionSuppressed}
        onPointerDown={(event) => {
          if (!disabled && event.isPrimary && event.button === 0) {
            const tile =
              event.target instanceof Element
                ? event.target.closest<HTMLElement>("[data-puzzle-cell]")
                : null;
            start.current = {
              x: event.clientX,
              y: event.clientY,
              pointerId: event.pointerId,
              cell: tile ? Number(tile.dataset.puzzleCell) : null,
            };
          }
        }}
        onPointerCancel={() => {
          start.current = null;
        }}
        onPointerUp={(event) => {
          const origin = start.current;
          start.current = null;
          if (!origin || disabled || origin.pointerId !== event.pointerId)
            return;
          const dx = event.clientX - origin.x,
            dy = event.clientY - origin.y;
          if (Math.max(Math.abs(dx), Math.abs(dy)) < 22) {
            if (origin.cell !== null) tap(origin.cell);
            return;
          }
          onDirection(
            Math.abs(dx) > Math.abs(dy)
              ? dx > 0
                ? "right"
                : "left"
              : dy > 0
                ? "down"
                : "up",
          );
        }}
      >
        {Array.from({ length: 36 }, (_, localCell) => {
          const cell = areaOffset + localCell;
          const stone = state.stones.find((item) => item.cell === cell);
          const sigil = room.sigils.find((item) => item.cell === cell);
          const wall = room.walls.includes(cell),
            isPlayer = state.player === cell;
          const isGate = room.gates.includes(cell),
            gateOpen = gates.has(cell);
          const isIce = room.ice.includes(cell),
            isPlate = room.plates.includes(cell);
          const isGuardian = room.guardian?.cell === cell;
          const isTreasure =
            room.treasures.includes(cell) && !state.collected.includes(cell);
          const isExit = room.exit === cell;
          const key = room.keys?.find(
            (item) => item.cell === cell && !state.keys?.includes(item.color),
          );
          const door = room.doors?.find((item) => item.cell === cell);
          const doorOpen = !!door && !!state.keys?.includes(door.color);
          const passage = room.passages?.find(
            (item) => item.a === cell || item.b === cell,
          );
          const destination = passage
            ? puzzlePassageDestination(room, cell)
            : null;
          const destinationArea =
            destination === null ? area : puzzleAreaIndex(destination);
          const destinationKnown =
            destinationArea === area ||
            state.visitedAreas?.includes(destinationArea);
          const matched = !!stone && sigil?.color === stone.color;
          const step = legalSteps.find((move) => move.cell === cell);
          const slideArrival = legalSteps.find((move) => move.slide && move.landing === cell);
          const walkArrival = walkTarget === cell && !isPlayer;
          const labels = [
            wall ? "Wall" : "Floor",
            isIce && "ice",
            isPlate && "pressure plate",
            isGate && `${gateOpen ? "open" : "closed"} gate`,
            sigil &&
              `${COLOR_NAMES[sigil.color]} sigil${matched ? ", restored" : ""}`,
            stone && `${COLOR_NAMES[stone.color]} runestone`,
            stone && sigil && !matched && "different sigil underneath",
            step?.stone && `push ${step.direction}`,
            slideArrival?.stone && `${COLOR_NAMES[slideArrival.stone.color]} slide landing`,
            walkArrival && "walking destination",
            isGuardian && `${room.guardian!.name}, ${calm ? "calm" : "warded"}`,
            isTreasure && "treasure",
            isExit && `${portalOpen ? "restored" : "inactive"} portal`,
            key && `${COLOR_NAMES[key.color]} key`,
            door &&
              `${COLOR_NAMES[door.color]} ${doorOpen ? "unlocked" : "locked"} door`,
            passage &&
              (passage.kind === "rift"
                ? "paired rift; delvers only"
                : destinationKnown
                  ? `passage to ${room.areas?.[destinationArea]?.title ?? `room ${destinationArea + 1}`}`
                  : "passage to an undiscovered room"),
            isPlayer && "your delver",
          ]
            .filter(Boolean)
            .join(", ");
          return (
            <button
              key={cell}
              type="button"
              tabIndex={-1}
              disabled={disabled}
              // Pointer gestures are handled on release, even when a mobile
              // browser omits its compatibility click after a swipe. Keep
              // native keyboard and assistive activation without double moves.
              onClick={(event) => {
                if (event.detail === 0) tap(cell);
              }}
              className={`rp-tile${wall ? " is-wall" : ""}${isPlayer ? " is-player" : ""}${step ? " is-neighbor" : ""}${isIce ? " is-ice" : ""}${isGate && !gateOpen ? " is-gated" : ""}${matched ? " is-restored" : ""}${hintedCell === cell ? " is-hinted" : ""}${coachedCell === cell ? " is-coached" : ""}${passage ? " is-passage" : ""}${passage?.kind === "rift" ? " is-rift" : ""}${door && !doorOpen ? " is-locked-door" : ""}`}
              data-puzzle-cell={cell}
              data-push-direction={step?.stone ? step.direction : undefined}
              data-slide-landing={slideArrival?.stone?.color}
              data-walk-target={walkArrival || undefined}
              data-puzzle-stone={stone?.color}
              data-puzzle-player={isPlayer || undefined}
              data-moving-delver={isPlayer && motion?.actors.some((actor) => actor.id === "delver") || undefined}
              data-moving-stone={stone && motion?.actors.some((actor) => actor.id === stone.id) || undefined}
              data-puzzle-effect={motion?.effects.get(cell)?.join(" ")}
              data-puzzle-passage={
                passage ? (passage.kind ?? "passage") : undefined
              }
              data-puzzle-key={key?.color}
              data-puzzle-door={door?.color}
              data-door-open={door ? doorOpen : undefined}
              aria-label={`Row ${Math.floor(localCell / 6) + 1}, column ${(localCell % 6) + 1}: ${labels}`}
            >
              {!wall && (
                <>
                  {passage && (
                    <span
                      className={`rp-passage${passage.kind === "rift" ? " is-rift" : ""}`}
                      aria-hidden="true"
                    >
                      {passage.kind === "rift" ? <Orbit /> : <DoorOpen />}
                      {passage.kind !== "rift" && (
                        <small>
                          {destinationKnown ? destinationArea + 1 : "?"}
                          <ArrowUpRight />
                        </small>
                      )}
                    </span>
                  )}
                  {door && (
                    <span
                      className={`rp-key-door${doorOpen ? " is-open" : ""}`}
                      data-color={door.color}
                      aria-hidden="true"
                    >
                      {doorOpen ? <DoorOpen /> : <LockKeyhole />}
                    </span>
                  )}
                  {key && (
                    <span
                      className="rp-key"
                      data-color={key.color}
                      aria-hidden="true"
                    >
                      <KeyRound />
                    </span>
                  )}
                  {isIce && (
                    <Snowflake
                      className="rp-floor-icon rp-ice-icon"
                      aria-hidden="true"
                    />
                  )}
                  {isPlate && (
                    <CircleDot
                      className={`rp-floor-icon rp-plate-icon${isPlayer || stone ? " is-pressed" : ""}`}
                      aria-hidden="true"
                    />
                  )}
                  {sigil && (
                    <span className="rp-sigil" data-color={sigil.color}>
                      <RuneSigil type={sigil.color} />
                    </span>
                  )}
                  {isExit && (
                    <span
                      className={`rp-portal${portalOpen ? " is-open" : ""}`}
                    >
                      <PortalArch open={portalOpen} />
                    </span>
                  )}
                  {isTreasure && (
                    <Gem
                      className={`rp-treasure${isGuardian ? " is-guarded" : ""}`}
                      aria-hidden="true"
                    />
                  )}
                  {isGate && (
                    <span
                      className={`rp-gate${gateOpen ? " is-open" : ""}`}
                      aria-hidden="true"
                    >
                      <i />
                      <i />
                      <i />
                    </span>
                  )}
                  {isGuardian && (
                    <span className={`rp-guardian${calm ? " is-calm" : ""}`}>
                      <RuneEnemyArt
                        archetypeId={room.guardian!.archetypeId}
                        name={room.guardian!.name}
                      />
                      <span
                        data-color={room.guardian!.color}
                        className="rp-guardian-seal"
                      >
                        <RuneSigil type={room.guardian!.color} />
                      </span>
                      {!calm && (
                        <LockKeyhole
                          className="rp-guardian-lock"
                          aria-hidden="true"
                        />
                      )}
                    </span>
                  )}
                  {stone && (
                    <span className="rp-stone" data-color={stone.color}>
                      <RuneSigil type={stone.color} />
                    </span>
                  )}
                  {stone && sigil && (
                    <span className="rp-socket-mark" data-color={sigil.color} data-restored={matched} aria-hidden="true">
                      {matched ? <Check /> : <RuneSigil type={sigil.color} />}
                    </span>
                  )}
                  {step?.stone && (
                    <ChevronUp className="rp-push-arrow" data-direction={step.direction} aria-hidden="true" />
                  )}
                  {slideArrival?.stone && (
                    <Scan className="rp-slide-landing" data-color={slideArrival.stone.color} aria-hidden="true" />
                  )}
                  {walkArrival && <Footprints className="rp-walk-target" aria-hidden="true" />}
                  {(isPlate || isIce) && (
                    <span className="rp-floor-marks" aria-hidden="true">
                      {isPlate && (
                        <CircleDot
                          className={isPlayer || stone ? "is-pressed" : ""}
                        />
                      )}
                      {isIce && <Snowflake />}
                    </span>
                  )}
                  {isPlayer && (
                    <span className="rp-delver">
                      <RuneHeroArt cls={avatar} />
                    </span>
                  )}
                </>
              )}
            </button>
          );
        })}
        {!!motion?.actors.length && (
          <div className="rp-motion-layer" aria-hidden="true" key={motion.sequence}>
            {motion.actors.map((actor) => {
              const from = actor.from % 36, to = actor.to % 36;
              const dx = from % 6 - to % 6;
              const dy = Math.floor(from / 6) - Math.floor(to / 6);
              const restored = !!actor.color && room.sigils.some(
                (sigil) => sigil.cell === actor.to && sigil.color === actor.color,
              );
              return (
                <span
                  className={`rp-motion-actor ${actor.color ? "is-stone" : "is-delver"}${restored ? " is-restored" : ""}`}
                  key={actor.id}
                  style={{
                    gridColumn: to % 6 + 1,
                    gridRow: Math.floor(to / 6) + 1,
                    "--rp-move-x": `calc(${dx * 100}% + ${dx * 3}px)`,
                    "--rp-move-y": `calc(${dy * 100}% + ${dy * 3}px)`,
                  } as CSSProperties}
                >
                  {actor.color ? (
                    <span className="rp-stone" data-color={actor.color}>
                      <RuneSigil type={actor.color} />
                    </span>
                  ) : (
                    <span className="rp-delver"><RuneHeroArt cls={avatar} /></span>
                  )}
                </span>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
