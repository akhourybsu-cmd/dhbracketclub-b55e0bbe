import type { DeepClaimBusinessMetric, DeepClaimSnapshot } from './types';
import type { CompanyPlanScope } from './companyPlan';
import { ASSAY_VERSION, createAssayPuzzle, inspectAssay, isAssayState } from './assayPuzzle';

// Company rank is a projection of lifetime results, independent of local puzzle
// progress, resource balances, current worker loadouts and the recent log window.
export const RANK_SOURCES: [DeepClaimBusinessMetric, string, number][] = [
  ['completed_mining_expeditions', 'Mining shifts', 10],
  ['max_completed_mining_depth', 'Deepest dig · m', 2],
  ['completed_surveys', 'Surveys', 8],
  ['installed_infrastructure', 'Installations', 15],
  ['collected_production_batches', 'Batches collected', 4],
  ['completed_research', 'Research projects', 25],
  ['completed_contracts', 'Deliveries', 35],
  ['kept_discoveries', 'Finds kept', 10],
];

const RANKS: [number, string][] = [
  [0, 'Greenhorn'], [10, 'Prospector'], [35, 'Trailblazer'], [80, 'Pit boss'],
  [160, 'Shaft master'], [300, 'Mine captain'], [500, 'Ore baron'],
  [800, 'Iron magnate'], [1200, 'Gold magnate'], [1800, 'Deep pioneer'],
  [2600, 'Claim legend'],
];

export function companyRank(snapshot: DeepClaimSnapshot) {
  const stats = snapshot.business?.stats;
  const sources = RANK_SOURCES.map(([metric, name, rate]) => {
    const count = stats?.[metric] ?? 0;
    return { name, count, rate, xp: count * rate };
  });
  const xp = sources.reduce((total, entry) => total + entry.xp, 0);
  const prestige = Math.max(0, Math.floor((xp - RANKS[RANKS.length - 1][0]) / 1000));
  const level = RANKS.filter(([cost]) => cost <= xp).length + prestige;
  const last = RANKS[Math.min(RANKS.length, level) - 1];
  const floor = last[0] + prestige * 1000;
  const next = RANKS[level] ?? [floor + 1000, 'Claim legend ' + (prestige + 2)];
  const awards = (snapshot.business_catalog?.milestones ?? []).flatMap(definition => {
    const record = snapshot.business?.milestones.find(item => item.key === definition.key);
    if (!record || record.claimed_at) return [];
    const source = sources[RANK_SOURCES.findIndex(([metric]) => metric === definition.metric)];
    return [{ ...definition, label: source?.name ?? definition.name, progress: record.progress,
      ready: record.progress >= definition.target }];
  }).sort((a, b) => Number(b.ready) - Number(a.ready) ||
    Math.min(1, b.progress / b.target) - Math.min(1, a.progress / a.target));
  return { xp, floor, level, name: last[1] + (prestige ? ' ' + (prestige + 1) : ''),
    next: next[0], nextName: next[1], sources, awards };
}
export type CompanyRank = ReturnType<typeof companyRank>;

export const LAMP_LENSES = [
  { name: 'Brass', color: '#ffc466', rank: 1 },
  { name: 'Jade', color: '#62edab', boards: 1 },
  { name: 'Glacier', color: '#7ae7ff', rank: 2 },
  { name: 'Amethyst', color: '#ce9aff', boards: 4 },
  { name: 'Ember', color: '#ff8564', rank: 4 },
  { name: 'Rose', color: '#ff9dbc', boards: 8 },
  { name: 'Moonstone', color: '#e5efff', rank: 6 },
  { name: 'Sunstone', color: '#ffdf42', boards: 12 },
  { name: 'Aurora', color: '#66ffdf', boards: 20 },
] as const;
export type Lens = typeof LAMP_LENSES[number];
export const lensUnlocked = (lens: Lens, rank: number, solved: number) =>
  'rank' in lens ? rank >= lens.rank : solved >= lens.boards;

export interface AssayRecord {
  solved: number;
  lamp: string;
  tiles: number[] | null;
  turns: number;
}
export const EMPTY_ASSAY: AssayRecord = { solved: 0, lamp: 'Brass', tiles: null, turns: 0 };
export function assayKey(scope: CompanyPlanScope) {
  return 'dh:deep-claim:assay:v' + ASSAY_VERSION + ':' +
    [scope.userId, scope.clubId, scope.companyId].map(encodeURIComponent).join(':');
}

// A local, cosmetic record only. Don't save answers, ore, credits, XP or world data.
export function readAssay(key: string): AssayRecord {
  try {
    const raw = localStorage.getItem(key);
    if (!raw || raw.length > 1024) return EMPTY_ASSAY;
    const saved = JSON.parse(raw);
    if (saved?.key !== key || !Number.isSafeInteger(saved.solved) || saved.solved < 0 || saved.solved > 1e8) return EMPTY_ASSAY;
    const lamp = LAMP_LENSES.find(lens => lens.name === saved.lamp)?.name ?? 'Brass';
    const clean = { ...EMPTY_ASSAY, lamp, solved: saved.solved };
    if (saved.tiles && Number.isSafeInteger(saved.turns) && saved.turns >= 0) {
      const board = createAssayPuzzle(saved.solved);
      if (isAssayState(board, saved.tiles) && !inspectAssay(board, saved.tiles).solved)
        return { ...clean, tiles: saved.tiles, turns: saved.turns };
    }
    return clean;
  } catch { return EMPTY_ASSAY; }
}

export function storeAssay(key: string, record: AssayRecord) {
  try {
    const previous = readAssay(key);
    if (previous.solved > record.solved) return previous;
    localStorage.setItem(key, JSON.stringify({ ...record, key }));
    return record;
  } catch { return null; }
}
