import { applicableInfrastructure } from './field';
import { calculateDeepModifiers, crewThermalReduction } from './deepOperations';
import type { DeepClaimPoint, DeepClaimSnapshot, DeepClaimTile, DeepClaimInfrastructure } from './types';

export type JournalTab = 'whistle' | 'page' | 'landing' | 'patches';
export type BranchTag = DeepClaimPoint & { name: string };
export type ProspectPin = BranchTag & { goal: string; teamId: string | null };
export type JournalNotes = {
  shift?: string;
  branch?: BranchTag;
  pins: ProspectPin[];
  seen: Partial<Record<JournalTab, string>>;
};
export const markKey = ({ x,y }: DeepClaimPoint) => x + ':' + y;
export const validLabel = (value: unknown): value is string =>
  typeof value === 'string' && /^[\p{L}\p{N}][\p{L}\p{N} .’'&-]{0,23}$/u.test(value) && value === value.trim();

export function journalKey(data?: DeepClaimSnapshot | null) {
  const camp = data?.company;
  return camp ? 'dh:deep-claim:journal:v1:' + [camp.club_id,camp.user_id,camp.id].map(encodeURIComponent).join(':') : '';
}

// Names and read markers are the only durable local data. The game always
// resolves the actual crew, position and outcome against the current company.
export function readNotes(key: string, raw: string | null): JournalNotes {
  const clean: JournalNotes = { pins: [], seen: {} };
  if (!key || !raw || raw.length > 8192) return clean;
  try {
    const notes = JSON.parse(raw);
    if (notes?.key !== key) return clean;
    if (validLabel(notes.shift)) clean.shift = notes.shift;
    const validPoint = (tag: BranchTag) => Number.isInteger(tag?.x) && Number.isInteger(tag?.y) && validLabel(tag?.name);
    if (validPoint(notes.branch)) {
      const { x,y,name } = notes.branch;
      clean.branch = { x,y,name };
    }
    if (Array.isArray(notes.pins)) for (const pin of notes.pins.slice(0,8)) {
      if (!validPoint(pin) || clean.pins.some(item => markKey(item) === markKey(pin))) continue;
      const { x,y,name,goal,teamId } = pin;
      clean.pins.push({ x,y,name,goal: validLabel(goal) ? goal : '',teamId: typeof teamId === 'string' && teamId.length <= 80 ? teamId : null });
    }
    for (const tab of ['whistle','page','landing','patches'] as const) {
      const token = notes.seen?.[tab];
      if (typeof token === 'string' && token.length <= 200) clean.seen[tab] = token;
    }
  } catch { /* A corrupt notebook cannot affect the mine or its progress. */ }
  return clean;
}

export function journalFacts(data?: DeepClaimSnapshot | null) {
  const evidence = data?.management?.stories;
  const tiles = new Map(data?.world?.tiles.map(tile => [markKey(tile),tile]));
  const staff = new Map(data?.workers.map(worker => [worker.id,worker]));
  const overlap = evidence?.overlap_at ?? null;
  const journal = evidence?.journal ?? null;
  const landing = evidence?.landing ?? null;
  const patches = evidence?.patches ?? [];
  const crewNames = (ids: string[]) => ids.map(id => staff.get(id)?.name).filter(Boolean).join(' · ');
  const lastLanding = landing && crewNames(landing.worker_ids) ? { depth: landing.y, crew: crewNames(landing.worker_ids) } : undefined;
  const equipped = data?.equipment?.find(item => item.definition_key === 'nickel_heatshield' && item.worker_id && item.durability > 0 && staff.has(item.worker_id));
  const bearer = equipped ? staff.get(equipped.worker_id) : undefined;
  const stamps: Partial<Record<JournalTab, string>> = {
    whistle: overlap ?? undefined,
    page: journal ? journal.id + ':' + journal.status : undefined,
    landing: landing ? landing.id + (bearer ? ':fitted' : '') : undefined,
    patches: patches.length ? patches.length + ':' + patches[patches.length-1].id : undefined,
  };
  return { overlap,journal,landing,lastLanding,patches,tiles,staff,crewNames,bearer,stamps };
}

/** Compare the same hypothetical mining job with and without installed cooling
 * and current shields. This is a work-time penalty, never a haul forecast. */
export function landingHeat(data: DeepClaimSnapshot) {
  const landing = data.management?.stories?.landing;
  if (!landing || landing.y < 600) return null;
  const ids = landing.worker_ids;
  if (!ids.length || ids.length > 3 || new Set(ids).size !== ids.length) return null;
  const crew = data.workers.filter(worker => ids.includes(worker.id));
  if (crew.length !== ids.length) return null;
  const engineering = Math.floor(crew.reduce((sum,w) => sum+w.stats.engineering,0) / crew.length);
  const ventilation = applicableInfrastructure(landing,[],data.infrastructure ?? []).find(item => item.key === 'ventilation');
  const gear = crewThermalReduction(ids,data.equipment ?? []);
  function penalty(ventilation_strength: number, gear_reduction_percent: number) {
    return calculateDeepModifiers({mode:'extract',depth:landing.y,raw_work_seconds:100,lift_discount_percent:0,engineering,ventilation_strength,gear_reduction_percent}).heat_penalty_percent;
  }
  return { base: penalty(0,0), current: penalty(ventilation?.strength ?? 0, gear) };
}

/** The two snapshots have different time bases. For a seam we can compare its
 * original amount with today's balance; this is never attributed to one haul.
 * Installation receipts prove when a previously empty slot became operational. */
export function driftChanges(data:DeepClaimSnapshot) {
  const installed = new Map(data.infrastructure?.filter(job => job.status==='installed' && job.installed_at)
    .map(job => [markKey(job),job]));
  const dates = new Map<string,number>();
  function note(point:DeepClaimPoint, at:string) {
    const key = markKey(point);
    dates.set(key,Math.max(dates.get(key) ?? 0, Date.parse(at)));
  }
  for (const task of data.expeditions) {
    if (task.status!=='active' && (task.mode==='extract' || task.mode==='explore')) note(task.target,task.completes_at);
  }
  for (const patch of data.management?.stories?.patches ?? []) note(patch,patch.at);
  for (const job of installed.values()) note(job,job.installed_at!);
  const selected: { tile:DeepClaimTile; project?:DeepClaimInfrastructure; rank:number }[] = [];
  // Do not sort or keep a copy of the entire mine for a three-site recap.
  for (const tile of data.world?.tiles ?? []) {
    const key = markKey(tile);
    const project = installed.get(key);
    if (project ? tile.remaining!==0 : !tile.material || tile.initial_amount<=tile.remaining) continue;
    selected.push({tile,project,rank:dates.get(key) ?? 0});
    selected.sort((a,b) => b.rank-a.rank || b.tile.y-a.tile.y || a.tile.x-b.tile.x);
    if (selected.length>3) selected.pop();
  }
  return selected;
}
