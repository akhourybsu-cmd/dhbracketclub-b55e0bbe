/** Advisory only. Compare disclosed crew, stock and tunnels locally before requesting a real quote. */
import { RESOURCE_BY_ID, resourceSaleValue } from './catalog';
import { applyLiftTravel, calculateDeepModifiers, crewThermalReduction, heatAdjustedExploreQuota, liftTravelDiscount } from './deepOperations';
import { applicableInfrastructure, infrastructureQuote, routeTransportBonus, selectSurveyTiles, surveyPlan } from './field';
import { calculateCrewPlan, calculateMiningCapacity, energyCost } from './simulation';
import type {
  DeepClaimDuration, DeepClaimInfrastructureKey, DeepClaimMode, DeepClaimPoint, DeepClaimSnapshot, DeepClaimWorker, DeepClaimWorld,
} from './types';

export interface LoadoutRequest {
  snapshot: DeepClaimSnapshot;
  mode: DeepClaimMode;
  target: DeepClaimPoint | null;
  minutes: DeepClaimDuration;
  project: DeepClaimInfrastructureKey;
  tutorial: boolean;
}

export interface CrewOption {
  ids: string[];
  wage: number;
  energy: number;
  impact: string;
  grade: number;
  safety: number;
  secondary: number;
  stamina: number;
}

const key = (point: DeepClaimPoint) => point.y * 96 + point.x;
const distance = (left: DeepClaimPoint, right: DeepClaimPoint) => Math.abs(left.x - right.x) + Math.abs(left.y - right.y);

/** Match the server's FIFO tunnel order. Only the destination may be unexcavated. */
export function crewRoute(world: DeepClaimWorld, target: DeepClaimPoint): DeepClaimPoint[] {
  const open = new Set(world.tiles.filter(tile => tile.remaining === 0).map(key));
  const queue = [{ x: 48, y: 0 }];
  const parent = new Map<number, DeepClaimPoint | null>([[48, null]]);
  for (let cursor = 0; cursor < queue.length; cursor++) {
    const point = queue[cursor];
    if (distance(point, target) === 1) {
      const path = [target];
      let next: DeepClaimPoint | null = point;
      while (next) {
        path.push(next);
        next = parent.get(key(next)) ?? null;
      }
      return path.reverse();
    }
    for (const [x, y] of [[point.x + 1, point.y], [point.x - 1, point.y], [point.x, point.y + 1], [point.x, point.y - 1]]) {
      const id = key({ x, y });
      if (x < 0 || x >= world.width || !open.has(id) || parent.has(id)) continue;
      parent.set(id, point);
      queue.push({ x, y });
    }
  }
  return [];
}

const signature = (ids: readonly string[]) => [...ids].sort().join(',');
function rank(a: CrewOption, b: CrewOption) {
  return b.grade - a.grade || b.secondary - a.secondary || a.wage - b.wage || a.energy - b.energy || b.safety - a.safety || b.stamina - a.stamina;
}

/** At most 298 distinct one-to-three person squads from the twelve-worker roster.
 * Compute the route, infrastructure and survey neighborhood once per site.
 * No guess about unexplored deposits or hidden events enters the comparison.
 */
export function compareLoadouts({ snapshot, mode, target, minutes, project, tutorial }: LoadoutRequest) {
  const { company, world, infrastructure = [] } = snapshot;
  if (!company || !world || !target || snapshot.schema_version < 3) return null;
  const cost = tutorial ? 1 : energyCost(minutes);
  const eligible = snapshot.workers.filter(worker => !worker.assigned_job_id && worker.energy >= cost && worker.wage != null);
  if (!eligible.length) return { reason: snapshot.workers.some(worker => !worker.assigned_job_id && worker.energy > 0)
    ? 'Pick a shorter shift to use the crew at camp.'
    : snapshot.workers.every(worker => worker.assigned_job_id) ? 'Everyone is out on a shift.' : 'Resting workers recover at the daily reset.' };
  const site = world.tiles.find(tile => key(tile) === key(target));
  if (mode === 'extract' ? !site?.material || !site.remaining : mode === 'explore' ? !!site : site?.remaining !== 0) return null;
  const route = crewRoute(world, target);
  if (!route.length) return null;

  const build = mode === 'infrastructure' ? infrastructureQuote(project, minutes, 1) : null;
  const cash = company.cash - (build?.cash_cost ?? 0);
  const stock = resourceSaleValue(snapshot.resources) - resourceSaleValue(build?.materials ?? {});
  const rail = routeTransportBonus(route, infrastructure);
  const tool = snapshot.buildings.find(building => building.key === 'tool_station')?.level ?? 1;
  const shaft = snapshot.buildings.find(building => building.key === 'mine_shaft')?.level ?? 1;
  const research = snapshot.business?.research.filter(order => order.status === 'completed').map(order => order.key) ?? [];
  const lift = shaft < 6 ? 0 : liftTravelDiscount(route, world.tiles, shaft, research).discount_percent;
  const ventilation = applicableInfrastructure(target, [], infrastructure).find(item => item.key === 'ventilation')?.strength ?? 0;
  const nearby = mode === 'survey' ? world.tiles.filter(tile => distance(tile, target) <= 4) : [];
  const options = new Map<string, CrewOption>();
  const valid: CrewOption[] = [];
  let feasible = false;

  const evaluate = (crew: DeepClaimWorker[]) => {
    const ids = crew.map(worker => worker.id);
    const count = (trait: string) => crew.filter(worker => worker.traits.includes(trait)).length;
    const plan = calculateCrewPlan({
      workers: crew, mode, target_depth: target.y, duration_minutes: minutes, path_edges: route.length - 1,
      tool_level: tool, material: site?.material ?? undefined, remaining: mode === 'extract' && !tutorial ? site?.remaining : undefined, tutorial,
    });
    const { averages, wages, stages } = plan;
    const journey = applyLiftTravel(stages[0].duration_seconds, stages[4].duration_seconds, lift, rail);
    const work = plan.duration_seconds - journey.travel - journey.return - stages[1].duration_seconds - stages[3].duration_seconds;
    if (!tutorial && work < 30) return;
    feasible = true;

    let impact: string, grade: number, secondary = 0;
    if (mode === 'survey') {
      const survey = surveyPlan(minutes, averages.geology, count('ore_eye'));
      grade = selectSurveyTiles(target, nearby, world.max_depth, survey).length;
      impact = `${grade} unseen ${grade === 1 ? 'tile' : 'tiles'}`;
    } else if (mode === 'infrastructure') {
      const { installation } = infrastructureQuote(project, minutes, averages.engineering);
      grade = installation.strength;
      secondary = installation.radius;
      impact = project === 'rail' ? `${grade}% rail strength` : `${grade} pt protection`;
    } else if (tutorial) {
      grade = plan.quantity;
      impact = 'Starter haul';
    } else {
      const heat = calculateDeepModifiers({
        mode, depth: target.y, raw_work_seconds: work, engineering: averages.engineering,
        ventilation_strength: ventilation, gear_reduction_percent: crewThermalReduction(ids, snapshot.equipment ?? []), lift_discount_percent: lift,
      });
      if (mode === 'explore') {
        // Compare the public reveal budget first. Natural rooms can be empty.
        grade = plan.reveal_count;
        secondary = heatAdjustedExploreQuota(plan.quantity, heat.heat_penalty_percent) - wages;
        impact = `Up to ${plan.reveal_count} reveals`;
      } else {
        const capacity = calculateMiningCapacity({
          averages, crew_count: ids.length, energy: cost, max_leadership: plan.max_leadership, material: site!.material!,
          work_seconds: heat.effective_work_seconds, tool_level: tool, sure_swing: count('sure_swing'), deliberate: count('deliberate'),
        });
        grade = Math.min(site!.remaining, plan.capacity, Math.max(1, capacity));
        impact = `~${grade} units`;
      }
    }
    const option = { ids, wage: wages, energy: ids.length * cost, impact, grade, secondary, safety: averages.safety, stamina: Math.min(...crew.map(worker => worker.energy)) };
    options.set(signature(ids), option);
    // A known extraction can secure the operating reserve with its own cargo.
    const recoverable = mode === 'extract' && site?.material ? grade * RESOURCE_BY_ID[site.material].sell_price : 0;
    if (wages <= cash && grade > 0 && cash - wages + stock + recoverable >= 2) valid.push(option);
  };

  eligible.forEach((one, i) => {
    evaluate([one]);
    for (let j = i + 1; j < eligible.length; j++) {
      evaluate([one, eligible[j]]);
      for (let k = j + 1; k < eligible.length; k++) evaluate([one, eligible[j], eligible[k]]);
    }
  });
  if (!feasible) return { reason: 'Try a longer shift or a closer site to leave time for work.' };
  const current = (ids: readonly string[]) => options.get(signature(ids));
  if (!valid.length) return { current, reason: mode === 'survey' && ![...options.values()].some(option => option.grade)
    ? 'Try a wider sweep or move to the tunnel edge.' : 'Check wages, project costs and your operating reserve.' };
  const best = valid.sort(rank)[0];
  const solo = valid.find(option => option.ids.length === 1);
  return { best, solo, current };
}
