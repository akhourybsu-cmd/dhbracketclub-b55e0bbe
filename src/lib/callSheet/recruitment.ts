import {
  archetypeRatings,
  archetypes,
  generateRoster,
  playerBio,
  positionCounts,
  positionMinimums,
  rolesFor,
  type Player,
  type Position,
} from "../../../supabase/functions/_shared/call-sheet/book";
import { availableProspectName, playerNameKey, scoutingClassNames } from "./prospectNames";
export { cleanPlayerName, playerNameKey } from "./prospectNames";

export const rosterPositions = Object.keys(positionCounts) as Position[];
export function hasPlayerName(roster: Player[], name: string, exceptId?: string) {
  const key = playerNameKey(name);
  return roster.some((p) => p.id !== exceptId && playerNameKey(p.name) === key);
}

/** Existing shared names may stay on their original slots. Adding a new namesake is blocked. */
export function rosterNameConflicts(roster: Player[], savedRoster: Player[] = []) {
  const groups = new Map<string, Player[]>();
  const signedBySlot = new Map(savedRoster.map((p) => [p.id, p]));
  for (const p of roster) {
    const key = playerNameKey(p.name);
    const group = groups.get(key);
    if (group) group.push(p);
    else groups.set(key, [p]);
  }
  const errors: string[] = [];
  for (const [key, group] of groups) {
    if (!key || group.length < 2) continue;
    const added = group.some((p) => {
      const previous = signedBySlot.get(p.id);
      return !previous || previous.athleteId !== p.athleteId || playerNameKey(previous.name) !== key;
    });
    if (added) errors.push(`A player named ${group[0].name.trim()} is already on this roster.`);
  }
  return errors;
}

export function rosterCoverage(roster: Player[]) {
  return rosterPositions.map((position) => {
    const players = roster.filter((p) => p.position === position);
    return {
      position,
      signed: players.length,
      capacity: positionCounts[position],
      dressed: players.filter((p) => p.active).length,
      minimum: positionMinimums[position],
    };
  });
}
export const positionNames: Record<Position, string> = {
  QB: "Quarterback",
  RB: "Running back",
  WR: "Wide receiver",
  TE: "Tight end",
  OL: "Offensive line",
  DL: "Defensive line",
  LB: "Linebacker",
  DB: "Defensive back",
  K: "Kicker",
  P: "Punter",
  LS: "Long snapper",
};

const jerseyRanges: Record<Position, ReadonlyArray<readonly [number, number]>> = {
  QB: [[0, 19]],
  RB: [[0, 49]],
  WR: [
    [0, 19],
    [80, 89],
  ],
  TE: [
    [0, 49],
    [80, 89],
  ],
  OL: [[50, 79]],
  DL: [
    [50, 79],
    [90, 99],
  ],
  LB: [
    [0, 59],
    [90, 99],
  ],
  DB: [[0, 49]],
  K: [[0, 19]],
  P: [[0, 19]],
  LS: [[40, 79]],
};

/** A proposed signing. The open slot always supplies the position and talent budget. */
export function generatePlayerPreview(
  slot: Player,
  roster: Player[],
  previousName = "",
  draw: () => number = Math.random,
): Player {
  const pick = <T>(values: readonly T[]) => values[Math.floor(draw() * values.length)];
  const seed = "prospect-" + Math.floor(draw() * 0x100000000).toString(36);
  const signedNames = new Set([...roster.map((p) => playerNameKey(p.name)), playerNameKey(previousName)]);
  const name = availableProspectName(signedNames, draw);
  const used = new Set(roster.map((p) => p.number));
  const jerseys = Array.from({ length: 100 }, (_, n) => n).filter((n) => !used.has(n));
  const usualJerseys = jerseys.filter((n) =>
    jerseyRanges[slot.position].some(([lo, hi]) => n >= lo && n <= hi),
  );
  const room = roster.filter((p) => p.position === slot.position);
  const assignments = rolesFor(slot.position);
  const openRoles = assignments.filter((role) => !room.some((p) => p.role === role));
  const role = openRoles.includes(slot.role) ? slot.role : pick(openRoles.length ? openRoles : assignments);
  const archetype = pick(archetypes);
  return {
    ...slot,
    name,
    number: pick(usualJerseys.length ? usualJerseys : jerseys),
    role,
    archetype,
    ratings: archetypeRatings(slot, archetype),
    bio: playerBio({ ...slot, id: seed, athleteId: undefined, bio: undefined }),
  };
}

function takeNumber(used: Set<number>, preferred: number, first: number) {
  let value = preferred;
  if (used.has(value)) {
    value = first;
    while (used.has(value)) value++;
  }
  used.add(value);
  return value;
}

/** A read-only offer for the remaining founding slots. Signing is a separate coach action. */
export function scoutVacancies(teamId: string, signed: Player[]): Player[] {
  const occupied = new Set(signed.map((p) => p.id));
  const numbers = new Set(signed.map((p) => p.number));
  const depths = new Map(
    rosterPositions.map((pos) => [
      pos,
      new Set(signed.filter((p) => p.position === pos).map((p) => p.depth)),
    ]),
  );
  const slots = generateRoster(teamId);
  const names = scoutingClassNames(teamId, slots, signed);
  const prospects = slots
    .map((p, i) => ({ ...p, name: names[i] }))
    .filter((p) => !occupied.has(p.id))
    .map((p) => ({
      ...p,
      number: takeNumber(numbers, p.number, 0),
      depth: takeNumber(depths.get(p.position)!, p.depth, 1),
    }));
  // Preserve the coach's existing depth chart and game-day choices. Cover the
  // minimum in each room before distributing the remaining active places.
  const dressed = new Set<string>();
  const active = signed.filter((p) => p.active);
  const preferred = [...prospects].sort((a, b) => Number(b.active) - Number(a.active));
  for (const pos of rosterPositions) {
    const needed = Math.max(0, positionMinimums[pos] - active.filter((p) => p.position === pos).length);
    for (const p of preferred.filter((p) => p.position === pos).slice(0, needed)) dressed.add(p.id);
  }
  for (const p of preferred) {
    if (dressed.size + active.length >= 48) break;
    dressed.add(p.id);
  }
  return prospects.map((p) => ({ ...p, active: dressed.has(p.id) }));
}
