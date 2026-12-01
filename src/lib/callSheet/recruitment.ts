import {
  generateRoster,
  positionCounts,
  positionMinimums,
  type Player,
  type Position,
} from "../../../supabase/functions/_shared/call-sheet/book";

export const rosterPositions = Object.keys(positionCounts) as Position[];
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
  const prospects = generateRoster(teamId)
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
