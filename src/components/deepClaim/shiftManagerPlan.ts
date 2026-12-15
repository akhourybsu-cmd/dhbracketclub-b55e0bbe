import { RESOURCE_BY_ID } from '@/lib/deepClaim/catalog';
import { compareLoadouts } from '@/lib/deepClaim/loadout';
import { DEEP_CLAIM_WORLD_WIDTH, type DeepClaimMineralId, type DeepClaimPoint, type DeepClaimSnapshot } from '@/lib/deepClaim/types';
import type { ShiftManagement, ShiftPolicy, ShiftProps } from '@/lib/deepClaim/night';
import { energyCost } from '@/lib/deepClaim/simulation';
import { claimTargets } from './display';

export type OrderCrew = ShiftPolicy['crews'][number];
export type ApprovedSite = ShiftPolicy['sites'][number];
export type KnownSite = DeepClaimPoint & { material: DeepClaimMineralId; remaining: number };
export const sameSite = ([x, y]: ApprovedSite, point: DeepClaimPoint) => x === point.x && y === point.y;
export const isRunning = (order: ShiftManagement['order']) => order?.status === 'working' || order?.status === 'wrapping';

/** Public extraction routes only. Frontier hints and deposits behind intact walls are never choices. */
export function managerSites(snapshot: DeepClaimSnapshot): KnownSite[] {
  const seen = new Map(snapshot.world?.tiles.map(tile => [tile.y * DEEP_CLAIM_WORLD_WIDTH + tile.x, tile]));
  return claimTargets(snapshot, 'extract').flatMap(point => {
    const tile = seen.get(point.y * DEEP_CLAIM_WORLD_WIDTH + point.x);
    return tile?.material && tile.remaining > 0 ? [{ ...point, material: tile.material, remaining: tile.remaining }] : [];
  });
}

export function blankOrder(initial?: KnownSite): ShiftPolicy {
  return {
    version: 1, mode: 'available', crews: [], sites: initial ? [[initial.x, initial.y]] : [],
    priority: initial ? [initial.material] : [], quotas: {}, allow_other_materials: false,
    max_elapsed_minutes: 360, max_spend: 0, cash_floor: 25, energy_floor: 1, min_margin: 0,
    storage_headroom: 5, max_delay_risk_bps: 1000, gear_floor: 0, store_order_cargo: true, store_extra_job_ids: [],
  };
}

export function swapRows<T>(values: T[], index: number, direction: -1 | 1) {
  const next = values.slice();
  const target = index + direction;
  if (target >= 0 && target < values.length) [next[index], next[target]] = [next[target], next[index]];
  return next;
}

/** A draft is a finite list of actual sites. Removing the last site of a material
 * removes its quota as well. Other priorities and their relative order survive. */
export function withSites(draft: ShiftPolicy, sites: ApprovedSite[], known: KnownSite[]): ShiftPolicy {
  const materials = new Set(sites.flatMap(point => {
    const site = known.find(item => sameSite(point, item));
    return site ? [site.material] : [];
  }));
  const retained = draft.priority.filter((material): material is DeepClaimMineralId => materials.has(material as DeepClaimMineralId));
  const priority = [...new Set([...retained, ...materials])];
  const quotas = Object.fromEntries(priority.flatMap(key => draft.quotas[key] ? [[key, draft.quotas[key]]] : []));
  return { ...draft, sites, priority, quotas, allow_other_materials: false };
}

export function workerNames(snapshot: DeepClaimSnapshot, ids: string[]) {
  return ids.map(id => snapshot.workers.find(worker => worker.id === id)?.name ?? 'Former worker').join(' · ');
}

export function crewIssue(snapshot: DeepClaimSnapshot, management: ShiftManagement, crew: OrderCrew) {
  const team = management.teams.find(team => team.id === crew.team_id);
  if (!team || team.worker_ids.length !== crew.worker_ids.length || !team.worker_ids.every((id,index) => crew.worker_ids[index] === id)) {
    return 'Roster changed. Remove this crew and select again.';
  }
  const workers = snapshot.workers.filter(worker => crew.worker_ids.includes(worker.id));
  if (workers.length !== crew.worker_ids.length) return 'A worker left the roster.';
  const busy = workers.find(worker => worker.assigned_job_id);
  if (busy) return `${busy.name} is on shift.`;
  if (!crew.minutes.length) return 'Choose at least one shift length.';
  const low = workers.find(worker => worker.energy < Math.min(...crew.minutes.map(energyCost)));
  return low ? `${low.name} needs more energy.` : null;
}

/** Upper bounds, never charges. A signed worker has at most six energy even
 * across midnight. No unapproved shift length can increase this ceiling. */
export function orderEnvelope(snapshot: DeepClaimSnapshot, crews: OrderCrew[]) {
  let fees = 0, wages = 0;
  const people = crews.map(crew => {
    const workers = snapshot.workers.filter(worker => crew.worker_ids.includes(worker.id));
    const unit = workers.reduce((sum, worker) => sum + (worker.wage ?? 0), 0);
    const maximum = Math.min(6, crew.starts * Math.max(0, ...crew.minutes.map(energyCost)));
    wages += unit * maximum;
    fees += (crew.starts - 1) * 2;
    return { maximum, unit };
  });
  return { wages, fees, people, total: wages + fees };
}

export function optionalLoads(snapshot: DeepClaimSnapshot, management: ShiftManagement) {
  const assigned = new Set([...management.grants, ...management.events.filter(event => event.kind === 'start' && event.order_id && event.job_id).map(event => event.job_id)]);
  const manual = snapshot.expeditions.filter(job => job.status === 'active' && !assigned.has(job.id) && !job.tutorial
    && (job.mode === 'extract' || job.mode === 'explore')).map(job => ({
      id: job.id, name: workerNames(snapshot, job.worker_ids), at: job.completes_at, equipment: false,
    }));
  const production = (snapshot.production_jobs ?? []).filter(job => job.status === 'active').map(job => ({
    id: job.id, name: job.recipe_snapshot?.name ?? snapshot.recipes?.find(recipe => recipe.key === job.recipe_key)?.name ?? 'Workshop order',
    at: job.completes_at, equipment: job.equipment_outputs.length > 0 || !Object.values(job.outputs).some(n => n > 0),
  }));
  return [...manual, ...production].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

export function orderClock(instant: string, zone: string) {
  if (!Number.isFinite(Date.parse(instant))) return 'Time unavailable';
  return new Intl.DateTimeFormat('en-US', { timeZone: zone, weekday: 'short', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }).format(new Date(instant));
}

type Destination = Parameters<ShiftProps['open']>[0];
const reasons: Record<string, [string, Destination?, string?]> = {
  ready_manual_haul: ['A load needs your approval.', 'storage', 'Review cargo'],
  ready_production: ['A workshop order is waiting.', 'industry', 'Open workshop'],
  storage_full: ['There’s too little space for another shift.', 'stores', 'Make room'],
  storage_headroom: ['The next load would use your reserved space.', 'stores', 'Make room'],
  find_review: ['Your finds need review.', 'finds', 'Inspect finds'],
  crew_changed: ['A worker or their gear changed.', 'teams', 'Review crews'],
  energy_floor: ['The next shift would use reserved energy.', 'teams', 'Review crews'],
  gear_floor: ['The next shift would wear gear past your limit.', 'staff', 'Inspect gear'],
  min_margin: ['The low estimate falls short after wages and fees. Choose a richer seam or lower the minimum margin.'],
  cash_floor: ['The next shift would dip into your reserve.', 'stores', 'Review stock'],
  site_busy: ['Another crew has that seam.', 'teams', 'Review crews'],
  exhausted: ['The previous seam was worked out.', 'explore', 'Explore nearby'],
  no_eligible_site: ['No approved seam is available.', 'explore', 'Explore nearby'],
  goal_met: ['The target is in storage.'],
  window_closed: ['The shift window closed.'],
  spend_cap: ['The next shift exceeds your spending limit.'],
  review_required: ['The site changed. Review your instructions.'],
  owner_stop: ['No further starts.'],
  authority_revoked: ['Automatic work was switched off. Start a fresh order to resume.'],
  risk_limit: ['The delay chance exceeds your limit.'],
  stopped: ['Future departures cancelled.'],
};

export function explainHold(reason: string): [string, Destination?, string?] {
  return Object.prototype.hasOwnProperty.call(reasons, reason) ? reasons[reason] : [reason.replace(/_/g, ' ')];
}

// A comparison deliberately models one named crew and one disclosed seam.
// The actual review still checks risk, room, equipment, reserves and the clock.
export function compareShiftLengths(snapshot: DeepClaimSnapshot, policy: ShiftPolicy) {
  if (policy.crews.length !== 1 || !policy.sites.length || !snapshot.company) return null;
  const crew = policy.crews[0];
  const known = managerSites(snapshot);
  const target = known.find(site => sameSite(policy.sites[0],site));
  if (!target) return null;
  const workers = snapshot.workers.filter(worker => crew.worker_ids.includes(worker.id));
  const values = ([20,60,180] as const).flatMap(minutes => {
    if (minutes > policy.max_elapsed_minutes || workers.some(w => w.energy-energyCost(minutes)<policy.energy_floor)) return [];
    const result = compareLoadouts({ snapshot:{...snapshot, workers}, mode:'extract', target, minutes, project:'supports', tutorial:false })?.current?.(crew.worker_ids);
    if (!result || result.wage+policy.cash_floor>snapshot.company!.cash) return [];
    const value = result.grade * RESOURCE_BY_ID[target.material].sell_price - result.wage;
    return [{ minutes, units:result.grade, wage:result.wage, value }];
  });
  const quick = values.find(item => item.minutes===20);
  if (!quick) return null;
  const long = values.filter(item => item.minutes>20 && item.units>quick.units && item.value>quick.value)
    .sort((a,b)=>b.value-a.value || a.minutes-b.minutes)[0];
  return { quick, long, target, known };
}
