import type { DialogueChoice, MesomonSaveV1, MillAction } from './types';

// One section of the mill race fills in pairs. The spillway empties three
// at once. Each starting level needs at least three turns to line up.
const tides = [
  { start: 2, target: 3 }, { start: 4, target: 2 },
  { start: 1, target: 4 }, { start: 5, target: 3 },
] as const;
export const MAX_LEVEL = 6;

export function millState(save: MesomonSaveV1) {
  const tide = tides[((save.journeySeed ?? 0) >>> 0) % tides.length];
  const level = save.questFlags.road_level;
  const stored = typeof level === 'number' && Number.isInteger(level) && level >= 0 && level <= MAX_LEVEL;
  return {
    level: save.questFlags.road_wheel_open ? tide.target : stored && level !== tide.target ? level : tide.start,
    target: tide.target,
  };
}

export const millChoices: DialogueChoice[] = [
  { id: 'fill', label: '+2', text: 'Fill' },
  { id: 'drain', label: '−3', text: 'Drain' },
  { id: 'leave', label: 'Exit', text: 'Step away' },
];

export function nextLevel(level: number, action: MillAction) {
  const next = level + (action === 'fill' ? 2 : action === 'drain' ? -3 : 0);
  return next >= 0 && next <= MAX_LEVEL ? next : level;
}

// At 0..6 at least one control is always usable. A nudge only suggests
// the first move in the shortest path from the player's current level.
export function millHint(level: number, target: number): 'fill' | 'drain' | undefined {
  const queue: { level: number; first?: 'fill' | 'drain' }[] = [{ level }];
  const visited = new Set([level]);
  for (const entry of queue) {
    if (entry.level === target) return entry.first;
    for (const action of ['fill', 'drain'] as const) {
      const value = nextLevel(entry.level, action);
      if (visited.has(value)) continue;
      visited.add(value);
      queue.push({ level: value, first: entry.first ?? action });
    }
  }
}
