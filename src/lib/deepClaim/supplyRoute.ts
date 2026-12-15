import { claimIntroAvailable, claimTargets, siteCrew } from '@/components/deepClaim/display';
import { coalLayer, worksiteBranch } from '@/components/deepClaim/worksiteLabels';
import { BUILDING_INFO, RESOURCE_BY_ID } from './catalog';
import { companyGoals, evaluateCompanyGoal, type CompanyGoal, type CompanyGoalRef } from './companyGoals';
import {
  DEEP_CLAIM_RESOURCE_IDS, type DeepClaimBuildingId, type DeepClaimMode, type DeepClaimPoint,
  type DeepClaimProductionStation, type DeepClaimResourceId, type DeepClaimSnapshot, type DeepClaimTile,
} from './types';

export type SupplyAction =
  | { kind: 'dispatch'; mode: DeepClaimMode; target: DeepClaimPoint | null }
  | { kind: 'workshop'; station: DeepClaimProductionStation }
  | { kind: 'stores' }
  | { kind: 'haul'; id: string }
  | { kind: 'finds' };

export interface SupplyStep {
  label: string;
  action: SupplyAction | { kind: 'goal'; ref: CompanyGoalRef };
}

const pointKey = (point: DeepClaimPoint) => point.x + ':' + point.y;
const depth = (point: DeepClaimPoint) => worksiteBranch(point) + ' · ' + point.y + 'm deep';

// The first deep mineral chunks begin at row 160 (generation v2/v3).
// These boundaries are only search limits, never a prediction of hidden terrain.
const firstSeam: Partial<Record<DeepClaimResourceId, number>> = { amethyst: 160, gold_ore: 160, nickel_ore: 600, sulfur: 600 };

/** One reviewable next step per gap. No spending, inferred rewards, or invisible deposits. */
export function goalSupplyRoutes(data: DeepClaimSnapshot, goal: CompanyGoal): Map<string, SupplyStep> {
  const steps = new Map<string, SupplyStep>();
  const { company, world, business } = data;
  if (!company || !world || (goal.state !== 'saving' && goal.state !== 'locked')) return steps;

  const production = data.production_jobs?.filter(job => job.status !== 'collected') ?? [];
  const hauls = data.expeditions.filter(job => job.status === 'ready');
  const full = company.warehouse_used >= company.warehouse_capacity;
  const stores = (label: string): SupplyStep => ({ label, action: { kind: 'stores' } });
  const workshop = (station: DeepClaimProductionStation, label: string): SupplyStep => ({ label, action: { kind: 'workshop', station } });
  const collect = (id: string): SupplyStep => full ? stores('Make room in Stores') : { label: 'Collect the returned haul', action: { kind: 'haul', id } };
  const finished = production.find(job => job.status === 'ready');
  const collectOutput = (station: DeepClaimProductionStation) => full ? stores('Make room in Stores') : workshop(station, 'Collect at ' + BUILDING_INFO[station].name);
  function prerequisite(ref: CompanyGoalRef, label?: string): SupplyStep | null {
    const target = evaluateCompanyGoal(data, ref);
    if (!target || target.state === 'complete' || target.id === goal.id) return null;
    return { label: label ?? 'View ' + target.name, action: { kind: 'goal', ref } };
  }
  function upgrade(key: DeepClaimBuildingId): SupplyStep | null {
    const building = data.buildings.find(item => item.key === key);
    if (!building) return null;
    const level = building.level + 1;
    return prerequisite({ kind: 'building', key, level }, (building.level ? 'Upgrade ' : 'Build ') + BUILDING_INFO[key].name + ' · Lv ' + level);
  }
  function dispatch(mode: DeepClaimMode, target: DeepClaimPoint | null, label: string): SupplyStep {
    if (hauls.length) return collect(hauls[0].id);
    if (finished) return collectOutput(finished.station);
    if ((data.discovery_summary?.pending ?? 0) >= (data.field_catalog?.caps.pending_dispatch ?? 24)) {
      return { label: 'Review pending finds', action: { kind: 'finds' } };
    }
    if (full) return stores('Make room in Stores');
    if (mode === 'extract' && target?.y === 1 && (target.x === 47 || target.x === 49) && claimIntroAvailable(data)) {
      return { label: 'First shift · Coal and stone · 30s', action: { kind: 'dispatch', mode, target: { x: 47, y: 1 } } };
    }
    return { label, action: { kind: 'dispatch', mode, target: target && { x: target.x, y: target.y } } };
  }

  // Build the connected frontier only when a requirement actually needs mining.
  let known: Map<string, DeepClaimTile> | undefined;
  let deposits: DeepClaimTile[] | undefined;
  let frontier: DeepClaimPoint[] | undefined;
  function openDeposits() {
    known ??= new Map(world.tiles.map(tile => [pointKey(tile), tile]));
    return deposits ??= claimTargets(data, 'extract').map(point => known.get(pointKey(point))!);
  }
  function explore(minDepth = 1): SupplyStep | null {
    if (world.max_depth < minDepth) return upgrade('mine_shaft');
    frontier ??= claimTargets(data, 'explore');
    const site = frontier.find(point => point.y >= minDepth);
    if (site) return dispatch('explore', site, 'Explore · ' + depth(site));
    const seam = openDeposits().find(tile => tile.y >= minDepth);
    if (seam) return dispatch('extract', seam, 'Clear a path · ' + depth(seam));
    const deepest = frontier[frontier.length - 1];
    return deepest ? dispatch('explore', deepest, 'Extend the tunnel · ' + depth(deepest)) : null;
  }
  function fund(): SupplyStep | null {
    const award = data.business_catalog?.milestones.find(item => business?.milestones.some(state =>
      state.key === item.key && !state.claimed_at && state.progress >= item.target));
    if (award) return prerequisite({ kind: 'milestone', key: award.key }, 'Review ' + award.name + ' · ' + award.reward + ' cr');
    if (hauls.length) return collect(hauls[0].id);
    if (finished) return collectOutput(finished.station);
    const spare = DEEP_CLAIM_RESOURCE_IDS.some(id => (data.resources[id] ?? 0) > (goal.requirements.find(item => item.resourceId === id)?.target ?? 0));
    if (spare) return stores('Sell spare stock');
    if (data.discovery_summary?.pending) return { label: 'Review finds for sale', action: { kind: 'finds' } };
    const seam = openDeposits()[0];
    return seam ? dispatch('extract', seam, 'Mine for sale · ' + depth(seam)) : explore();
  }

  function material(id: DeepClaimResourceId, shortage: number, path: DeepClaimResourceId[] = []): SupplyStep | null {
    if (path.includes(id)) return null;
    const returned = hauls.find(job => job.cargo?.[id]);
    if (returned) return collect(returned.id);
    const order = production.find(job => job.status === 'ready' && job.outputs[id]) ?? production.find(job => job.outputs[id]);
    if (order) return order.status === 'ready' ? collectOutput(order.station) : workshop(order.station, 'In production · View queue');

    const recipe = data.recipes?.find(item => item.outputs[id]);
    if (recipe) {
      const level = data.buildings.find(building => building.key === recipe.station)?.level ?? 0;
      if (level < recipe.required_station_level) return upgrade(recipe.station);
      const key = recipe.required_research?.find(required => !business?.research.some(record => record.key === required && record.status === 'completed'));
      if (key) return prerequisite({ kind: 'research', key });
      if (recipe.locked) return null;
      // A batch is the smallest useful step. Recompute after each collection so
      // a two-stage alloy points to the missing bar and then its ore or fuel.
      for (const input of DEEP_CLAIM_RESOURCE_IDS) {
        const short = (recipe.inputs[input] ?? 0) - (data.resources[input] ?? 0);
        if (short > 0) return material(input, short, [...path, id]);
      }
      if (company.cash < recipe.cash_cost + 2) return fund();
      if (production.length >= 3 && finished) return collectOutput(finished.station);
      return workshop(recipe.station, recipe.name + ' · ' + BUILDING_INFO[recipe.station].name);
    }

    const sites = openDeposits();
    // Prefer a connected vein with enough material, then the largest available.
    // A vein's stock is not the amount a particular shift is guaranteed to haul.
    let best: DeepClaimTile | undefined;
    for (const site of sites) {
      if (site.material !== id) continue;
      if (!best || site.remaining > best.remaining) best = site;
      if (best.remaining >= shortage) break;
    }
    if (best) return dispatch('extract', best, 'Mine ' + RESOURCE_BY_ID[id].name.toLowerCase() + ' · ' + depth(best));
    // Some starter seams are visible behind a wall of ore. Open the adjoining
    // tile first, never send a crew directly through that wall.
    for (const tile of sites) {
      if ([[1,0],[-1,0],[0,1],[0,-1]].some(([dx, dy]) => {
        const neighbor = known.get(pointKey({ x: tile.x + dx, y: tile.y + dy }));
        return neighbor?.material === id && neighbor.remaining > 0 && !siteCrew(data, neighbor);
      })) return dispatch('extract', tile, 'Clear ' + RESOURCE_BY_ID[tile.material].name.toLowerCase() + ' · ' + depth(tile));
    }
    if (id === 'coal') {
      frontier ??= claimTargets(data, 'explore');
      const prospect = frontier.find(coalLayer);
      if (prospect) return dispatch('explore', prospect, 'Look for coal · ' + depth(prospect));
      // The original shaft stops at 6m. Offer the extension only when it
      // is affordable and the company can still pay for another shift.
      const shaft = data.buildings.find(item => item.key === 'mine_shaft');
      const wage = Math.min(...data.workers.map(worker => worker.wage ?? Infinity));
      if (shaft?.level === 1 && shaft.upgrade_cost != null && !hauls.length && !finished && !full &&
          company.cash - shaft.upgrade_cost >= wage + 2 &&
          !world.tiles.some(tile => tile.x === 48 && tile.y >= 8 && tile.remaining === 0)) {
        const next = upgrade('mine_shaft');
        if (next) return { ...next, label: 'Upgrade shaft · Look for coal at 8–9m' };
      }
    }
    return explore(firstSeam[id]);
  }

  function milestone(key: string, target: number): SupplyStep | null {
    if (key === 'completed_research' || key === 'completed_contracts' || key === 'total_contract_credits') {
      const kind = key === 'completed_research' ? 'research' : 'contract';
      const candidates = companyGoals(data).filter(item => item.ref.kind === kind && item.state !== 'complete');
      const next = candidates.find(item => item.state === 'ready') ?? candidates[0];
      return next ? prerequisite(next.ref) : null;
    }
    if (key === 'collected_production_batches' || key === 'collected_processed_units') {
      if (finished) return collectOutput(finished.station);
      if (production.length) return workshop(production[0].station, 'View production queue');
      const station = data.buildings.find(item => item.level && (item.key === 'smeltery' || item.key === 'gem_workshop'));
      if (!station) return upgrade('smeltery');
      return workshop(station.key === 'smeltery' ? 'smeltery' : 'gem_workshop', 'Plan a batch · ' + BUILDING_INFO[station.key].name);
    }
    if (key === 'kept_discoveries' && data.discovery_summary?.pending) return { label: 'Choose a find to keep', action: { kind: 'finds' } };
    if (key === 'installed_infrastructure') {
      const site = claimTargets(data, 'infrastructure')[0];
      if (site) return dispatch('infrastructure', site, 'Plan a project · ' + depth(site));
    }
    if (key === 'completed_surveys' || key === 'total_surveyed_tiles') return dispatch('survey', null, 'Plan a survey');
    if (key === 'completed_mining_expeditions') {
      const site = openDeposits()[0];
      if (site) return dispatch('extract', site, 'Plan a shift · ' + depth(site));
    }
    return explore(key === 'max_completed_mining_depth' ? target : 1);
  }

  for (const gap of goal.requirements) {
    if (gap.current >= gap.target) continue;
    const key = gap.key.split(':')[1];
    let step: SupplyStep | null = null;
    switch (gap.kind) {
      case 'building': {
        const building = data.buildings.find(item => item.key === key);
        if (building) step = upgrade(building.key);
        break;
      }
      case 'research': {
        const needed = key === 'slot' ? business?.research.find(item => item.status === 'active')?.key : key;
        if (needed) step = prerequisite({ kind: 'research', key: needed });
        break;
      }
      case 'contract': step = prerequisite({ kind: 'contract', key }); break;
      case 'resource': if (gap.resourceId) step = material(gap.resourceId, gap.target - gap.current); break;
      case 'metric': step = milestone(key, gap.target); break;
      case 'cash': step = fund(); break;
    }
    if (step) steps.set(gap.key, step);
  }
  return steps;
}
