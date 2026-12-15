/** Dry-run estimates only. Nothing in this module reserves a site or pays for construction. */
import { calculateDeepCrewPlan } from './deepOperations';
import { fieldConditions, infrastructureQuote } from './field';
import { crewRoute } from './loadout';
import type { DeepClaimDuration, DeepClaimInfrastructure, DeepClaimPoint, DeepClaimSnapshot, DeepClaimTile, DeepClaimWorker } from './types';

export type RouteProject = 'rail' | 'ventilation';
export interface HaulPlan {
  target: DeepClaimPoint;
  site: DeepClaimPoint;
  project: RouteProject;
  workerId: string;
  minutes: DeepClaimDuration;
}
export const sameSite = (a?: DeepClaimPoint | null, b?: DeepClaimPoint | null) => !!a && a.x === b?.x && a.y === b.y;
const distance = (a: DeepClaimPoint, b: DeepClaimPoint) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

function haulEstimate(snapshot: DeepClaimSnapshot, worker: DeepClaimWorker, route: DeepClaimPoint[], deposit: DeepClaimTile, minutes: DeepClaimDuration, infrastructure: DeepClaimInfrastructure[]) {
  const run = calculateDeepCrewPlan({
    workers: [worker], mode: 'extract', duration_minutes: minutes, route, tiles: snapshot.world!.tiles,
    shaft_level: snapshot.buildings.find(item => item.key === 'mine_shaft')?.level ?? 1,
    completed_research: snapshot.business?.research.filter(item => item.status === 'completed').map(item => item.key) ?? [],
    equipment: snapshot.equipment ?? [], infrastructure, material: deposit.material!, remaining: deposit.remaining,
    tool_level: snapshot.buildings.find(item => item.key === 'tool_station')?.level ?? 1,
  });
  const risk = fieldConditions({ target: deposit, depth: deposit.y, route, infrastructure, energy: run.energy_per_worker, safety: run.averages.safety });
  return {
    useful: run.deep_modifiers.effective_work_seconds, risk: risk.incident_chance_percent,
    travel: run.stages[0].duration_seconds + run.stages[4].duration_seconds, heat: run.deep_modifiers.heat_penalty_percent,
    feasible: run.feasible_work_time, quantity: run.quantity, range: run.estimated_yield, capacity: run.capacity,
  };
}

/** Compare identical future solo shifts, isolating just one improvement. Use
 * strongest-local coverage on every FIFO route cell, including both ends. */
export function compareHaulRoute(snapshot: DeepClaimSnapshot, plan: HaulPlan) {
  const { world, infrastructure = [] } = snapshot;
  if (!world || !snapshot.company || snapshot.schema_version < 3) return null;
  const worker = snapshot.workers.find(entry => entry.id === plan.workerId);
  const deposit = world.tiles.find(tile => sameSite(tile, plan.target));
  const site = world.tiles.find(tile => sameSite(tile, plan.site));
  if (!worker || !site || !deposit?.material || !deposit.remaining || site.remaining || site.y < 1 || site.y > world.max_depth ||
      deposit.x === 48 || deposit.y < 1 || deposit.y > world.max_depth || infrastructure.some(item => sameSite(item, site))) return null;
  const target = { x: deposit.x, y: deposit.y };
  const route = crewRoute(world, target);
  if (!route.length || !crewRoute(world, plan.site).length) return null;
  const build = infrastructureQuote(plan.project, plan.minutes, worker.stats.engineering);
  const proposal: DeepClaimInfrastructure = {
    ...build.installation, x: site.x, y: site.y, status: 'installed', installed_at: snapshot.server_now, id: 'proposed', job_id: 'proposed',
  };
  const current = haulEstimate(snapshot, worker, route, deposit, plan.minutes, infrastructure);
  const improved = haulEstimate(snapshot, worker, route, deposit, plan.minutes, [...infrastructure, proposal]);
  const existing = infrastructure.filter(item => item.key === plan.project && item.status === 'installed');
  const coverage = route.map(point => {
    if (plan.project === 'ventilation' && !sameSite(target, point)) return 'bare';
    const strongest = existing.reduce((best, other) => distance(point, other) <= other.radius ? Math.max(best, other.strength) : best, 0);
    if (distance(point, proposal) <= proposal.radius && proposal.strength > strongest) return 'gained';
    return strongest ? 'existing' : 'bare';
  });
  const workDelta = improved.useful - current.useful;
  const cap = improved.quantity === deposit.remaining ? 'Seam limit' : improved.quantity === improved.capacity ? 'Cargo limit' : '';
  return {
    route, coverage, build, current, improved, workDelta, cap,
    gained: coverage.filter(value => value === 'gained').length,
    covered: coverage.filter(value => value !== 'bare').length,
    unchanged: current.range.min === improved.range.min && current.range.max === improved.range.max,
  };
}
export type RouteComparison = NonNullable<ReturnType<typeof compareHaulRoute>>;
