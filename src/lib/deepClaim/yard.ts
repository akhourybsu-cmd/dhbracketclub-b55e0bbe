import type { CompanyGoal } from './companyGoals';
import { scaleResources } from './production';
import { DEEP_CLAIM_RESOURCE_IDS, type DeepClaimRecipe, type DeepClaimResources, type DeepClaimSnapshot } from './types';

export type YardOrder = { recipe: DeepClaimRecipe; batches: number; fee: number; inputs: DeepClaimResources; due: number };

/** The yard suggests up to three ordinary goods orders. Outputs never become inputs in the same plan.
 * With three queue slots we can search batches exactly. Canonical order and a capacity bound
 * skip permutations and branches that cannot beat the current plan.
 */
export function yardPlan(snapshot: DeepClaimSnapshot, objective: 'volume' | CompanyGoal | string) {
  const queued = snapshot.production_jobs?.filter(job => job.status !== 'collected') ?? [];
  const slots = Math.max(0, 3 - queued.length);
  const inventory = { ...snapshot.resources };
  const now = Date.parse(snapshot.server_now);
  const cash = Math.max(0, (snapshot.company?.cash ?? 0) - 2);
  const readyAt = new Map<string, number>();
  for (const job of queued) {
    if (job.status === 'active') readyAt.set(job.station, Math.max(readyAt.get(job.station) ?? now, Date.parse(job.completes_at)));
  }
  const needs: DeepClaimResources = {};
  if (typeof objective !== 'string') {
    for (const item of objective.requirements) {
      if (!item.resourceId) continue;
      const key = item.resourceId;
      const inQueue = queued.reduce((sum, job) => sum + (job.outputs[key] ?? 0), 0);
      needs[key] = Math.max(0, item.target - item.current - inQueue);
      inventory[key] = Math.max(0, (inventory[key] ?? 0) - item.target);
    }
  }
  const eligible = (snapshot.recipes ?? []).filter(recipe => !recipe.equipment_output && !recipe.locked &&
    snapshot.buildings.some(building => building.key === recipe.station && building.level >= recipe.required_station_level) &&
    (recipe.required_research ?? []).every(id => snapshot.business?.research.some(order => order.key === id && order.status === 'completed')));
  const offers = eligible.flatMap(recipe => {
    if (typeof objective === 'string' && objective !== 'volume' && recipe.key !== objective) return [];
    const product = DEEP_CLAIM_RESOURCE_IDS.find(key => recipe.outputs[key] > 0);
    if (!product) return [];
    return [{ recipe, product, inputs: DEEP_CLAIM_RESOURCE_IDS.filter(key => recipe.inputs[key] > 0) }];
  });
  const path: YardOrder[] = [];
  let best: YardOrder[] = [], count = 0, cost = 0;
  function search(start: number, made: number, fees: number) {
    if (made > count || made === count && (fees < cost || fees === cost && path.length < best.length)) {
      best = [...path]; count = made; cost = fees;
    }
    if (path.length === slots || made + (slots - path.length) * 10 < count) return;
    for (let index = start; index < offers.length; index++) {
      const { recipe, inputs, product } = offers[index];
      const previous = path[path.length - 1];
      if (previous?.recipe.key === recipe.key && previous.batches !== recipe.max_batches) continue;
      const units = recipe.outputs[product];
      const required = typeof objective === 'string' ? Infinity : Math.ceil((needs[product] ?? 0) / units);
      const max = Math.min(recipe.max_batches, required, recipe.cash_cost ? Math.floor((cash - fees) / recipe.cash_cost) : Infinity,
        ...inputs.map(id => Math.floor((inventory[id] ?? 0) / recipe.inputs[id])));
      if (!max) continue;
      const stationStart = readyAt.get(recipe.station) ?? now;
      for (let batches = max; batches > 0; batches--) {
        if (made + batches + (slots - path.length - 1) * 10 < count) break;
        const fee = recipe.cash_cost * batches;
        const due = stationStart + recipe.effective_duration_seconds * batches * 1000;
        readyAt.set(recipe.station, due);
        for (const id of inputs) inventory[id] -= recipe.inputs[id] * batches;
        if (typeof objective !== 'string') needs[product] -= batches * units;
        path.push({ recipe, fee, due, batches, inputs: scaleResources(recipe.inputs, batches) });
        search(index, made + batches, fees + fee);
        path.pop();
        if (typeof objective !== 'string') needs[product] += batches * units;
        for (const id of inputs) inventory[id] += recipe.inputs[id] * batches;
        readyAt.set(recipe.station, stationStart);
      }
    }
  }
  search(0, 0, 0);
  return { orders: best, count, cost, eligible, slots,
    due: Math.max(...best.map(item => item.due), ...readyAt.values(), 0) };
}
